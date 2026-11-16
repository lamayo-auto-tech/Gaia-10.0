import { readFileSync } from "node:fs";
import pg from "pg";
import { createLicensingServer } from "./service.mjs";
import { postgresStore } from "./storage.mjs";

const env=process.env;
const required=[
  "GAIA_LICENSE_DB_URL","GAIA_LICENSE_DB_CA_FILE","GAIA_LICENSE_PRIVATE_KEY_FILE",
  "GAIA_LICENSE_ADMIN_SECRET","GAIA_PICPAY_WEBHOOK_TOKEN",
  "GAIA_PICPAY_SANDBOX_CLIENT_ID","GAIA_PICPAY_SANDBOX_CLIENT_SECRET"
];
for(const name of required)if(!env[name])throw new Error("LICENSING_CONFIG_MISSING_"+name);
if(env.GAIA_COMMERCE_MODE!=="sandbox")throw new Error("COMMERCIAL_PRODUCTION_NOT_IMPLEMENTED");
const db=new URL(env.GAIA_LICENSE_DB_URL);
if(!["postgres:","postgresql:"].includes(db.protocol))throw new Error("DATABASE_URL_INVALID");
const privateKey=readFileSync(env.GAIA_LICENSE_PRIVATE_KEY_FILE,"utf8");
const ca=readFileSync(env.GAIA_LICENSE_DB_CA_FILE,"utf8");
const pool=new pg.Pool({
  connectionString:env.GAIA_LICENSE_DB_URL,ssl:{ca,rejectUnauthorized:true},
  max:5,connectionTimeoutMillis:5000
});
await pool.query("SELECT 1");
const { PicPayPixSandbox }=await import("../../server/dist/adapters/providers/picpay-pix-sandbox.js");
const picpay=new PicPayPixSandbox({
  clientId:env.GAIA_PICPAY_SANDBOX_CLIENT_ID,
  clientSecret:env.GAIA_PICPAY_SANDBOX_CLIENT_SECRET
});
// Optional commerce-account identity, separate from the GAIA local login.
// No user_metadata or client-supplied tenant is trusted.
let verifyBuyer=null;
let walletAccountStore=null;
let commerceEnrollment=null;
if(env.GAIA_COMMERCE_IDENTITY_ENABLED==="true") {
  if(!env.GAIA_SUPABASE_AUTH_URL || !env.GAIA_SUPABASE_PUBLISHABLE_KEY)
    throw new Error("COMMERCE_AUTH_CONFIG_MISSING");
  const [{createGaiaCommerceIdentityVerifier},{walletPostgresStore}]=await Promise.all([
    import("./commerce-auth.mjs"),import("./wallet-storage.mjs")
  ]);
  verifyBuyer=createGaiaCommerceIdentityVerifier({
    supabaseUrl:env.GAIA_SUPABASE_AUTH_URL,
    publishableKey:env.GAIA_SUPABASE_PUBLISHABLE_KEY,
    pool
  });
  walletAccountStore=walletPostgresStore(pool);
  const {createCommerceEnrollment}=await import("./commerce-enroll.mjs");
  commerceEnrollment=createCommerceEnrollment({
    supabaseUrl:env.GAIA_SUPABASE_AUTH_URL,
    publishableKey:env.GAIA_SUPABASE_PUBLISHABLE_KEY,pool
  });
}
// Commercial signup/login/recovery remain disabled until SMTP, email
// confirmation and the HTTPS client proxy have been reviewed.
let commerceAccount=null;
if(env.GAIA_COMMERCE_ACCOUNT_ENABLED==="true") {
  if(env.GAIA_COMMERCE_IDENTITY_ENABLED!=="true")
    throw new Error("COMMERCE_IDENTITY_REQUIRED");
  const {createCommerceAccountService}=await import("./commerce-account.mjs");
  commerceAccount=createCommerceAccountService({
    supabaseUrl:env.GAIA_SUPABASE_AUTH_URL,
    publishableKey:env.GAIA_SUPABASE_PUBLISHABLE_KEY
  });
}
// Wallet callback + reconciliation are opt-in only. Default remains disabled.
// Never treat the Wallet credentials as Pix sandbox credentials.
let walletWorkflow=null;
let walletReconciliationStore=null;
let walletCheckout=null;
let walletLicenseIssuer=null;
let walletDeviceProof=null;
let walletTransferRequests=null;
let verifyTransferOwner=null;
if(env.GAIA_WALLET_CALLBACK_ENABLED==="true") {
  if(env.GAIA_COMMERCE_MODE!=="sandbox" || env.GAIA_WALLET_LIVE_APPROVED!=="true")
    throw new Error("WALLET_LIVE_APPROVAL_REQUIRED");
  const walletNames=["GAIA_PICPAY_WALLET_CLIENT_ID","GAIA_PICPAY_WALLET_CLIENT_SECRET","GAIA_PICPAY_WALLET_SELLER_TOKEN"];
  for(const name of walletNames)if(!env[name])throw new Error("WALLET_CONFIG_MISSING_"+name);
  const [{walletPostgresStore},{createWalletPaymentWorkflow},{walletStatusClient}]=await Promise.all([
    import("./wallet-storage.mjs"),
    import("./wallet-workflow.mjs"),
    import("./wallet-provider.mjs")
  ]);
  const walletStore=walletPostgresStore(pool);
  walletReconciliationStore=walletStore;
  // Independent operator approval is required even after the Wallet gateway
  // and buyer authentication are enabled. No keys can self-enroll: the private
  // database only recognizes hardware attestation verified by a trusted admin.
  if(env.GAIA_WALLET_DEVICE_CHALLENGE_ENABLED==="true") {
    if(env.GAIA_COMMERCE_IDENTITY_ENABLED!=="true")
      throw new Error("WALLET_DEVICE_AUTHENTICATION_REQUIRED");
    const {createWalletDeviceProof}=await import("./device-proof.mjs");
    walletDeviceProof=createWalletDeviceProof({pool});
  }
  if(env.GAIA_WALLET_TRANSFER_REQUEST_ENABLED==="true") {
    if(!walletDeviceProof || typeof verifyBuyer!=="function")
      throw new Error("WALLET_TRANSFER_DEVICE_AND_IDENTITY_REQUIRED");
    // Signed JWT verification is required. HS256 legacy sessions cannot
    // approve transfers. No token, TOTP or user-supplied MFA flag is trusted.
    const [{createDeviceTransferRequests},{createGaiaTransferMfaVerifier}]=await Promise.all([
      import("./transfer-request.mjs"),import("./commerce-mfa.mjs")
    ]);
    walletTransferRequests=createDeviceTransferRequests({pool});
    verifyTransferOwner=createGaiaTransferMfaVerifier({
      supabaseUrl:env.GAIA_SUPABASE_AUTH_URL,
      verifyBuyer
    });
  }
  const provider=walletStatusClient({
    clientId:env.GAIA_PICPAY_WALLET_CLIENT_ID,
    clientSecret:env.GAIA_PICPAY_WALLET_CLIENT_SECRET
  });
  if(env.GAIA_WALLET_CHECKOUT_ENABLED==="true") {
    if(env.GAIA_COMMERCE_IDENTITY_ENABLED!=="true" ||
       !env.GAIA_WALLET_CALLBACK_URL || !env.GAIA_WALLET_RETURN_URL)
      throw new Error("WALLET_CHECKOUT_IDENTITY_HTTPS_REQUIRED");
    const [{createWalletCheckout},{createWalletPaymentAdapter}]=await Promise.all([
      import("./wallet-checkout.mjs"),import("./wallet-create-payment.mjs")
    ]);
    walletCheckout=createWalletCheckout({
      store:walletStore,
      paymentAdapter:createWalletPaymentAdapter({
        getAccessToken:()=>provider.getAccessToken()
      }),
      callbackUrl:env.GAIA_WALLET_CALLBACK_URL,
      returnUrl:env.GAIA_WALLET_RETURN_URL,
      approvedTermsVersion:env.GAIA_APPROVED_TERMS_VERSION,
      approvedPrivacyVersion:env.GAIA_APPROVED_PRIVACY_VERSION,
      enabled:true
    });
  }
  if(env.GAIA_WALLET_LICENSE_ENABLED==="true") {
    if(env.GAIA_COMMERCE_IDENTITY_ENABLED!=="true")
      throw new Error("WALLET_LICENSE_IDENTITY_REQUIRED");
    if(!walletDeviceProof)
      throw new Error("WALLET_DEVICE_PROOF_GATE_REQUIRED");
    const {createWalletLicenseIssuer}=await import("./wallet-license.mjs");
    walletLicenseIssuer=createWalletLicenseIssuer({
      store:walletStore,signingPrivateKey:privateKey,
      verifyDevicePossession:({identity,referenceId,deviceId,proof})=>
        walletDeviceProof.verifyAndConsume({identity,referenceId,deviceId,proof})
    });
  }
  walletWorkflow=createWalletPaymentWorkflow({
    store:walletStore,
    sellerToken:env.GAIA_PICPAY_WALLET_SELLER_TOKEN,
    getAuthenticatedStatus:reference=>provider.getStatus(reference),
    getAuthenticatedDetails:reference=>provider.getDetails(reference),
    commerceEnabled:true
  });
}
const service=createLicensingServer({
  store:postgresStore(pool),
  picpay,signingPrivateKey:privateKey,
  adminSecret:env.GAIA_LICENSE_ADMIN_SECRET,
  webhookSecret:env.GAIA_PICPAY_WEBHOOK_TOKEN,
  walletWorkflow,
  walletCheckout,
  walletLicenseIssuer,
  walletDeviceProof,
  walletTransferRequests,
  verifyTransferOwner,
  verifyBuyer,
  walletAccountStore,
  commerceAccount,
  commerceEnrollment
});
const port=Number(env.GAIA_LICENSE_PORT??"3851");
if(!Number.isSafeInteger(port)||port<1024||port>65535)throw new Error("PORT_INVALID");
service.listen(port,"127.0.0.1",()=>console.log("GAIA license service: sandbox mode, loopback only, no real charges"));
// Worker disabled unless explicit Wallet live approval; never launches a charge.
// One tick at a time: no concurrent provider lookup from this process.
let walletBusy=false;
const walletTimer=walletWorkflow?setInterval(async()=>{
  if(walletBusy)return;
  walletBusy=true;
  try {await walletWorkflow.reconcileNext();}
  catch {console.warn("GAIA_WALLET_RECONCILIATION_RETRY");}
  finally {walletBusy=false;}
},15000):null;
const walletSweepTimer=walletReconciliationStore?setInterval(async()=>{
  try{await walletReconciliationStore.enqueueMissingNotifications();}
  catch{console.warn("GAIA_WALLET_SWEEP_RETRY");}
},300000):null;
for(const signal of ["SIGTERM","SIGINT"])
  process.on(signal,()=>service.close(async()=>{if(walletTimer)clearInterval(walletTimer);if(walletSweepTimer)clearInterval(walletSweepTimer);await pool.end();process.exit(0)}));
