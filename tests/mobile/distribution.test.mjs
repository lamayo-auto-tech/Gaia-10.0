import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
test("Netlify uses the mobile public directory and never ships a backend",()=>{
  const config=read("netlify.toml");
  assert.match(config,/base = "mobile"/);
  assert.match(config,/publish = "\."/);
  assert.match(config,/node \.\.\/scripts\/check-mobile-release\.mjs/);
  const headers=read("mobile/_headers");
  assert.match(headers,/Content-Security-Policy:/);
  assert.match(headers,/script-src 'self'/);
  assert.match(headers,/connect-src 'self'/);
  assert.match(headers,/payment=\(\)/);
  assert.match(headers,/frame-ancestors 'none'/);
});
test("offline PWA caches static assets only and excludes private endpoints",()=>{
  const sw=read("mobile/service-worker.js");
  assert.match(sw,/const CACHE="gaia-mobile-v1-/);
  assert.match(sw,/path\.startsWith\("\/api\/"\)/);
  assert.match(sw,/req\.headers\.has\("Authorization"\)/);
  assert.match(sw,/req\.headers\.has\("Cookie"\)/);
  assert.match(sw,/req\.method!=="GET"/);
});
test("macOS launcher is sandboxed and no Windows DPAPI or payment backend is used",()=>{
  const src=read("desktop/macos/main.cjs");
  assert.match(src,/nodeIntegration:false,contextIsolation:true,sandbox:true/);
  assert.match(src,/webSecurity:true,devTools:false/);
  assert.match(src,/session\.defaultSession\.setPermissionRequestHandler/);
  assert.match(src,/callback\(\{cancel:!validInternal\(details\.url\)\}\)/);
  assert.match(src,/GAIA macOS Candidate/);
  assert.doesNotMatch(src,/require\("node:child_process"\)|nodeIntegration:true|checkout\.stripe\.com|shell\.openExternal\(/);
});
test("macOS packaging stays candidate only and requires macOS to build",()=>{
  const build=read("scripts/build-macos.mjs");
  assert.match(build,/MACOS_BUILD_REQUIRES_MACOS_RUNNER/);
  assert.match(build,/["']arm64["'],["']x64["']/);
  assert.match(build,/@electron\/packager@20\.0\.4/);
  assert.match(build,/hdiutil/);
  assert.match(build,/signed:false,notarized:false,macosExecutionValidated:false/);
  const ci=read(".github/workflows/macos-companion.yml");
  assert.match(ci,/runs-on: macos-latest/);
  assert.match(ci,/upload-artifact@v4/);
  assert.doesNotMatch(ci,/create-release|releases\/upload|GAIA_STRIPE_LIVE/);
});
test("website describes new platforms without claiming unavailable downloads",()=>{
  const home=read("website/index.html");
  const platforms=read("website/plataformas.html");
  assert.match(home,/href="plataformas\.html"/);
  assert.match(platforms,/GAIA para macOS/);
  assert.match(platforms,/GAIA Mobile/);
  assert.match(platforms,/Em breve/);
  assert.doesNotMatch(platforms,/href="https:\/\/[^"]*\.dmg"/);
  assert.doesNotMatch(platforms,/href="https:\/\/[^"]*\.netlify\.app"/);
});
