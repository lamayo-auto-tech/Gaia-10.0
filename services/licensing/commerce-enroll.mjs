import {randomUUID} from "node:crypto";

/**
 * Provision a distinct GAIA commerce tenant for a verified Supabase user.
 * Never accepts user_id, role or tenant_id from client JSON.
 * The local GAIA workspace remains separate until a secured migration exists.
 */
export function createCommerceEnrollment({supabaseUrl,publishableKey,pool,fetchImpl=fetch}) {
  const origin=new URL(supabaseUrl);
  if(origin.protocol!=="https:" || origin.username || origin.password ||
     origin.pathname!=="/" || typeof publishableKey!=="string" || publishableKey.length<10 ||
     typeof pool?.connect!=="function")throw new Error("COMMERCE_ENROLL_NOT_CONFIGURED");
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return async function enroll(accessToken) {
    if(typeof accessToken!=="string" || accessToken.length<40 || accessToken.length>8192)
      throw new Error("COMMERCE_ENROLL_UNAUTHORIZED");
    let user;
    try {
      const response=await fetchImpl(origin.origin+"/auth/v1/user",{
        method:"GET",headers:{apikey:publishableKey,Authorization:"Bearer "+accessToken,Accept:"application/json"},
        redirect:"error",signal:AbortSignal.timeout(10000)
      });
      if(!response.ok || Number(response.headers.get("content-length")??"0")>16384)
        throw new Error("invalid");
      const text=await response.text();
      if(text.length>16384)throw new Error("invalid");
      user=JSON.parse(text);
    } catch {throw new Error("COMMERCE_ENROLL_UNAUTHORIZED");}
    if(!uuid.test(user?.id??"") || !user.email_confirmed_at ||
       typeof user.email!=="string" || user.is_anonymous===true)
      throw new Error("COMMERCE_EMAIL_NOT_CONFIRMED");

    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      // Advisory lock is transaction scoped and keyed by immutable Supabase ID.
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",[user.id]);
      const existing=await client.query(
        `SELECT tenant_id,role,provisioned_by FROM gaia_licensing.account_memberships
         WHERE user_id=$1 AND state='active' ORDER BY created_at LIMIT 2`,[user.id]);
      if(existing.rowCount>1)throw new Error("COMMERCE_ENROLL_AMBIGUOUS");
      if(existing.rowCount===1) {
        await client.query("COMMIT");
        return {tenantId:existing.rows[0].tenant_id,
          role:existing.rows[0].role,created:false};
      }
      const tenantId=randomUUID();
      await client.query(
        `INSERT INTO gaia_licensing.account_memberships
         (user_id,tenant_id,role,state,provisioned_by)
         VALUES($1,$2,'owner','active','self_signup')`,[user.id,tenantId]);
      await client.query("COMMIT");
      return {tenantId,role:"owner",created:true};
    } catch(error) {
      await client.query("ROLLBACK");
      throw error;
    } finally{client.release();}
  };
}
