import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
const execute = promisify(execFile);
async function local(program, args) {
  const env = { ...process.env };
  if (program === "docker")
    for (const name of [
      "DOCKER_HOST",
      "DOCKER_CONTEXT",
      "DOCKER_TLS",
      "DOCKER_TLS_VERIFY",
      "DOCKER_CERT_PATH",
    ])
      delete env[name];
  let failure =
    program === "docker"
      ? "ISOLATED_CONTAINER_STEP_FAILED"
      : "ISOLATED_TLS_STEP_FAILED";
  try {
    return (
      await execute(program, args, {
        env,
        timeout: 180000,
        maxBuffer: 1024 * 1024,
      })
    ).stdout.trim();
  } catch (error) {
    const hint =
      typeof error?.stderr === "string"
        ? error.stderr.match(/IMAGE_WEB_[A-Z_]+/)?.[0]
        : undefined;
    if (hint) failure = hint;
  }
  // Command errors can contain private env-file arguments. Only the allowlisted stage survives.
  throw new Error(failure);
}
const docker = args =>
  local("docker", ["--host=unix:///var/run/docker.sock", ...args]);
const pause = () => new Promise(done => setTimeout(done, 500));

test(
  "compiled web image migrates and starts product over verified PostgreSQL TLS with persistent media",
  { timeout: 300000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "gaia-cloud-image-")),
      id = "gaia-image-" + randomUUID(),
      db = id + "-db",
      app = id + "-app";
    const hostname = "gaia.fixture.us-east-1.rds.amazonaws.com",
      image = process.env.GAIA_TEST_IMAGE || "gaia-web:verification";
    const expectedSource =
      process.env.GAIA_EXPECTED_IMAGE_SOURCE ??
      (await local("git", ["rev-parse", "HEAD"]));
    assert.match(expectedSource, /^[a-f0-9]{40}$/);
    assert.equal(
      await docker([
        "image",
        "inspect",
        image,
        "--format",
        '{{index .Config.Labels "org.opencontainers.image.revision"}}',
      ]),
      expectedSource,
      "IMAGE_SOURCE_MUST_MATCH_CHECKPOINT"
    );
    const password = randomBytes(32).toString("hex");
    let network = false,
      database = false,
      application = false,
      mediaVolume = false;
    try {
      await local("openssl", [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        join(root, "ca.key"),
        "-out",
        join(root, "ca.pem"),
        "-days",
        "2",
        "-subj",
        "/CN=GAIA-isolated-image-test-CA",
      ]);
      await local("openssl", [
        "req",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        join(root, "server.key"),
        "-out",
        join(root, "server.csr"),
        "-subj",
        "/CN=" + hostname,
      ]);
      await writeFile(
        join(root, "extensions"),
        "subjectAltName=DNS:" + hostname + "\nextendedKeyUsage=serverAuth\n",
        { mode: 0o600 }
      );
      await local("openssl", [
        "x509",
        "-req",
        "-in",
        join(root, "server.csr"),
        "-CA",
        join(root, "ca.pem"),
        "-CAkey",
        join(root, "ca.key"),
        "-CAcreateserial",
        "-out",
        join(root, "server.crt"),
        "-days",
        "2",
        "-extfile",
        join(root, "extensions"),
      ]);
      await writeFile(
        join(root, "postgres.env"),
        "POSTGRES_USER=gaia_migrator\nPOSTGRES_DB=gaia\nPOSTGRES_PASSWORD=" +
          password +
          "\n",
        { mode: 0o600 }
      );
      const env = {
        GAIA_RUNTIME_SEED: randomBytes(32).toString("hex"),
        GAIA_BOOTSTRAP_TOKEN: randomBytes(32).toString("base64url"),
        GAIA_ORIGIN_TOKEN: randomBytes(32).toString("base64url"),
        GAIA_PUBLIC_ORIGIN: "https://gaia-fixture.cloudfront.net",
        GAIA_DB_HOST: hostname,
        GAIA_DB_CA_FILE: "/run/fixture-ca.pem",
        NODE_ENV: "production",
      };
      const lines =
        Object.entries(env)
          .map(([k, v]) => k + "=" + v)
          .join("\n") + "\n";
      await writeFile(join(root, "app.env"), lines, { mode: 0o600 });
      await writeFile(
        join(root, "migrate.env"),
        lines +
          "GAIA_DB_MASTER_SECRET=" +
          JSON.stringify({ username: "gaia_migrator", password }) +
          "\n",
        { mode: 0o600 }
      );
      await docker(["network", "create", "--internal", id]);
      network = true;
      await docker([
        "run",
        "-d",
        "--name",
        db,
        "--network",
        id,
        "--network-alias",
        hostname,
        "--env-file",
        join(root, "postgres.env"),
        "--mount",
        "type=bind,src=" + root + ",dst=/fixture,readonly",
        "--entrypoint",
        "sh",
        "postgres:15-alpine@sha256:54e0dd8e8cddcdbb9156c2486eed5a43eccb7214d7c6828097d41ce049fb3984",
        "-c",
        "cp /fixture/server.key /tmp/gaia-server.key && cp /fixture/server.crt /tmp/gaia-server.crt && chown postgres:postgres /tmp/gaia-server.key /tmp/gaia-server.crt && chmod 600 /tmp/gaia-server.key && exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/gaia-server.crt -c ssl_key_file=/tmp/gaia-server.key -c log_min_error_statement=panic",
      ]);
      database = true;
      let ready = false;
      for (let i = 0; i < 60; i++) {
        try {
          await docker([
            "exec",
            db,
            "pg_isready",
            "-U",
            "gaia_migrator",
            "-d",
            "gaia",
          ]);
          ready = true;
          break;
        } catch {
          await pause();
        }
      }
      assert.ok(ready, "Isolated PostgreSQL started");
      const ca = [
        "--mount",
        "type=bind,src=" +
          join(root, "ca.pem") +
          ",dst=/run/fixture-ca.pem,readonly",
      ];
      const migration = await docker([
        "run",
        "--rm",
        "--network",
        id,
        "--read-only",
        "--tmpfs",
        "/tmp:rw,nosuid,noexec,size=16m",
        "--env-file",
        join(root, "migrate.env"),
        ...ca,
        image,
        "node",
        "infra/aws/migrate.mjs",
      ]);
      assert.equal(JSON.parse(migration).event, "cloud_migration_complete");
      await docker(["volume", "create", id + "-media"]);
      mediaVolume = true;
      await docker([
        "run",
        "--rm",
        "--network",
        "none",
        "--user",
        "0:0",
        "--mount",
        "type=volume,src=" + id + "-media,dst=/data",
        image,
        "node",
        "-e",
        `require("node:fs").chownSync("/data",1000,1000)`,
      ]);
      await docker([
        "run",
        "-d",
        "--name",
        app,
        "--network",
        id,
        "--read-only",
        "--tmpfs",
        "/tmp:rw,nosuid,noexec,size=16m",
        "--mount",
        "type=volume,src=" + id + "-media,dst=/data",
        "--env-file",
        join(root, "app.env"),
        ...ca,
        image,
      ]);
      application = true;
      let live = false;
      for (let i = 0; i < 60; i++) {
        try {
          await docker([
            "exec",
            app,
            "node",
            "-e",
            "fetch('http://127.0.0.1:3001/api/v1/health/ready').then(async r=>{if(!r.ok||(await r.json()).status!=='ready')process.exit(1)})",
          ]);
          live = true;
          break;
        } catch {
          await pause();
        }
      }
      assert.ok(live, "Product readiness over real verified database TLS");
      const verified = await docker([
        "exec",
        app,
        "node",
        "--input-type=module",
        "-e",
        `
      import assert from 'node:assert/strict'; import { request } from 'node:http'; import { writeFile, readFile } from 'node:fs/promises'; import { randomUUID } from 'node:crypto';
      assert.equal(process.getuid(),1000); assert.equal(process.env.GAIA_DB_MASTER_SECRET,undefined);
      assert.equal(process.env.STRIPE_SECRET_KEY,undefined,'IMAGE_WEB_SECRET_KEY'); assert.equal(process.env.STRIPE_WEBHOOK_SECRET,undefined,'IMAGE_WEB_WEBHOOK_SECRET');
      await writeFile('/data/media-test','fixture'); assert.equal(await readFile('/data/media-test','utf8'),'fixture');
      const r=await new Promise((done,reject)=>{const q=request('http://127.0.0.1:3001/api/v1/auth/bootstrap',{headers:{Host:new URL(process.env.GAIA_PUBLIC_ORIGIN).host,'X-Gaia-Origin':process.env.GAIA_ORIGIN_TOKEN}},res=>{let b='';res.on('data',c=>b+=c);res.on('end',()=>done({status:res.statusCode,body:JSON.parse(b),cookies:res.headers['set-cookie']}));});q.on('error',reject);q.end();});
      assert.equal(r.status,200); assert.equal(r.body.deployment,'web'); assert.equal(r.body.registrationOpen,true); assert(r.cookies.every(c=>c.includes('Secure')));
      const invoke=(path,method,body,headers={})=>new Promise((done,reject)=>{
        const q=request('http://127.0.0.1:3001/api/v1'+path,{method,headers:{Host:new URL(process.env.GAIA_PUBLIC_ORIGIN).host,'X-Gaia-Origin':process.env.GAIA_ORIGIN_TOKEN,Origin:process.env.GAIA_PUBLIC_ORIGIN,'Content-Type':'application/json',...headers}},res=>{let b='';res.on('data',c=>b+=c);res.on('end',()=>done({status:res.statusCode,body:JSON.parse(b)}));});q.on('error',reject);q.end(body ? JSON.stringify(body) : undefined);
      });
      const authHeaders={Cookie:r.cookies[0].split(';')[0],'X-CSRF-Token':r.body.csrfToken,'Idempotency-Key':randomUUID(),'X-Gaia-Bootstrap-Token':process.env.GAIA_BOOTSTRAP_TOKEN};
      const owner=await invoke('/auth/register','POST',{name:'Image Owner',email:'image-owner@example.invalid',password:'An-isolated-image-password-2026!',workspaceName:'Image workspace'},authHeaders);assert.equal(owner.status,201,'IMAGE_WEB_REGISTER');
      const login=await invoke('/auth/login','POST',{email:'image-owner@example.invalid',password:'An-isolated-image-password-2026!'},authHeaders);assert.equal(login.status,200,'IMAGE_WEB_LOGIN');
      const headers={Authorization:'Bearer '+login.body.accessToken,'Idempotency-Key':randomUUID()},base='/workspaces/'+owner.body.workspaceId;
      const billing=await invoke(base+'/billing','GET',undefined,headers);assert.equal(billing.status,200,'IMAGE_WEB_BILLING');assert.equal(billing.body.mode,'unconfigured','IMAGE_WEB_MODE');assert.equal(billing.body.amountMinor,'7990','IMAGE_WEB_AMOUNT');assert.equal(billing.body.interval,'month','IMAGE_WEB_INTERVAL');assert.equal(billing.body.publishingAllowed,false,'IMAGE_WEB_ENTITLEMENT');
      const premium=await invoke(base+'/campaigns','POST',{name:'Blocked unpaid work',objective:'awareness',channel:'undecided',budgetMinor:'1000',currency:'BRL',audience:'Adult fixture',notes:'',startsOn:null,endsOn:null},headers);assert.equal(premium.status,409,'IMAGE_WEB_PREMIUM_STATUS');assert.equal(premium.body.code,'BILLING_NOT_CONFIGURED','IMAGE_WEB_PREMIUM_CODE');
      console.log('compiled-image-product-tls-and-web-bootstrap-verified');
    `,
      ]);
      assert.equal(
        verified,
        "compiled-image-product-tls-and-web-bootstrap-verified"
      );
      await docker(["restart", app]);
      await docker([
        "exec",
        app,
        "node",
        "-e",
        `require("assert/strict").equal(require("fs").readFileSync("/data/media-test","utf8"),"fixture")`,
      ]);
    } finally {
      // Only resources created by this test; never remove user databases/volumes.
      if (application) await docker(["rm", "-f", "-v", app]);
      if (database) await docker(["rm", "-f", "-v", db]);
      if (mediaVolume) await docker(["volume", "rm", id + "-media"]);
      if (network) await docker(["network", "rm", id]);
      await rm(root, { recursive: true, force: true });
    }
  }
);
