import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import {
  loadCloudConfig,
  publicOrigin,
} from "../../server/src/bootstrap/cloud.js";
import { Vault } from "../../server/src/adapters/security/vault.js";
const env = {
  GAIA_PUBLIC_ORIGIN: "https://gaia-example.cloudfront.net",
  GAIA_RUNTIME_SEED: "a".repeat(64),
  GAIA_BOOTSTRAP_TOKEN: "b".repeat(43),
  GAIA_ORIGIN_TOKEN: "c".repeat(43),
  GAIA_DB_HOST: "gaia.abcdefghijkl.us-east-1.rds.amazonaws.com",
  GAIA_DB_CA_FILE: resolve("infra/aws/rds-ca.pem"),
};
test("cloud configuration separates application/authentication roles and stable, purpose-bound keys", () => {
  const c = loadCloudConfig(env),
    copy = loadCloudConfig(env);
  assert.deepEqual(c.security, copy.security);
  assert.equal(new URL(c.config.databaseUrl).username, "gaia_app");
  assert.equal(new URL(c.authUrl).username, "gaia_auth");
  assert.notEqual(
    new URL(c.authUrl).password,
    new URL(c.config.databaseUrl).password
  );
  assert.equal(c.ssl.rejectUnauthorized, true);
  assert.match(c.ssl.ca, /BEGIN CERTIFICATE/);
  assert.notEqual(c.security.keys["cloud-v1"], c.security.authKey);
  const v = new Vault(c.security),
    sealed = v.seal("credential", { account: "fixture" }, "fixture-token");
  assert.equal(
    new Vault(copy.security).open("credential", { account: "fixture" }, sealed),
    "fixture-token"
  );
  assert.throws(() =>
    new Vault(
      loadCloudConfig({ ...env, GAIA_RUNTIME_SEED: "d".repeat(64) }).security
    ).open("credential", { account: "fixture" }, sealed)
  );
});
test("cloud inputs fail closed without revealing secrets or accepting insecure database endpoints", () => {
  for (const patch of [
    { GAIA_RUNTIME_SEED: "bad-secret" },
    { GAIA_BOOTSTRAP_TOKEN: "bad-secret" },
    { GAIA_ORIGIN_TOKEN: env.GAIA_BOOTSTRAP_TOKEN },
    { GAIA_DB_HOST: "localhost" },
    { GAIA_DB_HOST: "rds.amazonaws.com.attacker.example" },
    { GAIA_DB_HOST: "db.example.invalid?sslmode=disable" },
    { GAIA_DB_NAME: "bad/database" },
    { GAIA_DB_CA_FILE: "/nonexistent/ca.pem" },
    { GAIA_DB_CA_FILE: resolve("package.json") },
  ])
    assert.throws(
      () => loadCloudConfig({ ...env, ...patch }),
      error =>
        error instanceof Error &&
        /^CONFIG_[A-Z_]+$/.test(error.message) &&
        !error.message.includes("bad-secret")
    );
  for (const value of [
    "http://gaia.example",
    "https://user:secret@gaia.example",
    "https://gaia.example:8443",
    "https://gaia.example/",
    "https://gaia.example/path",
    "https://gaia.example?x=1",
    "https://127.0.0.1",
    "https://localhost",
  ])
    assert.throws(() => publicOrigin(value));
});
