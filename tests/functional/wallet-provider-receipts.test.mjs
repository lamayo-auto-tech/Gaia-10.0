import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const gateway=readFileSync(new URL("../../supabase/functions/gaia-wallet-live-gateway/index.ts",import.meta.url),"utf8");
const first=gateway.indexOf("function minor(");
const last=gateway.indexOf("async function checkout(",first);
if(first<0||last<first)throw Error("WALLET_PROVIDER_PARSER_CHANGED");
let isolated=gateway.slice(first,last);
const typedMinor="function minor(value:unknown):number{";
const typedProvider="async function providerPaymentState(ref:string,expected:number){";
if(!isolated.includes(typedMinor)||!isolated.includes(typedProvider))
  throw Error("WALLET_PROVIDER_PARSER_CHANGED");
isolated=isolated.replace(typedMinor,"function minor(value){")
  .replace(typedProvider,"async function providerPaymentState(ref,expected){");
const reference="52998224-7225-4111-8111-444777350001";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAYMENTS="https://api.picpay.com/ecommerce/v2/payments";
function fixture(status,details){
  const picpayGet=async uri=>uri.endsWith("/status")?status:details;
  return new Function("UUID","PAYMENTS","picpayGet",
    isolated+";return providerPaymentState;")(UUID,PAYMENTS,picpayGet);
}
const receipt=(status,amount=39.90,refund=0)=>({
  referenceId:reference,status,summary:{paid:amount,refunded:refund}
});
const cases=[
  {name:"paid valid amount activates",status:receipt("paid"),details:receipt("paid"),expected:"paid"},
  {name:"optional status summary does not deny valid details",status:{status:"paid"},details:receipt("paid"),expected:"paid"},
  {name:"underpayment never activates",status:receipt("paid",39.80),details:receipt("paid",39.80),expected:"not_paid"},
  {name:"created status never activates",status:receipt("created",0),details:receipt("created",0),expected:"not_paid"},
  {name:"refunded status never activates",status:receipt("refunded",39.90,39.90),details:receipt("refunded",39.90,39.90),expected:"not_paid"},
  {name:"provider amount mismatch rejected",status:receipt("paid"),details:receipt("paid",69.90),expected:"rejected"},
  {name:"provider status mismatch rejected",status:receipt("paid"),details:receipt("created"),expected:"rejected"},
  {name:"another reference rejected",status:receipt("paid"),details:{...receipt("paid"),referenceId:"00000000-0000-4000-8000-000000000001"},expected:"rejected"}
];
for(const c of cases) {
  test("PicPay wallet receipt: "+c.name,async()=>{
    const check=fixture(c.status,c.details);
    let result;
    try{result=(await check(reference,3990)).paid?"paid":"not_paid";}
    catch{result="rejected";}
    assert.equal(result,c.expected);
  });
}
