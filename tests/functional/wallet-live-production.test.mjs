import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const edge=readFileSync(new URL("../../supabase/functions/gaia-wallet-live-gateway/index.ts",import.meta.url),"utf8");
const cb=readFileSync(new URL("../../supabase/functions/gaia-wallet-live-callback/index.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../../client/src/features/CommerceAccount.tsx",import.meta.url),"utf8");
const migration=readFileSync(new URL("../../services/licensing/migrations/20261117_wallet_paid_entitlements.sql",import.meta.url),"utf8");
const guestUI=readFileSync(new URL("../../client/src/features/GuestWalletCheckout.tsx",import.meta.url),"utf8");
const guestSession=readFileSync(new URL("../../client/src/features/guestWalletSession.ts",import.meta.url),"utf8");
const planUI=readFileSync(new URL("../../client/src/features/PlanBenefits.tsx",import.meta.url),"utf8");
const main=readFileSync(new URL("../../desktop/main.mjs",import.meta.url),"utf8");
const preload=readFileSync(new URL("../../desktop/preload.cjs",import.meta.url),"utf8");
test("Wallet production checks real PicPay OAuth and reads status and order independently",()=>{
 assert.match(edge,/https:\/\/api\.picpay\.com/);
 assert.match(edge,/\/ecommerce\/v2\/payments/);
 assert.ok(edge.includes('+"/status"'));
 assert.match(edge,/Promise\.all/);
 assert.match(edge,/status\.referenceId!==undefined&&status\.referenceId!==ref/);
 assert.match(edge,/details\.referenceId!==ref/);
 assert.match(edge,/minor\(status\.summary\.paid\)/);
 assert.match(edge,/minor\(details\.summary\.paid\)/);
 assert.match(edge,/status\.status==="paid"&&a===expected&&ar===0/);
 assert.match(edge,/details\.refunds\.length===0/);
});
test("Wallet production gateway cannot charge without buyer opt-in and server-approved terms",()=>{
 for(const word of ["GAIA_PICPAY_WALLET_CLIENT_ID","GAIA_PICPAY_WALLET_CLIENT_SECRET",
   "GAIA_PICPAY_WALLET_SELLER_TOKEN","charges_enabled","prices_approved",
   "wallet_oauth_state","acceptedPolicies","idempotencyKey","termsVersion",
   "privacyVersion","CONFIRMED_USER_REQUIRED","BILLING_MEMBERSHIP_REQUIRED",
   "PAYMENT_CREATION_UNCERTAIN_DO_NOT_REPEAT","provider_intent_created_at"])
   assert.ok(edge.includes(word),word);
 assert.match(edge,/INSERT INTO gaia_licensing\.wallet_orders/);
 assert.ok(edge.indexOf("INSERT INTO gaia_licensing.wallet_orders")<
   edge.indexOf("const res=await fetch(PAYMENTS,"),"charge must follow durable intent");
 assert.match(edge,/SELECT pg_advisory_xact_lock/);
 assert.match(edge,/created_at>now\(\)-interval '24 hours'/);
 assert.doesNotMatch(edge,/service_role.*import\.meta\.env/);
});
test("Wallet verified receipt issues only one prepaid entitlement per provider reference",()=>{
 for(const text of [
 "wallet_entitlements","source_reference_id=EXCLUDED.source_reference_id",
 "GREATEST(now(),gaia_licensing.wallet_entitlements.active_until)",
 "wallet_provider_status_observations","wallet_orders",
 "receipt.status","receipt.refundedMinor>0",
 "state='suspended'","paidEntitlementActive:updated.status","deviceLicenseIssued:false"
 ]) assert.ok(edge.includes(text),text);
 assert.match(migration,/wallet_entitlements/);
 assert.match(migration,/source_reference_id text NOT NULL UNIQUE/);
 assert.match(migration,/active_until timestamptz/);
 assert.match(migration,/ENABLE ROW LEVEL SECURITY/g);
 assert.match(migration,/FROM PUBLIC,anon,authenticated/);
 assert.doesNotMatch(migration,/CREATE POLICY.*USING\s*\(true\)/);
});
test("Wallet callback checks Seller Token first, and only then requests an authenticated receipt",()=>{
 assert.match(cb,/x-seller-token/);
 assert.match(cb,/secretEqual\(/);
 assert.match(cb,/PROVIDER_STATUS_RECONCILED/);
 assert.match(cb,/gaia-wallet-live-gateway\/internal\/reconcile/);
 assert.match(cb,/SUPABASE_SERVICE_ROLE_KEY/);
 assert.ok(cb.indexOf('secretEqual(req.headers.get("x-seller-token")')<
   cb.indexOf("req.text()"));
 assert.doesNotMatch(cb,/UPDATE gaia_licensing\.wallet_entitlements/);
});
test("Wallet Windows checkout retains stable request ID and does not request payment on login",()=>{
 for(const key of [
 "oneTimeAttemptKey.current",
 "idempotencyKey:oneTimeAttemptKey.current",
 "acceptedPolicies:true",
 "/v1/wallet/checkout","/v1/wallet/reconcile",
 "walletReferenceId","Pagamento confirmado no PicPay",
 ]) assert.ok(ui.includes(key),key);
 assert.ok(ui.indexOf('"/v1/wallet/checkout"')>
   ui.indexOf("async function startCheckout"),"Wallet charge path only in submit");
 assert.match(ui,/disabled=\{!acceptedPolicies/);
});


test("GAIA Windows automatically checks pending PicPay payments without recharging",()=>{
  const start=ui.indexOf('const pendingSyncWindow=useRef(');
  const finish=ui.indexOf('function signOut()',start);
  assert.ok(start>=0&&finish>start,"automatic payment-sync effect exists");
  const effect=ui.slice(start,finish);
  assert.match(effect,/useEffect\(/);
  assert.match(effect,/window\.setInterval\(/);
  assert.match(effect,/30_000/);
  assert.match(effect,/15\*60_000/);
  assert.match(effect,/document\.visibilityState==="hidden"/);
  assert.match(effect,/latestRefresh\.current\(true\)/);
  assert.match(effect,/pendingSyncWindow\.current\.order!==order/);
  assert.doesNotMatch(effect,/\/v1\/wallet\/checkout|\/v1\/paymentlink\/checkout|startCheckout/);
});

test("ambiguous wallet creation recovers existing reference through read-only subscription lookup",()=>{
  const checkoutStart=ui.indexOf("async function startCheckout(");
  const checkoutEnd=ui.indexOf("async function refreshSubscription(",checkoutStart);
  const checkout=ui.slice(checkoutStart,checkoutEnd);
  assert.ok(checkoutStart>=0&&checkoutEnd>checkoutStart);
  assert.match(checkout,/error\.message\.startsWith\("O PicPay ainda não confirmou a criação do pedido\."/);
  assert.match(checkout,/method:"GET",cache:"no-store",redirect:"error"/);
  assert.match(checkout,/licensingEndpoint\("\/v1\/wallet\/my-subscription"\)/);
  assert.match(checkout,/\["created","creating","pending","uncertain","needs_review"\]/);
  assert.match(checkout,/setWalletReferenceId\(open\.referenceId\)/);
  const recovery=checkout.slice(checkout.indexOf("// If the provider response was ambiguous"));
  assert.doesNotMatch(recovery,/\/v1\/wallet\/checkout|\/v1\/paymentlink\/checkout/);
});
test("manual subscription refresh restores missing wallet reconciliation reference",()=>{
  const refresh=ui.slice(ui.indexOf("async function refreshSubscription("),ui.indexOf("const latestRefresh=useRef("));
  assert.match(refresh,/if\(!next\.oneTimePayments && !walletReferenceId\)/);
  assert.match(refresh,/setWalletReferenceId\(existing\.referenceId\)/);
  assert.doesNotMatch(refresh,/\/v1\/wallet\/checkout|\/v1\/paymentlink\/checkout/);
});

test("PicPay live gateway logs only safe HTTP status and internal stage for creation or reconciliation errors",()=>{
  assert.match(edge,/GAIA_WALLET_OAUTH_HTTP_STATUS/);
  assert.match(edge,/GAIA_WALLET_CREATE_PROVIDER_HTTP/);
  assert.match(edge,/GAIA_WALLET_RECONCILE_PROVIDER_HTTP/);
  assert.match(edge,/GAIA_WALLET_CREATE_UNCERTAIN_STAGE/);
  assert.match(edge,/uri\.endsWith\("\/status"\)\?"status":"details"/);
  assert.match(edge,/console\.warn\("GAIA_WALLET_CREATE_PROVIDER_HTTP",res\.status\)/);
  assert.match(edge,/console\.warn\("GAIA_WALLET_CREATE_UNCERTAIN_STAGE",stage\)/);
  assert.doesNotMatch(edge,/console\.(log|warn|error)\([^\n]*(?:raw|bearer|buyer|buyerCpf|document|access_token|client_secret|payment_url|referenceId|orderId)/i);
  assert.match(edge,/return \{http:503,code:"PAYMENT_CREATION_UNCERTAIN_DO_NOT_REPEAT"\}/);
});

test("Merchant API 401/403 never clears an uncertain order or activates Premium",()=>{
  assert.match(edge,/if\(res\.status===401\|\|res\.status===403\)/);
  assert.match(edge,/throw Error\("PIC_PAY_PROVIDER_AUTHORIZATION_DENIED"\)/);
  assert.match(edge,/failure==="PIC_PAY_PROVIDER_AUTHORIZATION_DENIED"/);
  assert.match(edge,/\?"PROVIDER_AUTHORIZATION_DENIED":"PROVIDER_STATUS_UNAVAILABLE"/);
  const reconcile=edge.slice(edge.indexOf("async function reconcile("),edge.indexOf("async function subscription("));
  const denial=reconcile.slice(reconcile.indexOf('catch(error) {'),reconcile.indexOf('try{',reconcile.indexOf('catch(error) {')+13));
  assert.doesNotMatch(denial,/INSERT INTO|UPDATE gaia_licensing|checkout\(/);
  assert.match(ui,/failure\?\.code==="PROVIDER_AUTHORIZATION_DENIED"/);
  assert.match(ui,/HTTP 403/);
  assert.match(ui,/não inicie outra cobrança/);
});

test("PicPay connection check uses only authenticated read-only provider requests",()=>{
  const start=edge.indexOf("async function walletConnectionTest(id:string)");
  const stop=edge.indexOf("async function pendingCheckout(id:string)",start);
  assert.ok(start>=0&&stop>start);
  const diagnostic=edge.slice(start,stop);
  assert.match(diagnostic,/await membership\(id\)/);
  assert.match(diagnostic,/diagnosticAttemptAt\.get\(tenant\)/);
  assert.match(diagnostic,/cached=undefined/);
  assert.match(diagnostic,/await oauth\(\)/);
  assert.match(diagnostic,/tenant_id=\$\{tenant\} AND buyer_id=\$\{id\}/);
  assert.match(diagnostic,/method:"GET",redirect:"error"/);
  assert.match(diagnostic,/\/status/);
  assert.match(diagnostic,/WALLET_API_ACCESS_DENIED/);
  assert.match(diagnostic,/WALLET_OAUTH_NOT_CONFIRMED/);
  assert.match(diagnostic,/WALLET_OLD_REFERENCE_NOT_VISIBLE/);
  assert.match(edge,/if\(req\.method==="GET"&&path\.endsWith\("\/v1\/wallet\/connection-test"\)\)/);
  assert.ok(edge.indexOf('const id=await userId(req)')<edge.indexOf('path.endsWith("/v1/wallet/connection-test")'));
  assert.doesNotMatch(diagnostic,/method:"POST"|INSERT INTO|UPDATE gaia_licensing|DELETE FROM|paymentUrl|licenseActivated|returnUrl|callbackUrl/);
  assert.doesNotMatch(diagnostic,/console\.log|console\.warn|console\.error/);
});
test("Windows PicPay diagnostics button makes no payment request",()=>{
  const start=ui.indexOf("async function testWalletConnection()");
  const stop=ui.indexOf("async function refreshSubscription(",start);
  assert.ok(start>=0&&stop>start);
  const code=ui.slice(start,stop);
  assert.match(code,/licensingEndpoint\("\/v1\/wallet\/connection-test"\)/);
  assert.match(code,/method:"GET",cache:"no-store"/);
  assert.match(code,/WALLET_API_ACCESS_DENIED/);
  assert.match(code,/WALLET_OAUTH_CONFIRMED_NO_ORDER/);
  assert.match(ui,/Testar conexão PicPay \(sem cobrança\)/);
  assert.doesNotMatch(code,/\/v1\/wallet\/checkout|method:"POST"|startCheckout\(|setWalletReferenceId|setSubscription\(/);
});

test("Wallet existing pending payment is resumed without charging again",()=>{
  const begin=edge.indexOf("async function pendingCheckout(id:string)");
  const end=edge.indexOf("async function subscription(id:string)",begin);
  assert.ok(begin>=0&&end>begin);
  const endpoint=edge.slice(begin,end);
  assert.match(endpoint,/await membership\(id\)/);
  assert.match(endpoint,/tenant_id=\$\{member\.tenant_id\} AND buyer_id=\$\{id\}/);
  assert.match(endpoint,/status='pending' AND payment_url IS NOT NULL/);
  assert.match(endpoint,/url\.hostname!=="app\.picpay\.com"/);
  assert.match(endpoint,/url\.pathname\.startsWith\("\/checkout\/"\)/);
  assert.match(endpoint,/return \{http:200,code:"EXISTING_PAYMENT_URL",paymentUrl:url\.toString\(\)\}/);
  assert.match(edge,/req\.method==="GET"&&path\.endsWith\("\/v1\/wallet\/pending-checkout"\)/);
  assert.doesNotMatch(endpoint,/method:"POST"|INSERT INTO|UPDATE gaia_licensing|DELETE FROM|createPayment|payment_intent/);
});
test("GAIA Windows accepts PicPay checkout URL with required query parameters",()=>{
  const helper=ui.slice(ui.indexOf("function trustedPicPayCheckout("),ui.indexOf("export default function CommerceAccount()"));
  assert.ok(helper.length>0);
  assert.match(helper,/url\.hostname!=="app\.picpay\.com"/);
  assert.match(helper,/url\.pathname\.startsWith\("\/checkout\/"\)/);
  assert.doesNotMatch(helper,/url\.search\s*(\|\||&&|\?|!|===|!==)/);
  assert.match(helper,/return url\.toString\(\)/);
  assert.match(ui,/window\.open\(url,"_blank","noopener,noreferrer"\)/);
  assert.match(ui,/const walletNeedsReview=Boolean\(openWalletOrder \|\| checkoutUrl\)/);
  assert.match(ui,/licensingEndpoint\("\/v1\/wallet\/pending-checkout"\)/);
  assert.match(ui,/Continuar pagamento seguro no PicPay \(pedido existente\)/);
  assert.match(ui,/Recuperar link do pagamento existente/);
  const start=ui.indexOf("async function recoverPendingWalletCheckout(");
  const end=ui.indexOf("async function submit(",start);
  const resume=ui.slice(start,end);
  assert.match(resume,/method:"GET",cache:"no-store"/);
  assert.doesNotMatch(resume,/method:"POST"|startCheckout\(|\/v1\/wallet\/checkout/);
});

test("Guest checkout cannot issue charges without server feature gate and authenticated guest identity",()=>{
 assert.match(edge,/GAIA_WALLET_GUEST_CHECKOUT_ENABLED/);
 assert.match(edge,/if\(!recoveryOnly &&\s*Deno\.env\.get\("GAIA_WALLET_GUEST_CHECKOUT_ENABLED"\)!=="true"\)/);
 assert.match(edge,/const id=await userId\(req,true\)/);
 assert.match(edge,/const guest=allowAnonymous&&u\.is_anonymous===true/);
 assert.match(edge,/const result=await checkout\(id,data\)/);
 assert.match(edge,/const result=await enroll\(id\)/);
 assert.match(edge,/const result=await subscription\(id\)/);
 assert.match(edge,/const result=await pendingCheckout\(id\)/);
 assert.match(edge,/const result=await reconcile\(String\(data\?\.referenceId\?\?""\),id\)/);
 assert.match(edge,/return response\(401,\{code:"GUEST_SESSION_REQUIRED"\}/);
 // Keep the existing ledger locks and receipt-only entitlement updates.
 assert.match(edge,/SELECT pg_advisory_xact_lock/);
 assert.match(edge,/AND status IN \('created','creating','pending','uncertain','needs_review'\)/);
 assert.match(edge,/binding_verified_at/);
});
test("GAIA purchase UI does not demand commercial email/password and saves anonymous refresh session through DPAPI",()=>{
 assert.match(planUI,/GuestWalletCheckout/);
 assert.doesNotMatch(planUI,/<CommerceAccount\s*\/>/);
 assert.match(guestUI,/Escolha seu plano e pague pelo PicPay/);
 assert.doesNotMatch(guestUI,/type="email"|type="password"|Criar conta comercial|Entrar na assinatura/);
 assert.match(guestSession,/auth\/v1\/signup/);
 assert.match(guestSession,/data\.user\?\.is_anonymous!==true/);
 assert.match(guestSession,/await store\.write\(values\.refresh\)/);
 assert.match(main,/gaia:guest-wallet:write/);
 assert.match(preload,/gaiaGuestWallet/);
 assert.doesNotMatch(guestSession,/localStorage|sessionStorage/);
});
test("GAIA guest checkout checks existing orders and cannot clear payment records",()=>{
 const before=guestUI.slice(guestUI.indexOf("async function start("),guestUI.indexOf("return (",guestUI.indexOf("async function start(")));
 assert.match(before,/await guestWalletEnroll\(\)/);
 assert.match(before,/await guestWalletSnapshot\(\)/);
 assert.match(before,/if\(previous\)\{/);
 assert.match(before,/guestWalletRequest\("\/v1\/wallet\/guest-checkout","POST"/);
 assert.match(guestUI,/!ready\|\|!validTerms/);
 assert.match(guestSession,/if\(!create\)return null/);
 assert.match(guestSession,/GAIA_GUEST_SESSION_RECOVERY_REQUIRED/);
 assert.doesNotMatch(before,/DELETE FROM|UPDATE gaia_licensing|guestWalletResetLocalOnly\(/);
});

test("Guest Windows can recover a pending payment even when provider reconciliation fails",()=>{
 const start=guestUI.indexOf("async function refresh()");
 const submit=guestUI.indexOf("async function start(",start);
 assert.ok(start>0&&submit>start);
 const recovery=guestUI.slice(start,submit);
 assert.match(recovery,/guest-reconcile/);
 assert.match(recovery,/catch(?:\([^)]*\))?\s*\{/);
 assert.match(recovery,/await recoverLink\(\)/);

 assert.doesNotMatch(recovery,/guest-checkout|createPayment|PAYMENTS.*POST/);
 const view=guestUI.slice(submit);
 assert.match(view,/openOrder\?\.status==="pending"/);
 assert.match(view,/Recuperar link do pagamento existente/);
 assert.match(view,/onClick=\{\(\)=>void recoverPending\(\)\}/);
 assert.match(view,/openCheckout\(url\)/);
});
test("Guest licenses require independent private server verification, never browser assertions",()=>{
 const guard=readFileSync(new URL("../../server/src/http/desktop-freemium.ts",import.meta.url),"utf8");
 assert.match(guard,/\/v1\/wallet\/my-subscription/);
 assert.match(guard,/\/v1\/wallet\/guest-subscription/);
 assert.match(guard,/if\(response\.status===401\)/);
 assert.match(guard,/response=await fetchImpl\(guestStatusUrl,init\)/);
 assert.match(guard,/value\?\.status!=="active"/);
 assert.match(guard,/expires<=Date\.now\(\)/);
});

test("PicPay 403 and missing 404 references remain locked for human review",()=>{
 const start=edge.indexOf("async function picpayGet(uri:string)");
 const end=edge.indexOf("function minor(",start);
 const reads=edge.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.match(reads,/res\.status===401\|\|res\.status===403/);
 assert.match(reads,/res\.status===404/);
 assert.match(reads,/PIC_PAY_REFERENCE_NOT_FOUND/);
 const reconcile=edge.slice(edge.indexOf("async function reconcile("));
 assert.match(reconcile,/PROVIDER_REFERENCE_NOT_FOUND_REVIEW_REQUIRED/);
 assert.match(reconcile,/PROVIDER_AUTHORIZATION_DENIED/);
 const payment=guestUI.slice(guestUI.indexOf("async function refresh()"));
 assert.match(payment,/PROVIDER_REFERENCE_NOT_FOUND_REVIEW_REQUIRED/);
 assert.match(payment,/PROVIDER_AUTHORIZATION_DENIED/);
 assert.doesNotMatch(reads,/POST|INSERT INTO|UPDATE gaia_licensing/);
});

test("Disabling new guest purchases never blocks owner-verified paid receipt recovery",()=>{
 const gate=edge.slice(edge.indexOf('if(path.includes("/v1/wallet/guest-"))'));
 assert.match(gate,/const recoveryOnly=/);
 assert.match(gate,/guest-subscription/);
 assert.match(gate,/guest-pending-checkout/);
 assert.match(gate,/guest-reconcile/);
 assert.match(gate,/if\(!recoveryOnly &&/);
 assert.match(gate,/const id=await userId\(req,true\)/);
 assert.match(gate,/GUEST_SESSION_REQUIRED/);
 assert.match(guestUI,/const status=await guestWalletInit\(\)/);
 assert.doesNotMatch(guestUI,/setReady\(available\);\s*if\(!available\)return/);
 assert.match(guestSession,/p\.guestCheckoutEnabled===true&&p\.chargesEnabled===true/);
});

test("Candidate installer includes every direct desktop purchase import",()=>{
 const build=readFileSync(new URL("../../desktop/build.mjs",import.meta.url),"utf8");
 const installer=readFileSync(new URL("../../desktop/installer.nsi",import.meta.url),"utf8");
 const candidates=["guest-wallet-session.mjs","checkout-url.mjs","preload.cjs"];
 const fileStart=build.indexOf('for (const file of [\n  "main.mjs"');
 const fileEnd=build.indexOf('const candidateBuild',fileStart);
 assert.ok(fileStart>0 && fileEnd>fileStart);
 const staged=build.slice(fileStart,fileEnd);
 // A new import in desktop/main.mjs must not silently disappear from NSIS.
 const imports=[...main.matchAll(/from "\.\/([^"]+)"/g)].map(match=>match[1]);
 assert.ok(imports.length>=5);
 for(const imported of imports)
   assert.ok(staged.includes('"'+imported+'"'),
     "Missing packaged desktop/main.mjs import "+imported);
 for(const name of candidates){
   assert.ok(staged.includes('"'+name+'"'),"Missing staged module "+name);
   assert.ok(build.includes('["resources/app/desktop/'+name+'",'),
     "Missing build size gate "+name);
   assert.ok(installer.includes(name+'" 0 electron_runtime_missing'),
     "Missing NSIS copy gate "+name);
 }
 for(const name of ["icudtl.dat","resources.pak","v8_context_snapshot.bin"]){
   assert.ok(build.includes('["'+name+'",'),"Missing Electron runtime build gate "+name);
   assert.ok(installer.includes(name+'" 0 electron_runtime_missing'),
     "Missing Electron runtime NSIS gate "+name);
 }
});

test("Guest payment recovery is independent of new charge release flags",()=>{
 const recovery=guestSession.slice(guestSession.indexOf("export const guestWalletRecoveryConfigured="));
 assert.match(recovery,/export const guestWalletConfigured=\s*guestWalletRecoveryConfigured/);
 assert.match(recovery,/if\(create&&!guestWalletConfigured\)/);
 assert.match(recovery,/if\(!guestWalletRecoveryConfigured\|\|!window\.gaiaGuestWallet\)return null/);
 assert.match(guestUI,/try\{available=await guestWalletAvailable\(\);\}catch\{\}/);
 assert.match(guestUI,/const status=await guestWalletInit\(\)/);
});
test("Both payer and gateway enforce CPF check digits before reserving charges",()=>{
 const validator=readFileSync(new URL("../../client/src/features/validCpf.ts",import.meta.url),"utf8");
 assert.match(validator,/function validCpf\(/);
 assert.match(validator,/digit===10\?0:digit/);
 assert.match(edge,/function validCpf\(/);
 assert.match(edge,/!validCpf\(buyer\.document\)/);
 const start=guestUI.slice(guestUI.indexOf("async function start("));
 assert.ok(start.indexOf("if(!validCpf(cpf))") < start.indexOf("await guestWalletEnroll()"));
});

test("Windows startup rechecks only an existing pending PicPay reference, never makes a new charge",()=>{
 const start=guestSession.indexOf("export async function guestWalletInit()");
 const end=guestSession.indexOf("export async function guestWalletEnroll()",start);
 assert.ok(start>=0&&end>start);
 const logic=guestSession.slice(start,end);
 assert.match(logic,/const previous=await guestWalletSnapshot\(\)/);
 assert.match(logic,/previous\.transactions\.find\(x=>x\.status==="pending"\)/);
 assert.match(logic,/now-lastPendingReconcileAt<5\*60_000/);
 assert.match(logic,/guestWalletRequest\("\/v1\/wallet\/guest-reconcile","POST",\{/);
 assert.match(logic,/referenceId:pending\.referenceId/);
 assert.doesNotMatch(logic,/guestWalletRequest\("\/v1\/wallet\/guest-checkout"/);
 assert.match(logic,/return previous/);
});
