// GAIA Windows candidate delivery via a dedicated Vercel Blob store.
// Does not issue licenses, process payments, promote to master or sign an EXE.
// Requires exact clean Git HEAD, complete NSIS output, and externally verified hash.
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {readFile,stat,mkdir,writeFile} from "node:fs/promises";
import {Readable} from "node:stream";
import {execFileSync} from "node:child_process";
import {join} from "node:path";

const commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const pkg=JSON.parse(await readFile("package.json","utf8"));
const version=pkg.version;
if(!/^\d+\.\d+\.\d+$/.test(version)||version!=="1.5.0")
  throw Error("GAIA_RELEASE_VERSION_INVALID");
if(!/^[a-f0-9]{40}$/.test(commit))throw Error("GAIA_SOURCE_COMMIT_INVALID");
for(const key of [
  "GAIA_CANDIDATE_COMMERCE_PREVIEW",
  "GAIA_GUEST_CHECKOUT_VERIFIED",
  "VITE_GAIA_COMMERCE_ENABLED",
  "GAIA_WALLET_CHECKOUT_ENABLED",
  "GAIA_WALLET_LICENSE_ENABLED"
]){
  if(process.env[key]==="true")throw Error("GAIA_PUBLIC_CANDIDATE_CHECKOUT_MUST_REMAIN_OFF");
}
if(!process.env.BLOB_READ_WRITE_TOKEN)
  throw Error("VERCEL_BLOB_STORE_NOT_CONNECTED");
const name="gaia-"+version+"-candidate-"+commit.slice(0,12)+"-windows-x64.exe";
const metadata=JSON.parse(await readFile(name+".build.json","utf8"));
const listedSha=(await readFile(name+".sha256","utf8")).trim();
const file=await stat(name);
if(!file.isFile()||file.size<50*1024*1024||file.size>1024*1024*1024||
   metadata.version!==version||metadata.sourceCommit!==commit||
   metadata.buildPlatform!=="linux"||metadata.signed!==false||
   metadata.windowsExecutionValidated!==false||
   !/^[a-f0-9]{64}$/.test(metadata.sha256)||
   listedSha!==metadata.sha256+"  "+name)
  throw Error("GAIA_WINDOWS_BUILD_PROVENANCE_INVALID");
const localHash=createHash("sha256");
for await(const chunk of createReadStream(name))localHash.update(chunk);
if(localHash.digest("hex")!==metadata.sha256)
  throw Error("GAIA_WINDOWS_BUILD_SHA256_INVALID");
console.log("GAIA_INSTALLER_BUILD_VERIFIED",name,file.size,metadata.sha256);

const {put}=await import("@vercel/blob");
const pathname="gaia/windows/"+version+"/"+metadata.sha256.slice(0,16)+"/"+name;
const uploaded=await put(pathname,Readable.toWeb(createReadStream(name)),{
  access:"public",multipart:true,addRandomSuffix:false,
  contentType:"application/octet-stream",
  cacheControlMaxAge:86400
});
const url=new URL(uploaded.downloadUrl||uploaded.url);
if(url.protocol!=="https:"||url.username||url.password||
   !url.hostname.endsWith(".public.blob.vercel-storage.com")||
   !url.pathname.endsWith("/"+name)||
   url.searchParams.has("redirect"))
  throw Error("GAIA_INSTALLER_BLOB_URL_INVALID");

const response=await fetch(url,{signal:AbortSignal.timeout(600000)});
if(!response.ok||!response.body)throw Error("GAIA_INSTALLER_DOWNLOAD_FAILED_"+response.status);
const remoteHash=createHash("sha256");
let bytes=0;
for await(const chunk of response.body){
  bytes+=chunk.length;
  if(bytes>file.size)throw Error("GAIA_INSTALLER_REMOTE_EXCEEDS_LOCAL");
  remoteHash.update(chunk);
}
if(bytes!==file.size||remoteHash.digest("hex")!==metadata.sha256)
  throw Error("GAIA_INSTALLER_PUBLIC_DOWNLOAD_INTEGRITY_FAILED");
console.log("GAIA_INSTALLER_PUBLIC_GET_SHA256_PASS",bytes,metadata.sha256);

const release={
 schema:"gaia.candidate.blob.v1",version,channel:"candidate",
 sourceCommit:commit,name,sha256:metadata.sha256,sizeBytes:file.size,
 downloadUrl:url.href,buildPlatform:"linux",signed:false,
 windowsExecutionValidated:false,commercialBillingEnabled:false,
 customerPaymentsAllowed:false,publicDownloadVerified:true,
 publishedAt:new Date().toISOString(),
 releaseApproved:false
};
const output=".local/gaia-windows-blob-preview";
await mkdir(output,{recursive:true});
await writeFile(join(output,"candidate.json"),JSON.stringify(release,null,2)+"\n");
const safeUrl=url.href.replaceAll("&","&amp;").replaceAll('"',"&quot;");
const page='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'+
 '<meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<meta name="robots" content="noindex,nofollow">'+
 '<title>GAIA 1.5.0 Windows Candidate</title><style>'+
 'body{background:#0c1323;color:#f3f7ff;font:16px/1.7 system-ui;max-width:740px;margin:8vh auto;padding:25px}'+
 'section{background:#14253b;padding:30px;border:1px solid #48607a;border-radius:18px}'+
 'a{color:#9df5e8;font-weight:700}code{overflow-wrap:anywhere}'+
 '</style></head><body><section><h1>GAIA '+version+' para Windows x64</h1>'+
 '<p>Instalador de avaliação compilado com pagamentos desabilitados. Ainda sem assinatura digital e homologação nativa Windows.</p>'+
 '<p><a href="'+safeUrl+'" rel="noopener noreferrer">Baixar GAIA '+version+' Candidate (.exe)</a></p>'+
 '<p>SHA-256: <code>'+metadata.sha256+'</code></p>'+
 '<p><a href="./candidate.json">Manifesto técnico e origem da compilação</a></p>'+
 '</section></body></html>';
await writeFile(join(output,"index.html"),page);
console.log("GAIA_WINDOWS_BLOB_DISTRIBUTION_URL",url.href);
