import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=p=>readFileSync(new URL("../../website/"+p,import.meta.url),"utf8");
const script=read("app.js");
const channel=JSON.parse(read("download-channel.json"));
const html=read("baixar.html");

function link(){
  return {
    hidden:true,href:"#",textContent:"",rel:"",
    removeAttribute(key){if(key==="href")this.href=undefined;},
    setAttribute(){}
  };
}
async function simulate(data,networkFails=false){
  const stable=link(),candidate=link(),message={textContent:"loading"};
  const version={textContent:"1.5.0"};
  const document={getElementById(id){
    return ({
      "gaia-latest-exe":stable,
      "gaia-candidate-exe":candidate,
      "gaia-download-message":message,
      "gaia-download-current-version":version
    })[id]??null;
  }};
  const fetch=async()=>{
    if(networkFails)throw Error("offline");
    return {ok:true,json:async()=>data};
  };
  runInNewContext(script,{document,fetch,URL});
  await new Promise(resolve=>setImmediate(resolve));
  return {stable,candidate,message,version};
}
test("AWS migration withdraws the historical evaluation download",()=>{
  const c=channel.candidate;
  assert.equal(channel.latestVersion,"1.8.0");
  assert.equal(channel.downloadAvailable,false);
  assert.equal(c.available,false);
  assert.equal(c.publicDownloadVerified,false);
  assert.equal(c.downloadUrl,null);
  assert.equal(c.signed,false);
  assert.equal(c.paymentUseAllowed,false);
  assert.equal(c.windowsExecutionValidated,false);
  assert.match(html,/id="gaia-candidate-exe" hidden/);
  assert.match(html,/id="gaia-latest-exe" hidden/);
});
test("site never claims a retired candidate is approved or downloadable",async()=>{
  const {stable,candidate,message,version}=await simulate(channel);
  assert.equal(stable.hidden,true);
  assert.equal(candidate.hidden,true);
  assert.equal(candidate.href,undefined);
  assert.match(message.textContent,/temporariamente indisponível/i);
  assert.equal(version.textContent,"1.8.0");
});
test("even an apparently valid legacy or AWS evaluation manifest cannot enable downloads",async()=>{
  const c={
    available:true,publicDownloadVerified:true,signed:false,paymentUseAllowed:false,
    windowsExecutionValidated:false,channel:"evaluation",version:"1.8.0",
    sourceCommit:"a".repeat(40),artifact:"gaia-1.8.0-candidate-aaaaaaaaaaaa-windows-x64.exe",
    sha256:"c".repeat(64),sizeBytes:156887334
  };
  for(const url of [
    "https://legacy.invalid/gaia/"+c.artifact,
    "https://d8enwr2wi9twq.cloudfront.net/downloads/"+c.artifact,
    "https://unapproved.cloudfront.net/downloads/"+c.artifact
  ]){
    for(const changes of [{},{paymentUseAllowed:true},{signed:true},{sha256:"tampered"}]){
      const state=await simulate({...channel,candidate:{...c,downloadUrl:url,...changes}});
      assert.equal(state.candidate.hidden,true);
      assert.equal(state.candidate.href,undefined);
      assert.equal(state.stable.hidden,true);
    }
  }
});
test("offline manifest never exposes a stale URL",async()=>{
  const result=await simulate(channel,true);
  assert.equal(result.candidate.hidden,true);
  assert.equal(result.stable.hidden,true);
  assert.match(result.message.textContent,/indisponível/);
});
