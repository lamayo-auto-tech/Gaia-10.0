"use strict";

const $ = id => document.getElementById(id);
const DOC_VERSION = "2026-12-01";

async function postJson(path, body) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000)
  });

  let data = {};
  try {
    data = await response.json();
  } catch {}
  return { status: response.status, data };
}

$("register-form").addEventListener("submit", async event => {
  event.preventDefault();
  const statusEl = $("status");
  const nextLinks = $("next-links");
  const button = event.target.querySelector("button[type='submit']");

  const nome = $("nome").value.trim();
  const email = $("email").value.trim().toLowerCase();
  const senha = $("senha").value;
  const confirmacao = $("confirmacao").value;
  const consentAccepted = $("consent").checked === true;

  if (nome.length < 2 || nome.length > 120) {
    statusEl.textContent = "Informe seu nome completo (mínimo de 2 caracteres).";
    return;
  }
  if (senha.length < 12) {
    statusEl.textContent = "A senha deve ter pelo menos 12 caracteres.";
    return;
  }
  if (senha !== confirmacao) {
    statusEl.textContent = "As senhas não coincidem.";
    return;
  }
  if (!consentAccepted) {
    statusEl.textContent = "É necessário aceitar os termos e a política de privacidade.";
    return;
  }

  button.disabled = true;
  statusEl.textContent = "Processando cadastro...";
  nextLinks.hidden = true;

  try {
    const result = await postJson("/auth/register", {
      nome,
      email,
      senha,
      consentAccepted: true,
      termsVersion: DOC_VERSION,
      privacyVersion: DOC_VERSION
    });

    if (result.status === 202 && result.data.success === true) {
      statusEl.textContent =
        "Solicitação registrada. Se o e-mail estiver apto, enviamos o link de confirmação para sua caixa de entrada.";
      nextLinks.hidden = false;
      $("register-form").reset();
    } else if (result.status === 429) {
      statusEl.textContent = "Muitas tentativas em sequência. Aguarde alguns minutos antes de tentar novamente.";
    } else if (result.status === 503) {
      statusEl.textContent = "O serviço de confirmação está temporariamente indisponível. Tente novamente em instantes.";
    } else {
      statusEl.textContent =
        result.data.message || "Não foi possível concluir o cadastro. Verifique os dados informados.";
    }
  } catch {
    statusEl.textContent = "Serviço temporariamente indisponível. Nenhuma conta foi confirmada.";
  } finally {
    $("senha").value = "";
    $("confirmacao").value = "";
    button.disabled = false;
  }
});

// === WAVE3 LEGAL MODAL ===
(function initLegalModal() {
  const modal = $("legal-modal");
  const bodyEl = $("legal-modal-body");
  const titleEl = $("legal-modal-title");
  const fullLink = $("legal-modal-full-link");
  if (!modal || !bodyEl) return;

  async function loadDoc(kind) {
    const url = kind === "privacidade" ? "/privacidade.html" : "/termos.html";
    if (titleEl) {
      titleEl.textContent = kind === "privacidade"
        ? "Política de Privacidade — LGPD (Lei nº 13.709/2018)"
        : "Termos de Uso — Legislação Brasileira Vigente";
    }
    if (fullLink) fullLink.href = url;
    bodyEl.textContent = "Carregando documento oficial...";
    modal.hidden = false;
    try {
      const resp = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      const htmlText = await resp.text();
      const doc = new DOMParser().parseFromString(htmlText, "text/html");
      const sec = doc.querySelector("section.nx-formpanel");
      bodyEl.replaceChildren();
      if (sec) {
        Array.from(sec.childNodes).forEach(n => bodyEl.appendChild(document.importNode(n, true)));
      } else {
        bodyEl.textContent = "Consulte o documento completo em " + url;
      }
    } catch {
      bodyEl.textContent = "Não foi possível carregar a prévia agora. Use o link 'Abrir página completa'.";
    }
  }

  document.querySelectorAll("[data-legal-doc]").forEach(link => {
    link.addEventListener("click", ev => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      ev.preventDefault();
      loadDoc(link.dataset.legalDoc || "termos");
    });
  });

  const openBtn = $("open-legal-btn");
  if (openBtn) openBtn.addEventListener("click", () => loadDoc("termos"));

  document.querySelectorAll("[data-legal-tab]").forEach(btn => {
    btn.addEventListener("click", () => loadDoc(btn.dataset.legalTab || "termos"));
  });

  const closeBtn = $("legal-modal-close");
  if (closeBtn) closeBtn.addEventListener("click", () => { modal.hidden = true; });

  modal.addEventListener("click", ev => {
    if (ev.target === modal) modal.hidden = true;
  });

  const acceptBtn = $("legal-modal-accept");
  if (acceptBtn) {
    acceptBtn.addEventListener("click", () => {
      const cb = $("consent");
      if (cb) cb.checked = true;
      modal.hidden = true;
      const st = $("status");
      if (st) st.textContent = "Consentimento legal registrado. Você pode concluir seu cadastro.";
    });
  }
})();
