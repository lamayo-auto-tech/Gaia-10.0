import {execFileSync} from "node:child_process";
import {cp,mkdir,rm,readFile,writeFile,stat,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const pkg=JSON.parse(await readFile(join(root,"package.json"),"utf8"));
const version=pkg.version;
const electronVersion=pkg.devDependencies?.electron;
if(typeof electronVersion!=="string"||!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(electronVersion))
  throw Error("MACOS_ELECTRON_VERSION_INVALID");
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error("MACOS_VERSION_INVALID");
if(process.platform!=="darwin")throw Error("MACOS_BUILD_REQUIRES_MACOS_RUNNER");
const stage=join(root,".local/macos-companion-stage");
const output=join(root,"artifacts/macos");
// Always start from clean, dedicated build locations. Never touch user data.
await rm(stage,{recursive:true,force:true});
await rm(output,{recursive:true,force:true});
await mkdir(stage,{recursive:true});
await mkdir(output,{recursive:true});
await cp(join(root,"desktop/macos/main.cjs"),join(stage,"main.cjs"));
await cp(join(root,"desktop/macos/preload.cjs"),join(stage,"preload.cjs"));
await cp(join(root,"mobile"),join(stage,"mobile"),{recursive:true,force:true});
await writeFile(join(stage,"package.json"),JSON.stringify({
  name:"gaia-macos-companion",productName:"GAIA macOS Companion",
  version,private:true,main:"main.cjs",
  description:"GAIA planning companion candidate; no live backend or payments"
},null,2)+"\n");
const sourceSha=process.env.GITHUB_SHA||"local";
if(!/^(?:[a-f0-9]{40}|local)$/.test(sourceSha))throw Error("MACOS_SOURCE_SHA_INVALID");
for(const arch of ["arm64","x64"]){
  execFileSync("npx",[
    "--yes","@electron/packager@20.0.4",
    stage,"GAIA",
    "--platform=darwin","--arch="+arch,
    "--electron-version="+electronVersion,
    "--out="+output,"--overwrite",
    "--app-version="+version,
    "--executable-name=GAIA",
    "--asar"
  ],{cwd:root,stdio:"inherit",env:{...process.env,ELECTRON_SKIP_BINARY_DOWNLOAD:"0"}});
  const app=join(output,"GAIA-darwin-"+arch,"GAIA.app");
  if(!(await stat(app)).isDirectory())throw Error("MACOS_APP_MISSING");
  const image=join(output,"gaia-"+version+"-candidate-macos-"+arch+".dmg");
  execFileSync("hdiutil",[
    "create","-ov","-format","UDZO",
    "-volname","GAIA macOS Candidate",
    "-srcfolder",app,image
  ],{cwd:root,stdio:"inherit"});
  const bytes=await readFile(image);
  const sha256=createHash("sha256").update(bytes).digest("hex");
  const filename="gaia-"+version+"-candidate-macos-"+arch+".dmg";
  await writeFile(image+".sha256",sha256+"  "+filename+"\n");
  await writeFile(image+".build.json",JSON.stringify({
    schema:"gaia.macos.candidate.v1",version,arch,sourceCommit:sourceSha,
    filename,bytes:bytes.length,sha256,
    signed:false,notarized:false,macosExecutionValidated:false,
    paymentsEnabled:false,backendIntegrated:false
  },null,2)+"\n");
}
const images=(await readdir(output)).filter(x=>x.endsWith(".dmg"));
if(images.length!==2)throw Error("MACOS_DMG_COUNT_INVALID");
console.log("GAIA_MACOS_COMPANION_CANDIDATE_BUILT",images);
