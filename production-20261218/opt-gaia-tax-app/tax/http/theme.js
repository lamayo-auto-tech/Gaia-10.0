"use strict";
(function () {
  var THEME_KEY = "gaia-flagship-theme-v3";
  var PROMO_KEY = "gaia-3d-promo-dismissed";
  var INSTALLED_KEY = "gaia-pwa-installed-v1";
  var theme = "dark";
  try {
    var saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") theme = saved;
  } catch (_) {}

  function applyTheme(next) {
    theme = next === "light" ? "light" : "dark";
    var root = document.documentElement;
    root.dataset.gaiaTheme = theme;
    root.dataset.nxTheme = theme;
    root.dataset.theme = theme;
    root.classList.toggle("dark", theme === "dark");
    if (document.body) {
      document.body.dataset.gaiaTheme = theme;
      document.body.dataset.nxTheme = theme;
      document.body.dataset.theme = theme;
    }
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
    var btn = document.getElementById("tx-theme-toggle");
    if (btn) {
      btn.textContent = theme === "dark" ? "Modo Claro" : "Modo Escuro";
      btn.setAttribute("aria-pressed", String(theme === "light"));
    }
  }
  applyTheme(theme);

  function isPwaInstalled() {
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
      if (window.navigator && window.navigator.standalone === true) return true;
      if (localStorage.getItem(INSTALLED_KEY) === "1") return true;
    } catch (_) {}
    return false;
  }

  document.addEventListener("DOMContentLoaded", function () {
    applyTheme(theme);
    var toggle = document.getElementById("tx-theme-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        applyTheme(theme === "dark" ? "light" : "dark");
      });
    }

    var pwaNavBtn = document.getElementById("tx-pwa-install-btn");
    if (pwaNavBtn) {
      if (isPwaInstalled()) pwaNavBtn.hidden = true;
      pwaNavBtn.addEventListener("click", function () {
        if (typeof window.__gaiaOpenPwaModal === "function") {
          window.__gaiaOpenPwaModal();
        }
      });
      window.addEventListener("appinstalled", function () {
        try { localStorage.setItem(INSTALLED_KEY, "1"); } catch (_) {}
        pwaNavBtn.hidden = true;
      });
    }

    var banner = document.getElementById("tx-3d-banner");
    var closeBanner = document.getElementById("tx-3d-close");
    if (banner) {
      var dismissed = false;
      try { dismissed = localStorage.getItem(PROMO_KEY) === "1"; } catch (_) {}
      if (!dismissed) banner.hidden = false;
      if (closeBanner) {
        closeBanner.addEventListener("click", function () {
          banner.hidden = true;
          try { localStorage.setItem(PROMO_KEY, "1"); } catch (_) {}
        });
      }
    }

    var modal = document.getElementById("tx-legal-modal");
    var modalTitle = document.getElementById("tx-legal-modal-title");
    var modalBody = document.getElementById("tx-legal-modal-body");
    var modalFull = document.getElementById("tx-legal-modal-full");
    var modalClose = document.getElementById("tx-legal-modal-close");
    var modalAccept = document.getElementById("tx-legal-accept-btn");

    async function openLegal(kind) {
      if (!modal || !modalBody) return;
      var url = kind === "privacidade" ? "/tax/privacidade" : "/tax/termos";
      if (modalTitle) {
        modalTitle.textContent = kind === "privacidade"
          ? "Política de Privacidade — LGPD (Lei nº 13.709/2018)"
          : "Termos de Uso — GAIA TAX & Pandora One";
      }
      if (modalFull) modalFull.href = url;
      modalBody.textContent = "Carregando documento jurídico...";
      modal.hidden = false;
      try {
        var r = await fetch(url, { credentials: "same-origin", cache: "no-store" });
        var htmlText = await r.text();
        var parsed = new DOMParser().parseFromString(htmlText, "text/html");
        var article = parsed.getElementById("tx-legal-doc-article");
        modalBody.replaceChildren();
        if (article) {
          Array.from(article.childNodes).forEach(function (n) {
            modalBody.appendChild(document.importNode(n, true));
          });
        } else {
          modalBody.textContent = "Acesse a página completa em " + url;
        }
      } catch (_) {
        modalBody.textContent = "Não foi possível carregar o documento. Abra a página completa no link acima.";
      }
    }

    document.querySelectorAll("[data-tx-legal]").forEach(function (el) {
      el.addEventListener("click", function (ev) {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
        ev.preventDefault();
        openLegal(el.getAttribute("data-tx-legal") || "termos");
      });
    });

    if (modalClose && modal) {
      modalClose.addEventListener("click", function () { modal.hidden = true; });
      modal.addEventListener("click", function (ev) {
        if (ev.target === modal) modal.hidden = true;
      });
    }
    if (modalAccept && modal) {
      modalAccept.addEventListener("click", function () {
        var cb = document.getElementById("tx-accept-terms");
        if (cb) cb.checked = true;
        modal.hidden = true;
      });
    }
  });
})();
