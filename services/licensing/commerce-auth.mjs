/**
 * Verified Supabase Auth identity for GAIA commerce only.
 * Does not replace GAIA's existing local login; commerce remains opt-in.
 * User ID, tenant and roles come from GoTrue and the private server DB,
 * NEVER from request body, JWT user_metadata or a browser-provided tenant.
 */
export function createGaiaCommerceIdentityVerifier({
  supabaseUrl, publishableKey, pool, fetchImpl=fetch
}) {
  if(typeof supabaseUrl!=="string" || typeof publishableKey!=="string" ||
     !pool || typeof pool.query!=="function") throw new Error("GAIA_AUTH_NOT_CONFIGURED");
  const origin=new URL(supabaseUrl);
  if(origin.protocol!=="https:" || origin.username || origin.password || origin.pathname!=="/")
    throw new Error("GAIA_AUTH_URL_INVALID");
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return async function verifyBuyer(accessToken) {
    if(typeof accessToken!=="string" || accessToken.length<40 || accessToken.length>8192)
      return null;
    let response;
    try {
      response=await fetchImpl(origin.origin+"/auth/v1/user",{
        method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{apikey:publishableKey,Authorization:"Bearer "+accessToken,Accept:"application/json"}
      });
      if(!response.ok || Number(response.headers.get("content-length")??"0")>16384)
        return null;
      const raw=await response.text();
      if(raw.length>16384)return null;
      const user=JSON.parse(raw);
      if(!uuid.test(user?.id??"") || !user.email_confirmed_at ||
         typeof user.email!=="string" || user.is_anonymous===true)
        return null;
      const r=await pool.query(
        `SELECT tenant_id, role FROM gaia_licensing.account_memberships
         WHERE user_id=$1 AND state='active' AND role IN ('owner','billing_admin')
         ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, created_at LIMIT 2`,
        [user.id]);
      // Ambiguous membership cannot imply a different billing owner.
      if(r.rowCount!==1)return null;
      return Object.freeze({
        verified:true,tenantMembershipVerified:true,userId:user.id,
        tenantId:r.rows[0].tenant_id,role:r.rows[0].role
      });
    } catch {return null;}
  };
}
