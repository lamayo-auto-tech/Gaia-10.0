/**
 * Server-only PicPay Payment Link API.
 * Independently scoped from Wallet and Checkout Recurrence credentials.
 *
 * Official docs:
 * https://developers-business.picpay.com/payment-link/docs/authentication
 * https://developers-business.picpay.com/payment-link/docs/api/create-charge
 *
 * NEVER embed this module's credentials in the Windows client.
 * A link is a one-off payment and DOES NOT enroll automatic recurrence.
 */
import {planAmount} from "./catalog.mjs";

const ENVIRONMENTS=Object.freeze({
  sandbox:{origin:"https://api.ms.qa.limbo.work",prefix:"/sandbox/v1",
    hosts:["link.ppay.me"]},
  production:{origin:"https://ecommerce-api.svc.picpay.com",prefix:"/v1",
    hosts:["link.picpay.com"]},
});
const ORDER=/^[A-Z0-9]{8,15}$/;
const EXPIRES=/^\d{4}-\d{2}-\d{2}$/;

function requireOrder(orderNumber){
  if(typeof orderNumber!=="string"||!ORDER.test(orderNumber))
    throw new Error("LINK_ORDER_NUMBER_INVALID");
}
async function checkedJson(response,{status}={}){
  if(!response || !response.ok || (status!==undefined&&response.status!==status))
    throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");
  if(Number(response.headers.get("content-length")??0)>16384)
    throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");
  const raw=await response.text();
  if(raw.length>16384)throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");
  let data;
  try{data=JSON.parse(raw);}catch{throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");}
  if(!data||typeof data!=="object"||Array.isArray(data))
    throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");
  return data;
}

function safeLink(urlString,hosts){
  let url;
  try{url=new URL(urlString);}catch{throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");}
  if(url.protocol!=="https:"||!hosts.includes(url.hostname)||url.username||
     url.password||url.port||url.search||url.hash||
     !/^\/p\/[A-Za-z0-9_-]{8,100}$/.test(url.pathname))
    throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");
  return url.toString();
}

export function picpayPaymentLinkClient({
  clientId,clientSecret,environment="sandbox",fetchImpl=fetch,
  productionWriteApproved=false,sandboxWriteApproved=false
}={}){
  const target=ENVIRONMENTS[environment];
  if(!target||typeof clientId!=="string"||clientId.length<8||
     typeof clientSecret!=="string"||clientSecret.length<8||
     typeof fetchImpl!=="function")throw new Error("LINK_CREDENTIALS_NOT_CONFIGURED");
  let current=null,inFlight=null;
  async function oauth(){
    if(current&&current.until>Date.now()+15000)return current.value;
    if(inFlight)return inFlight;
    inFlight=(async()=>{
      const res=await fetchImpl(target.origin+"/oauth2/token",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Accept:"application/json","Content-Type":"application/json"},
        body:JSON.stringify({grant_type:"client_credentials",
          client_id:clientId,client_secret:clientSecret})
      });
      const data=await checkedJson(res);
      if(typeof data.access_token!=="string"||data.access_token.length<20||
         !Number.isFinite(data.expires_in)||data.expires_in<30||
         data.expires_in>86400)
        throw new Error("LINK_OAUTH_UNCONFIRMED");
      current={value:data.access_token,until:Date.now()+data.expires_in*1000};
      return current.value;
    })();
    try{return await inFlight;}finally{inFlight=null;}
  }
  async function provider(method,path,body,status){
    const token=await oauth();
    const res=await fetchImpl(target.origin+target.prefix+path,{
      method,redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{Accept:"application/json",Authorization:"Bearer "+token,
        ...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{})
    });
    return checkedJson(res,{status});
  }
  return Object.freeze({
    async authenticate(){
      await oauth();
      return {environment,authenticated:true,chargeCreated:false};
    },
    async createOneTimeLink({planCode,orderNumber,expiresAt,acceptedOneTimeTerms}){
      if(environment==="production"&&productionWriteApproved!==true)
        throw new Error("LINK_PRODUCTION_CHARGES_DISABLED");
      if(environment==="sandbox"&&sandboxWriteApproved!==true)
        throw new Error("LINK_SANDBOX_CHARGES_DISABLED");
      if(acceptedOneTimeTerms!==true)
        throw new Error("LINK_EXPLICIT_CONSENT_REQUIRED");
      requireOrder(orderNumber);
      if(typeof expiresAt!=="string"||!EXPIRES.test(expiresAt)||
         Date.parse(expiresAt)<Date.now()-86400000||
         Date.parse(expiresAt)>Date.now()+31*86400000)
        throw new Error("LINK_EXPIRATION_INVALID");
      const amountMinor=planAmount(planCode); // Never trust amount from client.
      const body={
        charge:{
          name:"GAIA "+planCode.toUpperCase(),
          description:"Acesso GAIA: pagamento avulso. Não é assinatura recorrente.",
          order_number:orderNumber,
          payment:{methods:["BRCODE","CREDIT_CARD"],brcode_arrangements:["PICPAY","PIX"]},
          amounts:{product:amountMinor,delivery:0}
        },
        options:{allow_create_pix_key:false,card_max_installment_number:1,
          expired_at:expiresAt,max_payment_quantity:1}
      };
      const data=await provider("POST","/paymentlink/create",body,201);
      if(data.amount!==amountMinor||
         data.details?.orderNumber!==orderNumber||data.maxPaymentQuantity!==1||
         typeof data.link!=="string"||data.status!=="active")
        throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");
      const link=safeLink(data.link,target.hosts);
      return Object.freeze({orderNumber,planCode,amountMinor,currency:"BRL",
        paymentUrl:link,environment,
        status:"awaiting_payment",oneTime:true,
        paymentVerified:false,licenseActivated:false});
    },
    async readOneTimeLink({linkId}){
      if(typeof linkId!=="string"||!/^[A-Za-z0-9_-]{8,100}$/.test(linkId))
        throw new Error("LINK_ID_INVALID");
      const data=await provider("GET","/paymentlink/"+encodeURIComponent(linkId));
      if(typeof data!=="object"||!data||
         typeof data.status!=="string"||
         typeof data.amount!=="number")
        throw new Error("LINK_PROVIDER_RESPONSE_UNCERTAIN");
      // Link status itself never proves successful individual transactions.
      return Object.freeze({linkId,statusHint:data.status,amountHint:data.amount,
        paymentVerified:false,licenseActivated:false});
    }
  });
}
