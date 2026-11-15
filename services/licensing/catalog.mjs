/** Preços apresentados como proposta, não oferta ativa. Valor em centavos BRL. */
export const CATALOG = Object.freeze({
  free: Object.freeze({ label:"GAIA Free", amountMinor:0, interval:null, proposed:true }),
  starter: Object.freeze({ label:"GAIA Starter", amountMinor:3990, interval:"month", proposed:true }),
  pro: Object.freeze({ label:"GAIA Pro", amountMinor:7990, interval:"month", proposed:true }),
  studio: Object.freeze({ label:"GAIA Studio", amountMinor:15990, interval:"month", proposed:true }),
});
export function planAmount(plan) {
  if (!Object.hasOwn(CATALOG, plan) || plan === "free") throw new Error("PLAN_UNAVAILABLE");
  return CATALOG[plan].amountMinor;
}
export function publicCatalog() {
  return {
    plans: Object.entries(CATALOG).map(([id,data]) => ({id,...data})),
    paymentsEnabled:false,
    currency:"BRL",
    recurrence: { pix:"individual-charge", card:"pending-account-approval" },
  };
}
