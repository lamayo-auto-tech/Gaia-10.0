import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
const cfn=JSON.parse(read("infra/aws/gaia-1.8-static-edge.cfn.json"));
const billing=read("server/src/adapters/providers/stripe-billing.ts");
const origin=read("server/src/bootstrap/billing.ts");
const site=JSON.parse(read("website/upcoming-release.json"));

test("GAIA 1.8 CloudFront has a private OAC origin, HTTPS and WAF",()=>{
  const resources=cfn.Resources;
  const distribution=resources.PublicDistribution.Properties.DistributionConfig;
  assert.equal(distribution.DefaultCacheBehavior.ViewerProtocolPolicy,"redirect-to-https");
  assert.equal(distribution.ViewerCertificate.CloudFrontDefaultCertificate,true);
  assert.equal(resources.OriginControl.Properties.OriginAccessControlConfig.SigningBehavior,"always");
  assert.equal(resources.OriginControl.Properties.OriginAccessControlConfig.SigningProtocol,"sigv4");
  assert.equal(distribution.Origins[0].OriginAccessControlId.Ref,"OriginControl");
  assert.deepEqual(distribution.DefaultCacheBehavior.AllowedMethods,["GET","HEAD"]);
  assert.ok(distribution.WebACLId);
  const rules=resources.EdgeWebAcl.Properties.Rules;
  assert.ok(rules.some(r=>r.Statement.RateBasedStatement?.AggregateKeyType==="IP"));
  assert.ok(rules.some(r=>r.Statement.ManagedRuleGroupStatement?.VendorName==="AWS"));
  assert.equal(resources.SiteReadOnlyForCloudFront.Properties.PolicyDocument.Statement[0].Principal.Service,"cloudfront.amazonaws.com");
});
test("GAIA 1.8 S3 and installer buckets are encrypted and private",()=>{
  for(const name of ["SiteBucket","InstallerBucket"]){
    const obj=cfn.Resources[name].Properties;
    for(const v of Object.values(obj.PublicAccessBlockConfiguration))
      assert.equal(v,true);
    assert.equal(obj.OwnershipControls.Rules[0].ObjectOwnership,"BucketOwnerEnforced");
    assert.equal(obj.BucketEncryption.ServerSideEncryptionConfiguration[0].ServerSideEncryptionByDefault.SSEAlgorithm,"AES256");
    assert.equal(obj.VersioningConfiguration.Status,"Enabled");
  }
  assert.equal(cfn.Resources.BuildRepository.Properties.ImageTagMutability,"IMMUTABLE");
});
test("GAIA Stripe uses hosted card only, HMAC raw body, verified entitlements",()=>{
  assert.match(billing,/allowed_payment_method_types: \["card"\]/);
  assert.match(billing,/billing_address_collection: "required"/);
  assert.match(billing,/request_three_d_secure: "automatic"/);
  assert.match(billing,/automatic_tax: \{ enabled: false \}/);
  assert.match(billing,/allow_promotion_codes: false/);
  assert.match(billing,/this\.sdk\.webhooks\.constructEvent\(/);
  assert.match(billing,/this\.config\.webhookSecret/);
  assert.match(billing,/\b300\b/);
  assert.match(origin,/GAIA_BILLING_LIVE_APPROVED/);
  assert.match(origin,/STRIPE_WEBHOOK_SECRET/);
});
test("public manifest never advertises unverified GAIA 1.8 charging or installer",()=>{
  assert.equal(site.version,"1.8.0");
  assert.equal(site.cardOnly,true);
  assert.equal(site.stripeGaiaCheckoutValidated,false);
  assert.equal(site.commercialReleaseApproved,false);
  assert.equal(site.executableCreated,false);
  assert.equal(site.domainPurchased,false);
});
