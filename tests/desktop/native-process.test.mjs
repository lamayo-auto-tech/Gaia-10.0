import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile, mkdir, symlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  readStartupHints,
  nativeCommand,
  nativeEnvironment,
  NativeCommandError,
  safeStartupDiagnostic,
  startupErrorCode,
  classifyStartupFailure,
  startupGuidance,
  sameNativeCluster,
} from "../../desktop/native-process.mjs";
test("native cluster identity checks live PID bytes, port and installation tag without decoding Windows paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-cluster-identity-"));
  try {
    const data = join(root, "Dados com espaços"),
      alias = join(root, "alias"),
      other = join(root, "other"),
      file = join(root, "file");
    const cluster = "bff93b8d-5a27-4fdc-9441-7e1265f1c20e",
      port = 54321;
    await mkdir(data);
    await mkdir(other);
    await writeFile(file, "fixture");
    // Deliberately include a non-UTF8 path byte; compare raw bytes, never guess a codec.
    const pid = Buffer.concat([
      Buffer.from("24680\nC:/Dados com espa"),
      Buffer.from([0xe7]),
      Buffer.from("os\n1800000000\n54321\nready\n"),
    ]);
    await writeFile(join(data, "postmaster.pid"), pid);
    await writeFile(
      join(other, "postmaster.pid"),
      Buffer.from("13579\nother\n1800000000\n54321\nready\n")
    );
    await symlink(
      data,
      alias,
      process.platform === "win32" ? "junction" : "dir"
    );
    const observation = {
      pid_file_hex: pid.toString("hex"),
      cluster_id_hex: Buffer.from(cluster).toString("hex"),
    };
    assert.equal(
      await sameNativeCluster(data, cluster, port, observation),
      true
    );
    assert.equal(
      await sameNativeCluster(alias, cluster, port, observation),
      true
    );
    assert.equal(
      await sameNativeCluster(other, cluster, port, observation),
      false
    );
    assert.equal(
      await sameNativeCluster(data, cluster, 54322, observation),
      false
    );
    assert.equal(
      await sameNativeCluster(data, cluster, port, {
        ...observation,
        cluster_id_hex: "00",
      }),
      false
    );
    assert.equal(
      await sameNativeCluster(data, cluster, port, {
        ...observation,
        pid_file_hex: "bad",
      }),
      false
    );
    assert.equal(await sameNativeCluster(data, cluster, port, null), false);
    assert.equal(
      await sameNativeCluster(file, cluster, port, observation),
      false
    );
    assert.equal(
      await sameNativeCluster(
        join(root, "missing"),
        cluster,
        port,
        observation
      ),
      false
    );
    await writeFile(join(data, "postmaster.pid"), Buffer.alloc(65537));
    assert.equal(
      await sameNativeCluster(data, cluster, port, observation),
      false
    );
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
test("native launcher reports command exits without treating interruption as success", async () => {
  assert.equal(
    await nativeCommand(process.execPath, ["-e", "process.exit(0)"], {
      step: "start",
    }),
    0
  );
  assert.equal(
    await nativeCommand(process.execPath, ["-e", "process.exit(3)"], {
      step: "status",
      allowed: [0, 3],
    }),
    3
  );
  await assert.rejects(
    nativeCommand(process.execPath, ["-e", "process.exit(1)"], {
      step: "start",
    }),
    e =>
      e.message === "DESKTOP_POSTGRES_START_FAILED" &&
      e.diagnostic.exitCode === 1 &&
      e.diagnostic.reason === "EXIT"
  );
  await assert.rejects(
    nativeCommand(process.execPath, ["-e", "setTimeout(()=>{},10000)"], {
      step: "start",
      timeoutMs: 100,
    }),
    e => e.diagnostic.reason === "TIMEOUT"
  );
  const dir = await mkdtemp(join(tmpdir(), "gaia-native-command-"));
  try {
    await assert.rejects(
      nativeCommand(join(dir, "missing.exe"), [], { step: "init" }),
      e =>
        e.diagnostic.reason === "MISSING_BINARY" &&
        e.diagnostic.stage === "init"
    );
  } finally {
    await rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
test("native launcher does not wait on inherited output from a server descendant", async () => {
  const script =
    'const {spawn}=require("node:child_process");const child=spawn(process.execPath,["-e","setTimeout(()=>{},1600)"],{stdio:["ignore",process.stdout,process.stderr]});child.unref();process.exit(0);';
  const before = Date.now();
  await nativeCommand(process.execPath, ["-e", script], {
    step: "start",
    timeoutMs: 1000,
  });
  assert(Date.now() - before < 1000);
  const oldStart = Date.now();
  await new Promise((resolve, reject) =>
    execFile(process.execPath, ["-e", script], { timeout: 5000 }, error =>
      error ? reject(error) : resolve()
    )
  );
  // Windows closes the captured pipe with the parent; POSIX keeps the
  // descendant's inherited descriptors open. Both must keep nativeCommand fast.
  if (process.platform !== "win32") assert(Date.now() - oldStart >= 1400);
  else assert(Date.now() - oldStart < 1400);
});
test("native environment removes PostgreSQL overrides and chooses the Windows command interpreter", () => {
  const original = {
    PATH: "unchanged",
    SystemRoot: "C:\\Windows",
    COMSPEC: "C:\\old-tool\\cmd.exe",
    pgoptions: "private",
    PGPASSWORD: "private",
    PGHOST: "foreign",
    PGSERVICEFILE: "private",
    OTHER: "kept",
  };
  const env = nativeEnvironment(original, "win32");
  assert.equal(env.ComSpec, "C:\\Windows\\System32\\cmd.exe");
  assert.equal(env.COMSPEC, undefined);
  assert.equal(env.PGPASSWORD, undefined);
  assert.equal(env.pgoptions, undefined);
  assert.equal(env.PGHOST, undefined);
  assert.equal(env.PGSERVICEFILE, undefined);
  assert.equal(env.PATH, "unchanged");
  assert.equal(original.PGPASSWORD, "private");
  assert.equal(nativeEnvironment({ PATH: "same" }, "linux").PATH, "same");
});
test("diagnostics exclude paths, arguments, error messages and secret values", () => {
  const report = safeStartupDiagnostic(
    new Error("private-password postgresql://private/path"),
    "0.2.1"
  );
  assert.equal(report.code, "DESKTOP_START_FAILED");
  assert(!JSON.stringify(report).includes("private"));
  assert(!JSON.stringify(report).includes("postgresql://"));
  const dll = safeStartupDiagnostic(
    new NativeCommandError("start", "MISSING_RUNTIME", -1073741515),
    "0.2.1",
    "win32",
    "x64"
  );
  assert.equal(dll.command.windowsStatus, "0xC0000135");
  assert(startupGuidance(dll).includes("biblioteca"));
  assert(startupGuidance(dll).includes("Não apague"));
  for (const reason of [
    "ACCESS_DENIED",
    "MISSING_BINARY",
    "INVALID_BINARY",
    "TIMEOUT",
    "EXIT",
  ])
    assert(
      startupGuidance(
        safeStartupDiagnostic(
          new NativeCommandError("status", reason, 1),
          "0.2.1"
        )
      ).length > 50
    );
});

test("startup log classification returns only known hints, without raw log contents", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-startup-hints-"));
  try {
    const file = join(root, "startup.log");
    await writeFile(
      file,
      "private-password C:/Users/private-user/data\nFATAL: could not bind: Address already in use\nPermission denied\n"
    );
    const hints = await readStartupHints(file);
    assert.deepEqual(hints, ["PORT_IN_USE", "ACCESS_DENIED"]);
    const error = new NativeCommandError("start", "EXIT", 1);
    error.startupHints = [...hints, "private-password"];
    const report = safeStartupDiagnostic(error, "0.2.1");
    assert(!JSON.stringify(report).includes("private"));
    assert.deepEqual(report.hints, hints);
    assert(startupGuidance(report).includes("porta"));
    assert.deepEqual(await readStartupHints(join(root, "missing")), []);
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});


test("startup reports use a fixed public vocabulary and reject inherited error code keys", () => {
  for (const message of ["DESKTOP_PRIVATE_TOKEN", "DESKTOP_UNKNOWN_ERROR", "private path"]) {
    const error = new Error(message);
    const report = safeStartupDiagnostic(error, "1.8.0");
    assert.equal(startupErrorCode(error), "DESKTOP_START_FAILED");
    assert.equal(report.code, "DESKTOP_START_FAILED");
    assert.ok(!JSON.stringify(report).includes(message));
  }
  for (const code of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
    const error = Object.assign(new Error("private"), { code });
    assert.equal(classifyStartupFailure(error), "UNCLASSIFIED");
    assert.equal(safeStartupDiagnostic(error, "1.8.0").failureKind, "UNCLASSIFIED");
  }
  const known = new Error("DESKTOP_DATABASE_REQUIRES_RECOVERY");
  assert.equal(startupErrorCode(known), known.message);
  assert.equal(safeStartupDiagnostic(known, "1.8.0").code, known.message);
  assert.equal(classifyStartupFailure({ code: "28P01" }), "DATABASE_AUTH_REJECTED");
  assert.equal(classifyStartupFailure({ code: "08004" }), "SERVICE_UNREACHABLE");
  assert.equal(classifyStartupFailure({ code: "EACCES" }), "ACCESS_DENIED");
  assert.equal(startupErrorCode(null), "DESKTOP_START_FAILED");
});
