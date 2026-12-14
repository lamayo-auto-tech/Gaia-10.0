"use strict";
(function () {
  if (window.__gaiaExpMounted) return;
  window.__gaiaExpMounted = true;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  }

  var SOUND_KEY = "gaia-sound-v1";
  var INSTALLED_KEY = "gaia-pwa-installed-v1";
  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var soundMuted = false;
  try { soundMuted = localStorage.getItem(SOUND_KEY) === "muted"; } catch (_) {}

  var audioCtx = null;
  function unlockAudio() {
    if (soundMuted) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (_) {}
  }

  function playTone(freq, dur, peak, sweep) {
    if (soundMuted || reducedMotion) return;
    unlockAudio();
    if (!audioCtx) return;
    try {
      var t0 = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t0);
      if (sweep) osc.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak || 0.03, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (_) {}
  }

  function isPwaInstalled() {
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
      if (window.navigator && window.navigator.standalone === true) return true;
      if (localStorage.getItem(INSTALLED_KEY) === "1") return true;
    } catch (_) {}
    return false;
  }

  var path = location.pathname;
  if (path === "/" || path.indexOf("/tax/experiencia") === 0) {
    return;
  }

  var deferredPrompt = null;
  var modalEl = null;

  window.addEventListener("beforeinstallprompt", function (ev) {
    ev.preventDefault();
    deferredPrompt = ev;
    try { localStorage.removeItem(INSTALLED_KEY); } catch (_) {}
    document.querySelectorAll("#tx-pwa-install-btn, #nx-pwa-install-btn, #p1-pwa-install-btn").forEach(function (el) {
      el.hidden = false;
    });
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    try { localStorage.setItem(INSTALLED_KEY, "1"); } catch (_) {}
    document.querySelectorAll("#tx-pwa-install-btn, #nx-pwa-install-btn, #p1-pwa-install-btn").forEach(function (el) {
      el.hidden = true;
    });
    if (modalEl) modalEl.hidden = true;
  });

  function ensurePwaModal() {
    if (modalEl) return modalEl;
    var modal = document.createElement("div");
    modal.id = "gx-pwa-modal";
    modal.className = "gx-pwa-modal";
    modal.hidden = true;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.innerHTML =
      '<div class="gx-pwa-card">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
      '<h3 style="margin:0;">Instalar Aplicativo GAIA (Android · iOS · Desktop)</h3>' +
      '<button type="button" id="gx-pwa-close" class="gx-pill-btn">Fechar</button>' +
      '</div>' +
      '<p style="margin:8px 0 0;font-size:0.88rem;opacity:0.85;">Tenha o ecossistema GAIA NEMISIS, GAIA TAX e Pandora One instalado no seu dispositivo sem precisar de loja.</p>' +
      '<div class="gx-pwa-steps">' +
      '<div class="gx-pwa-step"><strong>Android (Chrome / Edge / Samsung)</strong><div>Toque em <em>Instalar agora</em> abaixo ou abra o menu <strong>⋮</strong> → <strong>Instalar aplicativo</strong>.</div></div>' +
      '<div class="gx-pwa-step"><strong>iPhone / iPad (Safari iOS)</strong><div>Toque em <strong>Compartilhar (↑)</strong> na barra do Safari e escolha <strong>Adicionar à Tela de Início</strong>.</div></div>' +
      '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">' +
      '<button type="button" id="gx-pwa-do-install" class="gx-pill-btn gx-pill-btn--primary">Instalar agora</button>' +
      '<span id="gx-pwa-status" style="font-size:0.82rem;opacity:0.9;"></span>' +
      '</div>' +
      '</div>';
    document.body.appendChild(modal);

    modal.querySelector("#gx-pwa-close").addEventListener("click", function () {
      modal.hidden = true;
    });
    modal.addEventListener("click", function (ev) {
      if (ev.target === modal) modal.hidden = true;
    });
    modal.querySelector("#gx-pwa-do-install").addEventListener("click", function () {
      var st = document.getElementById("gx-pwa-status");
      if (deferredPrompt) {
        deferredPrompt.prompt().then(function () { return deferredPrompt.userChoice; }).then(function (choice) {
          deferredPrompt = null;
          if (choice.outcome === "accepted") {
            try { localStorage.setItem(INSTALLED_KEY, "1"); } catch (_) {}
            document.querySelectorAll("#tx-pwa-install-btn, #nx-pwa-install-btn, #p1-pwa-install-btn").forEach(function (el) {
              el.hidden = true;
            });
          }
          if (st) st.textContent = choice.outcome === "accepted" ? "Aplicativo instalado!" : "Instalação adiada.";
        });
      } else if (st) {
        st.textContent = "Use o menu do navegador conforme as instruções acima para adicionar à tela inicial.";
      }
    });
    modalEl = modal;
    return modal;
  }

  function openInstallModal() {
    playTone(587.33, 0.08, 0.035, 880);
    var m = ensurePwaModal();
    if (deferredPrompt) {
      deferredPrompt.prompt().then(function () {
        return deferredPrompt.userChoice;
      }).then(function (choice) {
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") {
          try { localStorage.setItem(INSTALLED_KEY, "1"); } catch (_) {}
          document.querySelectorAll("#tx-pwa-install-btn, #nx-pwa-install-btn, #p1-pwa-install-btn").forEach(function (el) {
            el.hidden = true;
          });
        }
      }).catch(function () {
        m.hidden = false;
      });
    } else {
      m.hidden = false;
    }
  }

  window.__gaiaOpenPwaModal = openInstallModal;
  window.__gaiaIsPwaInstalled = isPwaInstalled;

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (t && t.closest && t.closest("button, a.tx-btn, a.tx-cta-nav")) {
      playTone(640, 0.04, 0.015);
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensurePwaModal);
  } else {
    ensurePwaModal();
  }
})();
