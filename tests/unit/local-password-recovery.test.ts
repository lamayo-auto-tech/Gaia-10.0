import test from "node:test";
import assert from "node:assert/strict";
import {Vault,type KeyringConfig} from "../../server/src/adapters/security/vault.js";
import {hashPassword,verifyPassword} from "../../server/src/adapters/security/passwords.js";
import {Authentication} from "../../server/src/modules/auth/application.js";
import type {Pool} from "pg";
import type {Workspaces} from "../../server/src/modules/workspaces/application.js";

const userId="2ca8710d-b0f1-4cad-97e3-345994d383c4";
const sessionId="9171332b-4270-4229-910c-62ff58d5a22e";
const originalPassword="OriginalPassword!2026";
const nextPassword="AnotherVeryStrongPassword!2026";
const token="r".repeat(43);
function configure(){
  const key=Buffer.alloc(32,51).toString("base64");
  const config:KeyringConfig={
    activeKeyId:"gaia_test_key",
    keys:{gaia_test_key:key},
    authKey:Buffer.alloc(32,62).toString("base64"),
    bootstrapToken:"b".repeat(43),
    authPassword:"a".repeat(64)
  };
  const vault=new Vault(config);
  return {vault,config};
}

test("a previously enrolled recovery key resets a local password exactly once, preserving the user",async()=>{
  const {vault,config}=configure();
  const user={
    id:userId,email:"local@example.invalid",name:"Local Test",
    password_hash:await hashPassword(originalPassword),
    disabled_at:null as Date|null,created_at:new Date("2026-01-01T00:00:00Z")
  };
  const session={
    id:sessionId,user_id:userId,created_at:new Date(),
    last_used_at:new Date(),expires_at:new Date(Date.now()+24*3600*1000),
    revoked_at:null as Date|null,
    consumed_at:null as Date|null,name:user.name,email:user.email,
    user_created_at:user.created_at,disabled_at:null
  };
  const state={record:null as {code_hash:string;expires_at:Date;consumed_at:Date|null}|null};
  const actions:string[]=[];
  const queries:string[]=[];
  const query=async(sql:string,values:unknown[]=[])=>{
    queries.push(sql);
    if(sql.includes("INSERT INTO gaia_identity.rate_limits"))
      return {rows:[{attempts:1}],rowCount:1};
    if(sql.includes("SELECT * FROM gaia_identity.users WHERE id=$1"))
      return {rows:[user],rowCount:1};
    if(sql.includes("SELECT session_id FROM gaia_identity.refresh_tokens"))
      return {rows:[{session_id:sessionId}],rowCount:1};
    if(sql.includes("SELECT id FROM gaia_identity.sessions"))
      return {rows:[{id:sessionId}],rowCount:1};
    if(sql.includes("FROM gaia_identity.refresh_tokens r JOIN"))
      return {rows:[session],rowCount:1};
    if(sql.includes("INSERT INTO gaia_identity.password_recovery")){
      state.record={code_hash:String(values[1]),expires_at:new Date(String(values[2])),
        consumed_at:null};
      return {rows:[],rowCount:1};
    }
    if(sql.includes("INSERT INTO gaia_identity.security_events")){
      actions.push(String(values[2]));return {rows:[],rowCount:1};
    }
    if(sql.includes("SELECT * FROM gaia_identity.users WHERE email=$1 FOR UPDATE")){
      return {rows:values[0]===user.email?[user]:[],rowCount:Number(values[0]===user.email)};
    }
    if(sql.includes("SELECT code_hash,expires_at,consumed_at FROM gaia_identity.password_recovery"))
      return {rows:state.record?[state.record]:[],rowCount:state.record?1:0};
    if(sql.includes("UPDATE gaia_identity.users SET password_hash=")){
      user.password_hash=String(values[0]);return {rows:[],rowCount:1};
    }
    if(sql.includes("UPDATE gaia_identity.password_recovery SET consumed_at=")){
      if(state.record)state.record.consumed_at=new Date();return {rows:[],rowCount:1};
    }
    if(sql.includes("UPDATE gaia_identity.sessions SET revoked_at=now()")){
      session.revoked_at=new Date();return {rows:[],rowCount:1};
    }
    if(["BEGIN","COMMIT","ROLLBACK"].includes(sql))
      return {rows:[],rowCount:0};
    throw Error("UNEXPECTED_SQL_STUB_QUERY");
  };
  const client={query,release:()=>{}};
  const pool={waitingCount:0,query,connect:async()=>client} as unknown as Pool;
  const auth=new Authentication(pool,vault,config,{} as Workspaces);
  const actor={userId,sessionId};
  const csrf=vault.hash("csrf",{
    tokenHash:vault.hash("token:refresh",token),sessionId
  });
  // A consumed refresh token still has a valid HMAC, but cannot authorize
  // any sensitive account mutation, even alongside a live access token.
  session.consumed_at=new Date();
  await assert.rejects(auth.revoke(actor,sessionId,token,csrf),
    {code:"SESSION_EXPIRED"});
  await assert.rejects(auth.issueRecoveryKey(actor,originalPassword,token,csrf),
    {code:"SESSION_EXPIRED"});
  await assert.rejects(auth.changePassword(actor,originalPassword,nextPassword,token,csrf),
    {code:"SESSION_EXPIRED"});
  assert.equal(state.record,null);
  assert.equal(session.revoked_at,null);
  assert.equal(actions.length,0);
  assert.equal(await verifyPassword(originalPassword,user.password_hash),true);
  session.consumed_at=null;
  const enrolled=await auth.issueRecoveryKey(actor,originalPassword,token,csrf);
  assert.match(enrolled.recoveryCode,/^[A-Za-z0-9_-]{43}$/);
  // Query callbacks mutate state asynchronously; do not retain the earlier null narrowing.
  const readRecoveryRecord = () => state.record;
  const record = readRecoveryRecord();
  assert.ok(record);
  assert.equal(record.code_hash,vault.hash("recovery-key",enrolled.recoveryCode));
  assert.equal(queries.some(x=>x.includes(enrolled.recoveryCode)),false);
  assert.ok(Date.parse(enrolled.expiresAt)>Date.now()+179*24*3600*1000);
  await assert.rejects(auth.recoverPassword(user.email,"z".repeat(43),
    nextPassword,"127.0.0.1"),{code:"LOGIN_INVALID"});
  assert.equal(session.revoked_at,null);
  const result=await auth.recoverPassword(user.email,enrolled.recoveryCode,
    nextPassword,"127.0.0.1");
  assert.deepEqual(result,{reset:true});
  const consumedRecord = readRecoveryRecord();
  assert.ok(consumedRecord);
  assert.ok(consumedRecord.consumed_at instanceof Date);
  assert.ok(Boolean((session as {revoked_at:Date|null}).revoked_at));
  assert.equal(await verifyPassword(nextPassword,user.password_hash),true);
  assert.equal(await verifyPassword(originalPassword,user.password_hash),false);
  assert.equal(actions.filter(x=>x==="password_recovered").length,1);
  await assert.rejects(auth.recoverPassword(user.email,enrolled.recoveryCode,
    nextPassword,"127.0.0.1"),{code:"LOGIN_INVALID"});
  assert.equal(actions.filter(x=>x==="password_recovered").length,1);
});
