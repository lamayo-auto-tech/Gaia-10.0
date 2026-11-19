import {readFile,stat} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
const root=fileURLToPath(new URL("../",import.meta.url));
const files=["index.html","styles.css","app.js","store.mjs",
  "manifest.webmanifest","icon.svg","service-worker.js","_headers","_redirects"];
for(const file of files){
  const s=await stat(join(root,"mobile",file));
  if(!s.isFile()||s.size<15)throw Error("GAIA_MOBILE_ASSET_MISSING_"+file);
}
const html=await readFile(join(root,"mobile/index.html"),"utf8");
const app=await readFile(join(root,"mobile/app.js"),"utf8");
const sw=await readFile(join(root,"mobile/service-worker.js"),"utf8");
const headers=await readFile(join(root,"mobile/_headers"),"utf8");
const netlify=await readFile(join(root,"netlify.toml"),"utf8");
const mac=await readFile(join(root,"desktop/macos/main.cjs"),"utf8");
const macPreload=await readFile(join(root,"desktop/macos/preload.cjs"),"utf8");
const manifest=JSON.parse(await readFile(join(root,"mobile/manifest.webmanifest"),"utf8"));
if(!html.includes('src="./app.js"')||
   !html.includes('href="./styles.css"')||
   !html.includes('href="./manifest.webmanifest"')||
   !html.includes('id="project-form"')||
   !html.includes('id="project-list"'))throw Error("GAIA_MOBILE_DOCUMENT_INVALID");
if(!app.includes('importArchive(')||!app.includes('exportArchive(')||
   !app.includes('createProject(')||!app.includes('navigator.serviceWorker.register'))
   throw Error("GAIA_MOBILE_FEATURE_INCOMPLETE");
if(!sw.includes('CACHE="gaia-mobile-v1-')||!sw.includes('path.startsWith("/api/")')||
   !sw.includes("caches.match"))throw Error("GAIA_MOBILE_OFFLINE_INVALID");
if(!headers.includes("Content-Security-Policy:")||
   !headers.includes("payment=()")||
   !netlify.includes('base = "mobile"')||!netlify.includes('publish = "."'))
   throw Error("GAIA_MOBILE_SECURITY_CONFIGURATION_INVALID");
if(manifest.display!=="standalone"||manifest.start_url!=="./"||
   manifest.name.indexOf("GAIA")!==0)throw Error("GAIA_MOBILE_MANIFEST_INVALID");
if(!mac.includes("GAIA macOS Candidate")||
   !mac.includes('nodeIntegration:false,contextIsolation:true,sandbox:true')||
   !mac.includes('protocol.handle("gaia",serve)')||
   mac.includes("https://checkout.stripe.com"))
   throw Error("GAIA_MACOS_COMPANION_UNSAFE");
if(!mac.includes('preload:join(__dirname,"preload.cjs")')||
   !mac.includes('ipcMain.handle("gaia:backup:save"')||
   !macPreload.includes('contextBridge.exposeInMainWorld("gaiaMac"')))
   throw Error("GAIA_MACOS_BACKUP_BRIDGE_INVALID");
for(const asset of ["mobile/app.js","mobile/store.mjs","mobile/service-worker.js",
  "desktop/macos/main.cjs","desktop/macos/preload.cjs","scripts/build-macos.mjs"]){
  execFileSync(process.execPath,["--check",join(root,asset)],{stdio:"pipe"});
}
console.log("GAIA_MOBILE_NETLIFY_MACOS_STATIC_CHECK_PASS",files.length,"assets");
