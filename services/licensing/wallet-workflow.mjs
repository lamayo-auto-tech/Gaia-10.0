import { parseWalletCallback, classifyWalletStatus } from "./wallet-guard.mjs";

/** No public listener is created here. Bind these handlers only behind an
 * authenticated, HTTPS, rate-limited service after integration tests.
 */
export function createWalletPaymentWorkflow({
  store, sellerToken, getAuthenticatedStatus, commerceEnabled=false
}) {
  if(!store || typeof store.enqueue!=="function" || typeof store.claim!=="function" ||
     typeof getAuthenticatedStatus!=="function" || typeof sellerToken!=="string" ||
     sellerToken.length<16) throw new Error("WALLET_WORKFLOW_NOT_CONFIGURED");

  async function acceptCallback({receivedSellerToken,payload}) {
    if(!commerceEnabled) throw new Error("WALLET_COMMERCE_DISABLED");
    const event=parseWalletCallback({sellerToken:receivedSellerToken,expectedSellerToken:sellerToken,payload});
    // Never persist untrusted payload or customer/card details. Only known orders.
    const result=await store.enqueue(event);
    return {accepted:result==="accepted",reconcileQueued:result==="accepted"};
  }

  async function reconcileNext() {
    if(!commerceEnabled) throw new Error("WALLET_COMMERCE_DISABLED");
    const event=await store.claim();
    if(!event) return {processed:false};
    try {
      const order=await store.order(event.reference_id);
      if(!order) throw new Error("ORDER_NOT_FOUND");
      // Only the backend may call the provider with a Bearer token; the response
      // contains order status but NOT a trustworthy independent amount receipt.
      const provider=await getAuthenticatedStatus(event.reference_id);
      const providerDecision=classifyWalletStatus({
        referenceId:event.reference_id,
        expectedReferenceId:order.reference_id,
        statusResponse:provider
      });
      // The Wallet status endpoint does not return amount or payer details.
      // Until an independently verified payment-intent binding is implemented,
      // even an authenticated PAID is only a manual-review candidate.
      const decision=providerDecision==="verify_order_binding"?"review":providerDecision;
      // No automatic license issuance here. A separate entitlement service must
      // check the tenant, plan, amount, period and the verified stored order.
      await store.applyResult({
        id:event.id,referenceId:event.reference_id,
        authorizationId:event.authorization_id,decision,
        reversalKind:provider.status === 'chargeback' ? 'chargeback' : 'refunded'
      });
      return {processed:true,decision};
    } catch {
      await store.retry(event.id);
      return {processed:false,retryScheduled:true};
    }
  }
  return Object.freeze({acceptCallback,reconcileNext});
}
