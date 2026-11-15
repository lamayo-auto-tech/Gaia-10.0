import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync,randomUUID } from "node:crypto";
import { CATALOG,planAmount,publicCatalog } from "../../services/licensing/catalog.mjs";
import { issueLicense,verifyLicense,equalSecretHash,secretHash } from "../../services/licensing/crypto.mjs";
import { createLicensingServer } from "../../services/licensing/service.mjs";

const keys=generateKeyPairSync("ed25519",{publicKeyEncoding:{type:"spki",format:"pem"},privateKeyEncoding:{type:"pkcs8",format:"pem"}});
const admin="sandbox-admin-012345678901234567890",webhook="sandbox-webhook-012345678901234";
const now=Math.floor(Date.now()/1000),orderId=randomUUID(),deviceId="f".repeat(64);
test("Three proposed paid tiers and Free do not enable checkout",()=>{
  assert.equal(publicCatalog().paymentsEnabled,false);
  assert.equal(Object.keys(CATALOG).length,4);
  assert.equal(planAmount("starter"),3990);
  assert.equal(planAmount("pro"),7990);
  assert.equal(planAmount("studio"),15990);
  assert.throws(()=>planAmount("free"));
});
test("Signed licenses expire, bind to device and reject tampering",()=>{
  const token=issueLicense({orderId,plan:"pro",deviceId,paidUntil:now+20*86400,keyPem:keys.privateKey,now});
  assert.equal(verifyLicense(token,{publicKeyPem:keys.publicKey,deviceId,now}).plan,"pro");
  assert.equal(verifyLicense(token,{publicKeyPem:keys.publicKey,deviceId:"a".repeat(64),now}),null);
  assert.equal(verifyLicense(token,{publicKeyPem:keys.publicKey,deviceId,now:now+73*3600}),null);
  assert.equal(verifyLicense(token.slice(0,-2)+"XX",{publicKeyPem:keys.publicKey,deviceId,now}),null);
  assert.equal(equalSecretHash("correct-secret-12345678901234567890",secretHash("correct-secret-12345678901234567890")),true);
});
test("Sandbox has no public checkout or unverified paid access",async()=>{
  const stored=new Map();
  const store={
    async create({id,plan,amountMinor,activationCode}){stored.set(id,{id,plan_code:plan,amount_minor:amountMinor,status:"created",activation_hash:secretHash(activationCode),paid_until:null,device_id:null});},
    async updateCreated(id,qr){stored.get(id).status="pending";stored.get(id).pix_qr_code=qr;},
    async markUncertain(id){stored.get(id).status="uncertain";},
    async read(id){return stored.get(id)??null;},
    async settle(id,amount){const row=stored.get(id);if(row?.status==="pending"&&row.amount_minor===amount){row.status="paid";row.paid_until=new Date(Date.now()+30*86400000);}return true;},
    async bindDevice(id,activationCode,device){const row=stored.get(id);if(row?.status!=="paid"||!equalSecretHash(activationCode,row.activation_hash)||row.device_id&&row.device_id!==device)return null;row.device_id=device;return row;},
    async recordWebhook(){return true;},
    async handledWebhook(){}
  };
  let verified=false,created=0;
  const picpay={
    async createSandboxPixCharge(x){created++;return {qrCode:"000201TESTCODE",merchantChargeId:x.merchantChargeId,amountMinor:x.amountMinor,status:"pending"};},
    async lookup(id,minor){return {merchantChargeId:id,amountMinor:minor,status:verified?"paid":"pending"};}
  };
  const service=createLicensingServer({store,picpay,signingPrivateKey:keys.privateKey,adminSecret:admin,webhookSecret:webhook});
  await new Promise(resolve=>service.listen(0,"127.0.0.1",resolve));
  const url="http://127.0.0.1:"+service.address().port;
  const post=(path,token,body,headers={})=>fetch(url+path,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...headers},body:JSON.stringify(body)});
  try {
    assert.equal((await post("/v1/checkout","",{plan:"pro"})).status,404);
    assert.equal((await post("/v1/sandbox/orders","",{plan:"pro"})).status,403);
    const order=await (await post("/v1/sandbox/orders",admin,{plan:"pro",buyer:{name:"Pessoa Teste",email:"sandbox@example.test",documentCpf:"12345678909",mobileAreaCode:"21",mobileNumber:"999999999"},buyerIp:"192.0.2.11"})).json();
    assert.equal(order.amountMinor,7990);
    assert.equal(order.testOnly,true);
    assert.equal(created,1);
    assert.equal((await post("/v1/licenses/"+order.orderId,order.activationCode,{deviceId})).status,402);
    const body={type:"PAYMENT",id:randomUUID(),data:{merchantChargeId:order.orderId,status:"PAID"}};
    assert.equal((await post("/v1/webhooks/picpay","",body,{"authorization":"wrong","event-type":"TransactionUpdateMessage"})).status,403);
    verified=true;
    assert.equal((await post("/v1/webhooks/picpay","",body,{"authorization":webhook,"event-type":"TransactionUpdateMessage"})).status,202);
    const license=await (await post("/v1/licenses/"+order.orderId,order.activationCode,{deviceId})).json();
    assert.equal(verifyLicense(license.token,{publicKeyPem:keys.publicKey,deviceId}).plan,"pro");
    assert.equal((await post("/v1/licenses/"+order.orderId,order.activationCode,{deviceId:"a".repeat(64)})).status,402);
    assert.equal(created,1);
  }finally{await new Promise(resolve=>service.close(resolve));}
});
