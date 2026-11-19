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
test("published evaluation candidate has exact source, size and SHA-256",()=>{
  const c=channel.candidate;
  assert.equal(channel.latestVersion,"1.5.0");
  assert.equal(channel.downloadAvailable,false);
  assert.equal(c.available,true);
  assert.equal(c.publicDownloadVerified,true);
  assert.equal(c.signed,false);
  assert.equal(c.paymentUseAllowed,false);
  assert.equal(c.windowsExecutionValidated,false);
  assert.equal(c.version,channel.latestVersion);
  assert.equal(c.artifact,"gaia-1.5.0-candidate-"+c.sourceCommit.slice(0,12)+"-windows-x64.exe");
  assert.match(c.sha256,/^[a-f0-9]{64}$/);
  assert.equal(c.sizeBytes,156887334);
  assert.equal(new URL(c.downloadUrl).hostname.endsWith(".public.blob.vercel-storage.com"),true);
  assert.match(html,/id="gaia-candidate-exe" hidden/);
  assert.match(html,/id="gaia-latest-exe" hidden/);
});
test("site displays an actual candidate EXE while never claiming stable approval",async()=>{
  const {stable,candidate,message,version}=await simulate(channel);
  assert.equal(stable.hidden,true);
  assert.equal(candidate.hidden,false);
  assert.equal(candidate.href,channel.candidate.downloadUrl);
  assert.match(candidate.textContent,/GAIA 1\.5\.0/);
  assert.match(message.textContent,/disponível para avaliação/i);
  assert.match(message.textContent,/pagamentos desabilitados/i);
  assert.equal(version.textContent,"1.5.0");
});
test("tampered, signed or payment-enabled trial links fail closed",async()=>{
  const c=channel.candidate;
  for(const changes of [
    {paymentUseAllowed:true},{publicDownloadVerified:false},{signed:true},
    {windowsExecutionValidated:true},{sha256:"tampered"},{sizeBytes:20},
    {sourceCommit:"not-a-commit"},{available:false},
    {artifact:"gaia-1.4.0-windows-x64.exe"},
    {downloadUrl:c.downloadUrl.replace("https://","http://")},
    {downloadUrl:c.downloadUrl.replace(".public.blob.vercel-storage.com",".attacker.example")},
    {downloadUrl:c.downloadUrl+"&redirect=malicious"}
  ]){
    const state=await simulate({...channel,candidate:{...c,...changes}});
    assert.equal(state.candidate.hidden,true,JSON.stringify(changes));
    assert.equal(state.stable.hidden,true,JSON.stringify(changes));
  }
});
test("future candidate version changes without replacing /baixar.html",async()=>{
  const sha="a".repeat(40);
  const name="gaia-1.6.0-candidate-aaaaaaaaaaaa-windows-x64.exe";
  const future={...channel,latestVersion:"1.6.0",candidate:{
    ...channel.candidate,version:"1.6.0",sourceCommit:sha,artifact:name,
    downloadUrl:"https://demo.public.blob.vercel-storage.com/gaia/windows/1.6.0/hash/"+name+"?download=1"
  }};
  const result=await simulate(future);
  assert.equal(result.candidate.hidden,false);
  assert.match(result.candidate.textContent,/1\.6\.0/);
  assert.equal(result.version.textContent,"1.6.0");
});
test("offline manifest never exposes a stale URL",async()=>{
  const result=await simulate(channel,true);
  assert.equal(result.candidate.hidden,true);
  assert.equal(result.stable.hidden,true);
  assert.match(result.message.textContent,/indisponível/);
});
