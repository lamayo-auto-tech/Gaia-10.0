import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {createLicensingServer} from "../../services/licensing/service.mjs";

const verified={
  verified:true,tenantMembershipVerified:true,mfaVerified:true,role:"owner",
  userId:"123e4567-e89b-42d3-a456-426614174001",
  tenantId:"123e4567-e89b-42d3-a456-426614174000",
  authMethod:"supabase_aal2_verified",
  mfaVerifiedAt:"2026-11-16T22:30:00.000Z"
};
const requestId="123e4567-e89b-42d3-a456-426614174003";
const transfer={fromDeviceId:"a".repeat(64),toDeviceId:"b".repeat(64),reasonCode:"new_computer"};
async function localServer(deps,run) {
  const srv=createLicensingServer({
    store:{},picpay:{},signingPrivateKey:"sandbox-test-private-key",
    adminSecret:"x".repeat(64),webhookSecret:"y".repeat(48),...deps
  });
  srv.listen(0,"127.0.0.1");
  await once(srv,"listening");
  try {
    const origin="http://127.0.0.1:"+srv.address().port;
    const send=async(path,body,token="buyer-bearer")=>{
      const r=await fetch(origin+path,{
        method:"POST",signal:AbortSignal.timeout(3000),
        headers:{"content-type":"application/json",authorization:"Bearer "+token},
        body:JSON.stringify(body)
      });
      return {status:r.status,body:await r.json()};
    };
    await run(send);
  }finally {
    await new Promise((resolve,reject)=>srv.close(e=>e?reject(e):resolve()));
  }
}
const base="/v1/wallet/device/transfer";
test("transfer route is disabled unless specifically configured",async()=>{
  await localServer({},async send=>{
    const result=await send(base+"/request",{...transfer,mfaVerified:true});
    assert.equal(result.status,503);
    assert.equal(result.body.code,"DEVICE_TRANSFER_DISABLED");
  });
});
test("unverified step-up cannot call private transfer store",async()=>{
  let calls=0;
  await localServer({
    verifyTransferOwner:async()=>null,
    walletTransferRequests:{async request(){calls++;return {status:"requested"};}}
  },async send=>{
    const r=await send(base+"/request",{...transfer,mfaVerified:true,role:"owner"});
    assert.equal(r.status,403);
    assert.equal(r.body.code,"DEVICE_TRANSFER_STEP_UP_REQUIRED");
    assert.equal(calls,0);
  });
});
test("verified AAL2 owner queues and cancels request but never moves a key",async()=>{
  let requested=0,cancelled=0;
  await localServer({
    verifyTransferOwner:async token=>token==="valid-signed-aal2-token"?verified:null,
    walletTransferRequests:{
      async request({identity,...args}){
        assert.equal(identity.role,"owner");assert.equal(identity.mfaVerified,true);
        assert.deepEqual(args,transfer);requested++;
        return {requestId,status:"requested",licenseMoved:false,requiresManualReview:true};
      },
      async cancel({identity,requestId:id}){
        assert.equal(identity.userId,verified.userId);assert.equal(id,requestId);
        cancelled++;return {requestId:id,status:"cancelled",licenseMoved:false};
      }
    }
  },async send=>{
    const denied=await send(base+"/request",transfer);
    assert.equal(denied.status,403);
    const created=await send(base+"/request",transfer,"valid-signed-aal2-token");
    assert.equal(created.status,202);
    assert.equal(created.body.licenseMoved,false);
    assert.equal(created.body.requiresManualReview,true);
    const cancelledResult=await send(base+"/cancel",{requestId},"valid-signed-aal2-token");
    assert.equal(cancelledResult.status,200);
    assert.equal(cancelledResult.body.status,"cancelled");
    assert.equal(requested,1);assert.equal(cancelled,1);
  });
});
test("transfer API hides missing subscription or untrusted hardware details",async()=>{
  await localServer({
    verifyTransferOwner:async()=>verified,
    walletTransferRequests:{async request(){
      throw Error("attested key for buyer missing");
    }}
  },async send=>{
    const denied=await send(base+"/request",transfer);
    assert.equal(denied.status,409);
    assert.deepEqual(denied.body,{code:"DEVICE_TRANSFER_NOT_AVAILABLE"});
  });
});
