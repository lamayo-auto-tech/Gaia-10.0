import test from "node:test";
import assert from "node:assert/strict";
import {windowsProviderInbox} from "../../services/licensing/windows-provider-inbox.mjs";

const signature="t=1794980000,v1=abcdef0123456789";
const webhookSecret="whsec_abcdef0123456789";
const event=(changes={})=>({
  id:"evt_test_12345678",type:"checkout.session.completed",
  livemode:false,data:{object:{id:"cs_test_12345678"}},...changes
});
const request=stripe=>({
  stripe,payload:Buffer.from('{"type":"signed-event"}'),
  signature,webhookSecret
});
const sdk=(value=event())=>({webhooks:{constructEvent(raw,sig,secret,tolerance){
  assert.equal(Buffer.isBuffer(raw),true);
  assert.equal(sig,signature);
  assert.equal(secret,webhookSecret);
  assert.equal(tolerance,300);
  return value;
}}});
function fakeDatabase(onCall=()=>({rowCount:1,rows:[{inbox_id:"12"}]})){
  const queries=[];
  return {
    pool:{async query(sql,args=[]){queries.push({sql,args});return onCall(sql,args);}},
    queries
  };
}
test("a signed supported event is durably enqueued without a license",async()=>{
  const {pool,queries}=fakeDatabase();
  const v=await windowsProviderInbox(pool).ingestStripeWebhook(request(sdk()));
  assert.deepEqual(v,{accepted:true,inserted:true,duplicate:false,grantsLicense:false});
  assert.equal(queries.length,1);
  assert.match(queries[0].sql,/ON CONFLICT\(provider,environment,event_id\) DO NOTHING/);
  assert.deepEqual(queries[0].args,[
    "evt_test_12345678","checkout.session.completed","cs_test_12345678"
  ]);
  assert.match(queries[0].sql,/VALUES \('stripe','test'/);
});
test("repeat delivery is idempotent, never requeues processed rows",async()=>{
  const {pool,queries}=fakeDatabase(()=>({rowCount:0,rows:[]}));
  const r=await windowsProviderInbox(pool).ingestStripeWebhook(request(sdk()));
  assert.deepEqual(r,{accepted:true,inserted:false,duplicate:true,grantsLicense:false});
  assert.equal(queries.length,1);
});
test("unsigned, live or malformed payload is rejected before SQL",async()=>{
  const {pool,queries}=fakeDatabase();
  const store=windowsProviderInbox(pool);
  await assert.rejects(store.ingestStripeWebhook(request({
    webhooks:{constructEvent(){throw Error("invalid signature");}}
  })),/STRIPE_WINDOWS_WEBHOOK_INVALID/);
  await assert.rejects(store.ingestStripeWebhook(request(sdk(event({livemode:true})))),
    /STRIPE_WINDOWS_WEBHOOK_UNTRUSTED/);
  await assert.rejects(store.ingestStripeWebhook(request(sdk(event({
    data:{object:{id:"https://evil.example"}}
  })))),/WINDOWS_INBOX_OBJECT_INVALID/);
  assert.equal(queries.length,0);
});
test("unsupported but signed events are ignored without writing",async()=>{
  const {pool,queries}=fakeDatabase();
  const s=windowsProviderInbox(pool);
  const v=await s.ingestStripeWebhook(request(sdk(event({type:"customer.updated"}))));
  assert.deepEqual(v,{accepted:false,ignored:true,grantsLicense:false});
  assert.equal(queries.length,0);
});
test("atomic claim uses SKIP LOCKED and a crash recovery lease",async()=>{
  const {pool,queries}=fakeDatabase(()=>({rowCount:1,rows:[{
    inbox_id:"234",provider:"stripe",environment:"test",
    attempts:2,event_id:"evt_test_12345678",
    event_kind:"charge.refunded",provider_object_id:"ch_test_123456",
    order_id:null
  }]}));
  const v=await windowsProviderInbox(pool).claimNext();
  assert.deepEqual(v,{
    id:"234",attempt:2,eventId:"evt_test_12345678",
    eventKind:"charge.refunded",providerObjectId:"ch_test_123456",
    orderId:null,grantsLicense:false
  });
  assert.match(queries[0].sql,/FOR UPDATE SKIP LOCKED/);
  assert.match(queries[0].sql,/interval '5 minutes'/);
  assert.match(queries[0].sql,/attempts=i.attempts\+1/);
});
test("stale claims cannot complete; bounded retries and terminal reviews",async()=>{
  const {pool,queries}=fakeDatabase((sql,args)=>
    ({rowCount:args[1]===1?0:1,rows:[]}));
  const store=windowsProviderInbox(pool);
  assert.equal(await store.finishClaim({id:"12",attempt:1,outcome:"processed"}),false);
  assert.equal(await store.finishClaim({id:"12",attempt:2,outcome:"retry"}),true);
  assert.deepEqual(queries[1].args,["12",2,"retry",20]);
  assert.equal(await store.finishClaim({id:"12",attempt:20,outcome:"retry"}),true);
  assert.deepEqual(queries[2].args,["12",20,"needs_review",0]);
  assert.match(queries[2].sql,/state='processing'/);
  await assert.rejects(store.finishClaim({id:"12",attempt:21,outcome:"processed"}),
    /WINDOWS_INBOX_FINISH_INVALID/);
  await assert.rejects(store.finishClaim({id:"abc",attempt:1,outcome:"paid"}),
    /WINDOWS_INBOX_FINISH_INVALID/);
});
