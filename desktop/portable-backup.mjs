import {
  randomBytes,
  randomUUID,
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  scrypt,
} from "node:crypto";
import { promisify } from "node:util";
import {
  readFile,
  writeFile,
  mkdir,
  rename,
  rm,
  stat,
  readdir,
} from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { migrateAll } from "../scripts/migrate-all.mjs";
import { migrations } from "../server/dist/bootstrap/migrations.js";
import { Vault } from "../server/dist/adapters/security/vault.js";
const derive = promisify(scrypt),
  magic = Buffer.from("GAIA-PORTABLE-1\n"),
  maximum = 128 * 1024 * 1024;
function fail() {
  throw new Error("DESKTOP_PORTABLE_BACKUP_INVALID");
}
async function key(pass, salt) {
  if (typeof pass !== "string" || pass.length < 16 || pass.length > 256) fail();
  return derive(pass, salt, 32, {
    N: 65536,
    r: 8,
    p: 1,
    maxmem: 96 * 1024 * 1024,
  });
}
export async function encryptPortable(payload, pass) {
  const raw = Buffer.from(JSON.stringify(payload));
  if (raw.length > maximum) fail();
  const salt = randomBytes(32),
    nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", await key(pass, salt), nonce);
  cipher.setAAD(magic);
  return Buffer.concat([
    magic,
    salt,
    nonce,
    cipher.update(raw),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}
export async function decryptPortable(bytes, pass) {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length > maximum + 128 ||
    bytes.length < magic.length + 60 ||
    !bytes.subarray(0, magic.length).equals(magic)
  )
    fail();
  try {
    const salt = bytes.subarray(magic.length, magic.length + 32),
      nonce = bytes.subarray(magic.length + 32, magic.length + 44),
      decipher = createDecipheriv("aes-256-gcm", await key(pass, salt), nonce);
    decipher.setAAD(magic);
    decipher.setAuthTag(bytes.subarray(-16));
    return JSON.parse(
      Buffer.concat([
        decipher.update(bytes.subarray(magic.length + 44, -16)),
        decipher.final(),
      ]).toString()
    );
  } catch {
    fail();
  }
}
const identifier = v => {
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(v)) fail();
  return pg.escapeIdentifier(v);
};
const relation = name => {
  const parts = name.split(".");
  if (parts.length !== 2) fail();
  return parts.map(identifier).join(".");
};
const tables = async client =>
  (
    await client.query(
      "SELECT schemaname||'.'||tablename AS name FROM pg_tables WHERE schemaname='gaia_business' OR schemaname='gaia_identity' AND tablename IN ('users','installation','sessions','security_events') OR schemaname='gaia_m0' AND tablename='installation_settings' ORDER BY schemaname,tablename"
    )
  ).rows.map(r => r.name);
export async function activeProfile(root) {
  try {
    const value = JSON.parse(
      await readFile(join(root, "active-profile.json"), "utf8")
    );
    if (
      value.format !== 1 ||
      !/^gaia_restore_[a-f0-9]{32}$/.test(value.database)
    )
      fail();
    return {
      database: value.database,
      profileRoot: join(root, "recovered", value.database),
    };
  } catch (error) {
    if (error?.code === "ENOENT")
      return { database: "gaia_m0", profileRoot: root };
    throw error;
  }
}
/** JSON records are restored only into tables/types from freshly installed migrations. No SQL, DDL or functions are loaded from a backup. */
export function portableRecovery({
  connectionString,
  root,
  profileRoot,
  security,
  secretStore,
  appPassword,
  beforeActivate = async () => {},
}) {
  let needsRestart = false;
  const automaticRoot = join(profileRoot, "backups", "automatic"),
    automaticPass = createHmac(
      "sha256",
      Buffer.from(security.authKey, "base64")
    )
      .update("gaia/local-automatic-backup")
      .digest("hex");
  const automaticId = id => {
    if (
      typeof id !== "string" ||
      !/^\d{4}-\d{2}-\d{2}-[a-f0-9-]{36}\.gaia-auto$/.test(id)
    )
      fail();
    return join(automaticRoot, id);
  };
  const pool = () =>
    new pg.Pool({
      connectionString,
      max: 1,
      connectionTimeoutMillis: 5000,
      query_timeout: 30000,
    });
  const recovery = {
    get needsRestart() {
      return needsRestart;
    },
    async export(pass) {
      if (needsRestart) fail();
      const db = pool(),
        client = await db.connect();
      try {
        await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        const data = {};
        let size = 0;
        for (const name of await tables(client)) {
          const count = (
            await client.query(
              "SELECT count(*)::int AS n FROM " + relation(name)
            )
          ).rows[0].n;
          if (count > 100000) fail();
          const rows = (
            await client.query(
              "SELECT to_jsonb(t) AS row FROM " + relation(name) + " t"
            )
          ).rows.map(r => r.row);
          size += Buffer.byteLength(JSON.stringify(rows));
          if (size > maximum / 2) fail();
          data[name] = rows;
        }
        const ledger = (
          await client.query(
            "SELECT version,checksum FROM gaia_m0.schema_migrations ORDER BY version"
          )
        ).rows;
        const files = [];
        for (const asset of data["gaia_business.media_assets"] ?? []) {
          const file = join(
            profileRoot,
            "media",
            String(asset.workspace_id),
            String(asset.id) + ".asset"
          );
          if (
            !/^[a-f0-9-]{36}$/.test(asset.workspace_id) ||
            !/^[a-f0-9-]{36}$/.test(asset.id)
          )
            fail();
          const info = await stat(file);
          if (info.size > 5242880) fail();
          const bytes = await readFile(file);
          if (
            bytes.length !== asset.bytes ||
            createHash("sha256").update(bytes).digest("hex") !== asset.sha256
          )
            fail();
          size += bytes.length * 1.34;
          if (size > maximum - 1048576) fail();
          files.push({
            workspaceId: asset.workspace_id,
            id: asset.id,
            base64: bytes.toString("base64"),
          });
        }
        await client.query("COMMIT");
        return encryptPortable(
          {
            format: "gaia-portable-1",
            createdAt: new Date().toISOString(),
            ledger,
            data,
            files,
            keyring: {
              activeKeyId: security.activeKeyId,
              keys: security.keys,
              authKey: security.authKey,
            },
          },
          pass
        );
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
        await db.end();
      }
    },
    async restore(bytes, pass, { activate = true } = {}) {
      if (needsRestart) fail();
      const packageData = await decryptPortable(bytes, pass),
        expected = migrations().map(m => ({
          version: m.version,
          checksum: m.checksum,
        }));
      const legacy =
        // Only known historical ledgers with exact migration checksums are accepted.
        // Recovery credentials are deliberately excluded from portable backups.
        ["0017", "0018"].includes(expected.at(-1)?.version) &&
        Array.isArray(packageData?.ledger) &&
        packageData.ledger.length < expected.length &&
        [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].includes(
          packageData.ledger.length
        ) &&
        JSON.stringify(packageData.ledger) ===
          JSON.stringify(expected.slice(0, packageData.ledger.length));
      if (
        packageData?.format !== "gaia-portable-1" ||
        !(
          JSON.stringify(packageData.ledger) === JSON.stringify(expected) ||
          legacy
        ) ||
        !packageData.data ||
        Array.isArray(packageData.data) ||
        !Array.isArray(packageData.files) ||
        packageData.files.length > 10000
      )
        fail();
      const config = { ...security, ...packageData.keyring };
      config.format = 1;
      config.authPassword = security.authPassword;
      config.bootstrapToken = security.bootstrapToken;
      const vault = new Vault(config);
      const name = "gaia_restore_" + randomUUID().replaceAll("-", ""),
        nextRoot = join(root, "recovered", name),
        url = new URL(connectionString),
        masterUrl = new URL(url);
      masterUrl.pathname = "/postgres";
      url.pathname = "/" + name;
      const master = new pg.Pool({
        connectionString: masterUrl.href,
        max: 1,
        connectionTimeoutMillis: 5000,
      });
      let created = false,
        published = false,
        db;
      try {
        await master.query("CREATE DATABASE " + identifier(name));
        created = true;
        await migrateAll(
          url.href,
          appPassword,
          config.authPassword,
          async () => {}
        );
        db = new pg.Pool({
          connectionString: url.href,
          max: 1,
          connectionTimeoutMillis: 5000,
          query_timeout: 30000,
        });
        const client = await db.connect();
        try {
          const names = await tables(client);
          const additions = [
            [9, ["campaign_destinations"]],
            [12, ["metric_observations"]],
            [
              13,
              [
                "ad_accounts",
                "ad_account_grants",
                "ad_inventory_jobs",
                "ad_campaign_inventory",
              ],
            ],
            [
              14,
              [
                "ad_operation_reviews",
                "ad_operations",
                "ad_operation_children",
              ],
            ],
          ];
          additions.push([
            15,
            [
              "native_destinations",
              "native_reviews",
              "native_jobs",
              "native_steps",
              "native_observations",
            ],
          ]);
          additions.push([
            17,
            [
              "billing_installation",
              "billing_accounts",
              "billing_operations",
              "billing_events",
              "billing_audit",
            ],
          ]);
          const missing = new Set(
            legacy
              ? additions.flatMap(([version, added]) =>
                  packageData.ledger.length < version
                    ? added.map(n => "gaia_business." + n)
                    : []
                )
              : []
          );
          if (
            JSON.stringify(Object.keys(packageData.data).sort()) !==
            JSON.stringify(names.filter(n => !missing.has(n)).sort())
          )
            fail();
          for (const name of missing) packageData.data[name] = [];
          if (missing.has("gaia_business.billing_installation"))
            packageData.data["gaia_business.billing_installation"] = (
              await client.query(
                "SELECT * FROM gaia_business.billing_installation"
              )
            ).rows;
          if (legacy && packageData.ledger.length < 10)
            for (const policy of packageData.data["gaia_business.policies"] ??
              [])
              policy.account_daily_caps = [];
          if (legacy && packageData.ledger.length < 16)
            for (const job of packageData.data["gaia_business.native_jobs"] ??
              []) {
              job.available_at = job.created_at;
              job.report_deadline_at = null;
              job.report_polls = 0;
              job.report_failures = 0;
            }
          await client.query("BEGIN");
          await client.query("SET LOCAL session_replication_role='replica'");
          for (const table of names) {
            const rows = packageData.data[table];
            if (
              !Array.isArray(rows) ||
              rows.length > 100000 ||
              rows.some(r => !r || typeof r !== "object" || Array.isArray(r))
            )
              fail();
            await client.query("DELETE FROM " + relation(table));
          }
          for (const table of names) {
            const rows = packageData.data[table];
            for (let i = 0; i < rows.length; i += 200)
              await client.query(
                "INSERT INTO " +
                  relation(table) +
                  " SELECT * FROM jsonb_populate_recordset(NULL::" +
                  relation(table) +
                  ",$1::jsonb)",
                [JSON.stringify(rows.slice(i, i + 200))]
              );
          }
          await client.query(
            "SELECT setval('gaia_business.metric_collection_sequence',greatest(coalesce((SELECT max(collection_sequence) FROM gaia_business.metric_observations),0)+1,1),false)"
          );
          // Rebuild known foreign keys to validate every restored reference, including cyclic ones.
          const fks = (
            await client.query(
              "SELECT n.nspname AS schema,t.relname AS table,c.conname,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE c.contype='f' AND n.nspname IN ('gaia_business','gaia_identity') ORDER BY n.nspname,t.relname,c.conname"
            )
          ).rows;
          for (const fk of fks) {
            await client.query(
              "ALTER TABLE " +
                relation(fk.schema + "." + fk.table) +
                " DROP CONSTRAINT " +
                identifier(fk.conname)
            );
            await client.query(
              "ALTER TABLE " +
                relation(fk.schema + "." + fk.table) +
                " ADD CONSTRAINT " +
                identifier(fk.conname) +
                " " +
                fk.definition
            );
          }
          await client.query("SET LOCAL session_replication_role='origin'");
          // A restored financial snapshot cannot authorize new spending. Stripe must be reconciled again by the web backend.
          await client.query(
            "UPDATE gaia_business.billing_installation SET mode='disabled',epoch=gen_random_uuid()"
          );
          await client.query(
            "UPDATE gaia_business.billing_accounts SET snapshot_epoch=NULL,verified_at=NULL,needs_sync=true,generation=generation+1,lease_token=NULL,lease_until=NULL"
          );
          await client.query(
            "UPDATE gaia_business.billing_operations SET state=CASE WHEN state='sending' THEN 'uncertain' ELSE state END,lease_token=NULL,lease_until=NULL"
          );
          await client.query(
            "UPDATE gaia_business.billing_events SET lease_token=NULL,lease_until=NULL"
          );
          if (legacy)
            await client.query(
              "UPDATE gaia_business.campaign_plans SET blueprint=blueprint"
            );
          for (const row of (
            await client.query(
              "SELECT * FROM gaia_business.ad_operation_reviews"
            )
          ).rows) {
            vault.open(
              "ad-operation-review",
              {
                workspaceId: row.workspace_id,
                reviewId: row.id,
                userId: row.actor_id,
                sessionId: row.session_id,
              },
              row.envelope
            );
          }
          for (const row of (
            await client.query("SELECT * FROM gaia_business.native_reviews")
          ).rows)
            vault.open(
              "native-review",
              {
                workspaceId: row.workspace_id,
                reviewId: row.id,
                userId: row.actor_id,
                sessionId: row.session_id,
              },
              row.envelope
            );
          await client.query(
            "UPDATE gaia_business.native_reviews SET consumed_at=coalesce(consumed_at,clock_timestamp())"
          );
          await client.query(
            "UPDATE gaia_business.native_jobs SET state=CASE WHEN state='running' THEN 'uncertain' ELSE 'cancelled' END,code='RESTORED_REQUIRES_REVIEW',lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE state IN ('queued','running')"
          );
          await client.query(
            "UPDATE gaia_business.native_steps SET state='uncertain',updated_at=clock_timestamp() WHERE state='sending'"
          );
          await client.query(
            "UPDATE gaia_business.ad_operation_reviews SET consumed_at=coalesce(consumed_at,clock_timestamp())"
          );
          await client.query(
            "UPDATE gaia_identity.sessions SET revoked_at=coalesce(revoked_at,now())"
          );
          await client.query(
            "UPDATE gaia_business.policies SET kill_switch=true,autonomy='L1',version=version+1"
          );
          await client.query(
            "UPDATE gaia_m0.installation_settings SET global_kill_switch=true,version=version+1"
          );
          await client.query(
            "UPDATE gaia_business.ad_inventory_jobs SET state='failed',code='SESSION_EXPIRED',lease_token=NULL,lease_until=NULL,completed_at=clock_timestamp() WHERE state IN ('queued','running')"
          );
          await client.query(
            "UPDATE gaia_business.marketing_jobs SET state=CASE WHEN state='running' THEN 'uncertain' ELSE 'cancelled' END,code='RESTORED_REQUIRES_REVIEW',lease_token=NULL,lease_until=NULL WHERE state IN ('queued','running')"
          );
          await client.query(
            "UPDATE gaia_business.marketing_steps SET state='uncertain',code='RESTORED_REQUIRES_REVIEW' WHERE state='sending'"
          );
          await client.query(
            "UPDATE gaia_business.campaign_plans SET state='attention',version=version+1 WHERE state IN ('publishing','active')"
          );
          await client.query(
            "UPDATE gaia_business.ai_calls SET state='unknown' WHERE state='pending'"
          );
          await client.query(
            "UPDATE gaia_business.channel_approvals SET state='revoked' WHERE state='pending'"
          );
          await client.query(
            "UPDATE gaia_business.message_reviews SET consumed_at=coalesce(consumed_at,now())"
          );
          await client.query(
            "UPDATE gaia_business.notifications SET state=CASE WHEN state='sending' THEN 'uncertain' ELSE 'cancelled' END,code='RESTORED_REQUIRES_REVIEW',lease_token=NULL,lease_until=NULL WHERE state IN ('queued','sending')"
          );
          for (const row of (
            await client.query(
              "SELECT workspace_id,id,phone FROM gaia_business.contacts"
            )
          ).rows)
            vault.open(
              "contact-phone",
              { workspaceId: row.workspace_id, id: row.id },
              row.phone
            );
          const owner = (
            await client.query(
              "SELECT owner_user_id FROM gaia_identity.installation WHERE id=1"
            )
          ).rows[0];
          if (!owner?.owner_user_id) fail();
          const noOwner = (
            await client.query(
              "SELECT 1 FROM gaia_business.workspaces w WHERE NOT EXISTS(SELECT 1 FROM gaia_business.memberships m WHERE m.workspace_id=w.id AND m.role='owner') LIMIT 1"
            )
          ).rowCount;
          if (noOwner) fail();
          for (const row of (
            await client.query(
              "SELECT c.*,i.provider FROM gaia_business.credentials c JOIN gaia_business.integrations i ON i.workspace_id=c.workspace_id AND i.id=c.integration_id"
            )
          ).rows)
            vault.open(
              "credential",
              {
                workspaceId: row.workspace_id,
                integrationId: row.integration_id,
                credentialId: row.id,
                provider: row.provider,
                version: row.version,
              },
              row.envelope
            );
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK").catch(() => {});
          throw error;
        } finally {
          client.release();
        }
        await mkdir(nextRoot, { recursive: true, mode: 0o700 });
        await writeFile(
          join(nextRoot, "security.dpapi"),
          await secretStore.encrypt(JSON.stringify(config)),
          { mode: 0o600, flag: "wx" }
        );
        const assets = packageData.data["gaia_business.media_assets"];
        if (packageData.files.length !== assets.length) fail();
        const seen = new Set();
        for (const item of packageData.files) {
          if (
            !item ||
            typeof item.base64 !== "string" ||
            item.base64.length > 7 * 1024 * 1024 ||
            !/^[a-f0-9-]{36}$/.test(item.workspaceId) ||
            !/^[a-f0-9-]{36}$/.test(item.id) ||
            seen.has(item.workspaceId + item.id)
          )
            fail();
          seen.add(item.workspaceId + item.id);
          const asset = assets.find(
              a => a.workspace_id === item.workspaceId && a.id === item.id
            ),
            data = Buffer.from(item.base64, "base64");
          if (
            !asset ||
            data.length !== asset.bytes ||
            data.toString("base64") !== item.base64 ||
            createHash("sha256").update(data).digest("hex") !== asset.sha256
          )
            fail();
          await mkdir(join(nextRoot, "media", item.workspaceId), {
            recursive: true,
            mode: 0o700,
          });
          await writeFile(
            join(nextRoot, "media", item.workspaceId, item.id + ".asset"),
            data,
            { mode: 0o600, flag: "wx" }
          );
        }
        if (!activate)
          return { restored: false, restartRequired: false, validated: true };
        await beforeActivate();
        const pending = join(root, "active-profile-" + randomUUID() + ".tmp");
        await writeFile(
          pending,
          JSON.stringify({ format: 1, database: name }) + "\n",
          { mode: 0o600, flag: "wx" }
        );
        await rename(pending, join(root, "active-profile.json"));
        published = true;
        needsRestart = true;
        return { restored: true, restartRequired: true };
      } finally {
        if (db) await db.end();
        if (created && !published) {
          await master
            .query("DROP DATABASE " + identifier(name))
            .catch(() => {});
          await rm(nextRoot, { recursive: true, force: true });
        }
        await master.end();
      }
    },
    async listAutomatic() {
      const names = await readdir(automaticRoot).catch(error => {
        if (error?.code === "ENOENT") return [];
        throw error;
      });
      const items = [];
      for (const id of names
        .filter(n => /^\d{4}-\d{2}-\d{2}-[a-f0-9-]{36}\.gaia-auto$/.test(n))
        .sort()
        .reverse()) {
        try {
          const metadata = JSON.parse(
            await readFile(automaticId(id) + ".json", "utf8")
          );
          const info = await stat(automaticId(id));
          if (
            metadata.id === id &&
            metadata.restoreVerified === true &&
            metadata.bytes === info.size
          )
            items.push({
              id,
              createdAt: metadata.createdAt,
              bytes: metadata.bytes,
              restoreVerified: true,
            });
        } catch {
          /* An incomplete file never becomes a restorable listed copy. */
        }
      }
      return { items: items.slice(0, 7) };
    },
    async automatic() {
      if (needsRestart) return;
      const existing = await recovery.listAutomatic();
      if (
        existing.items.some(
          i => Date.now() - Date.parse(i.createdAt) < 24 * 3600000
        )
      )
        return;
      const bytes = await recovery.export(automaticPass);
      await recovery.restore(bytes, automaticPass, { activate: false });
      await mkdir(automaticRoot, { recursive: true, mode: 0o700 });
      const id =
          new Date().toISOString().slice(0, 10) +
          "-" +
          randomUUID() +
          ".gaia-auto",
        file = automaticId(id);
      await writeFile(file, bytes, { mode: 0o600, flag: "wx" });
      const persisted = await readFile(file);
      if (
        createHash("sha256").update(bytes).digest("hex") !==
        createHash("sha256").update(persisted).digest("hex")
      )
        fail();
      await writeFile(
        file + ".json",
        JSON.stringify({
          id,
          createdAt: new Date().toISOString(),
          bytes: bytes.length,
          restoreVerified: true,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        }) + "\n",
        { mode: 0o600, flag: "wx" }
      );
      const names = (await readdir(automaticRoot))
        .filter(n => /^\d{4}-\d{2}-\d{2}-[a-f0-9-]{36}\.gaia-auto$/.test(n))
        .sort()
        .reverse();
      for (const old of names.slice(7)) {
        await rm(automaticId(old));
        await rm(automaticId(old) + ".json", { force: true });
      }
    },
    async restoreAutomatic(id) {
      const listed = await recovery.listAutomatic();
      if (!listed.items.some(i => i.id === id)) fail();
      const file = automaticId(id),
        metadata = JSON.parse(await readFile(file + ".json", "utf8")),
        bytes = await readFile(file);
      if (
        bytes.length > maximum + 128 ||
        bytes.length !== metadata.bytes ||
        createHash("sha256").update(bytes).digest("hex") !== metadata.sha256
      )
        fail();
      return recovery.restore(bytes, automaticPass);
    },
  };
  return recovery;
}
