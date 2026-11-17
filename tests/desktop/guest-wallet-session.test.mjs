import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {guestWalletSessionStore} from "../../desktop/guest-wallet-session.mjs";
const mk=()=>mkdtemp(join(tmpdir(),"gaia-guest-wallet-test-"));
const token="Refresh_token_ABCDE1234567890___test_should_stay_private";
function provider(){
 return {
  encrypt:s=>Buffer.from("DPAPI|"+s,"utf8"),
  decrypt:b=>{
   const raw=b.toString("utf8");
   if(!raw.startsWith("DPAPI|"))throw Error("untrusted");
   return raw.slice(6);
  }
 };
}
test("guest purchase refresh token is encrypted at rest and survives restart",async()=>{
 const root=await mkdtemp(join(tmpdir(),"gaia-guest-wallet-secure-"));
 try{
  const store=guestWalletSessionStore(root,provider());
  assert.equal(await store.read(),null);
  assert.equal(await store.write(token),true);
  const contents=await readFile(join(root,"guest-wallet-session.dpapi"),"utf8");
  assert.ok(!contents.startsWith(token));
  assert.equal(contents.includes("DPAPI|"),true);
  assert.equal(await guestWalletSessionStore(root,provider()).read(),token);
  await store.clear();
  assert.equal(await store.read(),null);
 }finally{await rm(root,{recursive:true,force:true});}
});
test("guest purchase store refuses invalid tokens and corrupt ciphertext",async()=>{
 const root=await mk();
 try{
  const store=guestWalletSessionStore(root,provider());
  await assert.rejects(store.write("veryshort"),/GAIA_GUEST_REFRESH_INVALID/);
  await writeFile(join(root,"guest-wallet-session.dpapi"),"plaintext");
  await assert.rejects(store.read(),/GAIA_GUEST_SESSION_CORRUPT/);
  await writeFile(join(root,"guest-wallet-session.dpapi"),"a".repeat(20000));
  await assert.rejects(store.read(),/GAIA_GUEST_SESSION_CORRUPT/);
 }finally{await rm(root,{recursive:true,force:true});}
});
