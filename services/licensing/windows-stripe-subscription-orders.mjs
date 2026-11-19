import {randomUUID} from "node:crypto";
import {
  stripeWindowsSubscriptionCheckout,
  validMonthlyStripePrice
} from "./windows-stripe-subscription.mjs";
import {trustedStripeWindowsCheckoutUrl} from "../../desktop/checkout-url.mjs";
import {CATALOG} from "./catalog.mjs";

// Server-only Stripe TEST checkout service. Caller must independently
// authenticate the Supabase JWT and resolve the authoritative membership.
// Never put API keys, Price IDs or database access in Electron or the browser.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TERMS=/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/;
const OPEN=["reserved","creating","pending","active","needs_review"];
const readOrder=[
  "SELECT order_id,tenant_id,buyer_id,plan_code,amount_minor,price_id,",
  "idempotency_key,state,checkout_session_id",
  "FROM gaia_licensing.windows_stripe_subscription_orders",
  "WHERE tenant_id=$1 AND state=ANY($2) FOR UPDATE"
].join(" ");
export function stripeWindowsSubscriptionOrders({
  pool,stripe,priceIds={},checkoutEnabled=false,returnOrigin
}={}){
  if(typeof pool?.connect!=="function"||typeof pool?.query!=="function"||
     typeof stripe?.prices?.retrieve!=="function"||
     typeof stripe?.checkout?.sessions?.create!=="function")
    throw Error("STRIPE_SUBSCRIPTION_CHECKOUT_DEPENDENCIES_MISSING");
  return Object.freeze({
    async create({identity,planCode,idempotencyKey,termsVersion,
      privacyVersion,acceptedPolicies=false}={}){
      if(!checkoutEnabled)throw Error("STRIPE_SUBSCRIPTION_TEST_DISABLED");
      if(identity?.verified!==true||identity?.tenantMembershipVerified!==true||
         !UUID.test(identity.userId??"")||!UUID.test(identity.tenantId??"")||
         !UUID.test(idempotencyKey??"")||!TERMS.test(termsVersion??"")||
         !TERMS.test(privacyVersion??"")||acceptedPolicies!==true||
         !["starter","pro","studio"].includes(planCode))
        throw Error("STRIPE_SUBSCRIPTION_UNVERIFIED_CHECKOUT");
      const priceId=priceIds[planCode];
      if(typeof priceId!=="string")
        throw Error("STRIPE_SUBSCRIPTION_PRICE_NOT_CONFIGURED");
      // A LIVE Stripe key cannot read a TEST Price. This GET must precede
      // all orders and all Checkout Session creations.
      const price=await stripe.prices.retrieve(priceId);
      if(!validMonthlyStripePrice(price,planCode))
        throw Error("STRIPE_SUBSCRIPTION_TEST_PRICE_INVALID");
      const client=await pool.connect();let begun=false,order;
      try{
        await client.query("BEGIN");begun=true;
        // The exact lock is shared with PicPay to prevent two providers
        // creating competing charges for the same GAIA tenant.
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1,11))",
          [identity.tenantId]);
        const member=await client.query([
          "SELECT 1 FROM gaia_licensing.account_memberships",
          "WHERE user_id=$1 AND tenant_id=$2 AND state='active'",
          "AND role IN ('owner','billing_admin') LIMIT 1 FOR UPDATE"
        ].join(" "),[identity.userId,identity.tenantId]);
        if(member.rowCount!==1)
          throw Error("STRIPE_SUBSCRIPTION_MEMBERSHIP_REQUIRED");
        const legacy=await client.query([
          "SELECT 1 FROM gaia_licensing.wallet_orders",
          "WHERE tenant_id=$1 AND",
          "(status IN ('created','creating','pending','uncertain','needs_review')",
          "OR (status='paid' AND billing_period_end>now())) LIMIT 1"
        ].join(" "),[identity.tenantId]);
        if(legacy.rowCount)
          throw Error("STRIPE_SUBSCRIPTION_LEGACY_RECONCILIATION_REQUIRED");
        const existing=await client.query(readOrder,[identity.tenantId,OPEN]);
        if(existing.rowCount){
          if(existing.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_MULTIPLE_OPEN_ORDERS");
          const row=existing.rows[0];
          if(row.buyer_id!==identity.userId||
             row.idempotency_key!==idempotencyKey||
             row.plan_code!==planCode||
             row.amount_minor!==CATALOG[planCode].amountMinor||
             row.price_id!==price.id)
            throw Error("STRIPE_SUBSCRIPTION_ORDER_REQUIRES_REVIEW");
          order={
            orderId:row.order_id,tenantId:row.tenant_id,buyerId:row.buyer_id,
            planCode:row.plan_code,amountMinor:row.amount_minor,
            priceId:row.price_id,checkoutSessionId:row.checkout_session_id,
            state:row.state,reused:true
          };
        }else{
          const orderId=randomUUID();
          const inserted=await client.query([
            "INSERT INTO gaia_licensing.windows_stripe_subscription_orders",
            "(order_id,tenant_id,buyer_id,plan_code,amount_minor,price_id,",
            "idempotency_key,terms_version,privacy_version,accepted_at)",
            "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()) RETURNING order_id"
          ].join(" "),[orderId,identity.tenantId,identity.userId,
            planCode,CATALOG[planCode].amountMinor,price.id,idempotencyKey,
            termsVersion,privacyVersion]);
          if(inserted.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_ORDER_INSERT_FAILED");
          order={orderId,tenantId:identity.tenantId,buyerId:identity.userId,
            planCode,amountMinor:CATALOG[planCode].amountMinor,
            priceId:price.id,state:"reserved",reused:false};
        }
        await client.query("COMMIT");begun=false;
      }catch(error){
        if(begun)await client.query("ROLLBACK").catch(()=>{});
        throw error;
      }finally{client.release();}
      if(order.reused){
        // Never initiate a second charge for an existing order.
        // Returning only metadata forces recovery to use authenticated GET
        // of the stored Stripe Session in a dedicated read-only endpoint.
        return Object.freeze({
          orderId:order.orderId,reused:true,
          state:order.state,checkoutSessionId:order.checkoutSessionId,
          checkoutCreated:false
        });
      }
      const claimed=await pool.query([
        "UPDATE gaia_licensing.windows_stripe_subscription_orders",
        "SET state='creating',attempt_started_at=now(),updated_at=now()",
        "WHERE order_id=$1 AND buyer_id=$2 AND state='reserved'",
        "AND attempt_started_at IS NULL RETURNING order_id"
      ].join(" "),[order.orderId,order.buyerId]);
      if(claimed.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_ATTEMPT_NOT_CLAIMED");
      try{
        const request=stripeWindowsSubscriptionCheckout({
          order:{
            orderId:order.orderId,tenantId:order.tenantId,buyerId:order.buyerId,
            planCode:order.planCode,amountMinor:order.amountMinor,
            currency:"BRL",provider:"stripe",environment:"test",
            ownerAuthenticated:true,membershipVerified:true,attemptClaimed:true
          },
          price,origin:returnOrigin
        });
        const session=await stripe.checkout.sessions.create(
          request.params,request.requestOptions);
        if(session?.livemode!==false||session.mode!=="subscription"||
           session.client_reference_id!==order.orderId||
           !session.id?.startsWith("cs_test_")||
           !trustedStripeWindowsCheckoutUrl(session.url))
          throw Error("STRIPE_SUBSCRIPTION_CHECKOUT_RESPONSE_UNTRUSTED");
        const updated=await pool.query([
          "UPDATE gaia_licensing.windows_stripe_subscription_orders",
          "SET state='pending',checkout_session_id=$3,updated_at=now()",
          "WHERE order_id=$1 AND buyer_id=$2 AND state='creating'",
          "AND checkout_session_id IS NULL RETURNING order_id"
        ].join(" "),[order.orderId,order.buyerId,session.id]);
        if(updated.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_CHECKOUT_LEDGER_CONFLICT");
        return Object.freeze({
          orderId:order.orderId,environment:"test",
          checkoutSessionId:session.id,checkoutUrl:session.url,
          reused:false,checkoutCreated:true,
          licenseIssued:false
        });
      }catch{
        // Network timeouts can happen after Stripe created a session.
        // Never create a new request until this order is reconciled.
        await pool.query([
          "UPDATE gaia_licensing.windows_stripe_subscription_orders",
          "SET state='needs_review',updated_at=now()",
          "WHERE order_id=$1 AND state='creating'"
        ].join(" "),[order.orderId]).catch(()=>{});
        throw Error("STRIPE_SUBSCRIPTION_PROVIDER_UNCERTAIN_NO_RETRY");
      }
    }
  });
}
