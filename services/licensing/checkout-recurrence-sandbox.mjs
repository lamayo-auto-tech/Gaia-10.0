/**
 * GAIA PicPay Checkout Recurrence: isolated sandbox transport only.
 *
 * NOT PicPay Wallet Ecommerce (api.picpay.com), NOT production billing.
 * Credentials belong exclusively in the backend secret store. This module
 * does not persist orders, confirm customer consent or issue licenses.
 * Mutations are disarmed unless sandboxWritesApproved is explicitly true.
 *
 * Docs: https://developers-business.picpay.com/checkout/docs/authentication
 *       https://developers-business.picpay.com/checkout/docs/api/recurrency
 */
import { planAmount } from "./catalog.mjs";

const ORIGIN = "https://ecommerce-api.svcp.ppay.me";
const PREFIX = "/recurrency/sandbox/v1";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const planCode = /^(starter|pro|studio)$/;

function requireUuid(value) {
  if (typeof value !== "string" || !uuid.test(value)) throw new Error("RECURRING_ID_INVALID");
  return value;
}

async function parseResponse(response,{empty=false}={}) {
  if (!response.ok) throw new Error("RECURRING_PROVIDER_UNAVAILABLE");
  if (empty && response.status===204) return null;
  if (Number(response.headers.get("content-length")??"0")>32768)
    throw new Error("RECURRING_PROVIDER_INVALID");
  const raw = await response.text();
  if (raw.length>32768) throw new Error("RECURRING_PROVIDER_INVALID");
  let data;
  try {data=JSON.parse(raw);} catch {throw new Error("RECURRING_PROVIDER_INVALID");}
  if (!data || typeof data!=="object" || Array.isArray(data))
    throw new Error("RECURRING_PROVIDER_INVALID");
  return data;
}

export function picpayCheckoutRecurrenceSandbox({
  clientId,clientSecret,fetchImpl=fetch,sandboxWritesApproved=false
}) {
  if (typeof clientId!=="string" || clientId.length<8 ||
      typeof clientSecret!=="string" || clientSecret.length<8 ||
      typeof fetchImpl!=="function")
    throw new Error("RECURRING_CREDENTIALS_NOT_CONFIGURED");
  let current=null;
  let inFlight=null;

  async function token() {
    if (current && current.until>Date.now()+15000) return current.value;
    if (inFlight) return inFlight;
    inFlight=(async()=>{
      const response=await fetchImpl(ORIGIN+"/oauth2/token",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Accept:"application/json","Content-Type":"application/json"},
        body:JSON.stringify({grant_type:"client_credentials",client_id:clientId,client_secret:clientSecret})
      });
      const data=await parseResponse(response);
      if (typeof data.access_token!=="string" || data.access_token.length<20 ||
          !Number.isSafeInteger(data.expires_in) || data.expires_in<30 || data.expires_in>86400)
        throw new Error("RECURRING_OAUTH_INVALID");
      current={value:data.access_token,until:Date.now()+data.expires_in*1000};
      return current.value;
    })();
    try {return await inFlight;} finally {inFlight=null;}
  }

  async function request(path,{method="GET",body=null,empty=false}={}) {
    const access=await token();
    const response=await fetchImpl(ORIGIN+PREFIX+path,{
      method,redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{Accept:"application/json",Authorization:"Bearer "+access,
        ...(body===null?{}:{"Content-Type":"application/json"})},
      ...(body===null?{}:{body:JSON.stringify(body)})
    });
    return parseResponse(response,{empty});
  }

  function allowWrite() {
    if (sandboxWritesApproved!==true) throw new Error("RECURRING_SANDBOX_WRITES_DISABLED");
  }
  function validPlan(code) {
    if (typeof code!=="string" || !planCode.test(code))
      throw new Error("RECURRING_PLAN_INVALID");
    return planAmount(code);
  }

  return Object.freeze({
    // Read-only auth probe; the access token is NEVER returned to callers.
    async authenticate() {
      await token();
      return Object.freeze({environment:"picpay-checkout-sandbox",authenticated:true,
        chargesCreated:false,licensesIssued:false});
    },
    async listPlans() {
      const response=await request("/plans");
      if (!Array.isArray(response.plans) || response.plans.length>1000)
        throw new Error("RECURRING_PLANS_INVALID");
      return response.plans.map(plan=>Object.freeze({
        id:plan.id,billingCycle:plan.billingCycle,amountMinor:plan.amount,
        enabled:plan.enabled===true,tag:plan.tag
      }));
    },
    async getSubscription(subscriptionId) {
      requireUuid(subscriptionId);
      const data=await request("/subscriptions/"+subscriptionId);
      // Official provider GET can contain cardholder, masked PAN, document,
      // email and other PII. Return only operational status and charge data.
      if (typeof data.isActive!=="boolean" || !Array.isArray(data.charges) ||
          data.charges.length>1000 || !data.plan || typeof data.plan!=="object")
        throw new Error("RECURRING_SUBSCRIPTION_INVALID");
      const charges=data.charges.map(charge=>{
        if (typeof charge.status!=="string" ||
            !Number.isSafeInteger(charge.amount) || charge.amount<0)
          throw new Error("RECURRING_SUBSCRIPTION_INVALID");
        return Object.freeze({status:charge.status,amountMinor:charge.amount});
      });
      return Object.freeze({
        subscriptionId,planId:data.plan.id,activeAtProvider:data.isActive,
        startDate:data.startDate??null,endDate:data.endDate??null,
        charges:Object.freeze(charges),
        entitlementVerified:false
      });
    },
    // Provider-authenticated read-only receipt. Returns no customer PII,
    // PAN, CPF or secret; charge statuses remain informational, not paid proof.
    // Independently authenticated charge read. A webhook's status, including
    // PAID, is never trusted as final payment evidence.
    // PicPay Checkout docs: GET /sandbox/v1/charge/:merchantChargeId
    async getChargeReceipt({merchantChargeId,expectedProviderChargeId}) {
      requireUuid(merchantChargeId);
      requireUuid(expectedProviderChargeId);
      const access=await token();
      const response=await fetchImpl(
        ORIGIN+"/sandbox/v1/charge/"+merchantChargeId,{
          method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
          headers:{Accept:"application/json",Authorization:"Bearer "+access}
        }
      );
      const data=await parseResponse(response);
      if(data.id!==expectedProviderChargeId ||
         data.merchantChargeId!==merchantChargeId ||
         typeof data.chargeStatus!=="string" ||
         !/^[A-Z_]{2,35}$/.test(data.chargeStatus) ||
         !Number.isSafeInteger(data.amount) || data.amount<0 ||
         !Number.isSafeInteger(data.originalAmount) || data.originalAmount<0 ||
         !Number.isSafeInteger(data.refundedAmount) || data.refundedAmount<0 ||
         !Array.isArray(data.transactions) ||
         data.transactions.length<1 || data.transactions.length>30)
        throw new Error("RECURRING_CHARGE_RECEIPT_INVALID");
      const transactions=data.transactions.map(t=>{
        if(!t || !["CREDIT","WALLET","PIX"].includes(t.paymentType) ||
           typeof t.transactionStatus!=="string" ||
           !/^[A-Z_]{2,35}$/.test(t.transactionStatus) ||
           !Number.isSafeInteger(t.amount) || t.amount<0 ||
           !Number.isSafeInteger(t.originalAmount) || t.originalAmount<0 ||
           !Number.isSafeInteger(t.refundedAmount) || t.refundedAmount<0)
          throw new Error("RECURRING_CHARGE_TRANSACTION_INVALID");
        return Object.freeze({paymentType:t.paymentType,
          status:t.transactionStatus,amountMinor:t.amount,
          originalAmountMinor:t.originalAmount,
          refundedAmountMinor:t.refundedAmount});
      });
      const fullPayment = data.chargeStatus==="PAID" &&
        data.refundedAmount===0 &&
        data.amount===data.originalAmount && data.amount>0 &&
        transactions.some(t=>t.paymentType==="CREDIT" &&
          t.status==="PAID" && t.refundedAmountMinor===0 &&
          t.amountMinor===data.amount && t.originalAmountMinor===data.amount) &&
        transactions.every(t=>t.status!=="CHARGEBACK" &&
          t.status!=="REFUNDED" && t.status!=="PARTIALLY_REFUNDED" &&
          t.status!=="CANCELED");
      // This confirms the charge read at an instant, not tenant entitlement.
      return Object.freeze({merchantChargeId,
        providerChargeId:expectedProviderChargeId,
        providerStatus:data.chargeStatus,
        amountMinor:data.amount,
        originalAmountMinor:data.originalAmount,
        refundedAmountMinor:data.refundedAmount,
        paymentObservedAtProvider:fullPayment,
        entitlementVerified:false,
        licenseActivated:false});
    },
    async getSubscriptionForReconciliation(subscriptionId) {
      requireUuid(subscriptionId);
      const data=await request("/subscriptions/"+subscriptionId);
      if(typeof data.isActive!=="boolean" || !data.plan ||
         typeof data.plan!=="object" ||
         !uuid.test(data.plan.id??"") ||
         data.plan.billingCycle!=="MONTHLY" ||
         !Number.isSafeInteger(data.plan.amount) ||
         data.plan.amount<1 || data.plan.amount>100000000 ||
         !Array.isArray(data.charges) || data.charges.length>1000)
        throw new Error("RECURRING_PROVIDER_SNAPSHOT_INVALID");
      const charges=data.charges.map(charge=>{
        if(!uuid.test(charge?.id??"")||
           typeof charge.status!=="string" ||
           !/^[\p{L}A-Z_ -]{2,64}$/u.test(charge.status) ||
           !Number.isSafeInteger(charge.amount) ||
           charge.amount<0 || charge.amount>100000000 ||
           (charge.chargedAt!==undefined&&charge.chargedAt!==null &&
            (typeof charge.chargedAt!=="string"||
             !Number.isFinite(Date.parse(charge.chargedAt)))))
          throw new Error("RECURRING_PROVIDER_CHARGE_INVALID");
        return Object.freeze({
          providerChargeId:charge.id,
          providerStatus:charge.status,
          amountMinor:charge.amount,
          chargedAt:charge.chargedAt??null
        });
      });
      return Object.freeze({
        providerSubscriptionId:subscriptionId,
        providerPlanId:data.plan.id,
        planAmountMinor:data.plan.amount,
        billingCycle:data.plan.billingCycle,
        activeAtProvider:data.isActive,
        charges:Object.freeze(charges),
        entitlementVerified:false
      });
    },
    async createPlan({code,totalBillingCycles,tag}) {
      allowWrite();
      const amount=validPlan(code);
      // Open-ended subscriptions require a separately verified provider contract.
      if (!Number.isSafeInteger(totalBillingCycles) ||
          totalBillingCycles<1 || totalBillingCycles>120 ||
          typeof tag!=="string" || !/^gaia-[a-z0-9-]{8,70}$/.test(tag))
        throw new Error("RECURRING_PLAN_SETTINGS_INVALID");
      const data=await request("/plans",{method:"POST",body:{
        billingCycle:"MONTHLY",amount,totalBillingCycles,
        initialGraceCycles:0,tag
      }});
      if (typeof data.id!=="string" || !data.id ||
          data.amount!==amount || data.billingCycle!=="MONTHLY")
        throw new Error("RECURRING_PLAN_RESPONSE_INVALID");
      return Object.freeze({planId:data.id,code,amountMinor:amount,
        billingCycle:"MONTHLY",chargeCreated:false});
    },
    async createSubscription({customer,temporaryCardToken,planId,merchantSubscriptionId}) {
      allowWrite();
      requireUuid(planId);
      requireUuid(merchantSubscriptionId);
      if (!customer || typeof customer!=="object" ||
          typeof customer.name!=="string" || !/^[\p{L} &\d]{2,255}$/u.test(customer.name) ||
          typeof customer.email!=="string" ||
          !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(customer.email) ||
          customer.documentType!=="CPF" || !/^\d{11}$/.test(customer.document??"") ||
          typeof temporaryCardToken!=="string" ||
          !/^[A-Za-z0-9._-]{16,512}$/.test(temporaryCardToken))
        throw new Error("RECURRING_BUYER_OR_TOKEN_INVALID");
      // No PAN/CVV/credit card number enters the GAIA backend contract.
      // The one-time SDK token must be created by the PicPay hosted frontend.
      const data=await request("/subscriptions",{method:"POST",body:{
        customer:{name:customer.name,email:customer.email,
          documentType:"CPF",document:customer.document},
        credit:{temporaryCardToken},
        planId,merchantSubscriptionId
      }});
      if (!uuid.test(data.id??"") || data.planId!==planId ||
          data.merchantSubscriptionId!==merchantSubscriptionId)
        throw new Error("RECURRING_SUBSCRIPTION_RESPONSE_UNCERTAIN");
      // The initial charge must be independently reconciled; NO license.
      return Object.freeze({subscriptionId:data.id,merchantSubscriptionId,
        nextBillingDate:data.nextBillingDate??null,
        entitlementVerified:false,licensesIssued:false});
    },
    async cancelSubscription(subscriptionId) {
      allowWrite();
      requireUuid(subscriptionId);
      // Only call after validating the subscription's tenant and an explicit
      // cancellation request. Retry must be orchestrated by durable state.
      await request("/subscriptions/"+subscriptionId+"/cancel",{
        method:"POST",empty:true
      });
      return Object.freeze({cancelRequestAccepted:true,
        subscriptionId,entitlementVerified:false});
    }
  });
}
