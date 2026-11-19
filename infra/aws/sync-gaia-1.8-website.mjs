/**
 * Sync GAIA 1.8 marketing/download site to the private AWS S3+CloudFront
 * stack. Defaults to --dryrun. Requires explicit --apply to mutate AWS.
 *
 * Requires: AWS CLI configured for account 140802445167, Git clean and
 * installed AWS CLI. No Stripe/API keys in this process or website.
 */
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
const root=resolve(fileURLToPath(new URL("../../",import.meta.url)));
const requested=process.argv.slice(2);
if(requested.some(x=>x!=="--apply"&&x!=="--dryrun")||
   requested.includes("--apply")&&requested.includes("--dryrun"))
  throw Error("GAIA_AWS_WEBSITE_OPTIONS_INVALID");
const apply=requested.includes("--apply");
const expected={
  account:"140802445167",
  stack:"gaia-18-static-edge",
  region:"us-east-1",
  bucket:"gaia-18-web-140802445167",
  distribution:"E2A8MOGQPS9YOI"
};
function command(exe,args){
  return execFileSync(exe,args,{
    cwd:root,encoding:"utf8",timeout:120000,
    env:{...process.env,AWS_PAGER:"",AWS_CLI_AUTO_PROMPT:"off"},
    stdio:["ignore","pipe","pipe"],
    maxBuffer:8*1024*1024
  }).trim();
}
const gitHead=command("git",["rev-parse","HEAD"]);
if(!/^[a-f0-9]{40}$/.test(gitHead))throw Error("GAIA_GIT_COMMIT_REQUIRED");
const app=JSON.parse(readFileSync(resolve(root,"package.json"),"utf8"));
if(app.version!=="1.8.0")throw Error("GAIA_VERSION_180_REQUIRED");
const who=JSON.parse(command("aws",["sts","get-caller-identity","--output","json"]));
if(who.Account!==expected.account)throw Error("GAIA_AWS_ACCOUNT_MISMATCH");
const stack=JSON.parse(command("aws",["cloudformation","describe-stacks",
  "--stack-name",expected.stack,"--region",expected.region,"--output","json"]));
const state=stack.Stacks?.[0];
if(state?.StackStatus!=="CREATE_COMPLETE"&&state?.StackStatus!=="UPDATE_COMPLETE")
  throw Error("GAIA_AWS_STACK_NOT_READY");
const outputs=Object.fromEntries((state.Outputs??[]).map(x=>[x.OutputKey,x.OutputValue]));
if(outputs.WebsiteBucket!==expected.bucket||
   outputs.CloudFrontDistributionId!==expected.distribution)
  throw Error("GAIA_AWS_STACK_OUTPUT_MISMATCH");
if(apply){
  const dirty=command("git",["-c","core.filemode=false",
    "status","--porcelain","--untracked-files=normal"]);
  if(dirty)throw Error("GAIA_AWS_SOURCE_MUST_BE_COMMITTED");
}
const args=["s3","sync","website/","s3://"+expected.bucket,
 "--delete","--exclude","README.md","--exclude","archive/*",
 "--no-progress","--region",expected.region,...(!apply?["--dryrun"]:[])];
const log=command("aws",args);
const entries=log.split("\n").filter(Boolean).length;
if(apply){
  const raw=command("aws",["cloudfront","create-invalidation","--distribution-id",
    expected.distribution,"--paths","/*","--output","json"]);
  const invalidation=JSON.parse(raw).Invalidation;
  if(!invalidation?.Id)throw Error("GAIA_AWS_INVALIDATION_FAILED");
  process.stdout.write(JSON.stringify({schema:"gaia.aws.site-sync.1.8",
    committedSource:gitHead,mode:"applied",changedEntries:entries,
    invalidationId:invalidation.Id,distribution:expected.distribution})+"\n");
}else{
  process.stdout.write(JSON.stringify({schema:"gaia.aws.site-sync.1.8",
    committedSource:gitHead,mode:"dryrun",changedEntries:entries,
    distribution:expected.distribution})+"\n");
}
