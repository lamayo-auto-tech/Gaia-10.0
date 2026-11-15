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
const service=createLicensingServer({
  store:postgresStore(pool),
  picpay,signingPrivateKey:privateKey,
  adminSecret:env.GAIA_LICENSE_ADMIN_SECRET,
  webhookSecret:env.GAIA_PICPAY_WEBHOOK_TOKEN
});
const port=Number(env.GAIA_LICENSE_PORT??"3851");
if(!Number.isSafeInteger(port)||port<1024||port>65535)throw new Error("PORT_INVALID");
service.listen(port,"127.0.0.1",()=>console.log("GAIA license service: sandbox mode, loopback only, no real charges"));
for(const signal of ["SIGTERM","SIGINT"])
  process.on(signal,()=>service.close(async()=>{await pool.end();process.exit(0)}));
