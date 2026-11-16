import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { planAmount, publicCatalog } from "./catalog.mjs";
import { equalSecretHash, issueLicense } from "./crypto.mjs";

const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const devicePattern=/^[a-f0-9]{64}$/;
function protectedEqual(received,expected) {
  if(typeof received!=="string"||typeof expected!=="string"||received.length>512||expected.length<16)return false;
  const digest=x=>createHash("sha256").update(x).digest();
  return timingSafeEqual(digest(received),digest(expected));
}
function bearer(req) {
  const value=req.headers.authorization;
  return typeof value==="string"&&value.startsWith("Bearer ")?value.slice(7):"";
}
function respond(res,status,data) {
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});
  res.end(JSON.stringify(data));
}
async function jsonBody(req) {
  let length=0;
  const parts=[];
  for await(const part of req) {
    length+=part.length;
    if(length>16000)throw new Error("BODY_TOO_LARGE");
    parts.push(part);
  }
  const value=JSON.parse(Buffer.concat(parts).toString("utf8"));
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("INVALID_INPUT");
  return value;
}
function summary(row) {
  return {id:row.id,plan:row.plan_code,status:row.status,amountMinor:row.amount_minor,currency:"BRL",expiresAt:row.paid_until??null};
}
/** This is an operator-only SANDBOX service, not a public checkout server. */
export function createLicensingServer({store,picpay,signingPrivateKey,adminSecret,webhookSecret,walletWorkflow=null,walletCheckout=null,walletLicenseIssuer=null,walletDeviceProof=null,walletTransferRequests=null,verifyTransferOwner=null,verifyBuyer=null,walletAccountStore=null,commerceAccount=null,commerceEnrollment=null,now=()=>Date.now()}) {
  if(!store||!picpay||!signingPrivateKey||typeof adminSecret!=="string"||adminSecret.length<32||typeof webhookSecret!=="string"||webhookSecret.length<16)throw new Error("LICENSING_NOT_CONFIGURED");
  const counts=new Map();
  const reconcile=async(row)=>{
    const answer=await picpay.lookup(row.id,row.amount_minor);
    if(answer.status==="paid")await store.settle(row.id,row.amount_minor);
    if(answer.status==="reversed")await store.revoke(row.id);
    return store.read(row.id);
  };
  return createServer(async(req,res)=>{
    try {
      const tick=Math.floor(now()/60000),key=(req.socket.remoteAddress??"unknown")+":"+tick;
      for(const keyIn of counts.keys())if(!keyIn.endsWith(":"+tick))counts.delete(keyIn);
      const visits=(counts.get(key)??0)+1;counts.set(key,visits);
      if(visits>40)return respond(res,429,{code:"RATE_LIMITED"});
      const path=new URL(req.url??"/","http://localhost.invalid").pathname;
      if(req.method==="GET"&&path==="/v1/health/live")return respond(res,200,{status:"live",mode:"sandbox",paymentsEnabled:false});
      if(req.method==="GET"&&path==="/v1/plans")return respond(res,200,publicCatalog());
      const admin=protectedEqual(bearer(req),adminSecret);
      if(req.method==="POST"&&path==="/v1/sandbox/orders") {
        if(!admin)return respond(res,403,{code:"SANDBOX_ADMIN_REQUIRED"});
        const input=await jsonBody(req);
        const amount=planAmount(input.plan);
        const id=randomUUID(),activationCode=randomBytes(32).toString("base64url");
        await store.create({id,plan:input.plan,amountMinor:amount,activationCode});
        try {
          const payment=await picpay.createSandboxPixCharge({
            merchantChargeId:id,amountMinor:amount,buyer:input.buyer,buyerIp:input.buyerIp
          });
          await store.updateCreated(id,payment.qrCode);
          return respond(res,201,{orderId:id,plan:input.plan,amountMinor:amount,currency:"BRL",activationCode,qrCode:payment.qrCode,testOnly:true});
        } catch {
          // Failure/timeout may have created the charge. DO NOT automatically retry POST.
          await store.markUncertain(id);
          return respond(res,409,{code:"RECONCILIATION_REQUIRED",orderId:id});
        }
      }
      const orderMatch=path.match(/^\/v1\/sandbox\/orders\/([a-f0-9-]{36})\/(status|reconcile)$/i);
      if(orderMatch) {
        const id=orderMatch[1],operation=orderMatch[2];
        if(!idPattern.test(id))return respond(res,422,{code:"INVALID_INPUT"});
        const row=await store.read(id);
        if(!row)return respond(res,404,{code:"NOT_FOUND"});
        if(!admin&&!equalSecretHash(bearer(req),row.activation_hash))return respond(res,403,{code:"ACCESS_DENIED"});
        if(req.method==="GET"&&operation==="status")return respond(res,200,summary(row));
        if(req.method==="POST"&&operation==="reconcile") {
          if(row.status==="revoked"||row.status==="expired")return respond(res,409,{code:"ORDER_INACTIVE"});
          return respond(res,200,summary(await reconcile(row)));
        }
      }
      const licenseMatch=path.match(/^\/v1\/licenses\/([a-f0-9-]{36})$/i);
      if(req.method==="POST"&&licenseMatch) {
        const id=licenseMatch[1],input=await jsonBody(req);
        if(!idPattern.test(id)||!devicePattern.test(input.deviceId??""))return respond(res,422,{code:"INVALID_INPUT"});
        const row=await store.read(id);
        if(!row||!equalSecretHash(bearer(req),row.activation_hash))return respond(res,403,{code:"ACCESS_DENIED"});
        const paid=await store.bindDevice(id,bearer(req),input.deviceId);
        if(!paid)return respond(res,402,{code:"SUBSCRIPTION_NOT_VERIFIED"});
        const until=Math.floor(new Date(paid.paid_until).getTime()/1000);
        const moment=Math.floor(now()/1000);
        const token=issueLicense({orderId:id,plan:paid.plan_code,deviceId:input.deviceId,paidUntil:until,keyPem:signingPrivateKey,now:moment});
        return respond(res,200,{token,plan:paid.plan_code,expiresAt:new Date(Math.min(until,moment+72*3600)*1000).toISOString()});
      }
      if(req.method==="POST" && path==="/v1/account/enroll") {
        if(typeof commerceEnrollment!=="function")
          return respond(res,503,{code:"COMMERCE_ENROLL_DISABLED"});
        try {
          const enrollment=await commerceEnrollment(bearer(req));
          return respond(res,enrollment.created?201:200,enrollment);
        } catch(error) {
          if(error?.message==="COMMERCE_ENROLL_AMBIGUOUS")
            return respond(res,409,{code:"MEMBERSHIP_REVIEW_REQUIRED"});
          if(error?.message==="COMMERCE_EMAIL_NOT_CONFIRMED")
            return respond(res,403,{code:"EMAIL_CONFIRMATION_REQUIRED"});
          return respond(res,403,{code:"COMMERCE_ENROLL_DENIED"});
        }
      }
      if(req.method==="POST" && path.startsWith("/v1/account/")) {
        if(!commerceAccount)return respond(res,503,{code:"COMMERCE_ACCOUNT_DISABLED"});
        const input=await jsonBody(req);
        try {
          if(path==="/v1/account/signup")
            return respond(res,202,await commerceAccount.signUp(input));
          if(path==="/v1/account/login")
            return respond(res,200,await commerceAccount.signIn(input));
          if(path==="/v1/account/recover")
            return respond(res,202,await commerceAccount.recover(input));
        } catch(error) {
          if(error?.message==="COMMERCE_AUTH_INVALID_INPUT")
            return respond(res,422,{code:"INVALID_INPUT"});
          if(error?.message==="COMMERCE_AUTH_PROVIDER_UNAVAILABLE" ||
             error?.message==="COMMERCE_AUTH_PROVIDER_INVALID")
            return respond(res,503,{code:"AUTH_PROVIDER_UNAVAILABLE"});
          return respond(res,403,{code:"AUTH_REQUEST_NOT_ACCEPTED"});
        }
        return respond(res,404,{code:"NOT_FOUND"});
      }
      if(req.method==="GET"&&path==="/v1/wallet/my-subscription") {
        if(typeof verifyBuyer!=="function" || !walletAccountStore)
          return respond(res,503,{code:"WALLET_ACCOUNT_NOT_CONFIGURED"});
        const identity=await verifyBuyer(bearer(req));
        if(!identity?.verified || !identity?.tenantMembershipVerified)
          return respond(res,403,{code:"BUYER_NOT_AUTHENTICATED"});
        const overview=await walletAccountStore.subscriptionOverview({
          tenantId:identity.tenantId,buyerId:identity.userId
        });
        return respond(res,200,{...overview,paymentsEnabled:Boolean(walletCheckout)});
      }
      if(req.method==="POST"&&path==="/v1/wallet/checkout") {
        // No checkout until a real GAIA identity verifier and payment backend
        // are wired by trusted deployment configuration.
        if(!walletCheckout||typeof verifyBuyer!=="function")
          return respond(res,503,{code:"WALLET_CHECKOUT_DISABLED"});
        const identity=await verifyBuyer(bearer(req));
        if(!identity?.verified||!identity?.tenantMembershipVerified)
          return respond(res,403,{code:"BUYER_NOT_AUTHENTICATED"});
        const input=await jsonBody(req);
        const order=await walletCheckout.prepareAndCreate({identity,plan:input.plan,buyer:input.buyer,
          termsVersion:input.termsVersion,privacyVersion:input.privacyVersion});
        return respond(res,order.status==="reconciliation_required"?409:201,order);
      }
      if(req.method==="POST"&&path==="/v1/wallet/device/challenge") {
        // Prove ownership of a previously attested device, never enroll a key
        // supplied by the client. This endpoint is opt-in for sandbox only.
        if(!walletDeviceProof || typeof verifyBuyer!=="function")
          return respond(res,503,{code:"WALLET_DEVICE_CHALLENGE_DISABLED"});
        const identity=await verifyBuyer(bearer(req));
        if(!identity?.verified || !identity?.tenantMembershipVerified)
          return respond(res,403,{code:"BUYER_NOT_AUTHENTICATED"});
        const input=await jsonBody(req);
        if(!idPattern.test(input.referenceId??"") ||
           !devicePattern.test(input.deviceId??""))
          return respond(res,422,{code:"INVALID_INPUT"});
        try {
          const challenge=await walletDeviceProof.issueChallenge({
            identity,referenceId:input.referenceId,deviceId:input.deviceId
          });
          return respond(res,201,challenge);
        } catch {
          // The response must not reveal whether a buyer, key, order or paid
          // entitlement exists when no attested enrollment is present.
          return respond(res,403,{code:"DEVICE_CHALLENGE_NOT_AVAILABLE"});
        }
      }
      if(req.method==="POST" && path.startsWith("/v1/wallet/device/transfer/")) {
        // These routes only queue/cancel a reviewed request. They never
        // transfer a subscription, revoke a key, or enroll another device.
        if(!walletTransferRequests || typeof verifyTransferOwner!=="function")
          return respond(res,503,{code:"DEVICE_TRANSFER_DISABLED"});
        const identity=await verifyTransferOwner(bearer(req));
        if(!identity?.verified || !identity?.mfaVerified ||
           !identity?.tenantMembershipVerified || identity?.role!=="owner")
          return respond(res,403,{code:"DEVICE_TRANSFER_STEP_UP_REQUIRED"});
        const input=await jsonBody(req);
        try {
          if(path==="/v1/wallet/device/transfer/request") {
            const result=await walletTransferRequests.request({
              identity,fromDeviceId:input.fromDeviceId,
              toDeviceId:input.toDeviceId,reasonCode:input.reasonCode
            });
            return respond(res,202,result);
          }
          if(path==="/v1/wallet/device/transfer/cancel") {
            const result=await walletTransferRequests.cancel({
              identity,requestId:input.requestId
            });
            return respond(res,200,result);
          }
        } catch(error) {
          if(error?.message==="DEVICE_TRANSFER_STEP_UP_REQUIRED")
            return respond(res,403,{code:"DEVICE_TRANSFER_STEP_UP_REQUIRED"});
          if(error?.message==="DEVICE_TRANSFER_INVALID_REQUEST")
            return respond(res,422,{code:"INVALID_INPUT"});
          // Deliberately conceal membership, devices, billing state and any
          // unique-constraint conflicts from potentially compromised users.
          return respond(res,409,{code:"DEVICE_TRANSFER_NOT_AVAILABLE"});
        }
        return respond(res,404,{code:"NOT_FOUND"});
      }
      if(req.method==="POST"&&path==="/v1/wallet/license") {
        if(!walletLicenseIssuer||typeof verifyBuyer!=="function")
          return respond(res,503,{code:"WALLET_LICENSE_DISABLED"});
        const identity=await verifyBuyer(bearer(req));
        if(!identity?.verified||!identity?.tenantMembershipVerified)
          return respond(res,403,{code:"BUYER_NOT_AUTHENTICATED"});
        const input=await jsonBody(req);
        const license=await walletLicenseIssuer.issue({
          identity,referenceId:input.referenceId,deviceId:input.deviceId,deviceProof:input.deviceProof
        });
        return respond(res,200,license);
      }
      if(req.method==="POST"&&path==="/v1/webhooks/picpay-wallet") {
        // Disarmed until wallet mode is explicitly enabled and reconciler deployed.
        if(!walletWorkflow)return respond(res,503,{code:"WALLET_COMMERCE_DISABLED"});
        const payload=await jsonBody(req);
        try {
          const outcome=await walletWorkflow.acceptCallback({
            receivedSellerToken:req.headers["x-seller-token"],payload
          });
          // PicPay expects HTTP 200 for acknowledged callbacks.
          return respond(res,200,{accepted:outcome.accepted});
        } catch {
          return respond(res,403,{code:"WALLET_CALLBACK_REJECTED"});
        }
      }
      if(req.method==="POST"&&path==="/v1/webhooks/picpay") {
        const eventType=req.headers.event_type??req.headers["event-type"];
        if(!protectedEqual(req.headers.authorization,webhookSecret)||eventType!=="TransactionUpdateMessage")return respond(res,403,{code:"WEBHOOK_INVALID"});
        const body=await jsonBody(req);
        const id=body?.data?.merchantChargeId;
        if(body.type!=="PAYMENT"||!idPattern.test(id??"")||!idPattern.test(body.id??""))return respond(res,422,{code:"WEBHOOK_INVALID"});
        const row=await store.read(id);
        if(!row)return respond(res,202,{accepted:true});
        await store.recordWebhook(body.id,id);
        try {await reconcile(row);await store.handledWebhook(body.id,"handled");}
        catch {await store.handledWebhook(body.id,"retry");}
        return respond(res,202,{accepted:true});
      }
      return respond(res,404,{code:"NOT_FOUND"});
    } catch(error) {
      const code=error?.message==="BODY_TOO_LARGE"?"BODY_TOO_LARGE":error?.message==="PLAN_UNAVAILABLE"?"PLAN_UNAVAILABLE":"REQUEST_FAILED";
      return respond(res,code==="REQUEST_FAILED"?503:422,{code});
    }
  });
}
