import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, writeFile, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir, cpus, totalmem, platform, release } from "node:os";
import { randomUUID } from "node:crypto";
import { performance, monitorEventLoopDelay } from "node:perf_hooks";
import { startDesktop } from "../../desktop/service.mjs";
import { testSecretStore } from "./native-fixture.mjs";
const soakSeconds = Number(process.env.GAIA_SOAK_SECONDS ?? 30);
if (!Number.isInteger(soakSeconds) || soakSeconds < 1 || soakSeconds > 7200)
  throw new Error("INVALID_SOAK_DURATION");
test(
  "authenticated mixed load has bounded latency, coherent versions, controlled overload and stable local recovery",
  { timeout: (soakSeconds + 180) * 1000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "gaia-load-")),
      password = "A-local-load-password-2026!",
      histogram = monitorEventLoopDelay({ resolution: 20 }),
      records = [];
    let service,
      session,
      cookie = "",
      refreshFlight;
    let refreshes = 0;
    let writeCount = 0;
    let httpCount = 0;
    async function request(path, method = "GET", body, extra = {}) {
      if (
        session &&
        !path.startsWith("/auth/") &&
        Date.parse(session.accessExpiresAt) < Date.now() + 60000
      ) {
        if (!refreshFlight)
          refreshFlight = (async () => {
            const proof = await request("/auth/session");
            assert.equal(proof.status, 200, "Session proof failed");
            const refreshed = await request(
              "/auth/refresh",
              "POST",
              {},
              { "X-CSRF-Token": proof.body.csrfToken }
            );
            assert.equal(refreshed.status, 200, "Session refresh failed");
            session = refreshed.body;
            refreshes++;
          })().finally(() => {
            refreshFlight = undefined;
          });
        await refreshFlight;
      }
      httpCount++;
      const begin = performance.now(),
        r = await fetch(service.origin + "/api/v1" + path, {
          method,
          headers: {
            Origin: service.origin,
            Cookie: cookie,
            ...(session
              ? { Authorization: "Bearer " + session.accessToken }
              : {}),
            ...(body === undefined
              ? {}
              : { "Content-Type": "application/json" }),
            "Idempotency-Key": randomUUID(),
            ...extra,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      for (const c of r.headers.getSetCookie()) {
        const name = c.split("=")[0];
        cookie = cookie
          .split("; ")
          .filter(i => !i.startsWith(name + "="))
          .concat(c.split(";")[0])
          .filter(Boolean)
          .join("; ");
      }
      const data = await r.json();
      return {
        status: r.status,
        body: data,
        ms: performance.now() - begin,
        retryAfter: r.headers.get("Retry-After"),
      };
    }
    try {
      service = await startDesktop({
        dataRoot: root,
        secretStore: testSecretStore(),
        postgresRoot: resolve(
          ".local/desktop-downloads/postgres-" +
            (process.platform === "win32" ? "windows" : "linux")
        ),
        postgresToolsRoot: resolve(
          ".local/desktop-downloads/postgres-tools-" +
            (process.platform === "win32" ? "windows" : "linux")
        ),
        staticRoot: resolve("dist/public"),
      });
      const b = (await request("/auth/bootstrap")).body,
        registration = await request(
          "/auth/register",
          "POST",
          {
            name: "Load Owner",
            email: "load@example.invalid",
            password,
            workspaceName: "Load Space",
          },
          {
            "X-CSRF-Token": b.csrfToken,
            "X-Gaia-Bootstrap-Token": service.bootstrapToken,
          }
        );
      assert.equal(registration.status, 201);
      const ws = registration.body.workspaceId;
      session = (
        await request(
          "/auth/login",
          "POST",
          { email: "load@example.invalid", password },
          { "X-CSRF-Token": b.csrfToken }
        )
      ).body;
      const base = "/workspaces/" + ws;
      const input = {
        name: "Load draft",
        objective: "traffic",
        channel: "undecided",
        budgetMinor: "5000",
        currency: "BRL",
        audience: "Load fixture",
        notes: "",
        startsOn: null,
        endsOn: null,
      };
      const draft = await request(base + "/campaigns", "POST", input);
      assert.equal(draft.status, 201);
      let version = draft.body.version;
      histogram.enable();
      const before = process.memoryUsage(),
        peak = { rss: before.rss, heapUsed: before.heapUsed };
      async function mixed(index) {
        const mode = index % 10;
        if (mode === 0) {
          const current = await request(base + "/campaigns");
          if (current.status === 503) return current;
          assert.equal(current.status, 200);
          current.body = current.body.items.find(r => r.id === draft.body.id);
          assert(current.body);
          const result = await request(
            base + "/campaigns/" + draft.body.id,
            "PUT",
            {
              ...input,
              version: current.body.version,
              notes: "Update " + index,
            }
          );
          if (result.status === 200) {
            writeCount++;
            version = Math.max(version, result.body.version);
          }
          return result;
        }
        return request(
          mode < 3
            ? base + "/policies"
            : mode < 6
              ? base + "/campaigns"
              : mode < 8
                ? base + "/plans"
                : base + "/jobs"
        );
      }
      async function stage(concurrency, count, durationSeconds = 0) {
        const start = performance.now(),
          initialHttpCount = httpCount,
          latencies = [],
          statuses = {};
        let index = 0,
          failure;
        const monitor = globalThis.setInterval(() => {
          const sample = {
            sourceCommit: process.env.GAIA_TEST_COMMIT ?? null,
            at: new Date().toISOString(),
            elapsedSeconds: (performance.now() - start) / 1000,
            concurrency,
            operations: latencies.length,
            statuses: { ...statuses },
            memory: process.memoryUsage(),
            cpuUsageMicroseconds: process.cpuUsage(),
          };
          console.log("SOAK_PROGRESS " + JSON.stringify(sample));
        }, 60000);
        try {
          await Promise.all(
            Array.from({ length: concurrency }, async () => {
              try {
                for (;;) {
                  if (failure) break;
                  const n = index++;
                  if (
                    durationSeconds
                      ? performance.now() - start >= durationSeconds * 1000
                      : n >= count
                  )
                    break;
                  const operationBegin = performance.now();
                  const result = await mixed(n);
                  assert(
                    [200, 409, 503].includes(result.status),
                    JSON.stringify(result)
                  );
                  if (result.status === 503)
                    assert(
                      result.body.code === "QUEUE_FULL" && result.retryAfter
                    );
                  statuses[result.status] = (statuses[result.status] ?? 0) + 1;
                  latencies.push(performance.now() - operationBegin);
                  const m = process.memoryUsage();
                  peak.rss = Math.max(peak.rss, m.rss);
                  peak.heapUsed = Math.max(peak.heapUsed, m.heapUsed);
                }
              } catch (error) {
                failure ??= error;
              }
            })
          );
          if (failure) throw failure;
        } finally {
          globalThis.clearInterval(monitor);
        }
        latencies.sort((a, b) => a - b);
        const seconds = (performance.now() - start) / 1000,
          p = q =>
            latencies[
              Math.min(
                latencies.length - 1,
                Math.ceil(latencies.length * q) - 1
              )
            ];
        records.push({
          concurrency,
          operations: latencies.length,
          httpRequests: httpCount - initialHttpCount,
          seconds,
          operationsPerSecond: latencies.length / seconds,
          httpRequestsPerSecond: (httpCount - initialHttpCount) / seconds,
          latencyScope:
            "Whole mixed operation, including the lookup before an optimistic update",
          p50Ms: p(0.5),
          p95Ms: p(0.95),
          p99Ms: p(0.99),
          statuses,
        });
        assert(p(0.99) < 5000, JSON.stringify(records.at(-1)));
        return records.at(-1);
      }
      for (const concurrency of [10, 50, 100]) await stage(concurrency, 1000);
      await stage(10, 0, soakSeconds);
      const bursts = await Promise.all(
        Array.from({ length: 220 }, () => request(base + "/campaigns"))
      );
      assert(bursts.every(r => [200, 503].includes(r.status)));
      for (const r of bursts.filter(r => r.status === 503))
        assert.equal(r.retryAfter, "1");
      const final = await request(base + "/campaigns");
      assert.equal(final.status, 200);
      final.body = final.body.items.find(r => r.id === draft.body.id);
      assert(final.body);
      assert.equal(final.body.version, 1 + writeCount);
      assert(final.body.version >= version);
      assert.equal((await request("/health/ready")).status, 200);
      assert(peak.heapUsed < 512 * 1024 * 1024);
      histogram.disable();
      const cgroup = await readFile("/sys/fs/cgroup/memory.max", "utf8").catch(
        () => "unavailable"
      );
      const report = {
        generatedAt: new Date().toISOString(),
        sourceCommit: process.env.GAIA_TEST_COMMIT ?? null,
        requestedSoakSeconds: soakSeconds,
        cpuUsageMicroseconds: process.cpuUsage(),
        scope:
          "One native localhost installation; fixture workspace, no provider traffic, no AWS capacity claim",
        machine: {
          os: platform(),
          release: release(),
          cpuModel: cpus()[0]?.model,
          logicalCpus: cpus().length,
          totalMemoryBytes: totalmem(),
          cgroupMemoryLimit: cgroup.trim(),
          node: process.version,
        },
        stages: records,
        overload: {
          requests: bursts.length,
          statuses: bursts.reduce(
            (a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a),
            {}
          ),
        },
        sessionRefreshes: refreshes,
        successfulWrites: writeCount,
        finalVersion: final.body.version,
        memory: { before, peak, after: process.memoryUsage() },
        eventLoop: {
          p95Ms: histogram.percentile(95) / 1e6,
          p99Ms: histogram.percentile(99) / 1e6,
          maxMs: histogram.max / 1e6,
        },
      };
      await mkdir("artifacts/commercial", { recursive: true });
      await writeFile(
        "artifacts/commercial/load.json",
        JSON.stringify(report, null, 2) + "\n"
      );
    } finally {
      histogram.disable();
      if (service) await service.stop();
      await rm(root, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    }
  }
);
