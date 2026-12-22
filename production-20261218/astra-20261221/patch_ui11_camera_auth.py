#!/usr/bin/env python3
"""UI11 2026-12-22: camera mobile preview ok, Perguntar ao Astra HTTP 401.

Root cause: chat request() sends the logged-in session as
Authorization: Bearer <sessionStorage gaia_session_token> plus
credentials=same-origin, while the inline Astra-tools api() sent neither.
Fix the camera/tool api(), its run polling, and the OpenHands executable
button fetch to reuse exactly that same session. Error text names cause
and next step in PT/EN instead of a bare HTTP status.
"""
import pathlib
import shutil
import time

IDX = pathlib.Path("/opt/pandora-one/ui-v1/index.html")
TOOLS = pathlib.Path("/opt/pandora-one/ui-v1/astra-tools.js")
APP = pathlib.Path("/opt/pandora-one/current/app.py")
GATEWAY = pathlib.Path("/opt/gaia-public-portal/gateway.py")

backup = pathlib.Path(
    "/root/backup-ui11-camera-auth-" + time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
)
backup.mkdir(parents=True, exist_ok=True)
for path in (IDX, TOOLS, APP, GATEWAY):
    if path.exists():
        shutil.copy2(path, backup / path.name)
print("backup", backup)

OLD_API = """  async function api(path, body) {
    var r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok || d.success === false) throw new Error(d.message || d.error || ("HTTP " + r.status));
    return d;
  }"""

NEW_API = """  function authHeaders(extra) {
    var headers = Object.assign({ "Accept": "application/json" }, extra || {});
    var token = null;
    try { token = sessionStorage.getItem("gaia_session_token"); } catch (e) {}
    if (typeof token === "string" && /^[A-Za-z0-9._-]{20,4096}$/.test(token) && !headers.Authorization) {
      headers.Authorization = "Bearer " + token;
    }
    return headers;
  }
  function apiError(status, d) {
    var server = (d && (d.message || d.error)) || "";
    if (status === 401) {
      return lang() === "en"
        ? "Your logged-in session was not recognized for the camera. Next step: reload this page; if it continues, sign out and sign in again, then tap Ask Astra."
        : "Sua sessão logada não foi reconhecida na câmera. Próximo passo: recarregue esta página; se continuar, saia e entre novamente, depois toque em Perguntar ao Astra.";
    }
    if (status === 403) {
      return lang() === "en"
        ? "This account does not have permission for this Astra tool. Next step: check your plan or sign in with the account that has access."
        : "Esta conta não tem permissão para esta ferramenta do Astra. Próximo passo: confira seu plano ou entre com a conta que tem acesso.";
    }
    if (status === 429) {
      return lang() === "en"
        ? "Your plan limit was reached. Next step: wait for the reset or upgrade your plan."
        : "O limite do seu plano foi atingido. Próximo passo: aguarde o reset ou faça upgrade do plano.";
    }
    if (server) return server;
    return lang() === "en"
      ? "The server returned error " + status + ". Next step: try again in a moment."
      : "O servidor retornou o erro " + status + ". Próximo passo: tente de novo em instantes.";
  }
  async function api(path, body) {
    var r;
    try {
      r = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(body || {})
      });
    } catch (e) {
      throw new Error(lang() === "en"
        ? "Could not connect to the camera service. Next step: check your connection and tap Ask Astra again."
        : "Não foi possível conectar ao serviço da câmera. Próximo passo: confira sua conexão e toque em Perguntar ao Astra de novo.");
    }
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok || d.success === false) throw new Error(apiError(r.status, d));
    return d;
  }"""

OLD_POLL = '      var r = await fetch("/api/pandora-one/openhands/runs?run_id=" + encodeURIComponent(runId));'
NEW_POLL = (
    '      var r = await fetch("/api/pandora-one/openhands/runs?run_id=" + encodeURIComponent(runId), '
    '{ credentials: "same-origin", cache: "no-store", redirect: "error", headers: authHeaders() });'
)
OLD_POLL_V1 = '      var r = await fetch("/v1/openhands/runs?run_id=" + encodeURIComponent(runId));'

OLD_EXE_FETCH = (
    "        var r=await fetch('/api/pandora-one/astra/tool',{method:'POST',"
    "headers:{'Content-Type':'application/json'},"
    "body:JSON.stringify({kind:'executable',prompt:prompt,lang:lang(),platform:sel.value})});"
)
NEW_EXE_FETCH = (
    "        var _h={'Accept':'application/json','Content-Type':'application/json'};"
    "try{var _tok=sessionStorage.getItem('gaia_session_token');"
    "if(typeof _tok==='string'&&/^[A-Za-z0-9._-]{20,4096}$/.test(_tok))_h.Authorization='Bearer '+_tok;}catch(_e){}"
    "var r=await fetch('/api/pandora-one/astra/tool',{method:'POST',credentials:'same-origin',"
    "cache:'no-store',redirect:'error',headers:_h,"
    "body:JSON.stringify({kind:'executable',prompt:prompt,lang:lang(),platform:sel.value})});"
)


def patch_text(text, label):
    changed = []
    if "function authHeaders(extra)" not in text:
        if OLD_API not in text:
            raise SystemExit(f"anchor api() not found in {label}")
        text = text.replace(OLD_API, NEW_API, 1)
        changed.append("api-auth")
    if OLD_POLL in text:
        text = text.replace(OLD_POLL, NEW_POLL, 1)
        changed.append("poll-auth")
    elif OLD_POLL_V1 in text:
        text = text.replace(OLD_POLL_V1, NEW_POLL, 1)
        changed.append("poll-auth-v1")
    if OLD_EXE_FETCH in text:
        text = text.replace(OLD_EXE_FETCH, NEW_EXE_FETCH, 1)
        changed.append("exe-auth")
    return text, changed


for path in (IDX, TOOLS):
    if not path.exists():
        print(path, "absent")
        continue
    original = path.read_text(encoding="utf-8")
    patched, changed = patch_text(original, str(path))
    if patched != original:
        path.write_text(patched, encoding="utf-8")
    print(path, "changed", ",".join(changed) or "already-patched")

# Backend: the camera/tool handler exists, but do_POST allowed_paths did
# not list it (authenticated calls would 404) and max_body was 32768
# (a real camera frame would 413). Allow exactly those two routes.
app_text = APP.read_text(encoding="utf-8")
app_changed = []
if '"/v1/astra/camera","/v1/astra/tool"' not in app_text:
    anchor = '"/v1/openhands/run",'
    if anchor not in app_text:
        raise SystemExit("anchor allowed_paths openhands/run not found")
    app_text = app_text.replace(
        anchor, anchor + '\n            "/v1/astra/camera","/v1/astra/tool",', 1
    )
    app_changed.append("allowed-paths")
old_max = (
    'max_body = 8_000_000 if self.path == "/v1/files/upload" '
    'else 2_100_000 if self.path == "/v1/voice/transcribe" '
)
new_max = (
    'max_body = 8_000_000 if self.path in ("/v1/files/upload", "/v1/astra/camera") '
    'else 2_100_000 if self.path == "/v1/voice/transcribe" '
    'else 262_144 if self.path == "/v1/astra/tool" '
)
if old_max in app_text:
    app_text = app_text.replace(old_max, new_max, 1)
    app_changed.append("max-body")
elif '"/v1/astra/camera")' not in app_text:
    raise SystemExit("anchor max_body not found")
APP.write_text(app_text, encoding="utf-8")
print(APP, "changed", ",".join(app_changed) or "already-patched")

# Gateway: same 32768 cap sat in front of the backend; a camera frame
# JSON body is larger. Raise only camera/tool, keep every other cap.
gateway_text = GATEWAY.read_text(encoding="utf-8")
gateway_changed = []
old_gw_max = (
    "max_size = 8_000_000 if path.path == '/api/pandora-one/files/upload' "
    "else 2_100_000 if path.path == '/api/pandora-one/voice/transcribe' "
)
new_gw_max = (
    "max_size = 8_000_000 if path.path in ('/api/pandora-one/files/upload', '/api/pandora-one/astra/camera') "
    "else 2_100_000 if path.path == '/api/pandora-one/voice/transcribe' "
    "else 262_144 if path.path == '/api/pandora-one/astra/tool' "
)
if old_gw_max in gateway_text:
    gateway_text = gateway_text.replace(old_gw_max, new_gw_max, 1)
    gateway_changed.append("max-size")
elif "'/api/pandora-one/astra/camera'" not in gateway_text:
    raise SystemExit("anchor gateway max_size not found")
GATEWAY.write_text(gateway_text, encoding="utf-8")
print(GATEWAY, "changed", ",".join(gateway_changed) or "already-patched")

served = IDX.read_text(encoding="utf-8")
checks = {
    "authHeaders": "function authHeaders(extra)" in served,
    "session-token": 'sessionStorage.getItem("gaia_session_token")' in served,
    "camera-route": "/api/pandora-one/astra/camera" in served,
    "pt-401-next-step": "Sua sessão logada não foi reconhecida na câmera" in served,
    "old-unauthenticated-api": OLD_API in served,
    "backend-allowed": '"/v1/astra/camera","/v1/astra/tool"' in app_text,
    "backend-max-body": '"/v1/files/upload", "/v1/astra/camera"' in app_text,
    "gateway-max-size": "'/api/pandora-one/files/upload', '/api/pandora-one/astra/camera'" in gateway_text,
}
print("checks", checks)
if not all(v for k, v in checks.items() if k != "old-unauthenticated-api"):
    raise SystemExit("ui11 checks failed")
if checks["old-unauthenticated-api"]:
    raise SystemExit("old unauthenticated api() still present")
print("PATCH_UI11_CAMERA_AUTH_OK")
