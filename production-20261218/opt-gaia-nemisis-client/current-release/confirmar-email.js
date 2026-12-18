"use strict";

const $ = id => document.getElementById(id);

let token = new URLSearchParams(location.hash.slice(1)).get("token");
if (location.hash) {
  history.replaceState(null, "", location.pathname);
}

if (typeof token === "string" && /^[a-f0-9]{64}$/.test(token)) {
  $("confirm-panel").hidden = false;
  $("resend-panel").hidden = true;
} else {
  token = null;
  $("confirm-panel").hidden = true;
  $("resend-panel").hidden = false;
}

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

$("confirm-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!token) {
    $("confirm-panel").hidden = true;
    $("resend-panel").hidden = false;
    $("status").textContent = "Link ausente ou inválido. Solicite um novo link abaixo.";
    return;
  }

  const button = event.target.querySelector("button[type='submit']");
  button.disabled = true;
  $("status").textContent = "Confirmando seu e-mail...";

  try {
    const result = await postJson("/auth/verify-email", { token });
    if (result.status === 200 && result.data.success === true) {
      token = null;
      $("confirm-panel").hidden = true;
      $("resend-panel").hidden = true;
      $("verified-panel").hidden = false;
      $("status").textContent = "E-mail confirmado com sucesso.";
    } else if (result.status === 429) {
      $("status").textContent = "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
    } else {
      token = null;
      $("confirm-panel").hidden = true;
      $("resend-panel").hidden = false;
      $("status").textContent =
        "Link inválido, expirado ou já utilizado. Você pode solicitar um novo link abaixo.";
    }
  } catch {
    $("status").textContent = "Serviço temporariamente indisponível. Tente novamente.";
  } finally {
    button.disabled = false;
  }
});

$("resend-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.target.querySelector("button[type='submit']");
  button.disabled = true;
  $("status").textContent = "Solicitando novo link...";

  try {
    const result = await postJson("/auth/resend-verification", {
      email: $("resend-email").value.trim().toLowerCase()
    });
    if (result.status === 202 && result.data.success === true) {
      $("status").textContent =
        "Se o e-mail estiver pendente de confirmação, um novo link foi enviado.";
      $("resend-form").reset();
    } else if (result.status === 429) {
      $("status").textContent = "Limite de reenvios atingido. Aguarde alguns minutos.";
    } else if (result.status === 503) {
      $("status").textContent = "Serviço de envio temporariamente indisponível.";
    } else {
      $("status").textContent = "Informe um endereço de e-mail válido.";
    }
  } catch {
    $("status").textContent = "Serviço temporariamente indisponível.";
  } finally {
    button.disabled = false;
  }
});
