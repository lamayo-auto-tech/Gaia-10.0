/* Astra chat ampliado 2026-12-22: camera ao vivo, botao executavel e
   ferramentas (video/imagem/jogo/programa/documento) dentro do chat Astra.
   Privacidade camera: so abre com clique do usuario, indicador visivel,
   botao parar encerra tracks. Nada e enviado sem acao explicita. */
(function () {
  "use strict";
  var lang = function () { try { return localStorage.getItem("gaia-lang-v1") === "en" ? "en" : "pt"; } catch (e) { return "pt"; } };
  var T = {
    pt: { cam: "Câmera", exe: "Executável", stop: "Parar câmera", shot: "Perguntar ao Astra", live: "Câmera ligada", ask: "O que você vê? Interaja com o ambiente.", working: "Astra trabalhando…", done: "Pronto — veja em Meus Projetos.", fail: "Falha: ", plat: "Plataforma do executável" },
    en: { cam: "Camera", exe: "Executable", stop: "Stop camera", shot: "Ask Astra", live: "Camera on", ask: "What do you see? Interact with the environment.", working: "Astra working…", done: "Done — see My Projects.", fail: "Failed: ", plat: "Executable platform" }
  };
  function t(k) { return T[lang()][k]; }
  function isAstra() {
    var m = document.getElementById("module-title");
    var sel = document.getElementById("module");
    return (m && /astra/i.test(m.textContent || "")) || (sel && /astra/i.test(sel.value || ""));
  }
  function bubble(text) {
    var c = document.getElementById("conversation"); if (!c) return null;
    var d = document.createElement("div"); d.className = "astra-tool-msg";
    d.style.cssText = "margin:10px 0;padding:10px 14px;border:1px solid var(--border,#333);border-radius:12px;white-space:pre-wrap";
    d.textContent = text; c.appendChild(d); d.scrollIntoView({ behavior: "smooth", block: "end" }); return d;
  }
  async function api(path, body) {
    var r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok || d.success === false) throw new Error(d.message || d.error || ("HTTP " + r.status));
    return d;
  }
  async function pollRun(runId, el) {
    for (var i = 0; i < 240; i++) {
      await new Promise(function (res) { setTimeout(res, 5000); });
      var r = await fetch("/v1/openhands/runs?run_id=" + encodeURIComponent(runId));
      var d = await r.json().catch(function () { return {}; });
      var run = d.run || (d.runs && d.runs[0]) || d;
      var pct = run.progress_pct != null ? run.progress_pct : (run.progress && run.progress.pct);
      var stage = run.stage || (run.progress && run.progress.stage) || run.status || "";
      el.textContent = t("working") + " " + (pct != null ? pct + "% " : "") + stage;
      if (["passed", "ready", "completed", "done"].includes(String(run.status || "").toLowerCase()) || stage === "ready") return run;
      if (["failed", "error"].includes(String(run.status || "").toLowerCase())) throw new Error(run.error || run.message || "failed");
    }
    throw new Error("timeout");
  }
  async function runTool(kind, prompt, extra) {
    var el = bubble(t("working"));
    try {
      var d = await api("/v1/astra/tool", Object.assign({ kind: kind, prompt: prompt, lang: lang() }, extra || {}));
      if (d.run_id) { await pollRun(d.run_id, el); }
      el.textContent = (d.message || t("done")) + (d.run_id ? "\n" + d.run_id : "");
    } catch (e) { el.textContent = t("fail") + e.message; }
  }
  /* ---------- Camera ---------- */
  var stream = null, overlay = null;
  function stopCam() {
    if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); });
    stream = null; if (overlay) overlay.remove(); overlay = null;
  }
  async function openCam() {
    stopCam();
    overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;right:16px;bottom:16px;width:min(420px,94vw);max-height:86dvh;overflow:auto;background:var(--panel,#14161d);color:var(--text,#fff);border:1px solid var(--line,#444);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.45);z-index:9999;display:flex;flex-direction:column;align-items:center;gap:12px;padding:16px";
    overlay.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;width:100%"><span style="font-weight:700">● ' + t("live") + '</span><button data-a="close" aria-label="Fechar" title="Fechar (Esc)" style="min-width:44px;min-height:44px;border-radius:10px;font-size:20px">×</button></div>' +
      '<video autoplay playsinline muted style="max-width:92vw;max-height:62vh;border-radius:14px"></video>' +
      '<input type="text" style="width:min(640px,92vw);padding:10px;border-radius:10px" placeholder="' + t("ask") + '">' +
      '<div style="display:flex;gap:10px"><button data-a="shot" style="padding:10px 18px;border-radius:10px">' + t("shot") + '</button>' +
      '<button data-a="stop" style="padding:10px 18px;border-radius:10px">' + t("stop") + '</button></div>' +
      '<label style="display:flex;flex-direction:column;gap:6px;width:100%">Sem câmera? Envie uma foto<input data-a="file" type="file" accept="image/*" capture="environment"></label><div data-a="out" style="max-width:92vw;white-space:pre-wrap"></div>';
    document.body.appendChild(overlay);
    var video = overlay.querySelector("video");
    overlay.querySelector('[data-a="stop"]').onclick = stopCam; overlay.querySelector('[data-a="close"]').onclick = stopCam; overlay.tabIndex=-1; overlay.onkeydown=function(ev){if(ev.key==="Escape")stopCam();}; document.addEventListener("keydown",function esc(ev){if(ev.key==="Escape"){stopCam();document.removeEventListener("keydown",esc);}});
    overlay.querySelector('[data-a="file"]').onchange = function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = async function () {
        var out = overlay.querySelector('[data-a="out"]'); out.textContent = t("working");
        var q = overlay.querySelector("input[type=text]").value.trim() || t("ask");
        try { var d = await api("/v1/astra/camera", { image_base64: String(rd.result).split(",")[1], mime: f.type || "image/jpeg", prompt: q, lang: lang() });
          out.textContent = d.answer || d.message || ""; bubble("📷 " + q + "\n" + (d.answer || ""));
        } catch (e2) { out.textContent = t("fail") + e2.message; }
      };
      rd.readAsDataURL(f);
    };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      overlay.querySelector('[data-a="out"]').textContent = lang() === "en" ? "This browser does not expose a camera here. Next step: send a photo below or attach an image in chat." : "Este navegador não expõe câmera aqui. Próximo passo: envie uma foto abaixo ou anexe uma imagem no chat.";
      return;
    }
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
    catch (e) {
      var msg = lang() === "en" ? "Camera unavailable. Next step: check permission/device, or send a photo below." : "Câmera indisponível. Próximo passo: confira permissão/dispositivo ou envie uma foto abaixo.";
      if (e && (e.name === "NotFoundError" || e.name === "DevicesNotFoundError")) msg = lang() === "en" ? "No camera device was found on this computer. Next step: connect a webcam or send a photo below." : "Nenhuma câmera foi encontrada neste computador. Próximo passo: conecte uma webcam ou envie uma foto abaixo.";
      if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) msg = lang() === "en" ? "Camera permission was denied. Next step: allow camera for this site in the browser, or send a photo below." : "Permissão de câmera negada. Próximo passo: permita a câmera para este site no navegador ou envie uma foto abaixo.";
      if (e && e.name === "NotReadableError") msg = lang() === "en" ? "Camera is busy in another app. Next step: close that app and try again, or send a photo below." : "A câmera está ocupada em outro aplicativo. Próximo passo: feche esse aplicativo e tente de novo, ou envie uma foto abaixo.";
      overlay.querySelector('[data-a="out"]').textContent = msg; return;
    }
    video.srcObject = stream;
    overlay.querySelector('[data-a="stop"]').onclick = stopCam;
    overlay.querySelector('[data-a="shot"]').onclick = async function () {
      var canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 1280; canvas.height = video.videoHeight || 720;
      canvas.getContext("2d").drawImage(video, 0, 0);
      var img = canvas.toDataURL("image/jpeg", 0.85);
      var q = overlay.querySelector("input[type=text]").value.trim() || t("ask");
      var out = overlay.querySelector('[data-a="out"]'); out.textContent = t("working");
      try {
        var d = await api("/v1/astra/camera", { image_base64: img.split(",")[1], mime: "image/jpeg", prompt: q, lang: lang() });
        out.textContent = d.answer || d.message || "";
        bubble("📷 " + q + "\n" + (d.answer || ""));
        if (window.speechSynthesis && d.answer) { var u = new SpeechSynthesisUtterance(d.answer); u.lang = lang() === "en" ? "en-US" : "pt-BR"; speechSynthesis.speak(u); }
      } catch (e) { out.textContent = t("fail") + e.message; }
    };
  }
  /* ---------- Botoes ---------- */
  function mount() {
    var form = document.getElementById("prompt-form"); if (!form) return; var existing=document.getElementById("astra-tools-bar"); if(existing && existing.dataset.wired) return; if(existing){existing.dataset.wired="1"; document.getElementById("astra-cam-btn").onclick=openCam; document.getElementById("astra-exe-btn").onclick=function(){var input=document.getElementById("prompt-input");var prompt=(input&&input.value.trim())||"";if(!prompt){bubble(lang()==="en"?"Describe the program first, then tap Executable.":"Descreva o programa primeiro, depois toque em Executável.");return;} runTool("executable",prompt,{platform:document.getElementById("astra-exe-plat").value});}; return;}
    var bar = document.createElement("div"); bar.id = "astra-tools-bar";
    bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:6px 0";
    bar.innerHTML = '<button type="button" id="astra-cam-btn">📷 ' + t("cam") + '</button>' +
      '<button type="button" id="astra-exe-btn">⬇ ' + t("exe") + '</button>' +
      '<select id="astra-exe-plat" aria-label="' + t("plat") + '"><option value="windows">Windows .exe</option><option value="mobile">Mobile</option><option value="macos">macOS</option></select>';
    form.parentNode.insertBefore(bar, form);
    document.getElementById("astra-cam-btn").onclick = openCam;
    document.getElementById("astra-exe-btn").onclick = function () {
      var input = document.getElementById("prompt-input");
      var prompt = (input && input.value.trim()) || "";
      if (!prompt) { bubble(lang() === "en" ? "Describe the program first, then tap Executable." : "Descreva o programa primeiro, depois toque em Executável."); return; }
      runTool("executable", prompt, { platform: document.getElementById("astra-exe-plat").value });
    };
    /* Intencao no chat Astra: video/imagem/jogo/programa/documento */
    form.addEventListener("submit", function (ev) {
      if (!isAstra()) return;
      var input = document.getElementById("prompt-input"); var text = (input && input.value || "").trim();
      var low = text.toLowerCase();
      var kind = null;
      if (/(fa[çc]a|gere|cri[ae]|make|create|generate).*(v[ií]deo|video)/.test(low)) kind = "video";
      else if (/(fa[çc]a|gere|cri[ae]|make|create|generate|desenh).*(imagem|image|foto|picture)/.test(low)) kind = "image";
      else if (/(fa[çc]a|gere|cri[ae]|make|create|generate).*(jogo|game|programa|app|execut[aá]vel|documento|document|planilha|pdf)/.test(low)) kind = "program";
      if (!kind) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (input) input.value = "";
      bubble(text); runTool(kind, text, {});
    }, true);
  }
  function footer() {
    var el = document.getElementById("processing-label"); if (!el) return;
    var want = isAstra() ? (lang() === "en" ? "Azure GPT-6.3 Astra processing" : "Processamento Azure GPT-6.3 Astra") : null;
    if (want && el.textContent !== want) el.textContent = want;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  function relocate(){var bar=document.getElementById("astra-tools-bar");var bottom=document.querySelector(".composer-bottom");if(bar&&bottom&&bar.parentNode!==bottom){bar.style.cssText="display:inline-flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0";bottom.insertBefore(bar,bottom.firstChild);}}
  setInterval(function () { mount(); relocate(); footer(); }, 700);
})();
