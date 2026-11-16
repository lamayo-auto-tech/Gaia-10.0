/**
 * PicPay Wallet order-creation adapter.
 * Backend only. Production endpoint: enabling this calls the payment provider.
 * No automatic retries when the response is lost or ambiguous.
 */
export function createWalletPaymentAdapter({getAccessToken, fetchImpl=fetch}) {
  if (typeof getAccessToken !== "function" || typeof fetchImpl !== "function")
    throw new Error("WALLET_ADAPTER_NOT_CONFIGURED");
  return Object.freeze({
    async create({referenceId,amountMinor,callbackUrl,returnUrl,expiresAt,buyer}) {
      if(!/^[A-Za-z0-9_-]{1,64}$/.test(referenceId) ||
         !Number.isSafeInteger(amountMinor) || amountMinor<1 || amountMinor>100000000)
        throw new Error("WALLET_PAYMENT_INVALID");
      const httpsUrl=x=>{
        try {const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&!u.hash&&u.port===""; }
        catch{return false;}
      };
      if(!httpsUrl(callbackUrl)||!httpsUrl(returnUrl) ||
         typeof expiresAt!=="string" || !Number.isFinite(Date.parse(expiresAt)) ||
         Date.parse(expiresAt)<=Date.now() || Date.parse(expiresAt)>Date.now()+86400000)
        throw new Error("WALLET_URL_OR_EXPIRATION_INVALID");
      if(!buyer || typeof buyer!=="object" ||
         typeof buyer.firstName!=="string" || !/^[\p{L} .'-]{2,80}$/u.test(buyer.firstName) ||
         typeof buyer.lastName!=="string" || !/^[\p{L} .'-]{2,80}$/u.test(buyer.lastName) ||
         typeof buyer.document!=="string" || !/^\d{11}$/.test(buyer.document.replace(/\D/g,"")))
        throw new Error("WALLET_BUYER_INVALID");
      const access=await getAccessToken();
      if(typeof access!=="string"||access.length<20)throw new Error("WALLET_ACCESS_TOKEN_INVALID");
      // PicPay Wallet amount is in BRL, unlike the GAIA ledger (BRL cents).
      const value=amountMinor/100;
      const response=await fetchImpl("https://api.picpay.com/ecommerce/v2/payments",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Authorization:"Bearer "+access,Accept:"application/json","Content-Type":"application/json"},
        body:JSON.stringify({
          referenceId,callbackUrl,returnUrl,expiresAt,value,
          buyer:{firstName:buyer.firstName,lastName:buyer.lastName,document:buyer.document.replace(/\D/g,"")}
        })
      });
      if(!response.ok)throw new Error("WALLET_PAYMENT_UNCERTAIN");
      const body=await response.text();
      if(body.length>65536)throw new Error("WALLET_PAYMENT_UNCERTAIN");
      let data;try{data=JSON.parse(body);}catch{throw new Error("WALLET_PAYMENT_UNCERTAIN");}
      // Never forward an arbitrary payment link supplied by a provider
      // response. Only the hosted PicPay checkout is permitted.
      let payment;
      try { payment=new URL(data?.paymentUrl); }
      catch { throw new Error("WALLET_PAYMENT_UNCERTAIN"); }
      if(!data || data.referenceId!==referenceId ||
         !httpsUrl(data.paymentUrl) ||
         payment.hostname!=="app.picpay.com" ||
         !payment.pathname.startsWith("/checkout/") ||
         payment.search || payment.hash)
        throw new Error("WALLET_PAYMENT_UNCERTAIN");
      return Object.freeze({referenceId,paymentUrl:data.paymentUrl});
    }
  });
}
