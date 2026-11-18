"use strict";
// GAIA macOS Companion Candidate. Isolated, local-only planning surface.
// Existing GAIA Windows native Postgres and DPAPI backend are not portable.
// No real campaign publishing, AI keys, account sync, Stripe or Pix here.
const {app,BrowserWindow,protocol,session}=require("electron");
const {join}=require("node:path");
const {readFile}=require("node:fs/promises");
const {URL}=require("node:url");

protocol.registerSchemesAsPrivileged([{
  scheme:"gaia",privileges:{
    standard:true,secure:true,supportFetchAPI:true,
    allowServiceWorkers:true,stream:true
  }
}]);
const HOST="gaia://app";
const ASSETS=new Map([
  ["/","index.html"],["/index.html","index.html"],
  ["/styles.css","styles.css"],["/app.js","app.js"],
  ["/store.mjs","store.mjs"],["/icon.svg","icon.svg"],
  ["/manifest.webmanifest","manifest.webmanifest"],
  ["/service-worker.js","service-worker.js"]
]);
const TYPES={
  ".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",
  ".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",
  ".svg":"image/svg+xml",".webmanifest":"application/manifest+json"
};
const POLICY="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "+
  "connect-src 'self'; worker-src 'self'; form-action 'self'; object-src 'none'; "+
  "frame-ancestors 'none'; base-uri 'none'";
function validInternal(url) {
  try {
    const parsed=new URL(url);
    return parsed.protocol==="gaia:"&&parsed.hostname==="app"&&
      !parsed.username&&!parsed.password&&!parsed.port&&
      ASSETS.has(parsed.pathname)&&!parsed.search;
  }catch{return false;}
}
async function serve(request) {
  if(!validInternal(request.url))return new Response("Not found",{status:404});
  const path=new URL(request.url).pathname;
  const name=ASSETS.get(path);
  const ext=name.substring(name.lastIndexOf("."));
  try {
    const body=await readFile(join(__dirname,"mobile",name));
    return new Response(body,{
      status:200,headers:{
        "Content-Type":TYPES[ext]??"application/octet-stream",
        "X-Content-Type-Options":"nosniff",
        "Content-Security-Policy":POLICY,
        "Cache-Control":"no-store"
      }
    });
  }catch{return new Response("Asset unavailable",{status:503});}
}
app.setName("GAIA macOS Candidate");
app.setPath("userData",join(app.getPath("appData"),"GAIA macOS Candidate"));
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on("second-instance",()=>{
    const w=BrowserWindow.getAllWindows()[0];
    if(w){if(w.isMinimized())w.restore();w.focus();}
  });
  app.whenReady().then(async()=>{
    protocol.handle("gaia",serve);
    session.defaultSession.setPermissionRequestHandler((_w,_p,callback)=>callback(false));
    session.defaultSession.setPermissionCheckHandler(()=>false);
    session.defaultSession.webRequest.onBeforeRequest((details,callback)=>{
      callback({cancel:!validInternal(details.url)});
    });
    app.on("web-contents-created",(_event,contents)=>{
      contents.setWindowOpenHandler(()=>({action:"deny"}));
      contents.on("will-navigate",(event,url)=>{
        if(!validInternal(url))event.preventDefault();
      });
      contents.on("will-attach-webview",event=>event.preventDefault());
    });
    const win=new BrowserWindow({
      title:"GAIA macOS · Planejamento local",
      width:1180,height:800,minWidth:390,minHeight:600,
      backgroundColor:"#080d17",show:false,
      webPreferences:{
        nodeIntegration:false,contextIsolation:true,sandbox:true,
        webSecurity:true,devTools:false
      }
    });
    win.removeMenu();
    win.once("ready-to-show",()=>win.show());
    await win.loadURL(HOST+"/index.html");
  }).catch(()=>app.quit());
  app.on("window-all-closed",()=>app.quit());
}
