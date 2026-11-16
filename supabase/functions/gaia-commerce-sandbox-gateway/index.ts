import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { Pool } from "jsr:@db/postgres@0.19.5";

// GAIA-Licensing-Sandbox ONLY. HTTPS account gateway, NO payment or licensing writes.
// Keep the private licensing schema out of the Supabase Data API.
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let pool: Pool | null = null;
function database(): Pool {
  const url = Deno.env.get("SUPABASE_DB_URL");
  if (!url) throw new Error("DB_UNAVAILABLE");
  pool ??= new Pool(url, 1);
  return pool;
}
function json(data: unknown, status = 200, origin: string | null = null) {
  const headers: Record<string,string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Vary": "Origin"
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "authorization,apikey,content-type";
  }
  return new Response(JSON.stringify(data), { status, headers });
}
function acceptedOrigin(value: string | null): boolean {
  if (!value) return true;
  if (value === "https://gaia10vercel.app" ||
      value === "https://gaia-site-staging.onrender.com") return true;
  return /^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(value);
}
async function confirmedUser(req: Request): Promise<string|null> {
  const auth = req.headers.get("authorization") ?? "";
  if (!/^Bearer [A-Za-z0-9_\-\.]{40,8192}$/.test(auth) ||
      !supabaseUrl.startsWith("https://") || !anonKey)
    return null;
  try {
    const response = await fetch(supabaseUrl + "/auth/v1/user", {
      method: "GET",redirect: "error",signal: AbortSignal.timeout(8000),
      headers: { "apikey": anonKey, "Authorization": auth, "Accept": "application/json" }
    });
    if (!response.ok || Number(response.headers.get("content-length") ?? "0") > 16384) return null;
    const raw = await response.text();
    if (raw.length > 16384) return null;
    const user = JSON.parse(raw);
    if (!uuidPattern.test(user?.id ?? "") ||
        typeof user.email !== "string" ||
        !user.email_confirmed_at || user.is_anonymous === true) return null;
    return user.id;
  } catch { return null; }
}
type Membership = { tenant_id: string; role: string };
async function activeMembership(userId: string): Promise<Membership|null> {
  const conn = await database().connect();
  try {
    const result = await conn.queryObject<Membership>(
      "SELECT tenant_id,role FROM gaia_licensing.account_memberships WHERE user_id=$1 AND state='active' AND role IN ('owner','billing_admin') ORDER BY created_at LIMIT 2",
      [userId]
    );
    return result.rows.length === 1 ? result.rows[0] : null;
  } finally { conn.release(); }
}
async function enroll(userId: string) {
  const conn = await database().connect();
  try {
    await conn.queryArray("BEGIN");
    try {
      await conn.queryArray("SELECT pg_advisory_xact_lock(hashtextextended($1, 11))", [userId]);
      const current = await conn.queryObject<Membership>(
        "SELECT tenant_id,role FROM gaia_licensing.account_memberships WHERE user_id=$1 AND state='active' ORDER BY created_at LIMIT 2",
        [userId]
      );
      if (current.rows.length > 1) {
        await conn.queryArray("ROLLBACK");
        return { code:"MEMBERSHIP_REVIEW_REQUIRED", status:409 };
      }
      if (current.rows.length === 1) {
        await conn.queryArray("COMMIT");
        return { tenantId:current.rows[0].tenant_id, role:current.rows[0].role, created:false, status:200 };
      }
      const tenantId = crypto.randomUUID();
      await conn.queryArray(
        "INSERT INTO gaia_licensing.account_memberships(user_id,tenant_id,role,state,provisioned_by) VALUES ($1,$2,'owner','active','self_signup')",
        [userId,tenantId]
      );
      await conn.queryArray("COMMIT");
      return { tenantId,role:"owner",created:true,status:201 };
    } catch (error) {
      await conn.queryArray("ROLLBACK");
      throw error;
    }
  } finally { conn.release(); }
}
type OrderView = {
  reference_id:string;plan_code:string;status:string;billing_period_end:string;
  binding_verified_at:string|null;device_id:string|null
};
async function overview(userId:string, membership: Membership) {
  const conn = await database().connect();
  try {
    const result=await conn.queryObject<OrderView>(
      `SELECT o.reference_id,o.plan_code,o.status,o.billing_period_end,
              o.binding_verified_at,b.device_id
       FROM gaia_licensing.wallet_orders o
       LEFT JOIN gaia_licensing.wallet_device_bindings b
         ON b.tenant_id=o.tenant_id
       WHERE o.tenant_id=$1 AND o.buyer_id=$2
       ORDER BY o.created_at DESC LIMIT 20`,
      [membership.tenant_id,userId]
    );
    const active=result.rows.find(x=>x.status==="paid" &&
      Boolean(x.binding_verified_at) && Date.parse(x.billing_period_end)>Date.now());
    return {
      plan:active?.plan_code??"free",
      status:active?"active":"none",
      expiresAt:active?.billing_period_end??null,
      deviceLinked:Boolean(active?.device_id),
      deviceLimit:1,
      transactions:result.rows.map(x=>({
        referenceId:x.reference_id,plan:x.plan_code,status:x.status,
        expiresAt:x.billing_period_end
      })),
      paymentsEnabled:false,
      cancellationsEnabled:false,
      transferEnabled:false
    };
  } finally { conn.release(); }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (!acceptedOrigin(origin)) return json({code:"ORIGIN_NOT_ALLOWED"},403);
  if (req.method === "OPTIONS") {
    const headers:Record<string,string> = {
      "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
      "Access-Control-Allow-Headers":"authorization,apikey,content-type",
      "Access-Control-Max-Age":"300","Vary":"Origin"
    };
    if (origin) headers["Access-Control-Allow-Origin"]=origin;
    return new Response(null,{status:204,headers});
  }
  const path = new URL(req.url).pathname;
  if (req.method==="GET" && path.endsWith("/health"))
    return json({service:"gaia-commerce-sandbox-gateway",status:"staging",
      paymentsEnabled:false,licensesEnabled:false,deviceLimit:1},200,origin);
  // Operational readiness must require a real database roundtrip, unlike
  // /health. Expose only fixed readiness statuses, never credentials or SQL.
  if (req.method==="GET" && path.endsWith("/ready")) {
    if (!Deno.env.get("SUPABASE_DB_URL"))
      return json({ready:false,code:"PRIVATE_DB_NOT_CONFIGURED"},503,origin);
    try {
      const connection=await database().connect();
      try {
        const check=await connection.queryObject<{ok:number}>("SELECT 1::int AS ok");
        if (check.rows[0]?.ok!==1)throw new Error("DB_PING_FAILED");
      } finally { connection.release(); }
      return json({ready:true,paymentsEnabled:false,licensesEnabled:false},200,origin);
    } catch {
      return json({ready:false,code:"PRIVATE_DB_UNAVAILABLE"},503,origin);
    }
  }
  if (req.method==="POST" &&
     (path.endsWith("/v1/wallet/checkout") || path.endsWith("/v1/wallet/license")))
    return json({code:"COMMERCIAL_PAYMENTS_DISABLED"},503,origin);
  if (req.method!=="GET" && req.method!=="POST")
    return json({code:"METHOD_NOT_ALLOWED"},405,origin);
  const userId = await confirmedUser(req);
  if (!userId) return json({code:"CONFIRMED_LOGIN_REQUIRED"},401,origin);
  try {
    if (req.method==="POST" && path.endsWith("/v1/account/enroll")) {
      const result=await enroll(userId);
      if ("code" in result) return json({code:result.code},result.status,origin);
      return json({tenantId:result.tenantId,role:result.role,created:result.created},result.status,origin);
    }
    if (req.method==="GET" && path.endsWith("/v1/wallet/my-subscription")) {
      const membership=await activeMembership(userId);
      if (!membership) return json({code:"ACCOUNT_ENROLLMENT_REQUIRED"},409,origin);
      return json(await overview(userId,membership),200,origin);
    }
    return json({code:"NOT_FOUND"},404,origin);
  } catch {
    // Never expose SQL diagnostics or credential values to callers.
    return json({code:"SERVICE_TEMPORARILY_UNAVAILABLE"},503,origin);
  }
});
