import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  classifyStartupFailure,
  safeStartupDiagnostic,
  startupGuidance,
  NativeCommandError
} from "../../desktop/native-process.mjs";

const read=relative=>readFileSync(new URL("../../"+relative,import.meta.url),"utf8");
const main=read("desktop/main.mjs");
const service=read("desktop/service.mjs");

test("diagnostic reports allowlisted initialization phase, never user-controlled paths",()=>{
  const privateError=Object.assign(new Error("postgresql://secret/password at C:/Users/Sensitive"),{code:"ECONNREFUSED"});
  const report=safeStartupDiagnostic(privateError,"1.4.0","win32","x64","db_connect");
  assert.equal(report.code,"DESKTOP_START_FAILED");
  assert.equal(report.stage,"db_connect");
  assert.equal(report.failureKind,"SERVICE_UNREACHABLE");
  assert.match(startupGuidance(report),/conectar com seguranca ao banco/);
  assert.doesNotMatch(JSON.stringify(report),/secret|Sensitive|postgresql:\/\/|C:\//);
  const bogus=safeStartupDiagnostic(privateError,"1.4.0","win32","x64","C:/Users/private");
  assert.equal(bogus.stage,"unknown");
  assert.doesNotMatch(JSON.stringify(bogus),/private/);
});

test("error codes are whitelisted, with no SQL or file-system paths copied to the clipboard",()=>{
  for(const [code,expected] of [
    ["ENOENT","FILE_MISSING"],
    ["EACCES","ACCESS_DENIED"],
    ["ENOSPC","DISK_FULL"],
    ["EADDRINUSE","PORT_IN_USE"],
    ["ERR_MODULE_NOT_FOUND","PACKAGE_INCOMPLETE"],
    ["28P01","DATABASE_AUTH_REJECTED"],
    ["42P01","DATABASE_SCHEMA_ERROR"],
    ["some-secret-string","UNCLASSIFIED"]
  ]){
    const err=Object.assign(new Error("secret-private-string"),{code,path:"C:/Users/private"});
    const report=safeStartupDiagnostic(err,"1.4.0","win32","x64","db_migrate");
    assert.equal(report.failureKind,expected);
    assert.doesNotMatch(JSON.stringify(report),/secret-private-string|C:\/Users\/private/);
    assert.equal(classifyStartupFailure(err),expected);
  }
  const fake=Object.assign(new Error("ERROR"),{failureKind:"SensitiveProfileSecret",code:"EACCES"});
  assert.equal(safeStartupDiagnostic(fake,"1.4.0").failureKind,"ACCESS_DENIED");
});

test("original Postgres exit reason, exit code and safe hints remain available",()=>{
  const e=new NativeCommandError("start","MISSING_RUNTIME",-1073741515);
  const report=safeStartupDiagnostic(e,"1.4.0","win32","x64","db_start");
  assert.equal(report.stage,"db_start");
  assert.equal(report.command.windowsStatus,"0xC0000135");
  assert.equal(report.command.reason,"MISSING_RUNTIME");
  assert.match(startupGuidance(report),/biblioteca/);
});

test("Electron passes startup phase handler to desktop service and saves report without raw error",()=>{
  assert.match(main,/let startupStage = "unknown"/);
  assert.match(main,/onStage: stage => \{ startupStage = stage; \}/);
  assert.match(main,/safeStartupDiagnostic\(error, app\.getVersion\(\), process\.platform, process\.arch, startupStage\)/);
  assert.doesNotMatch(main,/clipboard\.writeText\(error\.stack\)/);
  for(const stage of ["db_credentials","db_init","db_version","db_start","db_connect","db_migrate","services","web_server"]){
    assert.ok(service.includes('onStage("'+stage+'")'),"Missing service stage "+stage);
  }
  assert.match(service,/sanitized\.failureKind = classifyStartupFailure\(error\)/);
  assert.match(main,/diagnostico-inicializacao\.json/);
});
