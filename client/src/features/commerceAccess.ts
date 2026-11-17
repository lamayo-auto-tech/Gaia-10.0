// Per-process commercial session, never persisted to disk or localStorage.
// A prepaid receipt is checked on the GAIA remote backend at login; the local
// product API independently checks the commercial bearer for premium actions.
export type GaiaPlan = "free"|"starter"|"pro"|"studio";
export type CommerceSnapshot = {
  plan:string;status:string;expiresAt:string|null
};
let bearer="";
let snapshot:CommerceSnapshot={plan:"free",status:"none",expiresAt:null};
const level:Record<GaiaPlan,number>={free:0,starter:1,pro:2,studio:3};
export const pageRequirements=Object.freeze({
  assistant:"starter",
  messages:"starter",
  inventory:"pro",
  native_campaigns:"pro",
  operations:"studio"
} as const);
export function activeCommerceTier():GaiaPlan {
  const plan=snapshot.plan.toLowerCase();
  return bearer&&snapshot.status==="active"&&
    typeof snapshot.expiresAt==="string"&&
    Number.isFinite(Date.parse(snapshot.expiresAt))&&
    Date.parse(snapshot.expiresAt)>Date.now()&&
    Object.hasOwn(level,plan)
      ?plan as GaiaPlan:"free";
}
export function commerceAllowed(required:GaiaPlan){
  return level[activeCommerceTier()]>=level[required];
}
export function commercialBearer(){return bearer;}
export function commerceStatus(){return {...snapshot,plan:activeCommerceTier()};}
export function updateCommerceSession(token:string,receipt?:CommerceSnapshot){
  bearer=token;
  snapshot=receipt??{plan:"free",status:"none",expiresAt:null};
  if(typeof window!=="undefined")
    window.dispatchEvent(new Event("gaia-commerce-entitlement-changed"));
}
export function clearCommerceSession(){updateCommerceSession("");}
