import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../../server/src/bootstrap/config.js";

const local = "postgresql://test:test@localhost:5432/gaia_test";
test("missing database configuration fails without a fallback", () =>
  assert.throws(() => loadConfig({}), /CONFIG_DATABASE_URL_REQUIRED/));
test("invalid or remote connection inputs fail without echoing their values", () => {
  for (const value of [
    "secret-input",
    "https://private.invalid",
    "postgres://user:secret@private.invalid/data",
    `${local}?sslmode=disable`,
  ]) {
    assert.throws(
      () => loadConfig({ DATABASE_URL: value }),
      error =>
        error instanceof Error &&
        error.message === "CONFIG_DATABASE_URL_INVALID"
    );
  }
});
test("local validated configuration and bounded operational numbers", () => {
  assert.equal(loadConfig({ DATABASE_URL: local }).port, 3001);
  for (const value of ["", "0", "-1", "65536", "12.5", "not-a-port"])
    assert.throws(() => loadConfig({ DATABASE_URL: local, PORT: value }));
  assert.throws(() =>
    loadConfig({ DATABASE_URL: local, DB_TIMEOUT_MS: "99999" })
  );
  assert.throws(() =>
    loadConfig({ DATABASE_URL: local, DB_TLS_MODE: "insecure" })
  );
  assert.throws(() => loadConfig({ DATABASE_URL: local, LOG_LEVEL: "trace" }));
});
