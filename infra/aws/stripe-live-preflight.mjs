import {pathToFileURL} from "node:url";
/**
 * GAIA 1.7: Stripe LIVE commercial preflight. Read-only; NEVER creates charges,
 * webhooks, customers, prices, licenses, or subscriptions.
 *
 * Run with a temporary server-side secret injected by AWS Secrets Manager:
 *   STRIPE_SECRET_KEY=<redacted> GAIA_STRIPE_WEBHOOK_URL=https://... node infra/aws/stripe-live-preflight.mjs
 * All output is deliberately sanitized. A green status cannot replace E2E tests.
 */
const REQUIRED_EVENTS=Object.freeze([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
  "charge.dispute.created"
]);
const PLANS=Object.freeze({starter:3990,pro:7990,studio:15990});
function validEndpoint(raw){
  try{
    const u=new URL(raw);
    return u.protocol==="https:" && !u.username && !u.password &&
      !u.search && !u.hash && !u.port &&
      !/^(localhost|127\.|0\.|10\.|192\.168\.)/.test(u.hostname) &&
      /^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname);
  }catch{return false;}
}
async function readStripe(path,key,fetchImpl){
  const response=await fetchImpl("https://api.stripe.com"+path,{
    method:"GET",redirect:"error",cache:"no-store",
    headers:{authorization:"Bearer "+key,accept:"application/json"},
    signal:AbortSignal.timeout(12000)
  });
  if(!response.ok)throw Error("STRIPE_API_READ_FAILED");
  const payload=await response.text();
  if(payload.length>1048576)throw Error("STRIPE_RESPONSE_TOO_LARGE");
  try{return JSON.parse(payload)}catch{throw Error("STRIPE_RESPONSE_INVALID")}
}
function checkPrice(raw,plan){
  return raw?.livemode===true && raw?.active===true &&
    raw?.currency==="brl" && raw?.type==="recurring" &&
    raw?.unit_amount===PLANS[plan] && raw?.recurring?.interval==="month" &&
    raw?.recurring?.interval_count===1 && raw?.recurring?.usage_type==="licensed";
}
export async function stripeLivePreflight({
  key,webhookUrl,priceIds={},fetchImpl=fetch
}={}){
  const report={
    schema:"gaia.stripe.live-preflight.v1.7",
    mode:"live",readOnly:true,
    checks:{},warnings:[],readyForCommercialRelease:false
  };
  if(typeof key!=="string"||!/^sk_live_[A-Za-z0-9]{12,}$/.test(key)){
    report.checks.liveKey=false;
    report.warnings.push("LIVE_SECRET_MISSING_OR_NOT_LIVE");
    return report;
  }
  report.checks.liveKey=true;
  if(!validEndpoint(webhookUrl)){
    report.checks.webhookUrl=false;
    report.warnings.push("GAIA_DEDICATED_HTTPS_WEBHOOK_REQUIRED");
    return report;
  }
  report.checks.webhookUrl=true;
  let account,webhooks,methods;
  try {
    [account,webhooks,methods]=await Promise.all([
      readStripe("/v1/account",key,fetchImpl),
      readStripe("/v1/webhook_endpoints?limit=100",key,fetchImpl),
      readStripe("/v1/payment_method_configurations?limit=100",key,fetchImpl)
    ]);
  }catch{
    report.warnings.push("LIVE_API_READ_FAILED");
    return report;
  }
  report.checks.merchantLiveAccount=
    account?.id?.startsWith("acct_") && account?.charges_enabled===true &&
    account?.payouts_enabled===true &&
    account?.details_submitted===true &&
    account?.requirements?.disabled_reason==null &&
    (account?.requirements?.currently_due?.length??0)===0;
  report.checks.cardAvailable=Array.isArray(methods?.data)&&
    methods.data.some(x=>x.active===true && x.livemode===true &&
      x.card?.available===true);
  report.checks.pixAvailable=Array.isArray(methods?.data)&&
    methods.data.some(x=>x.active===true && x.livemode===true &&
      x.pix?.available===true && x.pix?.display_preference?.value==="on");
  if(!report.checks.pixAvailable)report.warnings.push("PIX_NOT_ENABLED");
  const matches=Array.isArray(webhooks?.data)
    ?webhooks.data.filter(x=>x.url===webhookUrl):[];
  report.checks.dedicatedWebhook=
    !webhooks?.has_more && matches.length===1 && matches[0].status==="enabled" &&
    matches[0].livemode===true && typeof matches[0].api_version==="string" &&
    matches[0].api_version.length>5 &&
    matches[0].enabled_events?.length>0 &&
    !matches[0].enabled_events.includes("*") &&
    REQUIRED_EVENTS.every(e=>matches[0].enabled_events.includes(e));
  if(!report.checks.dedicatedWebhook)
    report.warnings.push("DEDICATED_PINNED_SIGNED_WEBHOOK_REQUIRED");
  report.checks.planPrices={};
  for(const plan of Object.keys(PLANS)){
    const id=priceIds[plan];
    if(typeof id!=="string"||!/^price_[A-Za-z0-9]{6,200}$/.test(id)){
      report.checks.planPrices[plan]=false;
      continue;
    }
    try{
      const price=await readStripe("/v1/prices/"+id,key,fetchImpl);
      report.checks.planPrices[plan]=checkPrice(price,plan);
    }catch{report.checks.planPrices[plan]=false}
  }
  report.checks.planCatalog=Object.values(report.checks.planPrices).every(Boolean);
  report.checks.webhookSignatureAtRuntime=false; // must be proved by E2E
  report.checks.licenseEntitlementAtRuntime=false; // must be proved by E2E
  report.checks.taxRegimeReviewed=false; // Stripe Tax unsupported in Brazilian account
  report.checks.livePaymentE2E=false; // cannot infer from account settings
  report.warnings.push("STRIPE_TAX_UNSUPPORTED_MANUAL_TAX_REVIEW_REQUIRED");
  report.warnings.push("SIGNED_WEBHOOK_AND_LICENSE_E2E_REQUIRED");
  // This preflight is intentionally unable to authorize commercial release.
  return report;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=await stripeLivePreflight({
    key:process.env.STRIPE_SECRET_KEY,
    webhookUrl:process.env.GAIA_STRIPE_WEBHOOK_URL,
    priceIds:{
      starter:process.env.GAIA_STRIPE_PRICE_STARTER,
      pro:process.env.GAIA_STRIPE_PRICE_PRO,
      studio:process.env.GAIA_STRIPE_PRICE_STUDIO
    }
  });
  process.stdout.write(JSON.stringify(report,null,2)+"\n");
  if(!report.readyForCommercialRelease)process.exitCode=1;
}
