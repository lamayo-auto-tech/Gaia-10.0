/** GAIA: verify the AWS website is a byte-for-byte mirror of website/.
 * Read-only audit. The Wix published site is still the visual reference.
 * Requires AWS CLI authenticated to the GAIA management account.
 */
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtempSync,readFileSync,readdirSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve,relative,sep} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(fileURLToPath(new URL("../../",import.meta.url)));
const local=join(root,"website");
const bucket="gaia-18-web-140802445167";
const region="us-east-1";
function aws(...args){
 return execFileSync("aws",[...args,"--region",region,"--no-cli-pager"],{
   encoding:"utf8",stdio:["ignore","pipe","pipe"],maxBuffer:1024*1024*8,
   env:{...process.env,AWS_PAGER:"",AWS_CLI_AUTO_PROMPT:"off"}
 }).trim();
}
const identity=JSON.parse(aws("sts","get-caller-identity","--output","json"));
if(identity.Account!=="140802445167")throw Error("GAIA_AWS_ACCOUNT_MISMATCH");
function walk(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(item=>{
  const name=join(dir,item.name);
  if(item.isDirectory())return item.name==="archive"?[]:walk(name);
  if(!item.isFile())throw Error("GAIA_SITE_SYMLINK_OR_SPECIAL_FILE");
  const key=relative(local,name).split(sep).join("/");
  return key==="README.md"?[]:[key];
 });
}
const source=walk(local).sort();
if(!source.includes("index.html")||!source.includes("styles.css"))
 throw Error("GAIA_WEBSITE_REQUIRED_FILES_MISSING");
let token,remote=[];
do{
 const args=["s3api","list-objects-v2","--bucket",bucket,"--max-keys","500","--output","json"];
 if(token)args.push("--continuation-token",token);
 const listing=JSON.parse(aws(...args));
 remote.push(...(listing.Contents??[]).map(x=>x.Key));
 token=listing.IsTruncated?listing.NextContinuationToken:null;
 if(listing.IsTruncated&&!token)throw Error("GAIA_S3_LIST_PAGINATION_FAILED");
}while(token);
remote.sort();
if(JSON.stringify(source)!==JSON.stringify(remote))
 throw Error("GAIA_SITE_FILE_LIST_DIFFERS_FROM_SOURCE");
const temp=mkdtempSync(join(tmpdir(),"gaia-site-parity-"));
try{
 let size=0;
 for(let i=0;i<source.length;i++){
  const key=source[i];
  const target=join(temp,"object-"+i);
  aws("s3api","get-object","--bucket",bucket,"--key",key,target,"--output","json");
  const a=readFileSync(join(local,...key.split("/")));
  const b=readFileSync(target);
  const sha=x=>createHash("sha256").update(x).digest("hex");
  if(sha(a)!==sha(b))throw Error("GAIA_SITE_CONTENT_MISMATCH: "+key);
  size+=a.length;
 }
 process.stdout.write(JSON.stringify({
  schema:"gaia.aws.visual-source-parity.v1",exact:true,files:source.length,
  bytes:size,bucket,visualBrowserTest:"not-run",wixRuntimeCapture:"not-run"
 })+"\n");
}finally{rmSync(temp,{recursive:true,force:true});}
