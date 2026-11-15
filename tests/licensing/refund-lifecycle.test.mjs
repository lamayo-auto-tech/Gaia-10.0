import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, generateKeyPairSync } from "node:crypto";
import { createLicensingServer } from "../../services/licensing/service.mjs";
import { secretHash } from "../../services/licensing/crypto.mjs";

const pair=generateKeyPairSync("ed25519",{privateKeyEncoding:{type:"pkcs8",format:"pem"},publicKeyEncoding:{type:"spki",format:"pem"}});
test("Confirmed refund revokes paid license, blocks reissue and cannot be revived by replay", async()=>{
  const orders=new Map();
  const store={
    async create({id,plan,amountMinor,activationCode}){orders.set(id,{id,plan_code:plan,amount_minor:amountMinor,status:"created",activation_hash:secretHash(activationCode)});},
    async updateCreated(id){orders.get(id).status="pending";},
    async markUncertain(id){orders.get(id).status="uncertain";},
    async read(id){return orders.get(id)??null;},
    async settle(id,amount){const o=orders.get(id);if(o.amount_minor===amount&&["pending","uncertain"].includes(o.status)){o.status="paid";o.paid_until=new Date(Date.now()+3600000);return true;}return false;},
    async revoke(id){const o=orders.get(id);if(["paid","pending","uncertain"].includes(o.status)){o.status="revoked";return true;}return false;},
    async bindDevice(id,code,device){const o=orders.get(id);if(o.status!=="paid"||o.activation_hash!==secretHash(code))return null;return {id,plan_code:o.plan_code,paid_until:o.paid_until,device_id:device};},
    async recordWebhook(){return true;},
    async handledWebhook(){}
  };
  let providerStatus="pending";
  const picpay={
    async createSandboxPixCharge(){return {qrCode:"000201QR_TEST_ONLY_001"};},
    async lookup(id,amountMinor){return {merchantChargeId:id,amountMinor,status:providerStatus};}
  };
  const server=createLicensingServer({store,picpay,signingPrivateKey:pair.privateKey,adminSecret:"admin-test-secret-123456789012345678901",webhookSecret:"webhook-test-secret-123456789012345"});
  await new Promise(done=>server.listen(0,"127.0.0.1",done));
  const base="http://127.0.0.1:"+server.address().port;
  const post=(url,token,body)=>fetch(base+url,{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+token},body:JSON.stringify(body)});
  try{
    const created=await post("/v1/sandbox/orders","admin-test-secret-123456789012345678901",{plan:"starter",buyer:{name:"Test"},buyerIp:"192.0.2.10"});
    assert.equal(created.status,201);
    const {orderId,activationCode}=await created.json();
    providerStatus="paid";
    const paid=await post("/v1/sandbox/orders/"+orderId+"/reconcile",activationCode,{});
    assert.equal((await paid.json()).status,"paid");
    providerStatus="reversed";
    const revoked=await post("/v1/sandbox/orders/"+orderId+"/reconcile",activationCode,{});
    assert.equal((await revoked.json()).status,"revoked");
    assert.equal((await post("/v1/licenses/"+orderId,activationCode,{deviceId:"a".repeat(64)})).status,402);
    providerStatus="paid";
    assert.equal((await post("/v1/sandbox/orders/"+orderId+"/reconcile",activationCode,{})).status,409);
    assert.equal(orders.get(orderId).status,"revoked");
  }finally{await new Promise(done=>server.close(done));}
});
