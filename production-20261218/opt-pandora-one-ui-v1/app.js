"use strict";
const gaiaLang=()=>{try{return localStorage.getItem("gaia-lang-v1")||"pt"}catch(e){return "pt"}};

const API = "/api/pandora-one";
const form = document.getElementById("prompt-form");
const input = document.getElementById("prompt-input");
const send = document.getElementById("send-button");
const voiceButton = document.getElementById("voice-button");
const attachButton = document.getElementById("attach-button");
const fileInput = document.getElementById("file-input");
const attachmentList = document.getElementById("attachment-list");
const projectsButton = document.getElementById("projects-button");
const projectSelect = document.getElementById("project-select");
const status = document.getElementById("module");
const conversation = document.getElementById("conversation");
const welcome = document.getElementById("welcome");
const adminNav = document.getElementById("admin-nav");
const rolePill = document.getElementById("role-pill");
const accountLabel = document.getElementById("account-label");
const moduleTitle = document.getElementById("module-title");
const quotaBadge = document.getElementById("quota-badge");
const themeToggleBtn = document.getElementById("theme-toggle");
const navDevChip = document.getElementById("nav-dev-chip");
const navAgChip = document.getElementById("nav-ag-chip");
const adminStudioSplit = document.getElementById("admin-studio-split");
const studioHistory = document.getElementById("studio-history");
const studioSteps = document.getElementById("studio-steps");
const studioTokens = document.getElementById("studio-tokens");
const studioTerminal = document.getElementById("studio-terminal");
const studioVisuals = document.getElementById("studio-visuals");
const studioLiveStatus = document.getElementById("studio-live-status");
const studioCancelBtn = document.getElementById("studio-cancel-btn");
const ubuntuPanel = document.getElementById("ubuntu-desktop-panel");
const ubuntuScreenImg = document.getElementById("ubuntu-screen-img");
const dtStatusLabel = document.getElementById("dt-status-label");
const dtInspectOut = document.getElementById("dt-inspect-out");

let activeAdminJobId = null;
let desktopPollTimer = null;

function applyThemeChoice(t) {
    const mode = t === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = mode;
    document.documentElement.dataset.gaiaTheme = mode;
    try { localStorage.setItem("gaia-flagship-theme-v2", mode); } catch (_) {}
    if (themeToggleBtn) {
        themeToggleBtn.textContent = mode === "dark" ? "Modo Claro" : "Modo Escuro";
    }
}
(function initThemeSync() {
    let saved = "dark";
    try {
        const s = localStorage.getItem("gaia-flagship-theme-v3");
        if (s === "dark" || s === "light") saved = s;
    } catch (_) {}
    applyThemeChoice(saved);
})();
if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
        const cur = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
        const next = cur === "dark" ? "light" : "dark";
        applyThemeChoice(next);
        try { localStorage.setItem("gaia-flagship-theme-v3", next); } catch (_) {}
    });
}
const p1PwaBtn = document.getElementById("p1-pwa-install-btn");
if (p1PwaBtn) {
    try {
        if ((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || (window.navigator && window.navigator.standalone === true) || localStorage.getItem("gaia-pwa-installed-v1") === "1") {
            p1PwaBtn.hidden = true;
        }
    } catch (_) {}
    p1PwaBtn.addEventListener("click", () => {
        if (typeof window.__gaiaOpenPwaModal === "function") window.__gaiaOpenPwaModal();
    });
}

let identity = null;
let busy = false;
let activeModule = "Chat";
let moduleSelectionSeq = 0;
let currentConversationId = null;
let mediaRecorder = null;
let recordingStream = null;
let recordedChunks = [];
let pendingChatRequest = null;
let uploadedAttachments = [];
let selectedProjectId = null;
let voiceAutoSpeakNext = false;

function newRequestId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}

function setStatus(text) { status.textContent = text; }
function scrollConversation() { conversation.scrollTop = conversation.scrollHeight; }

function appendInlineMarkdown(parent, value) {
    const text = String(value);
    const tokenPattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
    let cursor = 0;
    for (const match of text.matchAll(tokenPattern)) {
        parent.append(document.createTextNode(text.slice(cursor, match.index)));
        const token = match[0];
        let node;
        if (token.startsWith('`')) {
            node = document.createElement('code');
            node.textContent = token.slice(1, -1);
        } else if (token.startsWith('**') || token.startsWith('__')) {
            node = document.createElement('strong');
            node.textContent = token.slice(2, -2);
        } else if (token.startsWith('*') || token.startsWith('_')) {
            node = document.createElement('em');
            node.textContent = token.slice(1, -1);
        } else {
            node = document.createElement('a');
            node.textContent = match[2];
            node.href = match[3];
            node.target = '_blank';
            node.rel = 'noopener noreferrer';
        }
        parent.append(node);
        cursor = match.index + token.length;
    }
    parent.append(document.createTextNode(text.slice(cursor)));
}

function renderMarkdown(container, markdown) {
    container.textContent = "";
    const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
    const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(value => value.trim());
    const isList = line => /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line);
    const isTable = index => index + 1 < lines.length && lines[index].includes('|') && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1]);
    const isBlock = index => {
        const line = lines[index] || '';
        return /^```/.test(line) || /^#{1,6}\s/.test(line) || /^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line) || /^>\s?/.test(line) || isList(line) || isTable(index);
    };
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) { i++; continue; }
        const fence = line.match(/^```([\w+-]*)\s*$/);
        if (fence) {
            i++;
            const codeLines = [];
            while (i < lines.length && !/^```\s*$/.test(lines[i])) codeLines.push(lines[i++]);
            if (i < lines.length) i++;
            const pre = document.createElement('pre');
            const code = document.createElement('code');
            if (fence[1]) code.dataset.language = fence[1];
            code.textContent = codeLines.join('\n');
            pre.append(code);
            container.append(pre);
            continue;
        }
        const heading = line.match(/^(#{1,6})\s+(.*)$/);
        if (heading) {
            const h = document.createElement(heading[1].length <= 2 ? 'h3' : 'h4');
            appendInlineMarkdown(h, heading[2]);
            container.append(h);
            i++;
            continue;
        }
        if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) {
            container.append(document.createElement('hr'));
            i++;
            continue;
        }
        if (isTable(i)) {
            const headers = cells(lines[i]);
            i += 2;
            const table = document.createElement('table');
            const thead = document.createElement('thead');
            const headerRow = document.createElement('tr');
            for (const value of headers) {
                const th = document.createElement('th');
                appendInlineMarkdown(th, value);
                headerRow.append(th);
            }
            thead.append(headerRow);
            table.append(thead);
            const tbody = document.createElement('tbody');
            while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
                const row = document.createElement('tr');
                for (const value of cells(lines[i])) {
                    const td = document.createElement('td');
                    appendInlineMarkdown(td, value);
                    row.append(td);
                }
                tbody.append(row);
                i++;
            }
            table.append(tbody);
            container.append(table);
            continue;
        }
        if (/^>\s?/.test(line)) {
            const quote = document.createElement('blockquote');
            while (i < lines.length && /^>\s?/.test(lines[i])) {
                const p = document.createElement('p');
                appendInlineMarkdown(p, lines[i].replace(/^>\s?/, ''));
                quote.append(p);
                i++;
            }
            container.append(quote);
            continue;
        }
        if (isList(line)) {
            const ordered = /^\s*\d/.test(line);
            const list = document.createElement(ordered ? 'ol' : 'ul');
            while (i < lines.length && isList(lines[i]) && (/^\s*\d/.test(lines[i])) === ordered) {
                const item = document.createElement('li');
                appendInlineMarkdown(item, lines[i].replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)/, ''));
                list.append(item);
                i++;
            }
            container.append(list);
            continue;
        }
        const paragraphLines = [];
        while (i < lines.length && lines[i].trim() && !isBlock(i)) paragraphLines.push(lines[i++]);
        if (!paragraphLines.length) { i++; continue; }
        const paragraph = document.createElement('p');
        paragraphLines.forEach((part, index) => {
            if (index) paragraph.append(document.createElement('br'));
            appendInlineMarkdown(paragraph, part);
        });
        container.append(paragraph);
    }
}

/* === BOTOES CHAT 2026-12-24: gostei/nao gostei, copiar, compartilhar, regenerar, parar === */
function gaiaMsgHash(text) {
    let h = 5381; const s = String(text || "");
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return "m" + h.toString(36) + "-" + s.length;
}
function gaiaFeedbackLoad() {
    try { return JSON.parse(localStorage.getItem("gaia-msg-feedback-v1") || "{}") || {}; } catch (_) { return {}; }
}
function gaiaFeedbackSave(map) {
    try { localStorage.setItem("gaia-msg-feedback-v1", JSON.stringify(map)); } catch (_) {}
}
async function gaiaCopyText(text) {
    const value = String(text || "");
    if (!value) return false;
    try {
        if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(value); return true; }
        throw new Error("clipboard");
    } catch (_) {
        try {
            const ta = document.createElement("textarea");
            ta.value = value; ta.setAttribute("readonly", "");
            ta.style.cssText = "position:fixed;left:-9999px;top:0";
            document.body.append(ta); ta.select();
            const ok = document.execCommand("copy"); ta.remove(); return ok;
        } catch (_) { return false; }
    }
}
function gaiaRefreshLastMessage() {
    const items = conversation.querySelectorAll(".message-assistant:not(.message-thinking)");
    items.forEach(el => el.classList.remove("msg-is-last"));
    if (items.length) items[items.length - 1].classList.add("msg-is-last");
}
function gaiaAddMsgActions(item, content) {
    item._gaiaMsgText = String(content || "");
    const en = gaiaLang() === "en";
    const L = en
        ? {like:"Like", dislike:"Dislike", copy:"Copy", copied:"Copied", share:"Share", regen:"Regenerate", listen:"Listen"}
        : {like:"Gostei", dislike:"Não gostei", copy:"Copiar", copied:"Copiado", share:"Compartilhar", regen:"Regenerar", listen:"Ouvir"};
    const bar = document.createElement("div");
    bar.className = "msg-actions";
    const mk = (cls, label, title) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "msg-action-btn " + cls;
        b.textContent = label; b.title = title || label; b.setAttribute("aria-label", title || label);
        bar.append(b); return b;
    };
    const likeBtn = mk("msg-like", "👍 " + L.like);
    const dislikeBtn = mk("msg-dislike", "👎 " + L.dislike);
    likeBtn.setAttribute("aria-pressed", "false");
    dislikeBtn.setAttribute("aria-pressed", "false");
    const applyFeedback = () => {
        const saved = gaiaFeedbackLoad()[gaiaMsgHash(item._gaiaMsgText)] || "";
        likeBtn.setAttribute("aria-pressed", saved === "like" ? "true" : "false");
        dislikeBtn.setAttribute("aria-pressed", saved === "dislike" ? "true" : "false");
        likeBtn.classList.toggle("is-active", saved === "like");
        dislikeBtn.classList.toggle("is-active", saved === "dislike");
    };
    const setFeedback = (value) => {
        const map = gaiaFeedbackLoad(); const key = gaiaMsgHash(item._gaiaMsgText);
        if (map[key] === value) delete map[key]; else map[key] = value;
        gaiaFeedbackSave(map); applyFeedback();
        setStatus(map[key] === "like" ? (en ? "Thanks for the feedback." : "Obrigado pelo retorno.")
            : map[key] === "dislike" ? (en ? "Feedback saved. We will improve." : "Retorno salvo. Vamos melhorar.")
            : (en ? "Feedback removed." : "Retorno removido."));
    };
    likeBtn.addEventListener("click", () => setFeedback("like"));
    dislikeBtn.addEventListener("click", () => setFeedback("dislike"));
    applyFeedback();
    item._gaiaRefreshFeedback = applyFeedback;
    const listenBtn = mk("msg-listen", "🔊 " + L.listen);
    listenBtn.addEventListener("click", () => speakText(String(item._gaiaMsgText || "")));
    const copyBtn = mk("msg-copy", "⧉ " + L.copy);
    copyBtn.addEventListener("click", async () => {
        const ok = await gaiaCopyText(item._gaiaMsgText);
        copyBtn.textContent = ok ? "✓ " + L.copied : "⧉ " + L.copy;
        setStatus(ok ? (en ? "Response copied." : "Resposta copiada.") : (en ? "Could not copy." : "Não foi possível copiar."));
        setTimeout(() => { copyBtn.textContent = "⧉ " + L.copy; }, 2000);
    });
    const shareBtn = mk("msg-share", "↗ " + L.share);
    shareBtn.addEventListener("click", async () => {
        const text = String(item._gaiaMsgText || "");
        if (!text) return;
        if (navigator.share) {
            try { await navigator.share({title: "Pandora One", text}); return; }
            catch (err) { if (err && err.name === "AbortError") return; }
        }
        const ok = await gaiaCopyText(text);
        setStatus(ok ? (en ? "Text copied to share." : "Texto copiado para compartilhar.")
                     : (en ? "Sharing unavailable here." : "Compartilhar indisponível aqui."));
    });
    const regenBtn = mk("msg-regen", "↻ " + L.regen, en ? "Regenerate last response" : "Regenerar última resposta");
    regenBtn.addEventListener("click", () => {
        if (busy) { setStatus(en ? "Wait for the current response or stop it first." : "Aguarde a resposta atual ou pare a geração primeiro."); return; }
        let prev = item.previousElementSibling; let prompt = "";
        while (prev) {
            if (prev.classList && prev.classList.contains("message-user")) {
                const c = prev.querySelector(".message-content");
                prompt = c ? c.textContent.trim() : ""; break;
            }
            prev = prev.previousElementSibling;
        }
        if (!prompt) { setStatus(en ? "No previous question to regenerate." : "Sem pergunta anterior para regenerar."); return; }
        input.value = prompt;
        input.dispatchEvent(new Event("input"));
        form.requestSubmit();
    });
    item.append(bar);
}
let gaiaStopBtn = null;
function gaiaSyncStopButton(value) {
    if (!gaiaStopBtn && send && send.parentNode) {
        gaiaStopBtn = document.createElement("button");
        gaiaStopBtn.type = "button"; gaiaStopBtn.id = "gaia-stop-generation";
        gaiaStopBtn.className = "msg-stop-btn";
        gaiaStopBtn.textContent = gaiaLang() === "en" ? "■ Stop" : "■ Parar";
        gaiaStopBtn.title = gaiaLang() === "en" ? "Stop generating" : "Parar geração";
        gaiaStopBtn.setAttribute("aria-label", gaiaStopBtn.title);
        gaiaStopBtn.hidden = true;
        gaiaStopBtn.addEventListener("click", () => { if (busy) form.requestSubmit(); });
        send.parentNode.insertBefore(gaiaStopBtn, send);
    }
    if (gaiaStopBtn) gaiaStopBtn.hidden = !value;
}
/* === FIM BOTOES CHAT 2026-12-24 === */

function addMessage(role, content) {
    welcome.hidden = true;
    conversation.hidden = false;
    const item = document.createElement("article");
    item.className = "message message-" + role;
    const head = document.createElement("div");
    head.className = "message-head";
    const avatar = document.createElement("span");
    avatar.className = "message-avatar";
    avatar.textContent = role === "user" ? "U" : "✦";
    const label = document.createElement("strong");
    label.textContent = role === "user" ? "Você" : "Pandora One";
    head.append(avatar, label);
    const body = document.createElement("div");
    body.className = "message-content" + (role === "assistant" ? " markdown-content" : "");
    if (role === "assistant") renderMarkdown(body, content);
    else body.textContent = String(content);
    item.append(head, body);
    if (role === "assistant" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window) {
        const speak = document.createElement("button");
        speak.className = "speak-button";
        speak.type = "button";
        speak.textContent = "Ouvir";
        speak.addEventListener("click", () => speakText(String(content)));
        head.append(speak);
    }
    if (role === "assistant") gaiaAddMsgActions(item, content);
    conversation.append(item);
    if (role === "assistant") gaiaRefreshLastMessage();
    scrollConversation();
    return item;
}

function addThinkingIndicator(label) {
    welcome.hidden = true;
    conversation.hidden = false;
    const item = document.createElement("article");
    item.className = "message message-assistant message-thinking";
    const head = document.createElement("div");
    head.className = "message-head";
    const avatar = document.createElement("span");
    avatar.className = "message-avatar";
    avatar.textContent = "✦";
    const title = document.createElement("strong");
    title.textContent = "Pandora One";
    head.append(avatar,title);
    const body = document.createElement("div");
    body.className = "message-content";
    body.append(document.createTextNode(label + " "));
    const dots = document.createElement("span");
    dots.className = "thinking-dots";
    for (let i=0;i<3;i++) {
        const dot=document.createElement("i");
        dots.append(dot);
    }
    body.append(dots);
    item.append(head,body);
    conversation.append(item);
    scrollConversation();
    return item;
}

function setBusy(value) {
    busy = value;
    send.disabled = !identity;
    input.disabled = value || !identity;
    voiceButton.disabled = value || !identity;
    const supportsChatTools = ["Chat","Voice","Astra","Developer","Antigravity"].includes(activeModule);
    attachButton.disabled = value || !identity || !supportsChatTools;
    projectsButton.disabled = value || !identity || !supportsChatTools;
    send.textContent = value ? "■" : "↑";send.setAttribute("aria-label", value ? "Parar geração" : "Enviar mensagem");send.title = value ? "Parar" : "Enviar";
    gaiaSyncStopButton(value);
}

async function request(path, options = {}) {
    const headers = {"Accept":"application/json", ...(options.headers || {})};
    let token = null;
    try { token = sessionStorage.getItem("gaia_session_token"); } catch (_) {}
    if (typeof token === "string" && /^[A-Za-z0-9._-]{20,4096}$/.test(token) && !headers.Authorization) {
        headers.Authorization = "Bearer " + token;
    }
    let response;
    let attempt = 0;
    while (true) {
        try {
            response = await fetch(API + path, {
                ...options, credentials:"same-origin", cache:"no-store", redirect:"error", headers
            });
        } catch (_) {
            throw new Error("Não foi possível conectar ao serviço da Pandora One. Verifique a conexão e tente novamente.");
        }
        if (response.status !== 429 || path !== "/chat" || attempt >= 2) break;
        attempt += 1;
        setStatus("O modelo local está ocupado. Aguardando a liberação para responder...");
        await new Promise(resolve => setTimeout(resolve, attempt * 2500));
    }
    if (response.status === 401) throw new Error("Sua sessão expirou. Entre novamente no portal.");
    if (response.status === 403) throw new Error("Esta função é exclusiva do administrador.");
    if (response.status === 402) {
        let detail402 = {};
        try { detail402 = await response.json(); } catch (_) {}
        showUpgradeModal(detail402);
        throw new Error(detail402.message || "Limite gratuito atingido. Assine o Plano Studio ou GAIA TAX para continuar com 300 chamadas/dia.");
    }
    if (response.status === 429) throw new Error("A inteligência está ocupada. Tente novamente em instantes.");
    if (!response.ok) {
        let detail = {};
        try { detail = await response.json(); } catch (_) {}
        const messages = {
            image_prompt_blocked: "Esta descrição não pode ser usada. Ajuste o prompt e tente novamente.",
            prompt_invalid: "A descrição da imagem precisa ter entre 8 e 1.200 caracteres.",
            image_job_active: "Você já tem uma imagem em processamento. Aguarde a conclusão.",
            image_queue_busy: "A fila de geração está ocupada. Tente novamente em instantes.",
            image_service_unavailable: "O gerador local de imagens está temporariamente indisponível."
        };
        const serverMessages = {
            ocupado: "A Pandora One está atendendo outra solicitação. Aguarde alguns segundos e tente novamente.",
            chat_temporarily_busy: "A Pandora One está processando outra tarefa. Sua mensagem foi preservada; tente novamente em alguns segundos.",
            model_unavailable: "O modelo local está temporariamente indisponível. Sua mensagem foi preservada para nova tentativa.",
            model_timeout: "A geração excedeu o tempo disponível. Sua mensagem foi preservada; tente novamente.",
            model_incomplete: "O modelo atingiu o limite de saída antes de concluir. A resposta parcial não foi salva; tente novamente para receber a versão completa.",
            antigravity_prompt_invalid: "Descreva a análise do Antigravity com pelo menos 3 caracteres e até 1.800 caracteres.",
            request_id_reused: "A identificação desta tentativa já está vinculada a outra conversa. Inicie uma nova tentativa.",
            "entrada invalida": "A mensagem recebida está inválida. Revise o texto e tente novamente.",
            antigravity_timeout: "A análise do Antigravity demorou além do limite. Tente novamente com uma solicitação menor.",
            antigravity_queue_busy: "A fila do Antigravity está ocupada. Aguarde a tarefa atual terminar.",
            antigravity_runner_failed: "O ambiente local do Antigravity não conseguiu iniciar. Nenhuma alteração foi executada.",
            no_speech_detected: "Não detectei fala no áudio. Grave novamente, falando por alguns segundos e mantendo o microfone próximo.",
            voice_busy: "O serviço de voz está processando outra gravação. Aguarde e tente novamente.",
            transcription_unavailable: "A transcrição local está temporariamente indisponível.",
            audio_too_large: "O áudio ultrapassou o limite permitido. Grave uma mensagem menor.",
            unsupported_audio_type: "O formato de áudio deste navegador não é compatível. Tente gravar novamente.",
            invalid_audio_payload: "O áudio recebido está inválido. Faça uma nova gravação.",
            transcription_failed: "Não foi possível transcrever o áudio. Tente novamente.",
            "recurso indisponivel; verificar servidor": "O modelo local ou um serviço interno não concluiu a solicitação. Tente novamente em instantes.",
            gateway_unavailable: "O portal não conseguiu concluir a comunicação com a Pandora One. O erro foi registrado para diagnóstico.",
            gateway_upstream_error: "O serviço interno da Pandora One respondeu com erro. O gateway registrou a rota e o código para diagnóstico."
        };
        const known = messages[detail.error] || serverMessages[detail.error];
        if (known) throw new Error(known);
        if (response.status === 502 || response.status === 503) {
            throw new Error("O serviço está ocupado ou a conexão foi interrompida (HTTP " + response.status + "). Sua mensagem foi preservada; tente novamente sem reescrevê-la.");
        }
        if (response.status === 504) {
            throw new Error("O processamento ultrapassou o tempo de espera do gateway. Sua mensagem foi preservada e pode já ter sido concluída; reenvie a mesma mensagem para recuperar a resposta.");
        }
        if (response.status === 400 && typeof detail.error === "string") {
            throw new Error("A solicitação foi rejeitada por validação: " + detail.error.slice(0, 160) + ". Revise o texto e tente novamente.");
        }
        if (response.status === 404) throw new Error("A rota solicitada não foi encontrada (HTTP 404). Atualize a página e tente novamente.");
        throw new Error("A solicitação falhou (HTTP " + response.status + "). A mensagem foi preservada para nova tentativa.");
    }
    return response.json();
}

function showConversationModal({heading,message,initialValue=null,confirmLabel="Confirmar"}){
  return new Promise(resolve=>{
    const overlay=document.createElement("div");
    overlay.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;";
    const box=document.createElement("div");
    box.style.cssText="background:#10151d;color:#e8edf5;border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:20px;width:min(360px,92vw);box-shadow:0 18px 50px rgba(0,0,0,.55);font:inherit;";
    const title=document.createElement("div"); title.textContent=heading; title.style.cssText="font-size:16px;font-weight:600;margin-bottom:8px;";
    const text=document.createElement("div"); text.textContent=message; text.style.cssText="font-size:14px;opacity:.85;margin-bottom:14px;";
    box.append(title,text);
    let input=null;
    if(initialValue!==null){input=document.createElement("input");input.type="text";input.value=initialValue;input.maxLength=80;input.style.cssText="width:100%;box-sizing:border-box;background:#0b0f16;color:#e8edf5;border:1px solid rgba(255,255,255,.2);border-radius:8px;padding:10px 12px;font:inherit;margin-bottom:16px;outline:none;";box.append(input);}
    const actions=document.createElement("div"); actions.style.cssText="display:flex;justify-content:flex-end;gap:8px;";
    const cancel=document.createElement("button"); cancel.type="button"; cancel.textContent="Cancelar"; cancel.style.cssText="background:transparent;color:#e8edf5;border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:8px 14px;cursor:pointer;font:inherit;";
    const confirm=document.createElement("button"); confirm.type="button"; confirm.textContent=confirmLabel; confirm.style.cssText="background:#2f7cf6;color:#fff;border:1px solid #2f7cf6;border-radius:8px;padding:8px 14px;cursor:pointer;font:inherit;";
    actions.append(cancel,confirm); box.append(actions); overlay.append(box); document.body.append(overlay);
    const done=value=>{document.removeEventListener("keydown",onKey,true);overlay.remove();resolve(value);};
    const onKey=event=>{if(event.key==="Escape"){event.preventDefault();done(null);}else if(event.key==="Enter"){event.preventDefault();done(input?input.value:true);}};
    document.addEventListener("keydown",onKey,true);
    overlay.addEventListener("click",event=>{if(event.target===overlay)done(null);});
    cancel.addEventListener("click",()=>done(null));
    confirm.addEventListener("click",()=>done(input?input.value:true));
    if(input){input.focus();input.select();}else{confirm.focus();}
  });
}
function updateQuotaUI(q) {
    if (q && identity) identity.dev_ag_quota = q;
    const info = q || identity?.dev_ag_quota;
    if (!quotaBadge) return;
    if (!info || identity?.role === "admin") {
        quotaBadge.hidden = !identity;
        if (identity?.role === "admin") {
            quotaBadge.textContent = "Mestre · Ilimitado";
            if (navDevChip) navDevChip.textContent = "Admin";
            if (navAgChip) navAgChip.textContent = "Admin";
        }
        return;
    }
    quotaBadge.hidden = false;
    if (info.limit_kind === "daily") {
        quotaBadge.textContent = `Dev/AG: ${info.remaining ?? 0}/${info.limit ?? 300} hoje · Robusto`;
        if (navDevChip) navDevChip.textContent = "300/dia";
        if (navAgChip) navAgChip.textContent = "300/dia";
    } else {
        quotaBadge.textContent = `Dev/AG: ${info.remaining ?? 0}/${info.limit ?? 10} grátis`;
        if (navDevChip) navDevChip.textContent = `${info.remaining ?? 0}/${info.limit ?? 10}`;
        if (navAgChip) navAgChip.textContent = `${info.remaining ?? 0}/${info.limit ?? 10}`;
    }
}

function showUpgradeModal(detail = {}) {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;";
    const box = document.createElement("div");
    box.style.cssText = "background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:16px;padding:24px;width:min(480px,94vw);box-shadow:0 24px 60px rgba(0,0,0,.55);";
    box.innerHTML = `
      <div style="font-size:11px;font-weight:700;letter-spacing:.1em;color:var(--gold);text-transform:uppercase;margin-bottom:6px">Evolua seu Workspace</div>
      <h3 style="margin:0 0 10px;font-size:19px;">Limite inicial de 10 chamadas atingido</h3>
      <p style="margin:0 0 14px;font-size:13px;line-height:1.55;color:var(--muted)">${String(detail.message || "Você usou as 10 chamadas gratuitas incluídas no Developer Core e Antigravity.")}</p>
      <div style="padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);font-size:12px;line-height:1.55;margin-bottom:16px">
        <div>✓ <strong>Plano Studio (R$ 149,90/mês):</strong> 300 chamadas/dia no Developer Core + Antigravity, contexto 2x maior, envio de arquivos/código e execução robusta de projetos.</div>
        <div style="margin-top:6px">✓ <strong>Assinantes GAIA TAX (R$ 49,90 a R$ 599,90/mês):</strong> também desbloqueiam 300 chamadas/dia e modo robusto no Pandora One!</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;">
        <button type="button" id="up-close" class="admin-sandbox-btn">Fechar</button>
        <a href="/tax/planos" class="admin-sandbox-btn" style="text-decoration:none;display:inline-flex;align-items:center;">Planos GAIA TAX</a>
        <a href="/assinaturas" class="admin-sandbox-btn primary" style="text-decoration:none;display:inline-flex;align-items:center;">Assinar Studio</a>
      </div>
    `;
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    box.querySelector("#up-close").addEventListener("click", close);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
}

function showLegalModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;";
    const box = document.createElement("div");
    box.style.cssText = "background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:16px;padding:22px;width:min(720px,95vw);max-height:85vh;display:flex;flex-direction:column;gap:12px;box-shadow:0 24px 60px rgba(0,0,0,.55);";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <strong style="font-size:16px;">Termos de Uso &amp; Política de Privacidade (LGPD / CDC / Marco Civil)</strong>
        <button type="button" id="legal-close" class="admin-sandbox-btn">Fechar</button>
      </div>
      <div style="overflow-y:auto;font-size:13px;line-height:1.6;color:var(--muted);padding-right:6px">
        <p><strong>1. Conformidade Legal Brasil:</strong> Serviços operados em conformidade com a LGPD (Lei nº 13.709/2018), Marco Civil da Internet (Lei nº 12.965/2014), Código de Defesa do Consumidor (Lei nº 8.078/1990) e Lei de Software (Lei nº 9.609/1998).</p>
        <p><strong>2. Limites de Planos e Isolamento Técnico:</strong> Visitantes e planos Free/Starter/Pro possuem 10 chamadas combinadas no Developer Core e Antigravity em modo sandbox seguro de projetos (sem acesso administrativo à infraestrutura GAIA-NEMISIS, GAIA TAX ou Pandora One). Assinantes Studio (R$ 149,90/mês) e assinantes pagos do GAIA TAX possuem 300 chamadas/dia com execução robusta.</p>
        <p><strong>3. Direito de Arrependimento &amp; Dados:</strong> Assinaturas sem fidelidade com direito de arrependimento de 7 dias corridos (Art. 49 CDC). Processamento de IA realizado em instâncias locais privadas, sem treino em modelos públicos de terceiros. DPO/Contato: usaesuporte@gmail.com.</p>
        <p><a href="/termos.html" target="_blank" rel="noopener">Abrir Termos de Uso completos</a> · <a href="/privacidade.html" target="_blank" rel="noopener">Abrir Política de Privacidade completa</a></p>
      </div>
    `;
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    box.querySelector("#legal-close").addEventListener("click", close);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
}

function appendStudioBubble(role, text) {
    if (!studioHistory) return;
    const wrap = document.createElement("div");
    wrap.className = "message " + (role === "user" ? "message-user" : "message-assistant");
    const body = document.createElement("div");
    body.className = "message-content markdown-content";
    renderMarkdown(body, String(text || ""));
    wrap.appendChild(body);
    studioHistory.appendChild(wrap);
    studioHistory.scrollTop = studioHistory.scrollHeight;
}

function appendStudioStep(txt) {
    if (!studioSteps) return;
    const d = document.createElement("div");
    d.className = "studio-step-item";
    d.textContent = txt;
    studioSteps.appendChild(d);
    studioSteps.scrollTop = studioSteps.scrollHeight;
}

function resetStudioLivePanes() {
    if (studioSteps) studioSteps.replaceChildren();
    if (studioTokens) studioTokens.textContent = "";
    if (studioTerminal) studioTerminal.textContent = "";
    if (studioVisuals) studioVisuals.replaceChildren();
}

async function runLiveAdminDevStudio(text, attachmentIds) {
    if (!identity || identity.role !== "admin") throw new Error("Exclusivo do administrador.");
    appendStudioBubble("user", text);
    resetStudioLivePanes();
    if (studioLiveStatus) studioLiveStatus.textContent = "Executando no sandbox isolado...";
    if (studioCancelBtn) studioCancelBtn.hidden = false;

    const startRes = await request("/developer/admin-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, attachment_ids: attachmentIds })
    });
    const jid = startRes.job_id;
    activeAdminJobId = jid;
    let seq = 0;
    const deadline = Date.now() + 360000;
    let finalRes = startRes;

    try {
        while (Date.now() < deadline) {
            await new Promise(r => setTimeout(r, 800));
            const st = await request("/developer/admin-run/status", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ job_id: jid, since_seq: seq })
            });
            if (typeof st.next_seq === "number") seq = st.next_seq;
            for (const ev of (st.events || [])) {
                if (ev.kind === "step") {
                    appendStudioStep(ev.text);
                } else if (ev.kind === "token" && studioTokens) {
                    studioTokens.textContent += ev.text;
                    studioTokens.scrollTop = studioTokens.scrollHeight;
                } else if (ev.kind === "terminal" && studioTerminal) {
                    studioTerminal.textContent += ev.text + "\n";
                    studioTerminal.scrollTop = studioTerminal.scrollHeight;
                } else if (ev.kind === "screenshot" && studioVisuals && ev.meta?.image_data_url) {
                    const card = document.createElement("div");
                    const cap = document.createElement("div");
                    cap.style.cssText = "font-size:11px;font-weight:600;margin-bottom:4px;";
                    cap.textContent = ev.text + (ev.meta.vision ? (" — Visão: " + ev.meta.vision.slice(0, 180)) : "");
                    const im = document.createElement("img");
                    im.src = ev.meta.image_data_url;
                    card.append(cap, im);
                    studioVisuals.appendChild(card);
                } else if (ev.kind === "diff") {
                    appendStudioStep(ev.text);
                }
            }
            if (st.status !== "running") {
                finalRes = st;
                break;
            }
        }
    } finally {
        activeAdminJobId = null;
        if (studioCancelBtn) studioCancelBtn.hidden = true;
    }
    if (finalRes.status === "failed") throw new Error(finalRes.error || "falha no Live Dev Studio");
    if (studioLiveStatus) studioLiveStatus.textContent = finalRes.status === "cancelled" ? "Execução interrompida" : "Concluído no sandbox";
    if (attachmentIds.length) {
        uploadedAttachments = uploadedAttachments.filter(item => !attachmentIds.includes(item.file_id));
        renderAttachmentList();
    }
    if (finalRes.answer) appendStudioBubble("assistant", finalRes.answer);
}

function stopDesktopPolling() {
    if (desktopPollTimer) {
        clearInterval(desktopPollTimer);
        desktopPollTimer = null;
    }
}

async function fetchDesktopFrame() {
    if (activeModule !== "UbuntuDesktop" || identity?.role !== "admin") return;
    try {
        const res = await request("/developer/desktop", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "frame", quality: 75 })
        });
        if (res.image_data_url && ubuntuScreenImg) ubuntuScreenImg.src = res.image_data_url;
        if (dtStatusLabel) dtStatusLabel.textContent = `Ativo (${res.width}x${res.height})`;
    } catch (_) {}
}

function startDesktopPolling() {
    stopDesktopPolling();
    fetchDesktopFrame();
    desktopPollTimer = setInterval(fetchDesktopFrame, 800);
}

async function refreshUbuntuDesktopStatus() {
    if (!identity || identity.role !== "admin") return;
    try {
        const st = await request("/developer/desktop", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "status" })
        });
        if (dtStatusLabel) {
            dtStatusLabel.textContent = st.running
                ? `Ativo ${st.width}x${st.height} · timeout ${st.idle_timeout_remaining_sec}s`
                : "Desktop parado (clique em Iniciar Ubuntu Sandbox)";
        }
        if (st.running) startDesktopPolling();
        else stopDesktopPolling();
    } catch (e) {
        if (dtStatusLabel) dtStatusLabel.textContent = e.message || "Indisponível";
    }
}

async function refreshConversationList(activeId = currentConversationId) {
    if (identity && identity.role === "guest") return [];
    const result = await request("/conversations");
    const items = Array.isArray(result.items) ? result.items : [];
    const list = document.getElementById("conversation-list");
    list.replaceChildren();
    for (const item of items) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "nav-item history-item" + (item.id === activeId ? " active" : "");
        button.dataset.conversationId = item.id;
        button.title = item.title || "Conversa";
        const icon = document.createElement("span");
        icon.className = "nav-icon";
        icon.textContent = "•";
        const title = document.createElement("span");
        title.className = "history-title";
        title.textContent = item.title || "Conversa";
        button.append(icon,title);
    const renameAction = document.createElement("span"); renameAction.className = "history-action"; renameAction.textContent = "✎"; renameAction.title = "Renomear conversa";
    renameAction.addEventListener("click", async event => { event.stopPropagation(); const name = await showConversationModal({heading:"Renomear conversa",message:"Novo nome",initialValue:item.title || "Conversa",confirmLabel:"Confirmar"}); if (!name || !name.trim()) return; try { await request("/conversations/rename", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({conversation_id:item.id, title:name.trim()})}); await refreshConversationList(activeId); } catch (error) { setStatus(error.message); } });
    const deleteAction = document.createElement("span"); deleteAction.className = "history-action"; deleteAction.textContent = "🗑"; deleteAction.title = "Excluir conversa";
    deleteAction.addEventListener("click", async event => { event.stopPropagation(); if (!(await showConversationModal({heading:"Excluir conversa",message:"Excluir esta conversa?",confirmLabel:"Excluir"}))) return; try { await request("/conversations/delete", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({conversation_id:item.id})}); button.remove(); if (item.id === activeId) { await startNewConversation(); } else { await refreshConversationList(activeId); } } catch (error) { setStatus(error.message); } });
    button.append(renameAction, deleteAction);
        list.append(button);
    }
    return items;
}

async function loadConversationMessages(conversationId, refreshList = true, targetModule = null) {
    const moduleToKeep = ["Chat","Astra"].includes(targetModule) ? targetModule : (["Chat","Astra"].includes(activeModule) ? activeModule : "Chat");
    const selectionSeqAtStart = moduleSelectionSeq;
    const result = await request("/conversations/history", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({conversation_id:conversationId})
    });
    currentConversationId = result.conversation_id;
    pendingChatRequest = null;
    const stillSelected = selectionSeqAtStart === moduleSelectionSeq || activeModule === moduleToKeep;
    if (stillSelected) {
        activeModule = moduleToKeep;
        attachButton.disabled = !identity || busy;
        projectsButton.disabled = !identity || busy;
        document.querySelectorAll("[data-module]").forEach(button => {
            button.classList.toggle("active", button.dataset.module === moduleToKeep);
        });
        moduleTitle.textContent = moduleToKeep === "Astra" ? "Astra 6.3" : "Inteligência artificial";
        input.maxLength = 4000;
        input.placeholder = moduleToKeep === "Astra" ? "Envie uma mensagem para o Astra 6.3..." : "Envie uma mensagem para Pandora One...";
    }
    clearModuleSurface();
    for (const message of (result.messages || [])) {
        if (message.role === "user" || message.role === "assistant") {
            addMessage(message.role, message.content);
        }
    }
    if (refreshList) await refreshConversationList(currentConversationId);
    if (stillSelected) setStatus(moduleToKeep === "Astra" ? "Astra 6.3 ativo · GPT via Amazon Bedrock · limite diário de custo ativo." : "Conversa carregada com histórico privado.");
}

async function startNewConversation(targetModule = null) {
    const moduleToKeep = ["Chat","Astra"].includes(targetModule) ? targetModule : (["Chat","Astra"].includes(activeModule) ? activeModule : "Chat");
    const selectionSeqAtStart = moduleSelectionSeq;
    const result = await request("/conversations/new", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:"{}"
    });
    if (!result.id) throw new Error("Não foi possível criar uma nova conversa.");
    currentConversationId = result.id;
    pendingChatRequest = null;
    const stillSelected = selectionSeqAtStart === moduleSelectionSeq || activeModule === moduleToKeep;
    if (stillSelected) {
        activeModule = moduleToKeep;
        attachButton.disabled = !identity || busy;
        projectsButton.disabled = !identity || busy;
        document.querySelectorAll("[data-module]").forEach(button => {
            button.classList.toggle("active", button.dataset.module === moduleToKeep);
        });
        moduleTitle.textContent = moduleToKeep === "Astra" ? "Astra 6.3" : "Inteligência artificial";
        input.maxLength = 4000;
        input.placeholder = moduleToKeep === "Astra" ? "Envie uma mensagem para o Astra 6.3..." : "Envie uma mensagem para Pandora One...";
    }
    clearModuleSurface();
    await refreshConversationList(currentConversationId);
    if (stillSelected) setStatus(moduleToKeep === "Astra" ? "Astra 6.3 ativo · GPT via Amazon Bedrock · limite diário de custo ativo." : "Nova conversa pronta. O contexto anterior ficou separado.");
    input.focus();
}


// PANDORA_ATTACHMENTS_PROJECTS_V1
function renderAttachmentList() {
    attachmentList.replaceChildren();
    for (const item of uploadedAttachments) {
        const chip=document.createElement("span"); chip.className="attachment-chip";
        const label=document.createElement("span"); label.textContent=item.filename;
        const remove=document.createElement("button"); remove.type="button"; remove.textContent="×";
        remove.setAttribute("aria-label","Remover "+item.filename);
        remove.addEventListener("click",()=>{uploadedAttachments=uploadedAttachments.filter(x=>x.file_id!==item.file_id);renderAttachmentList();});
        chip.append(label,remove); attachmentList.append(chip);
    }
}
async function uploadSelectedFiles(files) {
    const selected=Array.from(files||[]);
    if (!selected.length) return;
    if (uploadedAttachments.length+selected.length>5) {setStatus("É permitido anexar até cinco arquivos por mensagem.");return;}
    for (const file of selected) {
        if (file.size<=0 || file.size>5*1024*1024) {setStatus("O arquivo "+file.name+" está vazio ou ultrapassa 5 MB.");continue;}
        try {
            setStatus("Enviando arquivo privado: "+file.name+"...");
            const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Não foi possível ler "+file.name));reader.readAsDataURL(file);});
            const result=await request("/files/upload",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({filename:file.name,mime_type:file.type||"application/octet-stream",data_base64:dataUrl.split(",")[1]})});
            if (!result.file_id) throw new Error("O servidor não confirmou o anexo.");
            uploadedAttachments.push(result); renderAttachmentList();
            setStatus("Arquivo anexado com acesso privado: "+result.filename+". Texto extraído: "+result.extracted_chars+" caracteres.");
        } catch(error) {setStatus(error.message||"Falha ao anexar o arquivo.");}
    }
    fileInput.value="";
}
async function loadProjects() {
    try {
        setStatus("Consultando os projetos vinculados à sua conta...");
        const result=await request("/projects");
        const projects=Array.isArray(result.projects)?result.projects:[];
        projectSelect.replaceChildren();
        const empty=document.createElement("option"); empty.value=""; empty.textContent="Sem projeto selecionado"; projectSelect.append(empty);
        for (const project of projects) {const option=document.createElement("option");option.value=project.project_id;option.textContent=project.title+" · "+project.stage;projectSelect.append(option);}
        projectSelect.hidden=false;
        if (selectedProjectId && projects.some(p=>p.project_id===selectedProjectId)) projectSelect.value=selectedProjectId;
        else {selectedProjectId=null;projectSelect.value="";}
        setStatus(projects.length?projects.length+" projeto(s) encontrados. Selecione um para usar como contexto do chat.":"Nenhum projeto está vinculado a esta conta no momento.");
    } catch(error) {setStatus(error.message||"Não foi possível consultar seus projetos.");}
}
// END PANDORA_ATTACHMENTS_PROJECTS_V1

function isInternalReasoning(text) {
    return /<think>|<analysis>|^\s*(?:wait,\s*the user|the user's message is|the user is asking|the assistant(?:'s)? task is|the instructions say|i need to (?:outline|structure|provide|make sure|respond)|need to structure|let me (?:check|think|make sure|break this down)|okay,\s*the user|wait,\s*the user|the user (?:wants|asked|is asking)|first,\s*i need to|but the user'?s|analysis\s*:|reasoning\s*:)/im.test(text);
}

const voiceLiveOverlay = document.getElementById("voice-live-overlay");
const voiceLiveStateEl = document.getElementById("voice-live-state");
const voiceOrbCanvas = document.getElementById("voice-orb-canvas");
const voiceCaptionUserEl = document.getElementById("voice-caption-user");
const voiceCaptionAiEl = document.getElementById("voice-caption-ai");
const voiceCtlMicBtn = document.getElementById("voice-ctl-mic");
const voiceCtlTextBtn = document.getElementById("voice-ctl-text");
const voiceCtlEndBtn = document.getElementById("voice-ctl-end");
const openVoiceModalBtn = document.getElementById("open-voice-modal-btn");

let sharedVoiceAudio = null;
let sharedVoiceCtx = null;
let activeSpeechRec = null;

function unlockVoiceAudio() {
    try {
        if (!sharedVoiceAudio) sharedVoiceAudio = new Audio();
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC && !sharedVoiceCtx) sharedVoiceCtx = new AC();
        if (sharedVoiceCtx && sharedVoiceCtx.state === "suspended") sharedVoiceCtx.resume().catch(() => {});
    } catch (_) {}
}

class VoiceOrbRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.gl = null;
        this.ctx2d = null;
        this.isWebGL = false;
        this.raf = 0;
        this.running = false;
        this.state = "idle";
        this.reducedMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        this.isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.hardwareConcurrency || 8) <= 4;
        this.amp = 0;
        this.targetAmp = 0;
        this.low = 0;
        this.mid = 0;
        this.high = 0;
        this.sLow = 0;
        this.sMid = 0;
        this.sHigh = 0;
        this.tapPulse = 0;
        this.stateWeights = { idle: 1, listen: 0, think: 0, speak: 0 };
        this.startTs = performance.now();
        this.lastFrameTs = this.startTs;
        this.particles2d = [];
        this.lastCompileErr = null;
        this._init();
    }

    _detectSoftwareGL(gl) {
        try {
            const dbg = gl.getExtension("WEBGL_debug_renderer_info");
            if (dbg) {
                const ren = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
                if (/SwiftShader|llvmpipe|Software|ANGLE \(Google/i.test(ren)) return true;
            }
        } catch (_) {}
        return false;
    }

    _compile(gl, vsSrc, fsSrc) {
        const mk = (type, src) => {
            const sh = gl.createShader(type);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
                throw new Error(gl.getShaderInfoLog(sh) || "shader_compile_error");
            }
            return sh;
        };
        const prog = gl.createProgram();
        gl.attachShader(prog, mk(gl.VERTEX_SHADER, vsSrc));
        gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, fsSrc));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            throw new Error(gl.getProgramInfoLog(prog) || "shader_link_error");
        }
        return prog;
    }

    _init() {
        if (!this.canvas) return;
        try {
            const opts = {
                alpha: true,
                antialias: true,
                premultipliedAlpha: false,
                preserveDrawingBuffer: true,
                powerPreference: "high-performance",
            };
            const gl = this.canvas.getContext("webgl", opts)
                || this.canvas.getContext("experimental-webgl", opts);
            if (gl) {
                this.gl = gl;
                this.softGL = this._detectSoftwareGL(gl);
                this._initWebGL(gl);
                this.isWebGL = true;
                return;
            }
        } catch (err) {
            this.lastCompileErr = String(err && (err.message || err));
            console.warn("VoiceOrb WebGL fallback:", err);
            this.gl = null;
            if (this.canvas && this.canvas.parentNode) {
                const fresh = this.canvas.cloneNode(false);
                this.canvas.replaceWith(fresh);
                this.canvas = fresh;
            }
        }
        this.ctx2d = this.canvas.getContext("2d");
        const count = this.isMobile ? 26 : 44;
        for (let i = 0; i < count; i++) {
            this.particles2d.push({
                ang: (i / count) * Math.PI * 2,
                rad: 0.78 + (i % 5) * 0.08,
                spd: (0.28 + (i % 7) * 0.08) * (i % 2 ? 1 : -1),
                tilt: ((i % 9) - 4) * 0.14,
                sz: 1.4 + (i % 3) * 0.9,
            });
        }
    }

    _initWebGL(gl) {
        const quadVS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
attribute vec2 aPos;
void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
        const orbFS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;
uniform float uTime;
uniform float uAmp;
uniform float uLow;
uniform float uMid;
uniform float uHigh;
uniform float uStateIdle;
uniform float uStateListen;
uniform float uStateThink;
uniform float uStateSpeak;
uniform float uMotion;
uniform float uPulse;

float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
        mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
        mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
        f.z
    );
}

float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.52;
    mat3 rot = mat3(
        0.80, -0.48,  0.36,
        0.54,  0.83, -0.10,
       -0.25,  0.27,  0.93
    );
    for (int i = 0; i < 3; i++) {
        v += a * noise3(p);
        p = rot * p * 2.03 + vec3(1.7, 9.2, 4.3);
        a *= 0.5;
    }
    return v;
}

vec3 rotY(vec3 p, float a) {
    float c = cos(a), s = sin(a);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

vec3 rotX(vec3 p, float a) {
    float c = cos(a), s = sin(a);
    return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float waveDisp(vec3 n, float t) {
    float speed = (1.0 + uStateThink * 1.15 + uStateSpeak * 0.45) * uMotion;
    float w1 = sin(n.x * 2.8 + t * 1.7 * speed) * cos(n.y * 2.5 - t * 1.3 * speed);
    float w2 = sin((n.z * 3.8 + n.x * 2.1) - t * 2.6 * speed);
    float w3 = sin(n.y * 6.5 + n.z * 5.2 + t * 3.8 * speed);
    float breath = sin(t * 1.25 * uMotion) * (0.008 + 0.006 * uStateIdle);
    return breath + (0.006 + uLow * 0.022 + uAmp * 0.018) * w1
         + (0.004 + uMid * 0.015) * w2
         + (uHigh * 0.010 + uPulse * 0.016) * w3;
}

vec4 ringGlow(vec3 ro, vec3 rd, float maxT, vec3 nrm, float rTarget, float width, vec3 col, float spinPhase, float orbOcclude) {
    float denom = dot(rd, nrm);
    float edgeFade = smoothstep(0.10, 0.36, abs(denom));
    if (edgeFade < 0.005) return vec4(0.0);
    float t = -dot(ro, nrm) / denom;
    if (t <= 0.0) return vec4(0.0);
    vec3 p = ro + rd * t;
    float r = length(p);
    float d = abs(r - rTarget);
    float core = exp(-(d * d) / (width * width));
    float halo = exp(-(d * d) / (width * width * 10.0)) * 0.24;
    float intensity = (core + halo) * edgeFade;
    if (intensity < 0.003) return vec4(0.0);

    vec3 refA = normalize(cross(nrm, vec3(0.0, 1.0, 0.15)));
    vec3 refB = normalize(cross(nrm, refA));
    float ang = atan(dot(p, refB), dot(p, refA));
    float comet = 0.36 + 0.64 * (0.5 + 0.5 * cos(ang - spinPhase)) + 0.30 * pow(max(0.0, cos(ang * 2.0 + spinPhase * 1.3)), 3.0);

    float occ = 1.0;
    if (t > maxT) {
        occ = mix(0.22, 0.04, orbOcclude);
    }
    return vec4(col * intensity * comet * occ, intensity * occ * 0.88);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
    float rScreen = length(uv);
    float t = uTime;

    vec3 ro = vec3(0.0, 0.0, 2.38);
    vec3 rd = normalize(vec3(uv * 2.18, -1.85));

    vec3 cCyan      = vec3(0.00, 0.84, 1.00);
    vec3 cAqua      = vec3(0.06, 0.96, 0.96);
    vec3 cSapphire  = vec3(0.03, 0.22, 0.88);
    vec3 cGold      = vec3(1.00, 0.58, 0.04);
    vec3 cAmber     = vec3(0.76, 0.28, 0.01);
    vec3 cSolar     = vec3(1.00, 0.82, 0.22);

    float nonThink = clamp(1.0 - uStateThink, 0.0, 1.0);
    vec3 colA = mix(cGold, mix(cCyan, cAqua, uStateListen * 0.75), nonThink);
    vec3 colB = mix(cAmber, mix(cSapphire, vec3(0.04, 0.42, 0.94), uStateListen * 0.5), nonThink);
    vec3 colThreadB = mix(mix(cAqua, cSolar, uStateSpeak * 0.94), cSolar, uStateThink);
    vec3 colSpec    = mix(vec3(0.62, 0.96, 1.00), vec3(1.00, 0.86, 0.38), uStateThink);

    vec3 cDeepGlass = mix(vec3(0.003, 0.010, 0.036), vec3(0.030, 0.009, 0.001), uStateThink);

    float radiusBase = 0.56 + uAmp * 0.042 + uPulse * 0.032 + uStateListen * 0.018;

    // 1. Background atmospheric halo & acoustic harmonic ripple rings
    float radial = length(uv);
    vec3 bgGlow = colA * exp(-radial * 3.5) * (0.14 + uAmp * 0.22 + uStateListen * 0.08)
                + mix(colB, cGold, uStateSpeak * 0.52) * exp(-radial * 2.35) * (0.10 + uStateThink * 0.16 + uStateSpeak * 0.12);

    float sonicEnv = clamp(uAmp * 1.2 + uPulse * 1.0 + uStateSpeak * 0.28 + uStateListen * 0.18, 0.0, 1.25);
    float wRing1 = exp(-pow((radial - fract(t * 0.58) * 0.42 - 0.305) / 0.014, 2.0)) * (1.0 - fract(t * 0.58));
    float wRing2 = exp(-pow((radial - fract(t * 0.58 + 0.5) * 0.42 - 0.305) / 0.012, 2.0)) * (1.0 - fract(t * 0.58 + 0.5));
    bgGlow += mix(colA, colThreadB, 0.48) * (wRing1 + wRing2) * sonicEnv * 0.26 * smoothstep(0.28, 0.34, radial);

    // 2. Ray-sphere intersection
    float b = dot(ro, rd);
    float c = dot(ro, ro) - (radiusBase * 1.08) * (radiusBase * 1.08);
    float h = b * b - c;

    vec3 outCol = bgGlow;
    float sphereDepth = 99.0;
    float edgeMask = 0.0;

    if (h > 0.0) {
        float sqrtH = sqrt(h);
        float tNear = -b - sqrtH;
        float tFar  = -b + sqrtH;
        float tHit = -1.0;
        float tPrev = tNear;
        vec3 pPrev = ro + rd * tPrev;
        float fPrev = length(pPrev) - (radiusBase + waveDisp(normalize(pPrev), t));

        const int SURF_STEPS = 12;
        float dtS = (tFar - tNear) / float(SURF_STEPS);
        for (int i = 1; i <= SURF_STEPS; i++) {
            float tCur = tNear + float(i) * dtS;
            vec3 pCur = ro + rd * tCur;
            float fCur = length(pCur) - (radiusBase + waveDisp(normalize(pCur), t));
            if (fCur <= 0.0 && fPrev > 0.0) {
                float alpha = clamp(fPrev / max(0.0001, fPrev - fCur), 0.0, 1.0);
                tHit = mix(tPrev, tCur, alpha);
                break;
            }
            if (fCur <= 0.0 && i == 1) {
                tHit = tCur;
                break;
            }
            tPrev = tCur;
            fPrev = fCur;
        }

        if (tHit > 0.0) {
            sphereDepth = tHit;
            vec3 pSurf = ro + rd * tHit;
            vec3 baseN = normalize(pSurf);

            vec3 epsX = normalize(cross(abs(baseN.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), baseN));
            vec3 epsY = cross(baseN, epsX);
            float e = 0.025;
            float d0 = waveDisp(baseN, t);
            float dX = waveDisp(normalize(baseN + epsX * e), t);
            float dY = waveDisp(normalize(baseN + epsY * e), t);
            vec3 N = normalize(baseN - (epsX * (dX - d0) + epsY * (dY - d0)) / (e * 1.15));
            vec3 V = -rd;

            float ndv = max(0.001, dot(N, V));
            float fresnel = pow(1.0 - ndv, 3.0);
            edgeMask = smoothstep(0.05, 0.45, ndv);

            // Volumetric interior FBM plasma with silky curved aurora ribbons inside dark optical crystal
            float exitDist = max(0.25, (-b + sqrt(max(0.0, h))) - tHit);
            vec3 accPlasma = cDeepGlass;
            float transmittance = 1.0;
            float jitter = hash31(vec3(gl_FragCoord.xy, fract(t) * 60.0)) * 0.04;
            float flowSpd = (0.45 + uStateThink * 0.78 + uAmp * 0.52) * uMotion;

            const int VOL_STEPS = 12;
            float stepLen = min(exitDist, radiusBase * 1.75) / float(VOL_STEPS);
            vec3 refractRd = normalize(mix(rd, refract(rd, N, 0.68), 0.62));

            for (int j = 0; j < VOL_STEPS; j++) {
                float sd = (float(j) + 0.35 + jitter) * stepLen;
                vec3 pos = pSurf + refractRd * sd;
                float rNorm = clamp(length(pos) / radiusBase, 0.0, 1.2);
                vec3 qPos = rotY(pos * 2.75, t * flowSpd * 0.58 + rNorm * 1.25);
                qPos = rotX(qPos, sin(t * 0.42 * flowSpd) * 0.55);

                vec3 warp = vec3(
                    fbm(qPos + vec3(0.0, t * flowSpd * 0.45, 0.0)),
                    fbm(qPos + vec3(5.2, -t * flowSpd * 0.35, 1.3)),
                    fbm(qPos + vec3(-2.4, 3.1, t * flowSpd * 0.4))
                );
                float f1 = fbm(qPos * 1.25 + warp * (1.85 + uMid * 0.65));
                float f2 = fbm(qPos * 2.05 - warp * 1.45 + vec3(2.1, -1.7, t * flowSpd * 0.35));
                float auroraMod = 0.55 + 0.45 * sin(qPos.x * 3.1 - qPos.y * 2.4 + warp.y * 4.5 + t * flowSpd * 0.8);

                float filamentA = pow(smoothstep(0.45, 0.80, f1), 1.45) * (0.72 + 0.45 * auroraMod);
                float filamentB = pow(smoothstep(0.52, 0.84, f2), 1.50) * (1.0 - filamentA * 0.50);
                float coreHeart = exp(-rNorm * rNorm * (5.2 - uAmp * 1.4));

                vec3 ribCol = mix(colB * 0.32, colA * 1.28, filamentA);
                ribCol = mix(ribCol, colThreadB * 1.48, filamentB * (0.72 + uStateSpeak * 0.45));
                ribCol += mix(colA, cSolar, uStateSpeak * 0.40 + uStateThink * 0.85) * coreHeart * (0.45 + uAmp * 0.72);

                float absStep = (0.024 + filamentA * 0.095 + filamentB * 0.092);
                accPlasma += ribCol * absStep * transmittance;
                transmittance *= (1.0 - absStep * 0.74);
            }

            // Glass specular highlights & crisp single Fresnel chromatic rim
            vec3 L1 = normalize(vec3(-0.62, 0.76, 0.62));
            vec3 L2 = normalize(vec3(0.75, -0.45, 0.48));
            vec3 H1 = normalize(L1 + V);
            vec3 H2 = normalize(L2 + V);
            float spec1 = pow(max(0.0, dot(N, H1)), 54.0) * 0.95;
            float spec2 = pow(max(0.0, dot(N, H2)), 26.0) * 0.38;

            float fresR = pow(1.0 - max(0.0, dot(N, V) - 0.02), 3.3);
            float fresG = fresnel;
            float fresB = pow(1.0 - min(1.0, dot(N, V) + 0.02), 2.7);
            vec3 glassRim = vec3(fresR, fresG, fresB) * mix(colA, colSpec, 0.25) * (0.74 + uAmp * 0.65);

            vec3 sphereCol = mix(cDeepGlass, accPlasma, 0.95)
                           + glassRim
                           + colSpec * spec1
                           + colB * spec2;

            float aaEdge = smoothstep(0.0, 0.14, ndv);
            outCol = mix(outCol, sphereCol, clamp(0.96 * aaEdge + fresnel * 0.45, 0.0, 1.0));
        }
    }

    // 3. Analytical 3D silky orbital light arcs
    float sOrb = (1.0 + uStateThink * 0.95 + uStateSpeak * 0.42 + uAmp * 0.48) * uMotion;
    vec3 n1 = normalize(rotY(rotX(vec3(0.18, 0.86, 0.47), 0.30 * sin(t * 0.27 * uMotion)), t * 0.22 * sOrb));
    vec3 n2 = normalize(rotY(rotX(vec3(-0.52, 0.74, -0.42), -0.32 * cos(t * 0.23 * uMotion)), -t * 0.18 * sOrb));
    vec3 n3 = normalize(rotY(vec3(0.38, 0.66, 0.64), t * 0.14 * sOrb));

    float ringRad1 = radiusBase * (1.28 + uLow * 0.10 + uPulse * 0.08);
    float ringRad2 = radiusBase * (1.40 + uMid * 0.11 + uAmp * 0.07);
    float ringRad3 = radiusBase * (1.52 + uHigh * 0.08 + uStateThink * 0.05);

    vec4 rg1 = ringGlow(ro, rd, sphereDepth, n1, ringRad1, 0.0080, mix(colA, colSpec, 0.25), t * 1.15 * sOrb, edgeMask);
    vec4 rg2 = ringGlow(ro, rd, sphereDepth, n2, ringRad2, 0.0072, mix(cGold, cSolar, 0.38), -t * 0.92 * sOrb + 2.1, edgeMask);
    vec4 rg3 = ringGlow(ro, rd, sphereDepth, n3, ringRad3, 0.0055, mix(colA, colB, 0.45), t * 0.75 * sOrb + 4.2, edgeMask);

    outCol += rg1.rgb * 0.84 + rg2.rgb * 0.84 + rg3.rgb * 0.58;

    // 4. Soft volumetric bokeh energy motes
    for (int k = 0; k < 12; k++) {
        float fk = float(k);
        float ang = fk * 0.5236 + t * (0.28 + 0.04 * mod(fk, 4.0)) * (mod(fk, 2.0) < 0.5 ? 1.0 : -1.0) * sOrb;
        float elev = sin(fk * 1.7 + t * 0.35 * uMotion) * 0.62;
        float radM = radiusBase * (1.22 + 0.08 * mod(fk, 5.0) + uAmp * 0.16);
        vec3 mp = vec3(cos(ang) * cos(elev), sin(elev) * 0.82, sin(ang) * cos(elev)) * radM;
        float tM = dot(mp - ro, rd);
        if (tM > 0.0) {
            float dRay = length((ro + rd * tM) - mp);
            float sz = 0.010 + 0.005 * mod(fk, 3.0) + uHigh * 0.006;
            float glow = exp(-(dRay * dRay) / (sz * sz));
            float occ = (tM > sphereDepth) ? 0.16 : 1.0;
            vec3 mc = (mod(fk, 3.0) < 1.0 || uStateThink > 0.5) ? cSolar : colSpec;
            outCol += mc * glow * (0.50 + 0.50 * sin(t * 2.4 + fk * 1.9)) * occ * 0.38;
        }
    }

    outCol = aces(outCol);
    outCol = pow(outCol, vec3(1.0 / 2.2));
    float lum = max(outCol.r, max(outCol.g, outCol.b));
    float vignette = 1.0 - smoothstep(0.36, 0.495, rScreen);
    float alpha = clamp(lum * 1.52 * vignette, 0.0, 1.0);
    gl_FragColor = vec4(outCol * vignette, alpha);
}
`;
        this.orbProg = this._compile(gl, quadVS, orbFS);
        this.quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
        gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
            gl.STATIC_DRAW
        );
    }

    setState(st) {
        this.state = st || "idle";
    }

    triggerTapPulse() {
        this.tapPulse = 1.0;
    }

    setAudioMetrics(amp, low = 0, mid = 0, high = 0) {
        this.targetAmp = Math.max(0, Math.min(1, amp));
        this.low = Math.max(0, Math.min(1, low));
        this.mid = Math.max(0, Math.min(1, mid));
        this.high = Math.max(0, Math.min(1, high));
    }

    resize() {
        if (!this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        const maxDpr = (this.isMobile || this.softGL) ? 1.35 : 1.75;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        const rawW = Math.round((rect.width || 360) * dpr);
        const rawH = Math.round((rect.height || 360) * dpr);
        const cap = (this.isMobile || this.softGL) ? 460 : 560;
        const scale = Math.min(1, cap / Math.max(1, rawW, rawH));
        const w = Math.max(180, Math.round(rawW * scale));
        const h = Math.max(180, Math.round(rawH * scale));
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.lastFrameTs = performance.now();
        this.resize();
        const loop = () => {
            if (!this.running) return;
            const ov = document.getElementById("voice-live-overlay");
            if (!document.hidden && (!ov || !ov.hidden)) {
                this._renderFrame();
            }
            this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
    }

    stop() {
        this.running = false;
        cancelAnimationFrame(this.raf);
    }

    _renderFrame() {
        this.resize();
        const now = performance.now();
        const dt = Math.min(0.12, Math.max(0.008, (now - this.lastFrameTs) * 0.001));
        this.lastFrameTs = now;
        const t = (now - this.startTs) * 0.001;

        const audioLerp = 1.0 - Math.exp(-dt * 14.0);
        const stateLerp = 1.0 - Math.exp(-dt * 5.2);
        this.amp += (this.targetAmp - this.amp) * audioLerp;
        this.sLow += (this.low - this.sLow) * audioLerp;
        this.sMid += (this.mid - this.sMid) * audioLerp;
        this.sHigh += (this.high - this.sHigh) * audioLerp;
        this.tapPulse *= Math.exp(-dt * 5.0);

        const targetIdle = this.state === "idle" ? 1 : 0;
        const targetListen = this.state === "listening" ? 1 : 0;
        const targetThink = this.state === "thinking" ? 1 : 0;
        const targetSpeak = this.state === "speaking" ? 1 : 0;
        this.stateWeights.idle += (targetIdle - this.stateWeights.idle) * stateLerp;
        this.stateWeights.listen += (targetListen - this.stateWeights.listen) * stateLerp;
        this.stateWeights.think += (targetThink - this.stateWeights.think) * stateLerp;
        this.stateWeights.speak += (targetSpeak - this.stateWeights.speak) * stateLerp;

        const motion = this.reducedMotion ? 0.28 : 1.0;

        if (!this.isWebGL || !this.gl) {
            this._render2D(t, motion);
            return;
        }
        const gl = this.gl;
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);

        gl.useProgram(this.orbProg);
        const aPos = gl.getAttribLocation(this.orbProg, "aPos");
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.uniform2f(gl.getUniformLocation(this.orbProg, "uRes"), this.canvas.width, this.canvas.height);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uTime"), t);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uAmp"), this.amp * (this.reducedMotion ? 0.45 : 1.0));
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uLow"), this.sLow);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uMid"), this.sMid);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uHigh"), this.sHigh);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uStateIdle"), this.stateWeights.idle);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uStateListen"), this.stateWeights.listen);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uStateThink"), this.stateWeights.think);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uStateSpeak"), this.stateWeights.speak);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uMotion"), motion);
        gl.uniform1f(gl.getUniformLocation(this.orbProg, "uPulse"), this.tapPulse);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    _render2D(t, motion) {
        const ctx = this.ctx2d;
        if (!ctx) return;
        const w = this.canvas.width, h = this.canvas.height;
        const cx = w * 0.5, cy = h * 0.5, R = Math.min(w, h) * 0.255;
        ctx.clearRect(0, 0, w, h);
        const think = this.stateWeights.think;
        const mainRGB = think > 0.45 ? "245, 165, 25" : "0, 224, 255";
        const secRGB = (think > 0.25 || this.stateWeights.speak > 0.35) ? "253, 224, 130" : "37, 99, 235";

        const bg = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 2.05);
        bg.addColorStop(0, `rgba(${mainRGB}, ${0.32 + this.amp * 0.28})`);
        bg.addColorStop(0.55, `rgba(${secRGB}, ${0.12 + this.amp * 0.14})`);
        bg.addColorStop(1, "rgba(5, 5, 7, 0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 2.1, 0, Math.PI * 2);
        ctx.fill();

        const core = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.25, R * 0.08, cx, cy, R * (1 + this.amp * 0.12));
        core.addColorStop(0, `rgba(${secRGB}, 0.92)`);
        core.addColorStop(0.38, `rgba(${mainRGB}, 0.55)`);
        core.addColorStop(0.82, "rgba(10, 22, 48, 0.95)");
        core.addColorStop(1, `rgba(${mainRGB}, 0.85)`);
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (1 + this.amp * 0.12), 0, Math.PI * 2);
        ctx.fill();

        for (let k = 0; k < 3; k++) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(t * (0.35 + k * 0.18) * motion * (k % 2 ? -1 : 1));
            ctx.beginPath();
            ctx.ellipse(0, 0, R * (1.28 + k * 0.12), R * (0.44 + k * 0.08), 0, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${k === 1 ? secRGB : mainRGB}, ${0.36 + this.amp * 0.38})`;
            ctx.lineWidth = Math.max(1.5, w * 0.004);
            ctx.stroke();
            ctx.restore();
        }
    }
}

const VoiceLiveController = (() => {
    let renderer = null;
    let state = "idle";
    let isOpen = false;
    let isMuted = false;
    let activeJobId = null;
    let micStream = null;
    let micAnalyser = null;
    let micBins = null;
    let playAnalyser = null;
    let playBins = null;
    let activeBufferSrc = null;
    let mediaRec = null;
    let mediaChunks = [];
    let speechRec = null;
    let vadRaf = 0;
    let ttsQueue = [];
    let ttsPlaying = false;
    let streamDone = true;
    let finalAssistantText = "";
    let turnGen = 0;
    let lastRenderedWords = 0;
    let synthAmpTimer = null;
    let bargeInCount = 0;

    function ensureRenderer() {
        if (!renderer && voiceOrbCanvas) renderer = new VoiceOrbRenderer(voiceOrbCanvas);
        return renderer;
    }

    function setState(nextState, labelOverride) {
        state = nextState || "idle";
        if (voiceLiveOverlay) voiceLiveOverlay.dataset.state = state;
        const labels = {
            idle: "Toque no orbe para falar",
            listening: "Pode falar, estou te ouvindo...",
            thinking: "Um instante...",
            speaking: "Pandora falando · Toque no orbe para interromper",
        };
        if (voiceLiveStateEl) voiceLiveStateEl.textContent = labelOverride || labels[state] || "";
        const orb = ensureRenderer();
        if (orb) orb.setState(state);
        if (voiceCtlMicBtn) {
            voiceCtlMicBtn.classList.toggle("is-listening", state === "listening" && !isMuted);
            voiceCtlMicBtn.classList.toggle("is-muted", isMuted);
        }
    }

    function setUserCaption(txt) {
        if (voiceCaptionUserEl) voiceCaptionUserEl.textContent = String(txt || "").trim();
    }

    function setAiCaptionStreaming(fullText, forceReset = false) {
        if (!voiceCaptionAiEl) return;
        const clean = String(fullText || "").replace(/[`*_#]+/g, " ").replace(/\s+/g, " ").trim();
        if (!clean || forceReset) {
            voiceCaptionAiEl.replaceChildren();
            lastRenderedWords = 0;
            if (!clean) return;
        }
        const words = clean.split(" ");
        const maxVisible = window.innerWidth <= 768 ? 36 : 64;
        const startIdx = Math.max(0, words.length - maxVisible);
        if (startIdx > 0 || words.length < lastRenderedWords) {
            voiceCaptionAiEl.replaceChildren();
            const slice = words.slice(startIdx);
            for (const w of slice) {
                const sp = document.createElement("span");
                sp.className = "voice-word";
                sp.textContent = w + " ";
                voiceCaptionAiEl.appendChild(sp);
            }
            lastRenderedWords = words.length;
            return;
        }
        if (lastRenderedWords > 0 && voiceCaptionAiEl.lastChild) {
            voiceCaptionAiEl.lastChild.textContent = words[lastRenderedWords - 1] + " ";
        }
        for (let i = lastRenderedWords; i < words.length; i++) {
            const sp = document.createElement("span");
            sp.className = "voice-word";
            sp.textContent = words[i] + " ";
            voiceCaptionAiEl.appendChild(sp);
        }
        lastRenderedWords = words.length;
    }

    function stopAllAudioOutput() {
        turnGen++;
        ttsQueue = [];
        ttsPlaying = false;
        if (synthAmpTimer) { clearInterval(synthAmpTimer); synthAmpTimer = null; }
        if (activeBufferSrc) {
            try { activeBufferSrc.onended = null; activeBufferSrc.stop(0); } catch (_) {}
            activeBufferSrc = null;
        }
        if ("speechSynthesis" in window) {
            try { window.speechSynthesis.cancel(); } catch (_) {}
        }
        if (sharedVoiceAudio && !sharedVoiceAudio.paused) {
            try { sharedVoiceAudio.pause(); sharedVoiceAudio.currentTime = 0; } catch (_) {}
        }
        const orb = ensureRenderer();
        if (orb) orb.setAudioMetrics(0, 0, 0, 0);
    }

    function stopListening() {
        cancelAnimationFrame(vadRaf);
        if (speechRec) {
            try { speechRec.onend = null; speechRec.onerror = null; speechRec.onresult = null; speechRec.stop(); } catch (_) {}
            speechRec = null;
        }
        if (mediaRec && mediaRec.state === "recording") {
            try { mediaRec.onstop = null; mediaRec.stop(); } catch (_) {}
        }
        mediaRec = null;
        if (micStream) {
            try { micStream.getTracks().forEach(t => t.stop()); } catch (_) {}
            micStream = null;
        }
        micAnalyser = null;
        micBins = null;
    }

    function cancelActiveChatJob() {
        if (activeJobId) {
            const jid = activeJobId;
            activeJobId = null;
            chatStopRequested = true;
            request("/chat/status", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ job_id: jid, action: "cancel" }),
            }).catch(() => {});
        }
    }

    function sampleAnalyser(analyser, bins) {
        if (!analyser || !bins) return { amp: 0, low: 0, mid: 0, high: 0 };
        analyser.getByteFrequencyData(bins);
        const sr = (sharedVoiceCtx && sharedVoiceCtx.sampleRate) || 48000;
        const fftN = analyser.fftSize || (bins.length * 2) || 512;
        const hzPerBin = sr / fftN;
        let lowSum = 0, lowN = 0, midSum = 0, midN = 0, highSum = 0, highN = 0;
        let sumSq = 0, totalN = 0;
        const maxIdx = Math.min(bins.length, Math.floor(6000 / Math.max(1, hzPerBin)) + 1);
        for (let i = 1; i < maxIdx; i++) {
            const hz = i * hzPerBin;
            if (hz < 80) continue;
            const v = bins[i] / 255;
            sumSq += v * v;
            totalN++;
            if (hz < 320) { lowSum += v; lowN++; }
            else if (hz < 1600) { midSum += v; midN++; }
            else if (hz <= 5500) { highSum += v; highN++; }
        }
        const low = lowN ? lowSum / lowN : 0;
        const mid = midN ? midSum / midN : 0;
        const high = highN ? highSum / highN : 0;
        const rms = totalN ? Math.sqrt(sumSq / totalN) : 0;
        const amp = Math.min(1.0, rms * 1.15 + mid * 0.35 + low * 0.25);
        return { amp, low, mid, high };
    }

    async function fetchTtsPromise(sentence) {
        const clean = String(sentence || "").replace(/[`*_#>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 450);
        if (!clean) return null;
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 30000) : null;
        try {
            const res = await request("/voice/tts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: ctrl ? ctrl.signal : undefined,
                body: JSON.stringify({ text: clean, format: "mp3" }),
            });
            if (!res || !res.audio_base64) return { fallbackText: clean };
            let audioBuf = null;
            if (sharedVoiceCtx) {
                try {
                    const bin = atob(res.audio_base64);
                    const bytes = new Uint8Array(bin.length);
                    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                    audioBuf = await sharedVoiceCtx.decodeAudioData(bytes.buffer.slice(0));
                } catch (_) {
                    audioBuf = null;
                }
            }
            return { audioBuf, audioBase64: res.audio_base64, mimeType: res.mime_type || "audio/wav", fallbackText: clean };
        } catch (_) {
            return { fallbackText: clean };
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    async function playTtsItem(item, gen) {
        if (!isOpen || gen !== turnGen) return;
        const orb = ensureRenderer();
        if ((item.audioBuf || item.audioBase64) && sharedVoiceCtx) {
            try {
                if (sharedVoiceCtx.state === "suspended") await sharedVoiceCtx.resume();
                let audioBuf = item.audioBuf || null;
                if (!audioBuf && item.audioBase64) {
                    const bin = atob(item.audioBase64);
                    const bytes = new Uint8Array(bin.length);
                    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                    audioBuf = await sharedVoiceCtx.decodeAudioData(bytes.buffer.slice(0));
                }
                if (!audioBuf || !isOpen || gen !== turnGen) return;
                if (!playAnalyser) {
                    playAnalyser = sharedVoiceCtx.createAnalyser();
                    playAnalyser.fftSize = 512;
                    playAnalyser.smoothingTimeConstant = 0.78;
                    playBins = new Uint8Array(playAnalyser.frequencyBinCount);
                    playAnalyser.connect(sharedVoiceCtx.destination);
                }
                const src = sharedVoiceCtx.createBufferSource();
                src.buffer = audioBuf;
                src.connect(playAnalyser);
                activeBufferSrc = src;
                await new Promise(resolve => {
                    let done = false;
                    const finish = () => { if (!done) { done = true; resolve(); } };
                    src.onended = finish;
                    const pump = () => {
                        if (done || !isOpen || gen !== turnGen) { finish(); return; }
                        const m = sampleAnalyser(playAnalyser, playBins);
                        if (orb) orb.setAudioMetrics(Math.max(0.08, m.amp * 1.4), m.low, m.mid, m.high);
                        requestAnimationFrame(pump);
                    };
                    src.start(0);
                    requestAnimationFrame(pump);
                });
                activeBufferSrc = null;
                return;
            } catch (_) {
                activeBufferSrc = null;
            }
        }
        if ("speechSynthesis" in window && item.fallbackText) {
            await new Promise(resolve => {
                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    if (synthAmpTimer) { clearInterval(synthAmpTimer); synthAmpTimer = null; }
                    if (orb) orb.setAudioMetrics(0, 0, 0, 0);
                    resolve();
                };
                try {
                    const ut = new SpeechSynthesisUtterance(item.fallbackText);
                    ut.lang = "pt-BR";
                    ut.rate = 1.02;
                    try {
                        const voices = (window.speechSynthesis.getVoices && window.speechSynthesis.getVoices()) || [];
                        const pt = voices.filter(v => /pt[-_]br/i.test(v.lang || ""));
                        const pick = pt.find(v => /Google\s+portugu|Francisca|Thalita|Luciana|Natural/i.test(v.name || "")) || pt[0];
                        if (pick) ut.voice = pick;
                    } catch (_) {}
                    ut.onend = finish;
                    ut.onerror = finish;
                    let phase = 0;
                    synthAmpTimer = setInterval(() => {
                        if (done || !isOpen || gen !== turnGen) { finish(); return; }
                        phase += 0.35;
                        const a = 0.25 + Math.abs(Math.sin(phase)) * 0.45;
                        if (orb) orb.setAudioMetrics(a, a * 0.9, a * 0.7, a * 0.4);
                    }, 55);
                    window.speechSynthesis.cancel();
                    window.speechSynthesis.speak(ut);
                    setTimeout(finish, Math.max(2500, item.fallbackText.length * 95));
                } catch (_) {
                    finish();
                }
            });
        }
    }

    async function drainTtsQueue(gen) {
        if (ttsPlaying) return;
        ttsPlaying = true;
        try {
            while (ttsQueue.length > 0 && isOpen && gen === turnGen) {
                const promise = ttsQueue.shift();
                setState("speaking");
                const resolved = await promise;
                if (!isOpen || gen !== turnGen) break;
                if (resolved) await playTtsItem(resolved, gen);
            }
        } finally {
            ttsPlaying = false;
            if (isOpen && gen === turnGen && streamDone && ttsQueue.length === 0) {
                const orb = ensureRenderer();
                if (orb) orb.setAudioMetrics(0, 0, 0, 0);
                if (!isMuted) {
                    setState("idle", "Sua vez · ouvindo...");
                    setTimeout(() => {
                        if (isOpen && gen === turnGen && !isMuted) startListening();
                    }, 350);
                } else {
                    setState("idle", "Microfone silenciado · Toque no orbe para falar");
                }
            }
        }
    }

    function enqueueVoiceSentence(sentence, gen) {
        const clean = String(sentence || "").trim();
        if (!clean || !isOpen || gen !== turnGen) return;
        ttsQueue.push(fetchTtsPromise(clean));
        drainTtsQueue(gen);
    }

    async function sendVoiceTranscript(transcript) {
        const text = String(transcript || "").trim();
        if (!text || !isOpen) return;
        stopListening();
        stopAllAudioOutput();
        const myGen = turnGen;
        streamDone = false;
        finalAssistantText = "";
        setUserCaption("“" + text + "”");
        setAiCaptionStreaming("", true);
        setState("thinking", "Pandora pensando...");

        try {
            if (!currentConversationId) await startNewConversation();
            addMessage("user", text);
            const startRes = await request("/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    text,
                    conversation_id: currentConversationId,
                    request_id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
                    async: true,
                    mode: "voice", lang: gaiaLang(),
                }),
            });
            if (!isOpen || myGen !== turnGen) return;

            let spokenUpTo = 0;
            const consumeSentences = (full, isFinal) => {
                const rest = full.slice(spokenUpTo);
                if (!rest) return;
                const reSent = /(.{12,}?[.!?…])(?:\s+|$)|(.{42,}?[,;—:])(?:\s+)/g;
                let lastEnd = 0;
                let m;
                while ((m = reSent.exec(rest)) !== null) {
                    const seg = (m[1] || m[2] || "").trim();
                    const afterChar = rest.charAt(reSent.lastIndex);
                    const isAbbr = /(?:^|\s)(?:Dr|Sr|Sra|Prof|n\.º|etc)\.$/i.test(seg);
                    const isMidNum = Boolean(m[2] && /\d$/.test(m[2].slice(0, -1)) && /^\d/.test(afterChar));
                    if (isAbbr || isMidNum) continue;
                    if (seg) enqueueVoiceSentence(seg, myGen);
                    lastEnd = reSent.lastIndex;
                }
                spokenUpTo += lastEnd;
                if (isFinal) {
                    const tail = full.slice(spokenUpTo).trim();
                    if (tail) {
                        enqueueVoiceSentence(tail, myGen);
                        spokenUpTo = full.length;
                    }
                }
            };

            let finalResult = startRes;
            if (startRes && startRes.job_id) {
                activeJobId = startRes.job_id;
                finalResult = await waitForChatJob(startRes.job_id, (partialText) => {
                    if (!isOpen || myGen !== turnGen || !partialText) return;
                    setAiCaptionStreaming(partialText);
                    consumeSentences(partialText, false);
                });
                activeJobId = null;
            }
            if (!isOpen || myGen !== turnGen) return;
            finalAssistantText = String(finalResult.answer || "").trim();
            streamDone = true;
            if (finalAssistantText) {
                setAiCaptionStreaming(finalAssistantText);
                addMessage("assistant", finalAssistantText);
                consumeSentences(finalAssistantText, true);
            }
            if (!ttsPlaying && ttsQueue.length === 0 && !isMuted && isOpen && myGen === turnGen) {
                setTimeout(() => { if (isOpen && myGen === turnGen && !isMuted) startListening(); }, 350);
            }
        } catch (err) {
            streamDone = true;
            activeJobId = null;
            if (!isOpen || myGen !== turnGen) return;
            const errMsg = (err && err.message) ? err.message : "Não consegui responder agora.";
            setAiCaptionStreaming(errMsg, true);
            setState("idle", "Toque no orbe para tentar novamente");
        }
    }

    async function startListening() {
        if (!isOpen || isMuted) return;
        unlockVoiceAudio();
        stopListening();
        const myGen = turnGen;
        const orb = ensureRenderer();
        setState("listening");

        const isGuest = !identity || identity.role === "guest";
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

        // Optional lightweight mic analyser even for guest mode so orb pulses to real voice!
        const tryMicAnalyser = async () => {
            if (!navigator.mediaDevices?.getUserMedia || !sharedVoiceCtx) return null;
            try {
                const st = await navigator.mediaDevices.getUserMedia({
                    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                });
                if (!isOpen || myGen !== turnGen || isMuted) {
                    st.getTracks().forEach(t => t.stop());
                    return null;
                }
                const src = sharedVoiceCtx.createMediaStreamSource(st);
                const an = sharedVoiceCtx.createAnalyser();
                an.fftSize = 512;
                an.smoothingTimeConstant = 0.78;
                src.connect(an);
                micStream = st;
                micAnalyser = an;
                micBins = new Uint8Array(an.frequencyBinCount);
                return st;
            } catch (_) {
                return null;
            }
        };

        if (isGuest || !window.MediaRecorder) {
            if (!SpeechRec) {
                setState("idle", isGuest ? "Navegador sem reconhecimento de voz · Use texto ou Chrome" : "Microfone indisponível");
                return;
            }
            tryMicAnalyser().then(st => {
                if (!st || !isOpen || state !== "listening") return;
                const pump = () => {
                    if (!isOpen || state !== "listening" || !micAnalyser) return;
                    const m = sampleAnalyser(micAnalyser, micBins);
                    if (orb) orb.setAudioMetrics(m.amp * 1.6, m.low, m.mid, m.high);
                    vadRaf = requestAnimationFrame(pump);
                };
                vadRaf = requestAnimationFrame(pump);
            });
            try {
                const rec = new SpeechRec();
                rec.lang = "pt-BR";
                rec.interimResults = true;
                rec.maxAlternatives = 1;
                speechRec = rec;
                let latestTranscript = "";
                rec.onresult = (ev) => {
                    if (!isOpen || myGen !== turnGen) return;
                    let txt = "";
                    let isFin = false;
                    for (let i = 0; i < ev.results.length; i++) {
                        txt += ev.results[i][0]?.transcript || "";
                        if (ev.results[i].isFinal) isFin = true;
                    }
                    latestTranscript = txt.trim();
                    if (latestTranscript) {
                        setUserCaption(latestTranscript);
                        if (!micAnalyser && orb) orb.setAudioMetrics(0.45, 0.5, 0.4, 0.25);
                    }
                    if (isFin && latestTranscript) {
                        speechRec = null;
                        try { rec.stop(); } catch (_) {}
                        sendVoiceTranscript(latestTranscript);
                    }
                };
                rec.onerror = (ev) => {
                    speechRec = null;
                    if (!isOpen || myGen !== turnGen) return;
                    if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
                        setState("idle", "Libere o microfone no navegador para conversar por voz");
                    } else if (!isMuted && isOpen) {
                        setState("idle", "Toque no orbe para falar");
                    }
                };
                rec.onend = () => {
                    speechRec = null;
                    if (isOpen && myGen === turnGen && state === "listening") {
                        if (latestTranscript) sendVoiceTranscript(latestTranscript);
                        else setState("idle", "Toque no orbe para falar");
                    }
                };
                rec.start();
            } catch (_) {
                setState("idle", "Toque no orbe para falar");
            }
            return;
        }

        // Logged-in user: getUserMedia + Web Audio VAD + MediaRecorder -> /voice/transcribe
        const st = await tryMicAnalyser();
        if (!st || !isOpen || myGen !== turnGen || isMuted) {
            if (isOpen && !isMuted) setState("idle", "Permita o acesso ao microfone para falar");
            return;
        }
        try {
            const pref = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find(t => MediaRecorder.isTypeSupported(t));
            mediaRec = pref ? new MediaRecorder(st, { mimeType: pref }) : new MediaRecorder(st);
            mediaChunks = [];
            mediaRec.ondataavailable = ev => { if (ev.data && ev.data.size) mediaChunks.push(ev.data); };
            let spokeStarted = false;
            let speechMs = 0;
            let silenceSince = 0;
        let noiseFloor = 0.015, calMs = 0, floorAcc = 0, floorSamples = 0;
            const recStart = performance.now();

            mediaRec.onstop = async () => {
                const mimeOut = (mediaRec?.mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
                const blob = new Blob(mediaChunks, { type: mimeOut });
                mediaChunks = [];
                stopListening();
                if (!isOpen || myGen !== turnGen) return;
                if (!spokeStarted || blob.size < 900) {
                    setState("idle", "Não detectei fala · Toque no orbe");
                    return;
                }
                if (blob.size > 1500000) {
                    setState("idle", "Fala muito longa · Toque no orbe");
                    return;
                }
                setState("thinking", "Transcrevendo fala...");
                try {
                    const dataUrl = await new Promise((resolve, reject) => {
                        const r = new FileReader();
                        r.onload = () => resolve(r.result);
                        r.onerror = () => reject(new Error("Erro ao ler áudio."));
                        r.readAsDataURL(blob);
                    });
                    const b64 = String(dataUrl).split(",")[1];
                    const tr = await request("/voice/transcribe", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ audio_base64: b64, mime_type: mimeOut }),
                    });
                    if (!isOpen || myGen !== turnGen) return;
                    if (!tr || typeof tr.text !== "string" || !tr.text.trim()) {
                        setState("idle", "Não entendi · Toque no orbe para falar");
                        return;
                    }
                    sendVoiceTranscript(tr.text.trim());
                } catch (e) {
                    if (!isOpen || myGen !== turnGen) return;
                    setState("idle", e?.message || "Toque no orbe para falar");
                }
            };

            mediaRec.start(150);
            let lastTs = performance.now();
            const checkVad = () => {
                if (!isOpen || myGen !== turnGen || state !== "listening" || !mediaRec || mediaRec.state !== "recording") return;
                const nowTs = performance.now();
                const dt = nowTs - lastTs;
                lastTs = nowTs;
                const m = sampleAnalyser(micAnalyser, micBins);
                if (orb) orb.setAudioMetrics(m.amp * 1.65, m.low, m.mid, m.high);
                if (calMs < 250) {
                    calMs += dt;
                    floorAcc += m.amp;
                    floorSamples += 1;
                    noiseFloor = Math.min(0.12, floorAcc / Math.max(1, floorSamples));
                }
                const speechThresh = Math.max(0.048, noiseFloor * 1.9 + 0.018);
                if (m.amp > speechThresh) {
                    speechMs += dt;
                    if (speechMs >= 110) spokeStarted = true;
                    silenceSince = 0;
                } else if (spokeStarted) {
                    silenceSince += dt;
                    if (silenceSince >= 700) {
                        mediaRec.stop();
                        return;
                    }
                } else if (nowTs - recStart > 16000) {
                    mediaRec.stop();
                    return;
                }
                vadRaf = requestAnimationFrame(checkVad);
            };
            vadRaf = requestAnimationFrame(checkVad);
        } catch (_) {
            stopListening();
            setState("idle", "Não foi possível iniciar o microfone");
        }
    }

    function handleOrbTap() {
        const tapOrb = ensureRenderer();
        if (tapOrb && typeof tapOrb.triggerTapPulse === "function") tapOrb.triggerTapPulse();
        if (!isOpen) return;
        unlockVoiceAudio();
        const orbTap = ensureRenderer();
        if (orbTap) {
            orbTap.setAudioMetrics(0.45, 0.5, 0.4, 0.3);
            setTimeout(() => {
                const o = ensureRenderer();
                if (o && state !== "speaking") o.setAudioMetrics(0, 0, 0, 0);
            }, 280);
        }
        if (state === "speaking" || state === "thinking") {
            bargeInCount++;
            cancelActiveChatJob();
            stopAllAudioOutput();
            streamDone = true;
            isMuted = false;
            startListening();
            return;
        }
        if (state === "listening") {
            if (mediaRec && mediaRec.state === "recording") {
                try { mediaRec.stop(); } catch (_) {}
                return;
            }
            if (speechRec) {
                try { speechRec.stop(); } catch (_) {}
                return;
            }
        }
        isMuted = false;
        startListening();
    }

    function open(opts = {}) {
        if (!voiceLiveOverlay) return;
        unlockVoiceAudio();
        isOpen = true;
        isMuted = Boolean(opts.muted);
        voiceLiveOverlay.hidden = false;
        document.body.style.overflow = "hidden";
        const orb = ensureRenderer();
        if (orb) orb.start();
        setAiCaptionStreaming("", true);
        setUserCaption("");
        if (opts.autoListen !== false && !isMuted) {
            startListening();
        } else {
            setState("idle");
        }
    }

    function close(focusText = false) {
        isOpen = false;
        cancelActiveChatJob();
        stopAllAudioOutput();
        stopListening();
        const orb = ensureRenderer();
        if (orb) orb.stop();
        if (voiceLiveOverlay) voiceLiveOverlay.hidden = true;
        document.body.style.overflow = "";
        setState("idle");
        if (activeModule === "Voice") {
            activeModule = "Chat";
            document.querySelectorAll("[data-module]").forEach(btn => btn.classList.toggle("active", btn.dataset.module === "Chat"));
            if (moduleTitle) moduleTitle.textContent = "Inteligência artificial";
        }
        if (focusText && input && !input.disabled) input.focus();
    }

    const voiceOrbStage = document.querySelector(".voice-orb-stage") || voiceOrbCanvas;
    if (voiceOrbStage) {
        voiceOrbStage.addEventListener("click", handleOrbTap);
        voiceOrbStage.addEventListener("keydown", ev => {
            if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); handleOrbTap(); }
        });
    }
    if (voiceCtlMicBtn) {
        voiceCtlMicBtn.addEventListener("click", () => {
            unlockVoiceAudio();
            if (isMuted) {
                isMuted = false;
                if (state === "idle" || state === "speaking") handleOrbTap();
                else setState(state);
            } else {
                isMuted = true;
                stopListening();
                if (state === "listening") setState("idle", "Microfone silenciado");
                else setState(state);
            }
        });
    }
    if (voiceCtlTextBtn) voiceCtlTextBtn.addEventListener("click", () => close(true));
    if (voiceCtlEndBtn) voiceCtlEndBtn.addEventListener("click", () => close(false));

    window.addEventListener("keydown", ev => {
        if (isOpen && ev.key === "Escape") close(false);
    });
    window.addEventListener("resize", () => {
        if (isOpen && renderer) renderer.resize();
    });

    return {
        open,
        close,
        handleOrbTap,
        setState: (st, lbl) => setState(st, lbl),
        getState: () => ({ open: isOpen, state, isMuted, bargeInCount, isWebGL: Boolean(renderer && renderer.isWebGL) }),
        setCaptions: (u, a) => { setUserCaption(u || ""); setAiCaptionStreaming(a || "", true); },
        setAmplitude: (v, l, m, h) => { const o = ensureRenderer(); if (o) o.setAudioMetrics(v || 0, l || v || 0, m || v || 0, h || v || 0); },
        isWebGL: () => Boolean(ensureRenderer()?.isWebGL),
    };
})();

window.__gaiaVoiceOrb = VoiceLiveController;

function openVoiceModal() {
    VoiceLiveController.open({ autoListen: true });
}
function closeVoiceModal() {
    VoiceLiveController.close(false);
}
if (openVoiceModalBtn) openVoiceModalBtn.addEventListener("click", openVoiceModal);

async function speakText(text) {
    const clean = String(text || "").replace(/[`*_#>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 900);
    if (!clean) return false;
    try {
        setStatus("Pandora One está respondendo por voz...");
        const ttsCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const ttsTimer = ttsCtrl ? setTimeout(() => ttsCtrl.abort(), 30000) : null;
        let result;
        try {
            result = await request("/voice/tts", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                signal: ttsCtrl ? ttsCtrl.signal : undefined,
                body: JSON.stringify({text: clean.slice(0, !identity || identity.role === "guest" ? 450 : 900), format: "mp3"})
            });
        } finally {
            if (ttsTimer) clearTimeout(ttsTimer);
        }
        if (!result || !result.audio_base64) throw new Error("tts");
        const audio = sharedVoiceAudio || new Audio();
        audio.src = "data:" + (result.mime_type || "audio/mpeg") + ";base64," + result.audio_base64;
        audio.onended = () => setStatus("Resposta falada concluída.");
        await audio.play();
        return true;
    } catch (_) {
        if (!("speechSynthesis" in window)) {
            setStatus("A leitura em voz alta não está disponível neste navegador.");
            return false;
        }
        const utterance = new SpeechSynthesisUtterance(clean);
        utterance.lang = "pt-BR";
        utterance.onend = () => setStatus("Resposta falada concluída.");
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
        return true;
    }
}

function toggleRecording() {
    openVoiceModal();
}

function clearModuleSurface() {
    conversation.replaceChildren();
    conversation.hidden = true;
    welcome.hidden = false;
}

function closeMobileSidebar() {
    document.body.classList.remove("sidebar-open");
    const openButton = document.getElementById("open-sidebar");
    if (openButton) openButton.setAttribute("aria-expanded", "false");
}


function removeAdminSandboxBanner() {
    const old = document.getElementById("admin-sandbox-banner");
    if (old) old.remove();
}

function renderAdminSandboxBanner(changedFiles = []) {
    removeAdminSandboxBanner();
    if (!identity || identity.role !== "admin" || activeModule !== "Developer") return;
    const banner = document.createElement("div");
    banner.id = "admin-sandbox-banner";
    banner.className = "admin-sandbox-banner";
    const copy = document.createElement("div");
    copy.className = "admin-sandbox-copy";
    const title = document.createElement("strong");
    title.textContent = "AMBIENTE ISOLADO DE ADMINISTRADOR (" + (identity.email || "usaesuporte@gmail.com") + ")";
    const sub = document.createElement("small");
    const countTxt = changedFiles.length ? (" · Alterações no sandbox: " + changedFiles.join(", ")) : " · Produção protegida e intocada até >>promover";
    sub.textContent = "Sandbox: " + (identity.sandbox_path || "/var/lib/pandora-one/selfdev/work") + countTxt;
    copy.append(title, sub);
    const actions = document.createElement("div");
    actions.className = "admin-sandbox-actions";
    const btns = [
        ["Ver Diff", "diff", ""],
        ["Testar Isolado", "test", ""],
        ["Aprovar p/ Produção", "promote", "primary"],
        ["Rollback", "rollback", "danger"],
        ["Resetar Cópia", "reset", ""],
        ["Limpar Chat", "clear", ""],
    ];
    for (const [label, act, cls] of btns) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "admin-sandbox-btn" + (cls ? " " + cls : "");
        b.textContent = label;
        b.addEventListener("click", () => runSelfdevAction(act));
        actions.append(b);
    }
    banner.append(copy, actions);
    const ws = document.querySelector("main.workspace");
    if (ws) ws.insertBefore(banner, status);
}

async function runSelfdevAction(action) {
    if (!identity || identity.role !== "admin") return;
    if (action === "promote") {
        const ok = await showConversationModal({
            heading: "Aprovar para produção?",
            message: "Isso aplicará as alterações testadas de /var/lib/pandora-one/selfdev/work para a produção real com backup automático.",
            confirmLabel: "Promover agora"
        });
        if (!ok) return;
    } else if (action === "rollback" || action === "reset") {
        const ok = await showConversationModal({
            heading: action === "rollback" ? "Executar rollback da produção?" : "Resetar cópia isolada?",
            message: action === "rollback" ? "Restaurará a produção para o último backup salvo." : "Descartará alterações no sandbox e recriará a cópia limpa da produção.",
            confirmLabel: "Confirmar"
        });
        if (!ok) return;
    }
    setStatus("Executando " + action + " no Developer Core...");
    try {
        const r = await request("/developer/selfdev", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({action})
        });
        if (action === "clear") {
            clearModuleSurface();
        } else {
            addMessage("assistant", "DEVELOPER CORE · " + action.toUpperCase() + "\n\n" + (r.output || "OK"));
        }
        renderAdminSandboxBanner(Array.isArray(r.changed_files) ? r.changed_files : []);
        setStatus("Ação '" + action + "' concluída.");
    } catch (error) {
        setStatus(error.message || "Falha ao executar ação.");
    }
}

async function loadDeveloperHistory() {
    if (!identity || identity.role !== "admin") return;
    try {
        const res = await request("/developer/selfdev", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({action: "history"})
        });
        renderAdminSandboxBanner(Array.isArray(res.changed_files) ? res.changed_files : []);
        const msgs = Array.isArray(res.messages) ? res.messages : [];
        if (msgs.length) {
            welcome.hidden = true;
            conversation.hidden = false;
            conversation.replaceChildren();
            for (const m of msgs) addMessage(m.role, m.content);
        }
        setStatus("AMBIENTE ISOLADO · Sessão mestre " + (identity.email || "usaesuporte@gmail.com") + " · Produção protegida até >>promover.");
    } catch (error) {
        renderAdminSandboxBanner([]);
        setStatus(error.message || "Developer Core pronto no ambiente isolado.");
    }
}

function selectModule(module) {
    moduleSelectionSeq += 1;
    if (!identity) return;
    if (["AdminDevStudio","UbuntuDesktop","Control","Guardian"].includes(module) && identity.role !== "admin") {
        setStatus("Função exclusiva do administrador.");
        closeMobileSidebar();
        return;
    }
    closeMobileSidebar();
    stopDesktopPolling();
    if (mediaRecorder && mediaRecorder.state === "recording") {
        try { mediaRecorder.stop(); } catch (_) {}
    }
    clearModuleSurface();
    removeAdminSandboxBanner();
    if (adminStudioSplit) adminStudioSplit.hidden = (module !== "AdminDevStudio");
    if (ubuntuPanel) ubuntuPanel.hidden = (module !== "UbuntuDesktop");
    if (form) form.hidden = (module === "UbuntuDesktop");
    if (module === "AdminDevStudio" || module === "UbuntuDesktop") {
        welcome.hidden = true;
        conversation.hidden = true;
    }

    activeModule = module;
    const supportsChatTools = ["Chat","Voice","Astra","Developer","Antigravity","AdminDevStudio"].includes(activeModule);
    attachButton.disabled = !identity || !supportsChatTools || busy;
    projectsButton.disabled = !identity || !supportsChatTools || busy;
    document.querySelectorAll("[data-module]").forEach(button => {
        button.classList.toggle("active", button.dataset.module === module);
    });
    const titles = {
        Chat:"Inteligência artificial", Astra:"Astra 6.3", Voice:"Conversação por voz", Creative:"Geração de imagens",
        Developer:"Developer Core (Projetos)", Antigravity:"Google Antigravity (Projetos)",
        AdminDevStudio:"Live Dev Studio (Admin)", UbuntuDesktop:"Ubuntu Sandbox Desktop",
        Control:"Pandora Control", Guardian:"Segurança e auditoria"
    };
    moduleTitle.textContent = titles[module] || module;

    if (module === "Creative") {
        input.maxLength = 1200;
        input.placeholder = "Descreva a imagem que deseja criar...";
        setStatus("Geração local ativa · 512×512 · processamento na Pandora 3.");
        input.focus();
        return;
    }

    if (module === "Voice") {
        activeModule = "Voice";
        input.maxLength = 4000;
        input.placeholder = "Fale sua mensagem usando o microfone...";
        setStatus("Orbe de conversação por voz ao vivo ativo.");
        if (currentConversationId) {
            loadConversationMessages(currentConversationId).catch(() => {});
        }
        if (typeof openVoiceModal === "function") openVoiceModal();
        else input.focus();
        return;
    }

    if (module === "Astra") {
        input.maxLength = 4000;
        input.placeholder = "Envie uma mensagem para o Astra 6.3...";
        setStatus("Astra 6.3 ativo · GPT via Amazon Bedrock · limite diário de custo ativo.");
        if (currentConversationId) {
            loadConversationMessages(currentConversationId, true, "Astra").catch(error => setStatus(error.message));
        } else {
            startNewConversation("Astra").catch(error => setStatus(error.message));
        }
        input.focus();
        return;
    }
    if (module === "Chat") {
        input.maxLength = 4000;
        input.placeholder = "Envie uma mensagem para Pandora One...";
        if (currentConversationId) {
            loadConversationMessages(currentConversationId, true, "Chat").catch(error => setStatus(error.message));
        } else {
            startNewConversation("Chat").catch(error => setStatus(error.message));
        }
        input.focus();
        return;
    }
    if (module === "AdminDevStudio") {
        input.maxLength = 16000;
        input.placeholder = "Comande o Live Dev Studio (streaming ao vivo, terminal, arquivos no sandbox, Playwright/Visão)...";
        request("/developer/selfdev", {
            method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({action:"history"})
        }).then(r => {
            if (studioHistory) {
                studioHistory.replaceChildren();
                for (const m of (r.messages || [])) appendStudioBubble(m.role, m.content);
            }
            setStatus("Live Dev Studio isolado ativo · Produção protegida até >>promover.");
        }).catch(e => setStatus(e.message));
        input.focus();
        return;
    }
    if (module === "UbuntuDesktop") {
        setStatus("Ubuntu Sandbox Desktop (:99) · clique em Iniciar Ubuntu Sandbox para abrir a interface.");
        refreshUbuntuDesktopStatus();
        return;
    }
    if (module === "Developer") {
        input.maxLength = identity.robust ? 6000 : 2000;
        input.placeholder = identity.robust
            ? "Developer Core Robusto (Studio/GAIA TAX · até 6.000 chars + anexos): peça códigos, APIs e testes para seus projetos..."
            : "Developer Core (modo projetos): peça códigos, scripts ou arquiteturas (10 chamadas iniciais incluídas)...";
        const q = identity.dev_ag_quota;
        const quotaTxt = q && q.limit !== null ? ` · Restam ${q.remaining}/${q.limit} (${q.limit_kind === "daily" ? "hoje" : "gratuitas"})` : "";
        setStatus("Developer Core ativo em modo projetos (sem acesso administrativo à plataforma)" + quotaTxt);
        input.focus();
        return;
    }
    if (module === "Antigravity") {
        input.maxLength = identity.robust ? 6000 : 1800;
        input.placeholder = "Descreva o que deseja analisar ou planejar com Antigravity para seus projetos...";
        const q = identity.dev_ag_quota;
        const quotaTxt = q && q.limit !== null ? ` · Restam ${q.remaining}/${q.limit}` : "";
        setStatus("Antigravity ativo · análise arquitetural isolada de projetos" + quotaTxt);
        input.focus();
        return;
    }
    if (module === "Control") { input.placeholder = "Pergunte sobre o estado da Pandora 3..."; loadControlStatus(); return; }
    if (module === "Guardian") { input.placeholder = "Pergunte sobre segurança e auditoria..."; loadGuardianReport(); return; }
    setStatus("Este módulo ainda não foi ativado.");
}

function reportShell(title, subtitle, statusText) {
    welcome.hidden = true;
    conversation.hidden = false;
    const card = document.createElement("article");
    card.className = "report-card";
    const heading = document.createElement("div");
    heading.className = "report-heading";
    const copy = document.createElement("div");
    const h = document.createElement("h2");
    h.textContent = title;
    const p = document.createElement("p");
    p.textContent = subtitle || "";
    copy.append(h,p);
    heading.append(copy);
    if (statusText) {
        const pill = document.createElement("span");
        pill.className = "report-pill";
        pill.textContent = statusText;
        heading.append(pill);
    }
    card.append(heading);
    conversation.append(card);
    scrollConversation();
    return card;
}

function reportMetrics(parent, entries) {
    const grid = document.createElement("div");
    grid.className = "report-metrics";
    for (const [label,value] of entries) {
        const metric = document.createElement("div");
        metric.className = "report-metric";
        const name = document.createElement("span");
        name.textContent = label;
        const number = document.createElement("strong");
        number.textContent = String(value ?? "—");
        metric.append(name,number);
        grid.append(metric);
    }
    parent.append(grid);
}

function reportSection(parent, title) {
    const section = document.createElement("section");
    section.className = "report-section";
    const h = document.createElement("h3");
    h.textContent = title;
    const list = document.createElement("div");
    list.className = "report-list";
    section.append(h,list);
    parent.append(section);
    return list;
}

function reportRow(parent, name, detail, statusText, statusType) {
    const row = document.createElement("div");
    row.className = "report-row";
    const main = document.createElement("div");
    main.className = "report-row-main";
    const strong = document.createElement("strong");
    strong.textContent = String(name ?? "Item");
    main.append(strong);
    if (detail) {
        const small = document.createElement("small");
        small.textContent = String(detail);
        main.append(small);
    }
    row.append(main);
    if (statusText) {
        const badge = document.createElement("span");
        badge.className = "report-status" + (statusType ? " " + statusType : "");
        badge.textContent = String(statusText);
        row.append(badge);
    }
    parent.append(row);
}

function renderControlReport(result) {
    const machine = result.machine || {};
    const agents = result.agents || {};
    const card = reportShell(
        "Pandora Control",
        "Diagnóstico administrativo somente leitura. Nenhuma alteração foi executada.",
        result.mode === "read_only" ? "SOMENTE LEITURA" : String(result.mode || "STATUS")
    );
    reportMetrics(card, [
        ["CPU lógica", machine.cpu_logical ? machine.cpu_logical + " vCPU" : "—"],
        ["RAM utilizada", machine.ram_used_percent != null ? machine.ram_used_percent + "%" : "—"],
        ["Disco livre", machine.disk_free_gib != null ? Math.round(machine.disk_free_gib) + " GiB" : "—"],
        ["Uptime", machine.uptime_hours != null ? machine.uptime_hours.toFixed(1) + " h" : "—"]
    ]);
    const agentList = reportSection(card, "Agentes GAIA");
    reportMetrics(agentList, [
        ["Total", agents.total ?? 0],
        ["Operacionais", agents.operational ?? 0],
        ["Atenção", agents.attention ?? 0],
        ["Inativos", agents.inactive ?? 0]
    ]);
    for (const agent of (agents.agents || [])) {
        const state = String(agent.status || "DESCONHECIDO").toUpperCase();
        reportRow(agentList, agent.code, "", state, state === "OPERACIONAL" ? "" : "warn");
    }
    const services = reportSection(card, "Serviços monitorados");
    for (const [name,state] of Object.entries(result.services || {})) {
        const ok = state === "active";
        reportRow(services, name, "", ok ? "ATIVO" : String(state).toUpperCase(), ok ? "" : "warn");
    }
    const models = reportSection(card, "Motores locais");
    for (const [name,item] of Object.entries(result.local_models || {})) {
        const ok = item.available === true;
        reportRow(models, name, item.endpoint || "", ok ? (item.model || "DISPONÍVEL") : "INDISPONÍVEL", ok ? "" : "warn");
    }
    const note = document.createElement("div");
    note.className = "report-footnote";
    note.textContent = "Executor administrativo: desativado. Ações executadas: nenhuma. Host: " + String(machine.hostname || "Pandora 3");
    card.append(note);
}

async function loadControlStatus() {
    if (identity?.role !== "admin") return;
    setStatus("Consultando diagnóstico administrativo...");
    try {
        const result = await request("/control/status");
        renderControlReport(result);
        setStatus("Diagnóstico recebido. Nenhuma alteração foi executada.");
    } catch (error) { setStatus(error.message); }
}

async function submitCreativePrompt(prompt) {
    setStatus("Enviando descrição para o gerador local...");
    const created = await request("/creative/generate", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({prompt})
    });
    if (!created.job_id) throw new Error("O gerador não confirmou a tarefa.");

    const deadline = Date.now() + 240000;
    setStatus("Imagem na fila. O processamento é feito localmente na Pandora 3.");
    while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const job = await request("/creative/status", {
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({job_id:created.job_id})
        });
        if (job.status === "completed") {
            if (typeof job.image_base64 !== "string" || !job.image_base64) {
                throw new Error("A imagem foi concluída, mas o arquivo não foi recebido.");
            }
            const article = addMessage("assistant",
                "Imagem criada localmente · 512 × 512 · seed " + job.seed
            );
            const image = document.createElement("img");
            image.className = "generated-image";
            image.alt = prompt;
            image.loading = "lazy";
            image.src = "data:" + (job.mime_type || "image/png") + ";base64," + job.image_base64;
            article.append(image);

            const download = document.createElement("a");
            download.className = "download-image";
            download.href = image.src;
            download.download = "pandora-one-" + created.job_id + ".png";
            download.textContent = "Baixar imagem";
            article.append(download);
            setStatus("Imagem pronta. Nenhum serviço externo foi utilizado.");
            return;
        }
        if (job.status === "failed") {
            throw new Error("A geração foi interrompida. Nenhuma imagem foi publicada.");
        }
        setStatus(job.status === "running"
            ? "Pandora One está criando sua imagem..."
            : "Imagem aguardando processamento na fila...");
    }
    throw new Error("A geração continua pendente. Tente consultar novamente em instantes.");
}

function renderGuardianReport(report) {
    const summary = report.summary || {};
    const card = reportShell(
        "Pandora One Guardian",
        "Verificações de segurança e integridade da infraestrutura local.",
        report.overall || "RESULTADO"
    );
    reportMetrics(card, [
        ["Verificações", summary.checks ?? 0],
        ["Aprovadas", summary.passed ?? 0],
        ["Alertas", summary.warnings ?? 0],
        ["Falhas", summary.failed ?? 0]
    ]);
    const checks = reportSection(card, "Verificações");
    for (const item of (report.checks || [])) {
        const state = String(item.status || "UNKNOWN").toUpperCase();
        const kind = state === "PASS" ? "" : state === "WARN" ? "warn" : "fail";
        reportRow(checks, item.name, item.detail, state, kind);
    }
    const note = document.createElement("div");
    note.className = "report-footnote";
    note.textContent = "Modo: somente leitura. Ações executadas: nenhuma. Relatório: " + String(report.timestamp || "—");
    card.append(note);
}

async function loadGuardianReport() {
    if (identity?.role !== "admin") {
        setStatus("Segurança e auditoria: acesso exclusivo do administrador.");
        return;
    }
    setStatus("Guardian executando verificações somente leitura...");
    try {
        const report = await request("/guardian/report");
        renderGuardianReport(report);
        setStatus(report.overall === "PASS"
            ? "Guardian: verificações aprovadas."
            : "Guardian: relatório concluído. Revise os alertas e eventuais falhas.");
    } catch (error) {
        setStatus(error.message);
    }
}

let currentChatJobId = null;
let chatStopRequested = false;
async function waitForChatJob(jobId, onProgress) {
    currentChatJobId = jobId;
    chatStopRequested = false;
    let cursor = 0;
    let fullText = "";
    const startedAt = Date.now();
    const deadline = startedAt + 600000;
    while (Date.now() < deadline) {
        if (chatStopRequested) throw new Error("Geração interrompida.");
        const job = await request("/chat/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ job_id: jobId, cursor, wait_ms: 450 })
        });
        if (chatStopRequested || job.status === "cancelled") {
            throw new Error("Geração interrompida.");
        }
        const incoming = typeof job.answer === "string" && job.answer.length >= fullText.length
            ? job.answer
            : fullText + String(job.delta || "");
        if (incoming.length > fullText.length) {
            fullText = incoming;
            cursor = typeof job.cursor === "number" ? job.cursor : fullText.length;
            if (typeof onProgress === "function") onProgress(fullText, job);
        }
        if (job.status === "completed") {
            if (!job.answer && fullText) job.answer = fullText;
            return job;
        }
        if (job.status === "failed") {
            throw new Error(job.error || "A Pandora One não concluiu a resposta. Tente novamente.");
        }
        const elapsedS = Math.floor((Date.now() - startedAt) / 1000);
        if (fullText.length > 0) {
            setStatus("Pandora One respondendo em tempo real...");
        } else if (elapsedS >= 4) {
            setStatus(`Processando na Pandora 3 (${job.stage || "em execução"} · ${elapsedS}s)...`);
        } else {
            setStatus(job.status === "running" ? "Pandora One conectando..." : "Pandora One na fila...");
        }
    }
    throw new Error("Processamento ainda em andamento. Aguarde mais alguns segundos e consulte novamente.");
}
function developerStatusRequest(jobId) {
    return request("/developer/status", {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({job_id:jobId})
    });
}

async function waitForDeveloperJob(jobId) {
    const deadline = Date.now() + 600000;
    while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const job = await developerStatusRequest(jobId);
        if (job.status === "completed") return job;
        if (job.status === "failed") {
            if (job.error === "unsafe_model_output") {
                throw new Error("A resposta foi bloqueada pelo filtro de segurança. Nenhum raciocínio interno foi exibido.");
            }
            throw new Error("O GAIA DEVELOPER não concluiu a tarefa. Nenhuma alteração foi executada.");
        }
        setStatus(job.status === "running" ? "GAIA DEVELOPER analisando a tarefa..." : "GAIA DEVELOPER: tarefa na fila...");
    }
    throw new Error("O GAIA DEVELOPER ainda está aguardando o núcleo central. A tarefa permanece registrada; consulte novamente em instantes.");
}

async function antigravityStatusRequest(jobId) {
    return request("/antigravity/status", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({job_id:jobId})
    });
}

async function waitForAntigravityJob(jobId) {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2500));
        const job = await antigravityStatusRequest(jobId);
        if (job.status === "completed") return job;
        if (job.status === "failed") {
            throw new Error("O Antigravity não concluiu a análise. Nenhum arquivo foi alterado.");
        }
        setStatus(job.status === "running"
            ? "Antigravity analisando localmente na Pandora 3..."
            : "Antigravity aguardando disponibilidade do modelo local...");
    }
    throw new Error("A análise continua na fila. Aguarde um pouco e envie uma nova solicitação após a tarefa atual terminar.");
}

async function submitAntigravityTask(text) {
    setStatus("Registrando análise do Antigravity...");
    const created = await request("/antigravity/plan", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({text})
    });
    if (!created.job_id) throw new Error("O servidor não confirmou o recebimento da tarefa.");
    if (created.quota) updateQuotaUI(created.quota);
    setStatus("Tarefa recebida. Antigravity aguardando a vez de usar o modelo local...");
    const job = await waitForAntigravityJob(created.job_id);
    if (typeof job.answer !== "string" || !job.answer.trim()) {
        throw new Error("Antigravity não retornou uma análise válida.");
    }
    addMessage("assistant",
        "ANTIGRAVITY · ANÁLISE LOCAL\n\n" + job.answer +
        "\n\nModo: somente análise · Ferramentas: nenhuma · Arquivos alterados: não."
    );
    setStatus("Análise concluída pelo SDK local. Nenhuma alteração foi executada.");
}

async function submitDeveloperTask(text, attachmentIds = []) {
    const created = await request("/developer", {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({text, attachment_ids: attachmentIds})
    });
    if (!created.job_id) throw new Error("O servidor não confirmou a criação da tarefa.");
    if (created.quota) updateQuotaUI(created.quota);
    if (attachmentIds.length) {
        uploadedAttachments = uploadedAttachments.filter(item => !attachmentIds.includes(item.file_id));
        renderAttachmentList();
    }
    setStatus("Tarefa recebida pelo GAIA DEVELOPER. Aguardando resultado...");
    const job = await waitForDeveloperJob(created.job_id);
    if (job.status === "completed") {
        const result = job.result || {};
        const response = typeof result.response === "string" ? result.response : "";
        if (!response || isInternalReasoning(response)) throw new Error("Resposta bloqueada pelo filtro de segurança.");
        addMessage("assistant",
            "GAIA DEVELOPER · RASCUNHO TÉCNICO\n\n" + response +
            "\n\nID: " + (result.taskId || job.job_id) +
            "\nAprovação: pendente · Execução automática: desativada." +
            (result.engine ? "\nMotor: " + result.engine : "") +
            (result.antigravity_stage ? "\nAntigravity SDK: " + (result.antigravity_stage === "completed" ? "pré-análise integrada" : result.antigravity_stage === "deferred_high_load" ? "adiado por carga alta da Pandora 3" : "indisponível nesta tentativa") : "")
        );
        setStatus("Rascunho técnico concluído. Nenhuma alteração foi executada.");
    }
}

async function initialize() {
    setBusy(true);
    try {
        const session = await request("/session");
        if (session.allowed !== true || !["admin","subscriber","guest"].includes(session.role)) throw new Error("Acesso não autorizado.");
        identity = session;
        const isAdmin = identity.role === "admin";
        adminNav.hidden = !isAdmin;
        rolePill.textContent = isAdmin ? "ADMINISTRADOR" : identity.role==="guest" ? "VISITANTE" : (identity.plan || "FREE");
        accountLabel.textContent = isAdmin ? "Acesso administrativo mestre" : identity.role==="guest" ? "Visitante · 10 chamadas Dev/AG" : ((identity.plan || "FREE") + (identity.robust ? " · 300/dia" : " · 10 chamadas"));
        updateQuotaUI(identity.dev_ag_quota);
        input.disabled = false;
        send.disabled = false;
        voiceButton.disabled = false;
        attachButton.disabled = false;
        projectsButton.disabled = false;
        setStatus(isAdmin ? "Pandora One conectada · perfil administrativo." : "Pandora One conectada · agente integrador.");
        try {
            const items = await refreshConversationList();
            if (items.length) {
                await loadConversationMessages(items[0].id);
            } else {
                await startNewConversation();
            }
        } catch (_) {
            setStatus("Sessão válida. O histórico está temporariamente indisponível.");
        }
    } catch (_) {
        identity = null;
        rolePill.textContent = "SEM SESSÃO";
        accountLabel.textContent = "Confirme seu e-mail";
        input.disabled = true;
        send.disabled = true;
        attachButton.disabled = true;
        projectsButton.disabled = true;
        setStatus("Confirme o e-mail do cadastro e entre novamente para liberar os módulos.");
    } finally { setBusy(false); }
}

input.addEventListener("keydown", event => {if(event.key==="Enter" && !event.shiftKey && !event.isComposing){event.preventDefault();if(!busy)form.requestSubmit();}});
form.addEventListener("submit", async event => {
if(busy){event.preventDefault();chatStopRequested=true;if(currentChatJobId){request("/chat/status",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({job_id:currentChatJobId,action:"cancel"})}).catch(()=>{});}setStatus("Interrompendo...");return;}
    event.preventDefault();
    if (!identity || busy) return;
    let text = input.value.trim();
    const attachmentIds = uploadedAttachments.map(item=>item.file_id);
    const submittedModule = activeModule;
    const speakResponse = voiceAutoSpeakNext || submittedModule === "Voice";
    voiceAutoSpeakNext = false;
    if (!text && attachmentIds.length) text = "Analise os arquivos anexados e apresente um resumo organizado.";
    const isChatModule = submittedModule === "Chat" || submittedModule === "Voice" || submittedModule === "Astra";
    const limit = activeModule === "Developer" ? (identity?.role === "admin" ? 16000 : (identity?.robust ? 6000 : 2000)) : activeModule === "Antigravity" ? (identity?.robust ? 6000 : 1800) : activeModule === "Creative" ? 1200 : 4000;
    if ((!text && !attachmentIds.length) || text.length > limit) return;
    if (["Developer", "Antigravity"].includes(submittedModule) && text.length < 3) {
        setStatus("Descreva a tarefa com pelo menos 3 caracteres.");
        input.focus();
        return;
    }
    if (isChatModule && !currentConversationId) {
        try { await startNewConversation(submittedModule === "Astra" ? "Astra" : "Chat"); }
        catch (error) { setStatus(error.message); return; }
    }
    if (submittedModule === "Control" || submittedModule === "Guardian") {
        input.value = ""; clearModuleSurface();
        if (submittedModule === "Control") { await loadControlStatus(); setStatus("Diagnóstico atualizado."); }
        else { await loadGuardianReport(); setStatus("Relatório de segurança atualizado."); }
        return;
    }
    const userBubble = addMessage("user", text);
    welcome.hidden = true;
    const requestId = isChatModule
        ? (pendingChatRequest && pendingChatRequest.text === text && pendingChatRequest.conversationId === currentConversationId
            ? pendingChatRequest.id
            : newRequestId())
        : null;
    if (requestId) pendingChatRequest = {id:requestId, text, conversationId:currentConversationId};
    input.value = "";
    input.style.height = "auto";
    const pending = addThinkingIndicator(
        activeModule === "Creative" ? "Criando sua imagem localmente" :
        activeModule === "Developer" ? "GAIA DEVELOPER analisando a tarefa" :
        activeModule === "Antigravity" ? "Antigravity analisando localmente" :
        submittedModule === "Astra" ? "Astra 6.3 está pensando" : "Pandora One está pensando"
    );
    setBusy(true);
    let chatResponseReceived = false;
    try {
        if (activeModule === "Antigravity") {
            await submitAntigravityTask(text);
        } else if (activeModule === "AdminDevStudio") {
            if (identity.role !== "admin") throw new Error("Live Dev Studio: acesso exclusivo do administrador.");
            await runLiveAdminDevStudio(text, attachmentIds);
        } else if (activeModule === "Developer") {
            if (identity.role === "admin" && (text.startsWith(">>") || text.startsWith("!"))) {
                if (identity.role !== "admin") throw new Error("Autodesenvolvimento exclusivo do administrador.");
                const parts = text.slice(2).trim().split(/\s+/);
                const cmdMap = {"planejar":"plan","reset":"reset","resetar":"reset","diff":"diff","testar":"test","promover":"promote","aprovar":"promote","rollback":"rollback","limpar":"clear","historico":"history"};
                const action = cmdMap[parts[0]?.toLowerCase()] || "";
                const rest = text.slice(2).trim().slice(parts[0]?.length||0).trim();
                if (!action) throw new Error("Comando desconhecido. Use >>diff, >>testar, >>promover, >>rollback, >>reset ou >>limpar.");
                if (action === "promote") {
                    if (!(await showConversationModal({heading:"Aprovar promoção para produção?",message:"Aplicar alterações do sandbox isolado em produção com backup automático?",confirmLabel:"Promover"}))) throw new Error("Promoção cancelada.");
                } else if (action === "rollback" || action === "reset") {
                    if (!(await showConversationModal({heading:"Confirmar " + action + "?",message:"Executar ação administrativa " + action + "?",confirmLabel:"Confirmar"}))) throw new Error("Ação cancelada.");
                }
                const r = await request("/developer/selfdev", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({action, text:rest})});
                if (action === "clear") clearModuleSurface();
                else addMessage("assistant", "DEVELOPER CORE · " + action.toUpperCase() + "\n\n" + (r.output || "OK"));
                renderAdminSandboxBanner(Array.isArray(r.changed_files) ? r.changed_files : []);
                setStatus("Autodesenvolvimento: " + action);
            } else if (text.startsWith("!")) {
                if (identity.role !== "admin") throw new Error("Execução exclusiva do administrador.");
                const cmd = text.slice(1).trim();
                if (!(await showConversationModal({heading:"Executar no sandbox isolado?",message:cmd,confirmLabel:"Executar"}))) throw new Error("Execução cancelada.");
                const r = await request("/developer/execute", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({text:cmd})});
                addMessage("assistant", "SANDBOX ISOLADO (exit " + r.exit + ")\n\n```text\n" + (r.output || "(sem saída)") + "\n```");
                renderAdminSandboxBanner(Array.isArray(r.changed_files) ? r.changed_files : []);
                setStatus("Comando executado no sandbox isolado.");
            } else if (identity.role === "admin") {
                setStatus("Developer Core processando no ambiente isolado...");
                let r = await request("/developer/admin-run", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({text, attachment_ids:attachmentIds})});
                const _jid = r.job_id;
                const deadline = Date.now() + 360000;
                while (r.status === "running" && Date.now() < deadline) {
                    await new Promise(res=>setTimeout(res,2000));
                    r = await request("/developer/admin-run/status", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({job_id:_jid})});
                }
                if (r.status === "running") throw new Error("O processamento excedeu 6 minutos. Reconsulte ou simplifique o pedido.");
                if (r.status === "failed") throw new Error(r.error || "falha na execução");
                if (attachmentIds.length) {
                    uploadedAttachments = uploadedAttachments.filter(item => !attachmentIds.includes(item.file_id));
                    renderAttachmentList();
                }
                let md = String(r.answer || "");
                if (Array.isArray(r.attachments_read) && r.attachments_read.length) {
                    md += "\n\n---\n**Anexos/Imagens lidos:** " + r.attachments_read.map(a => "`" + a.filename + "` (" + a.extracted_chars + " chars" + (a.vision_used ? ", Visão qwen2.5vl:7b" : "") + ")").join(", ");
                }
                if (r.executed) {
                    md += "\n\n**Execução no sandbox isolado (exit " + r.exit + "):**\n```bash\n" + (r.script || "") + "\n```\n**Saída:**\n```text\n" + (r.output || "(sem saída)") + "\n```";
                }
                md += "\n\n> Ambiente isolado (`" + (r.sandbox_path || "/var/lib/pandora-one/selfdev/work") + "`). Produção inalterada até aprovação explícita (`>>promover`).";
                addMessage("assistant", md);
                renderAdminSandboxBanner(Array.isArray(r.changed_files) ? r.changed_files : []);
                setStatus("Concluído no ambiente isolado.");
            } else {
                await submitDeveloperTask(text, attachmentIds);
            }
        } else if (activeModule === "Creative") {
            await submitCreativePrompt(text);
        } else {
            setStatus("Pandora One respondendo...");
            let streamBubble = null;
            let streamBodyEl = null;
            let result = await request("/chat", {
                method:"POST", headers:{"Content-Type":"application/json"},
                body:JSON.stringify({text, conversation_id:currentConversationId, request_id:requestId, async:true, mode:(speakResponse?"voice":(submittedModule==="Astra"?"astra":"chat")), lang:gaiaLang(), attachment_ids:attachmentIds, project_id:selectedProjectId})
            });
            if (result && result.job_id) {
                try {
                    result = await waitForChatJob(result.job_id, (partialText) => {
                        if (!partialText) return;
                        if (!streamBubble) {
                            if (pending && pending.isConnected) pending.remove();
                            streamBubble = addMessage("assistant", "");
                            streamBodyEl = streamBubble ? streamBubble.querySelector(".message-content") : null;
                        }
                        if (streamBodyEl) {
                            streamBodyEl.textContent = partialText;
                            scrollConversation();
                        }
                    });
                } catch (streamErr) {
                    if (streamBubble && streamBubble.isConnected && chatStopRequested && streamBodyEl && !streamBodyEl.textContent.trim()) {
                        streamBubble.remove();
                    }
                    throw streamErr;
                }
            }
            chatResponseReceived = true;
            if (typeof result.answer !== "string" || !result.answer.trim()) throw new Error("A resposta recebida estava vazia.");
            if (isInternalReasoning(result.answer)) throw new Error("Resposta bloqueada pelo filtro de segurança. Tente novamente.");
            if (streamBubble && streamBodyEl) {
                streamBodyEl.textContent = "";
                renderMarkdown(streamBodyEl, result.answer);
                const speakBtn = streamBubble.querySelector(".speak-button");
                const finalAns = String(result.answer);
                streamBubble._gaiaMsgText = finalAns;
                if (streamBubble._gaiaRefreshFeedback) streamBubble._gaiaRefreshFeedback();
                if (speakBtn) {
                    speakBtn.onclick = () => speakText(finalAns);
                }
                scrollConversation();
            } else {
                addMessage("assistant", result.answer);
            }
            if (speakResponse) speakText(result.answer);
            if (attachmentIds.length) {uploadedAttachments=uploadedAttachments.filter(item=>!attachmentIds.includes(item.file_id));renderAttachmentList();}
            if (requestId && pendingChatRequest?.id === requestId) pendingChatRequest = null;
            setStatus("Resposta concluída.");
            try { await refreshConversationList(currentConversationId); } catch (_) {}
        }
    } catch (error) {
        // If the server returned an answer that the UI rejected, never replay
        // that same cached answer on the next user retry.
        if (chatResponseReceived && requestId && pendingChatRequest?.id === requestId) {
            pendingChatRequest = null;
        }
        if (userBubble && userBubble.isConnected) userBubble.remove();
        if (submittedModule === activeModule || (submittedModule === "Voice" && activeModule === "Chat")) {
            input.value = text;
            input.style.height = "auto";
            input.style.height = Math.min(input.scrollHeight, 180) + "px";
        }
        setStatus(error.message + ((submittedModule === activeModule || (submittedModule === "Voice" && activeModule === "Chat")) ? " Sua mensagem foi preservada no campo para nova tentativa." : ""));
    }
    finally {
        if (pending && pending.isConnected) pending.remove();
        setBusy(false);
        input.focus();
    }
});

document.querySelectorAll("[data-module]").forEach(button => {
    const label = button.querySelector("span:not(.nav-icon)");
    if (label && !button.title) button.title = label.textContent.trim();
    button.addEventListener("click", () => { if (button.disabled) return; if (identity && identity.role === "guest" && !["Chat","Voice","Astra","Developer","Antigravity"].includes(button.dataset.module)) { setStatus("Cadastre-se gratuitamente para liberar geração de imagens: use Cadastro na barra lateral."); return; } selectModule(button.dataset.module); });
});
document.querySelectorAll("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
        if (!identity) return;
        input.value = button.dataset.prompt || "";
        input.focus();
        input.dispatchEvent(new Event("input"));
    });
});
input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
});
voiceButton.addEventListener("click", toggleRecording);
attachButton.addEventListener("click",()=>fileInput.click());
fileInput.addEventListener("change",()=>uploadSelectedFiles(fileInput.files));
projectsButton.addEventListener("click",loadProjects);
projectSelect.addEventListener("change",()=>{
    selectedProjectId=projectSelect.value||null;
    const selected=projectSelect.options[projectSelect.selectedIndex];
    setStatus(selectedProjectId?"Projeto vinculado ao contexto do chat: "+selected.textContent:"Consulta sem projeto selecionado.");
});
document.getElementById("new-conversation").addEventListener("click", () => {
    closeMobileSidebar();
    startNewConversation().catch(error => setStatus(error.message));
});
document.getElementById("conversation-list").addEventListener("click", event => {
    const button = event.target.closest("[data-conversation-id]");
    if (!button) return;
    closeMobileSidebar();
    loadConversationMessages(button.dataset.conversationId).catch(error => setStatus(error.message));
});
const collapseSidebarButton = document.getElementById("collapse-sidebar");
const openSidebarButton = document.getElementById("open-sidebar");
const sidebarBackdrop = document.getElementById("sidebar-backdrop");

function setSidebarCollapsed(collapsed) {
    document.body.classList.toggle("sidebar-collapsed", collapsed);
    collapseSidebarButton.textContent = collapsed ? "›" : "‹";
    collapseSidebarButton.setAttribute("aria-label", collapsed ? "Expandir menu" : "Recolher menu");
    collapseSidebarButton.setAttribute("aria-expanded", String(!collapsed));
}

collapseSidebarButton.addEventListener("click", () => {
    if (window.matchMedia("(max-width: 900px)").matches) {
        closeMobileSidebar();
        return;
    }
    const collapsed = !document.body.classList.contains("sidebar-collapsed");
    setSidebarCollapsed(collapsed);
    collapseSidebarButton.title = collapsed ? "Expandir menu" : "Recolher menu";
});
openSidebarButton.addEventListener("click", () => {
    const open = document.body.classList.toggle("sidebar-open");
    openSidebarButton.setAttribute("aria-expanded", String(open));
    if (open) {
        const closeButton = document.getElementById("collapse-sidebar");
        if (closeButton) closeButton.focus({preventScroll:true});
    }
});
sidebarBackdrop.addEventListener("click", closeMobileSidebar);
document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeMobileSidebar();
});
setSidebarCollapsed(false);
openSidebarButton.setAttribute("aria-expanded", "false");


if (studioCancelBtn) {
    studioCancelBtn.addEventListener("click", async () => {
        if (!activeAdminJobId) return;
        try {
            await request("/developer/admin-run/cancel", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ job_id: activeAdminJobId })
            });
            setStatus("Solicitação de cancelamento enviada ao sandbox.");
        } catch (_) {}
    });
}

document.querySelectorAll("[data-sd-act]").forEach(btn => {
    btn.addEventListener("click", async () => {
        const act = btn.dataset.sdAct;
        if (act === "promote" || act === "rollback" || act === "reset") {
            const ok = await showConversationModal({
                heading: `Confirmar ${act.toUpperCase()}?`,
                message: act === "promote" ? "Aplicar alterações testadas do sandbox isolado em produção?" : `Executar ${act} no sandbox isolado?`,
                confirmLabel: "Confirmar"
            });
            if (!ok) return;
        }
        try {
            const r = await request("/developer/selfdev", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: act })
            });
            appendStudioBubble("assistant", "DEVELOPER CORE · " + act.toUpperCase() + "\n\n" + (r.output || "OK"));
            setStatus("Ação " + act + " concluída.");
        } catch (e) { setStatus(e.message); }
    });
});

async function dtCall(payload) {
    return request("/developer/desktop", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
}
const dtStartBtn = document.getElementById("dt-start");
const dtStopBtn = document.getElementById("dt-stop");
const dtRefreshBtn = document.getElementById("dt-refresh");
const dtTermBtn = document.getElementById("dt-terminal");
const dtOpenUrlBtn = document.getElementById("dt-open-url");
const dtInspectBtn = document.getElementById("dt-inspect");
const dtUrlInput = document.getElementById("dt-url-input");
const dtTextInput = document.getElementById("dt-text-input");
const dtSendTextBtn = document.getElementById("dt-send-text");

if (dtStartBtn) dtStartBtn.addEventListener("click", async () => {
    try { await dtCall({ action: "start" }); startDesktopPolling(); setStatus("Ubuntu Sandbox Desktop iniciado (:99)."); } catch (e) { setStatus(e.message); }
});
if (dtStopBtn) dtStopBtn.addEventListener("click", async () => {
    try { stopDesktopPolling(); await dtCall({ action: "stop" }); if (dtStatusLabel) dtStatusLabel.textContent = "Desktop encerrado"; setStatus("Ubuntu Sandbox encerrado."); } catch (e) { setStatus(e.message); }
});
if (dtRefreshBtn) dtRefreshBtn.addEventListener("click", fetchDesktopFrame);
if (dtTermBtn) dtTermBtn.addEventListener("click", async () => {
    try { const r = await dtCall({ action: "input", input_action: "open_terminal" }); if (r.image_data_url && ubuntuScreenImg) ubuntuScreenImg.src = r.image_data_url; } catch (e) { setStatus(e.message); }
});
if (dtOpenUrlBtn) dtOpenUrlBtn.addEventListener("click", async () => {
    try { const r = await dtCall({ action: "open_url", url: dtUrlInput?.value || "http://127.0.0.1:8092/" }); if (r.image_data_url && ubuntuScreenImg) ubuntuScreenImg.src = r.image_data_url; startDesktopPolling(); } catch (e) { setStatus(e.message); }
});
if (dtInspectBtn) dtInspectBtn.addEventListener("click", async () => {
    if (!dtInspectOut) return;
    dtInspectOut.hidden = false;
    dtInspectOut.textContent = "Playwright + qwen2.5vl:7b analisando página...";
    try {
        const r = await dtCall({ action: "web_inspect", url: dtUrlInput?.value || "http://127.0.0.1:8092/", question: "O layout visual, botões e texto estão íntegros e sem quebras?" });
        dtInspectOut.textContent = `Título: ${r.title} | Erros Console: ${(r.console_errors || []).length} | Visão: ${r.vision_analysis || r.text_excerpt?.slice(0, 300)}`;
        if (r.image_data_url && ubuntuScreenImg) ubuntuScreenImg.src = r.image_data_url;
    } catch (e) { dtInspectOut.textContent = "Erro: " + e.message; }
});
if (dtSendTextBtn) dtSendTextBtn.addEventListener("click", async () => {
    const t = dtTextInput?.value || "";
    if (!t) return;
    try { const r = await dtCall({ action: "input", input_action: "type", text: t }); if (dtTextInput) dtTextInput.value = ""; if (r.image_data_url && ubuntuScreenImg) ubuntuScreenImg.src = r.image_data_url; } catch (e) { setStatus(e.message); }
});
document.querySelectorAll("[data-dt-key]").forEach(btn => {
    btn.addEventListener("click", async () => {
        try { const r = await dtCall({ action: "input", input_action: "key", key: btn.dataset.dtKey }); if (r.image_data_url && ubuntuScreenImg) ubuntuScreenImg.src = r.image_data_url; } catch (e) { setStatus(e.message); }
    });
});
if (ubuntuScreenImg) {
    ubuntuScreenImg.addEventListener("click", async (ev) => {
        const rect = ubuntuScreenImg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = Math.round(((ev.clientX - rect.left) / rect.width) * 1280);
        const y = Math.round(((ev.clientY - rect.top) / rect.height) * 720);
        try { const r = await dtCall({ action: "input", input_action: ev.detail === 2 ? "dblclick" : "click", x, y }); if (r.image_data_url) ubuntuScreenImg.src = r.image_data_url; } catch (e) { setStatus(e.message); }
    });
}

const footerTermsLink = document.getElementById("footer-terms-link");
if (footerTermsLink) {
    footerTermsLink.addEventListener("click", (ev) => {
        ev.preventDefault();
        showLegalModal();
    });
}

(function init3dPromoBanner() {
    const b = document.getElementById("gaia-3d-promo-banner");
    const c = document.getElementById("gaia-3d-promo-close");
    if (!b) return;
    let dismissed = false;
    try { dismissed = localStorage.getItem("gaia-3d-promo-dismissed") === "1"; } catch (_) {}
    if (!dismissed) b.hidden = false;
    if (c) c.addEventListener("click", () => {
        b.hidden = true;
        try { localStorage.setItem("gaia-3d-promo-dismissed", "1"); } catch (_) {}
    });
})();

initialize();

/* gaia-i18n-en-externo-20261215 seletor PT-EN CSP */

(function(){try{
var K='gaia-lang-v1';var q=new URLSearchParams(location.search).get('lang');
if(q==='en'||q==='pt')localStorage.setItem(K,q);
var lang=localStorage.getItem(K)||'pt';
var D={"Como posso ajudar?":"How can I help?","Converse naturalmente, gere código em sandbox seguro com Developer Core e planeje arquiteturas com Antigravity.":"Chat naturally, generate code in a secure sandbox with Developer Core, and plan architectures with Antigravity.","Inteligência corporativa moldada em precisão e execução.":"Corporate intelligence shaped by precision and execution.","Pronto para operar do rascunho à entrega assinada.":"Ready to operate from draft to signed delivery.","Planos e Serviços":"Plans and Services","Assinaturas mensais":"Monthly subscriptions","por mês":"per month","Área do cliente":"Client Area","Entrar":"Sign in","Cadastrar":"Sign up","Enviar":"Send","Nova conversa":"New chat","PODE FALAR, ESTOU TE OUVINDO...":"GO AHEAD, I AM LISTENING...","Encerrar conversa":"End conversation","Pausar":"Pause","Retomar":"Resume","Conversação por voz":"Voice conversation","Geração de imagens":"Image generation","Projetos":"Projects","Histórico":"History","Configurações":"Settings","Suporte":"Support","Validando sua sessão...":"Validating your session..."};
function apply(l){document.documentElement.lang=(l==='en'?'en':'pt-BR');
 document.querySelectorAll('body *:not(script):not(style)').forEach(function(el){
  if(el.children.length===0&&el.textContent){var t=el.textContent.trim();
   if(l==='en'&&D[t]){el.dataset.pt=t;el.textContent=D[t];}
   else if(l==='pt'&&el.dataset.pt){el.textContent=el.dataset.pt;}}});
 var b=document.getElementById('gaia-lang-toggle');if(b)b.textContent=(l==='en'?'EN | PT':'PT | EN');}
var btn=document.createElement('button');btn.id='gaia-lang-toggle';btn.type='button';
btn.setAttribute('aria-label','Language / Idioma');
btn.style.cssText='position:fixed;top:64px;right:12px;z-index:99999;background:rgba(10,14,24,.85);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:6px 12px;font:600 13px system-ui;cursor:pointer';
btn.onclick=function(){lang=(lang==='en'?'pt':'en');localStorage.setItem(K,lang);apply(lang);};
var init=function(){if(document.getElementById('gaia-lang-toggle')===null){document.body.appendChild(btn);apply(lang);}};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);init();setInterval(init,1200);
['pt-BR','en'].forEach(function(h){var l=document.createElement('link');l.rel='alternate';l.hreflang=h;l.href=location.pathname+'?lang='+(h==='en'?'en':'pt');document.head.appendChild(l);});
}catch(e){}})();

/* gaia-i18n-en-extra-20261215 */
;(function(){try{var K="gaia-lang-v1";var D={"Intelig\u00eancia artificial":"Artificial intelligence","Baixar App":"Download app","Modo Claro":"Light mode","Processamento local":"Local processing","FREE \u00b7 10 chamadas":"FREE \u00b7 10 calls","Dev/AG: 2/10 gr\u00e1tis":"Dev/AG: 2/10 free","ECOSSISTEMA GAIA":"GAIA ECOSYSTEM","CONVERSAS":"CONVERSATIONS","Ouvir":"Listen","Envie uma mensagem para Pandora One...":"Send a message to Pandora One...","Conversa carregada com hist\u00f3rico privado.":"Conversation loaded with private history.","Termos de Uso & Pol\u00edtica de Privacidade (LGPD/CDC)":"Terms of Use & Privacy Policy (LGPD/CDC)","\u25a4 Projetos":"\u25a4 Projects","\ud83d\udd0a Voz":"\ud83d\udd0a Voice","\u25cf Sess\u00e3o protegida":"\u25cf Protected session","\u2756 Experi\u00eancia 3D":"\u2756 3D Experience","\uff0b Cadastro":"\uff0b Sign up","Developer Core & Antigravity em modo usuário não alteram servidores. Studio: 400/dia · GAIA TAX pago: 300/dia robustos.":"Developer Core & Antigravity in user mode do not change servers. Studio: 400/day · paid GAIA TAX: 300/day robust runs."};function tr(){var en=false;try{en=localStorage.getItem(K)==="en";}catch(e){}document.querySelectorAll("a,button,span,div,p,li").forEach(function(el){if(el.children.length&&el.tagName!=="A"&&el.tagName!=="BUTTON")return;var t=el.textContent.trim();if(en&&D[t]){el.dataset.ptExtra=t;el.textContent=D[t];}else if(!en&&el.dataset.ptExtra){el.textContent=el.dataset.ptExtra;}});var ph=document.querySelector("textarea");if(ph){if(en&&D[ph.placeholder]){ph.dataset.ptPh=ph.placeholder;ph.placeholder=D[ph.placeholder];}else if(!en&&ph.dataset.ptPh){ph.placeholder=ph.dataset.ptPh;}}}setInterval(tr,1500);tr();}catch(e){}})();
/* gaia-i18n-global-20261215 */ (function(){try{var K="gaia-lang-v1";var TAX=/^\/tax(\.html)?$/.test(location.pathname);function lang(){try{var q=new URLSearchParams(location.search).get("lang");if(q==="en"||q==="pt")localStorage.setItem(K,q);return localStorage.getItem(K)==="en"?"en":"pt";}catch(e){return "pt";}}var D={"Inteligência artificial":"Artificial intelligence","VISITANTE":"VISITOR","Visitante":"Visitor","Organizar uma ideia":"Organize an idea","Transforme uma ideia em próximos passos":"Turn an idea into next steps","Entender algo complexo":"Understand something complex","Explicações claras e exemplos úteis":"Clear explanations and useful examples","Projetos & Código":"Projects & Code","Use Developer Core ou Antigravity no seu workspace":"Use Developer Core or Antigravity in your workspace","Planos Studio & Assinaturas":"Studio Plans & Subscriptions","Experiência 3D":"3D Experience","Cadastro":"Sign up","Nova conversa":"New chat","Nova conversa pronta. O contexto anterior ficou separado.":"New chat ready. The previous context was kept separate.","Conversa carregada com histórico privado.":"Conversation loaded with private history.","Workspace: arquivos e projetos":"Workspace: files and projects","Envie uma mensagem para Pandora One...":"Send a message to Pandora One...","Conversa por voz":"Voice conversation","Gerar imagem":"Generate image","Projetos":"Projects","Voz":"Voice","Ouvir":"Listen","Área do cliente":"Client area","Baixar App":"Download app","Modo Claro":"Light mode","Modo Escuro":"Dark mode","Sessão protegida":"Protected session","Processamento local":"Local processing","PODE FALAR, ESTOU TE OUVINDO...":"GO AHEAD, I AM LISTENING...","Encerrar conversa":"End conversation","Pausar":"Pause","Retomar":"Resume","Recolher menu":"Collapse menu","Expandir menu":"Expand menu","Enviar":"Send","Carregando...":"Loading...","Pensando...":"Thinking...","Resposta concluída.":"Answer complete.","Tentar novamente":"Try again","Fechar":"Close","Voltar":"Back","Continuar":"Continue","Cancelar":"Cancel"};Object.assign(D,{"Portal do cliente":"Client portal","Criar conta":"Create account","Recuperar acesso":"Recover access","Confirmar e-mail":"Confirm email","Entrar":"Sign in","Sair":"Sign out","E-mail":"Email","Senha":"Password","Nome completo":"Full name","Nome":"Name","Telefone":"Phone","Empresa":"Company","Documento":"Document","Endereço":"Address","Cidade":"City","Estado":"State","País":"Country","Obrigatório":"Required","Opcional":"Optional","Já tenho conta":"I already have an account","Ainda não tenho conta":"I do not have an account yet","Esqueci minha senha":"I forgot my password","Redefinir senha":"Reset password","Nova senha":"New password","Confirmar senha":"Confirm password","Enviar link de recuperação":"Send recovery link","Voltar ao login":"Back to sign in","Continuar com o Google":"Continue with Google","Ao continuar, você concorda com os":"By continuing, you agree to the","Termos de Uso":"Terms of Use","Política de Privacidade":"Privacy Policy","e":"and","Minha conta":"My account","Meus projetos":"My projects","Meus pedidos":"My orders","Assinatura":"Subscription","Assinaturas":"Subscriptions","Plano atual":"Current plan","Gerenciar assinatura":"Manage subscription","Cancelar assinatura":"Cancel subscription","Faturas":"Invoices","Pagamentos":"Payments","Histórico":"History","Configurações":"Settings","Perfil":"Profile","Suporte":"Support","Abrir chamado":"Open a ticket","Novo projeto":"New project","Enviar briefing":"Send briefing","Acompanhar entrega":"Track delivery","Baixar arquivos":"Download files","Nenhum projeto encontrado":"No projects found","Nenhum resultado":"No results","Sessão expirada":"Session expired","Faça login para continuar":"Sign in to continue","Verifique seu e-mail":"Check your email","Código de verificação":"Verification code","Confirmar":"Confirm","Reenviar código":"Resend code","Senha incorreta":"Incorrect password","E-mail inválido":"Invalid email","Campo obrigatório":"Required field","Aguarde":"Please wait","Processando":"Processing","Concluído":"Completed","Pendente":"Pending","Em andamento":"In progress","Ativo":"Active","Inativo":"Inactive","Gratuito":"Free","grátis":"free","chamadas":"calls","chamadas/dia":"calls/day","por mês":"per month","/mês":"/month","mês":"month"});Object.assign(D,{"Planos e Serviços":"Plans & Services","Planos & Serviços":"Plans & Services","Início":"Home","Planos":"Plans","Serviços":"Services","Assinar agora":"Subscribe now","Assinar":"Subscribe","Contratar":"Get started","Comprar agora":"Buy now","Solicitar orçamento":"Request a quote","Pedir orçamento":"Request a quote","Falar no WhatsApp":"Chat on WhatsApp","Chat no WhatsApp":"Chat on WhatsApp","Pagamento seguro":"Secure payment","Pagamento único":"One-time payment","Mensal":"Monthly","Anual":"Yearly","Sem fidelidade":"No lock-in","Cancele quando quiser":"Cancel anytime","Mais popular":"Most popular","Recomendado":"Recommended","Inclui":"Includes","Recursos":"Features","Limites":"Limits","Suporte 24/7 em português":"24/7 support in English and Portuguese","Suporte conversacional em tempo real, 24/7.":"Real-time conversational support, 24/7.","Entrega auditada com SHA-256":"Audited delivery with SHA-256","Sites, lojas, sistemas, automações e inteligência tributária com IA":"Websites, stores, systems, automations and tax intelligence with AI","Inteligência corporativa":"Corporate intelligence","moldada em tempo real.":"shaped in real time.","Começar agora":"Get started","Falar com a Pandora One":"Talk to Pandora One","Entrar no portal":"Open the portal","Três frentes, uma plataforma.":"Three fronts, one platform.","Como funciona":"How it works","COMO FUNCIONA":"HOW IT WORKS","Do briefing à entrega, sem caixa-preta.":"From briefing to delivery, no black box.","Entrega verificada":"Verified delivery","Planos para cada estágio":"Plans for every stage","Comparar planos":"Compare plans","Fale com a Gaia":"Talk to Gaia","Veja a Gaia em uso":"See Gaia in use","Privacidade (LGPD)":"Privacy (LGPD)","Ler Política de Privacidade (LGPD)":"Read the Privacy Policy (LGPD)","Voltar ao Cadastro":"Back to sign up","Ver Planos":"View plans","DOCUMENTO LEGAL OFICIAL":"OFFICIAL LEGAL DOCUMENT","VERSÃO":"VERSION","Objeto e Aceitação":"Purpose and Acceptance","Cancelamento, Sem Fidelidade e Direito de Arrependimento (CDC)":"Cancellation, No Lock-in and Right of Withdrawal (CDC)","Transparência Fiscal e Limites Técnicos":"Tax Transparency and Technical Limits","Propriedade Intelectual e Uso Aceitável (Lei de Software)":"Intellectual Property and Acceptable Use (Software Law)","Privacidade, Logs e Foro":"Privacy, Logs and Jurisdiction"});var P=[["Dev/AG: ","Dev/AG: "],["grátis","free"],["chamadas Dev/AG","Dev/AG calls"],["chamadas/dia","calls/day"],["chamadas","calls"],["em português","in English and Portuguese"],["português","Portuguese"],["inglês","English"],["usuário","user"],["usuários","users"],["serviços digitais","digital services"],["serviços","services"],["projetos","projects"],["projeto","project"],["assinaturas","subscriptions"],["assinatura","subscription"],["contratar","subscribe to"],["contratação","subscription"],["pagamento","payment"],["cancelamento","cancellation"],["cancelar","cancel"],["entrega","delivery"],["entregas","deliveries"],["suporte","support"],["atendimento","support"],["conta","account"],["cadastro","sign-up"],["senha","password"],["acesso","access"],["página","page"],["portal","portal"],["área do cliente","client area"],["Área do Cliente","Client Area"],["termos de uso","terms of use"],["Termos de Uso","Terms of Use"],["política de privacidade","privacy policy"],["Política de Privacidade","Privacy Policy"],["dados pessoais","personal data"],["tratamento de dados","data processing"],["lei","law"],["Lei","Law"],["direito","right"],["direitos","rights"],["responsabilidade","responsibility"],["responsabilidades","responsibilities"],["limites","limits"],["plano","plan"],["planos","plans"],["preço","price"],["preços","prices"],["valor","amount"],["mensal","monthly"],["mês","month"],["dia","day"],["dias","days"],["gratuito","free"],["gratuita","free"],["pago","paid"],["pagos","paid"],["não","not"],["Não","Not"],["sem","without"],["Sem","Without"],["para","for"],["à","to the"],["como","how"],["mais","more"],["menos","less"],["todos","all"],["todas","all"],["cada","each"],["ou Antigravity no seu workspace","or Antigravity in your workspace"],["sua","your"],["seus","your"],["suas","your"],["você","you"],["Você","You"]];var orig=new WeakMap();var aorig=new WeakMap();function tr(s){var t=s.trim();if(D[t])return s.replace(t,D[t]);if(!/[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]|\b(grátis|chamadas|usuário|serviços|projetos|assinatura|pagamento|cancelar|entrega|suporte|conta|cadastro|senha|acesso|página|termos|política|privacidade|dados|direito|limites|plano|planos|preço|mensal|mês|gratuito|não|sem|para|você|seu|sua|todos|todas|cada|mais|como|que|com|por|do|da|de|em|e|ou)\b/i.test(t))return s;var o=s;P.forEach(function(p){o=o.replace(new RegExp("\\b"+p[0].replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","g"),p[1]);});o=o.replace(/R\$\s*39,90/g,"US$ 9.90").replace(/R\$\s*79,90/g,"US$ 29.90").replace(/R\$\s*149,90/g,"US$ 79.90").replace(/\/mês/g,"/month");return o;}function apply(){var en=lang()==="en";document.documentElement.lang=en?"en":"pt-BR";if(TAX)return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:function(n){var p=n.parentElement;if(!p||/SCRIPT|STYLE|CODE|PRE|TEXTAREA/.test(p.tagName))return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT;}});var nodes=[];while(w.nextNode())nodes.push(w.currentNode);nodes.forEach(function(n){if(en){if(!orig.has(n))orig.set(n,n.nodeValue);var o=orig.get(n);var t=tr(o);if(t!==n.nodeValue)n.nodeValue=t;}else if(orig.has(n)&&n.nodeValue!==orig.get(n)){n.nodeValue=orig.get(n);}});document.querySelectorAll("[placeholder],[title],[aria-label],[alt]").forEach(function(el){["placeholder","title","aria-label","alt"].forEach(function(a){if(!el.hasAttribute(a))return;var m=aorig.get(el)||{};if(en){if(m[a]===undefined)m[a]=el.getAttribute(a);el.setAttribute(a,tr(m[a]));}else if(m[a]!==undefined)el.setAttribute(a,m[a]);aorig.set(el,m);});});document.querySelectorAll("a,button").forEach(function(el){var txt=(el.textContent||"").trim();var href=el.getAttribute("href")||"";if(en&&(/mercado\s*pago/i.test(txt)||/mercadopago/i.test(href))){if(!el.dataset.ptHref)el.dataset.ptHref=href;if(!el.dataset.ptTxt)el.dataset.ptTxt=txt;el.textContent="Request a quote";el.setAttribute("href","/planos?lang=en");}else if(!en&&el.dataset.ptTxt){el.textContent=el.dataset.ptTxt;if(el.dataset.ptHref)el.setAttribute("href",el.dataset.ptHref);}});}apply();setInterval(apply,250);new MutationObserver(function(){apply();}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});}catch(e){}})();/* gaia-i18n-global-2 frases exatas */ (function(){try{var K="gaia-lang-v1";function lang(){try{return localStorage.getItem(K)==="en"?"en":"pt";}catch(e){return "pt";}}var D={"DOCUMENTO LEGAL OFICIAL · VERSÃO 2026-12-13":"OFFICIAL LEGAL DOCUMENT · VERSION 2026-12-13","1. Objeto e Aceitação":"1. Purpose and Acceptance","2. Planos, Limites do Developer Core & Antigravity e Pagamento":"2. Plans, Developer Core & Antigravity Limits and Payment","3. Cancelamento, Sem Fidelidade e Direito de Arrependimento (CDC)":"3. Cancellation, No Lock-in and Right of Withdrawal (CDC)","4. Transparência Fiscal e Limites Técnicos — GAIA TAX":"4. Tax Transparency and Technical Limits — GAIA TAX","5. Propriedade Intelectual e Uso Aceitável (Lei de Software)":"5. Intellectual Property and Acceptable Use (Software Law)","6. Privacidade, Logs e Foro":"6. Privacy, Logs and Jurisdiction","Regras de contratação, licenciamento de software, limites por plano e responsabilidades segundo a legislação brasileira vigente.":"Contracting rules, software licensing, per-plan limits and responsibilities under current Brazilian law.","Estes Termos de Uso regem o acesso e a utilização dos serviços digitais disponibilizados no domínio":"These Terms of Use govern access to and use of the digital services available at","compreendendo os portais":"including the portals","projetos e serviços digitais sob demanda e assinaturas":"on-demand digital projects and services and subscriptions","inteligência fiscal para Reforma Tributária do Consumo":"tax intelligence for the Consumption Tax Reform","assistente IA, Developer Core e Antigravity":"AI assistant, Developer Core and Antigravity","Código Civil":"Civil Code","Marco Civil da Internet":"Brazilian Internet Civil Framework","Código de Defesa do Consumidor":"Consumer Protection Code","Política de Privacidade":"Privacy Policy","Termos de Uso completos":"Full Terms of Use","GAIA NEMISIS · Portal digital contínuo e auditado":"GAIA NEMISIS · Continuous, audited digital portal"};var orig=new WeakMap();function apply(){if(lang()!=="en")return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var ns=[];while(w.nextNode())ns.push(w.currentNode);ns.forEach(function(n){var t=n.nodeValue.trim();if(D[t]&&n.nodeValue!==D[t])n.nodeValue=n.nodeValue.replace(t,D[t]);});}apply();setInterval(apply,900);}catch(e){}})();/* gaia-usd-avulsos-20261215 */ (function(){try{function en(){try{return localStorage.getItem("gaia-lang-v1")==="en";}catch(e){return false;}}var M={"R$ 19,90":"US$ 5.90","R$ 29,90":"US$ 8.90","R$ 97,00":"US$ 29","R$ 99,90":"US$ 29.90","R$ 147,00":"US$ 44.90","R$ 197,00":"US$ 59","R$ 299,90":"US$ 89.90","R$ 497,00":"US$ 149","R$ 797,00":"US$ 239","R$ 997,00":"US$ 299","R$ 2.497,00":"US$ 749","R$ 3.500,00":"US$ 999"};function apply(){if(!en())return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var ns=[];while(w.nextNode())ns.push(w.currentNode);ns.forEach(function(n){var v=n.nodeValue;Object.keys(M).forEach(function(k){v=v.split(k).join(M[k]);});if(v!==n.nodeValue)n.nodeValue=v;});}apply();setInterval(apply,900);}catch(e){}})();/* gaia-i18n-global-3 */ (function(){try{function en(){try{return localStorage.getItem("gaia-lang-v1")==="en";}catch(e){return false;}}var D={"Transforme uma ideia em próximos passos.":"Turn an idea into next steps.","Explicações claras e exemplos úteis.":"Clear explanations and useful examples.","Use Developer Core ou Antigravity no seu workspace.":"Use Developer Core or Antigravity in your workspace.","Conversação por voz":"Voice conversation","Geração de imagens":"Image generation","Histórico de conversas":"Conversation history","Renomear conversa":"Rename conversation","Excluir conversa":"Delete conversation","Alternar modo claro/escuro":"Toggle light/dark mode","Anexar arquivos":"Attach files","Consultar meus projetos":"View my projects","Conversa por Voz ao Vivo":"Live voice conversation","Gravar mensagem de voz":"Record a voice message","Parar geração":"Stop generation","Parar":"Stop","Developer Core & Antigravity em modo usuário não alteram servidores. Studio: 400/dia · GAIA TAX pago: 300/dia robustos.":"Developer Core & Antigravity in user mode do not change servers. Studio: 400/day · paid GAIA TAX: 300/day robust runs."};function apply(){if(!en())return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var ns=[];while(w.nextNode())ns.push(w.currentNode);ns.forEach(function(n){var t=n.nodeValue.trim();if(D[t])n.nodeValue=n.nodeValue.replace(t,D[t]);});document.querySelectorAll("[title],[aria-label]").forEach(function(el){["title","aria-label"].forEach(function(a){var v=el.getAttribute(a);if(v&&D[v])el.setAttribute(a,D[v]);});});}apply();setInterval(apply,250);}catch(e){}})();/* gaia-i18n-global-4 mistas */ (function(){try{function en(){try{return localStorage.getItem("gaia-lang-v1")==="en";}catch(e){return false;}}var R=[["Transforme uma ideia in próximos passos.","Turn an idea into next steps."],["Explicações claras and exemplos úteis.","Clear explanations and useful examples."],["Use Developer Core or Antigravity in the your workspace.","Use Developer Core or Antigravity in your workspace."],["Developer Core & Antigravity in user mode of the not change servers.","Developer Core & Antigravity in user mode do not change servers."],["Conversação by voz","Voice conversation"],["Geração of imagens","Image generation"],["Histórico of conversas","Conversation history"],["Renomear conversa","Rename conversation"],["Excluir conversa","Delete conversation"],["Alternar modo claro/escuro","Toggle light/dark mode"],["Anexar arquivos","Attach files"],["Consultar meus projects","View my projects"],["Conversa by Voz to the Vivo","Live voice conversation"],["Gravar mensagem of voz","Record a voice message"],["Parar geração","Stop generation"],["Pandora One conectada · agente integrador.","Pandora One connected · integrating agent."]];function fix(v){R.forEach(function(p){v=v.split(p[0]).join(p[1]);});return v;}function apply(){if(!en())return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var ns=[];while(w.nextNode())ns.push(w.currentNode);ns.forEach(function(n){var v=fix(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v;});document.querySelectorAll("[title],[aria-label]").forEach(function(el){["title","aria-label"].forEach(function(a){var v=el.getAttribute(a);if(v)el.setAttribute(a,fix(v));});});}apply();setInterval(apply,250);}catch(e){}})();/*gaia-i18n-global-5*/(function(){if(/tax/.test(location.pathname))return;var D={"Use Developer Core ou Antigravity no your workspace.":"Use Developer Core or Antigravity in your workspace.","Use Developer Core ou Antigravity no seu workspace.":"Use Developer Core or Antigravity in your workspace.","Pandora One conectada · agente integrador.":"Pandora One connected · integration agent.","Conversação por voz":"Voice conversation","Geração de imagens":"Image generation","Histórico de conversas":"Conversation history","Renomear conversa":"Rename conversation","Excluir conversa":"Delete conversation","Alternar modo claro/escuro":"Toggle light/dark mode","Anexar arquivos":"Attach files","Consultar meus projetos":"View my projects","Consultar meus projects":"View my projects","Conversa por Voz ao Vivo":"Live Voice Conversation","Gravar mensagem de voz":"Record voice message","Parar geração":"Stop generation"};function en(){try{return localStorage.getItem("gaia-lang-v1")==="en"}catch(e){return false}}function apply(){if(!en())return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var t=n.nodeValue.trim();if(D[t])n.nodeValue=n.nodeValue.replace(t,D[t])}document.querySelectorAll("*").forEach(function(el){["title","aria-label","placeholder","alt"].forEach(function(a){var v=el.getAttribute&&el.getAttribute(a);if(v&&D[v.trim()])el.setAttribute(a,D[v.trim()])})})}apply();setInterval(apply,200)})();