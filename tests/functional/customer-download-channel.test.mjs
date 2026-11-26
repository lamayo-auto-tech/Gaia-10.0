import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const siteFile=(path)=>readFileSync(new URL("../../website/"+path,import.meta.url),"utf8");
const manifest=JSON.parse(siteFile("download-channel.json"));
const appScript=siteFile("app.js");
const homepage=siteFile("index.html");
const downloadPage=siteFile("baixar.html");

async function simulate(channel,fetchFails=false){
  const attrs={};
  const link={
    hidden:true,href:"#",rel:"",textContent:"",
    removeAttribute(name){delete attrs[name];if(name==="href")this.href=undefined;},
    setAttribute(name,value){attrs[name]=value;}
  };
  const message={textContent:"loading"};
  const calls=[];
  const document={getElementById(id){
    if(id==="gaia-latest-exe")return link;
    if(id==="gaia-download-message")return message;
    return null;
  }};
  const fetch=async(url,opts)=>{
    calls.push({url,opts});
    if(fetchFails)throw Error("network outage");
    return {ok:true,json:async()=>channel};
  };
  runInNewContext(appScript,{document,fetch,URL});
  await new Promise(resolve=>setImmediate(resolve));
  return {link,message,calls};
}
const release={
  schema:"gaia.public.download-channel.v1",
  latestVersion:"1.6.0",downloadAvailable:true,
  publisherApproved:true,windowsExecutionValidated:true,signed:true,
  artifact:"gaia-1.6.0-windows-x64.exe",
  sha256:"c".repeat(64),
  downloadUrl:"https://d8enwr2wi9twq.cloudfront.net/downloads/gaia-1.6.0-windows-x64.exe"
};
test("GAIA customer route is stable across 1.5, 1.6 and future versions",()=>{
  assert.match(homepage,/href="baixar\.html"/);
  assert.match(downloadPage,/id="gaia-latest-exe" hidden/);
  assert.match(downloadPage,/download-channel\.json|app\.js/);
  assert.doesNotMatch(homepage,/href="https:\/\/gaia-1-5-candidate-installer\.onrender\.com/);
  assert.doesNotMatch(downloadPage,/href="https:\/\/gaia-1-5-candidate-installer\.onrender\.com/);
});
test("suspended host or unavailable manifest never exposes a broken installer",async()=>{
  assert.equal(manifest.downloadAvailable,false);
  assert.equal(manifest.downloadUrl,null);
  assert.equal(manifest.candidate.available,false);
  assert.equal(manifest.candidate.downloadUrl,null);
  for(const offline of [false,true]){
    const result=await simulate(manifest,offline);
    assert.equal(result.link.hidden,true);
    assert.equal(result.link.href,undefined);
    assert.match(result.message.textContent,/temporariamente indisponível/);
    assert.equal(result.calls[0].url,"download-channel.json");
  }
});
test("only explicitly approved, signed, Windows-validated HTTPS releases can be offered",async()=>{
  for(const diff of [
    {downloadAvailable:false},{publisherApproved:false},{signed:false},
    {windowsExecutionValidated:false},{sha256:"bad"},
    {downloadUrl:"http://releases.example.com/windows/gaia-1.6.0-windows-x64.exe"},
    {downloadUrl:"https://github.com/owner/private/gaia-1.6.0-windows-x64.exe"},
    {downloadUrl:"https://releases.example.com/windows/other.exe"},
    {downloadUrl:"https://releases.example.com/windows/gaia-1.6.0-windows-x64.exe?redirect=evil"},
    {downloadUrl:"https://unapproved.cloudfront.net/downloads/gaia-1.6.0-windows-x64.exe"},
    {downloadUrl:"https://legacy.invalid/downloads/gaia-1.6.0-windows-x64.exe"},
    {downloadUrl:"https://d8enwr2wi9twq.cloudfront.net:8443/downloads/gaia-1.6.0-windows-x64.exe"},
    {schema:"not-a-gaia-release"}
  ]){
    const {link}=await simulate({...release,...diff});
    assert.equal(link.hidden,true,JSON.stringify(diff));
  }
});
test("publishing a real future release changes the download without changing the customer URL",async()=>{
  const {link,message}=await simulate(release);
  assert.equal(link.hidden,false);
  assert.equal(link.href,release.downloadUrl);
  assert.match(link.textContent,/1\.6\.0/);
  assert.match(message.textContent,/Download disponível/);
});
test("the customer homepage does not expose developer branches or build logs",()=>{
  const section=homepage.split('<section class="section shell" id="download"')[1]?.split("</section>")[0];
  assert.ok(section,"download section missing");
  for(const privateWords of [/candidate/i,/nsis/i,/sha-256/i,/github\.com/i,/onrender\.com/i,
    /homologação financeira/i,/branch/i,/versões de avaliação/i]){
    assert.doesNotMatch(section,privateWords);
  }
});

test("the same channel updates both homepage and download-page version labels",async()=>{
  assert.match(homepage,/id="gaia-current-version"/);
  assert.match(downloadPage,/id="gaia-download-current-version"/);
  const home={textContent:"1.5.0"},page={textContent:"1.5.0"};
  const document={getElementById(id){
    return id==="gaia-current-version"?home:
      id==="gaia-download-current-version"?page:null;
  }};
  const fetch=async()=>({ok:true,json:async()=>release});
  runInNewContext(appScript,{document,fetch,URL});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(home.textContent,"1.6.0");
  assert.equal(page.textContent,"1.6.0");
});
