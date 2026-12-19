/*pendencias2-lang*/(function(){try{var q=new URLSearchParams(location.search).get('lang');var h=(document.documentElement.lang||'').toLowerCase();if(q==='en'||q==='pt')localStorage.setItem('gaia_lang',q);else if(h.indexOf('pt')===0)localStorage.setItem('gaia_lang','pt');else if(h.indexOf('en')===0)localStorage.setItem('gaia_lang','en');}catch(e){}})();
"use strict";

const $ = id => document.getElementById(id);
let token = null;

const STAGE_LABELS = {
    awaiting_payment: "Aguardando confirmação de pagamento",
    awaiting_briefing: "Pago e elegível · Aguardando envio do briefing",
    briefing_received: "Briefing recebido no portal",
    briefing_exported: "Briefing encaminhado à fila de produção",
    in_production: "Em produção técnica",
    revision_requested: "Ajuste / revisão solicitada",
    package_ready: "Pacote ZIP aprovado pelo QUALITY",
    download_authorized: "Download privado liberado",
    download_revoked: "Download revogado",
    delivered: "Entregue",
};

const MODULAR_SKUS = new Set(["loja_virtual", "sistema_personalizado", "automacao_processos"]);

async function request(path, body = null) {
    const headers = { Accept: "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    if (body !== null) headers["Content-Type"] = "application/json";

    const response = await fetch(path, {
        method: body === null ? "GET" : "POST",
        headers,
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(25000),
        ...(body === null ? {} : { body: JSON.stringify(body) }),
    });

    let data = {};
    try { data = await response.json(); } catch {}
    return { status: response.status, data };
}

function clearLocalUi() {
    token = null;
    try { sessionStorage.removeItem("gaia_session_token"); } catch {}
    $("login").hidden = false;
    CLIENT_CHAT_STATE.history = [];
    $("dashboard").hidden = true;
    $("projetos").textContent = "0";
    $("chamados").textContent = "0";
    $("vinculo").textContent = "";
    $("entregas").replaceChildren();
    $("pedidos-lista").replaceChildren();
    $("projetos-lista").replaceChildren();
    $("chamados-lista").replaceChildren();
    $("support-project").replaceChildren();
    $("support-form").hidden = true;
    $("briefing-form").hidden = true;
}

async function logoutRemote() {
    try { await request("/auth/logout", {}); } catch {}
    clearLocalUi();
}

async function refresh() {
    const response = await request("/api/portal/resumo");
    if ([401, 403].includes(response.status)) {
        clearLocalUi();
        throw new Error("Sua sessão expirou ou não está habilitada.");
    }
    if (response.status !== 200 || response.data.success !== true) {
        throw new Error("Portal temporariamente indisponível.");
    }
    const data = response.data.data;
    $("projetos").textContent = String(data.project_count);
    $("chamados").textContent = String(data.open_tickets);
    $("vinculo").textContent = data.linked
        ? "Cadastro verificado e vinculado automaticamente ao CRM."
        : "Seu acesso foi identificado. O vínculo comercial está sendo sincronizado.";
    $("login").hidden = true;
    $("dashboard").hidden = false;
}

function _formatBRL(cents) {
    const v = (Number(cents || 0) / 100).toFixed(2).replace(".", ",");
    return "R$ " + v;
}

function _parseRealBriefingItems(sku, raw) {
    const shop = sku === "loja_virtual";
    const lines = raw.trim().split(/\r?\n/).filter(line => line.trim());
    if (!raw.trim() || lines.length > 100) throw new Error("Informe entre 1 e 100 itens reais.");
    const codes = new Set();
    return lines.map((line) => {
        const parts = line.split(";").map(x => x.trim());
        if (parts.length !== 3 || !/^\d{1,9}$/.test(parts[2])) throw new Error("Use três campos separados por ponto e vírgula, com valor em centavos.");
        const cents = Number(parts[2]);
        if (cents > 100000000) throw new Error("Valor de item fora do limite.");
        if (shop) {
            const [code,name] = parts;
            if (!/^[A-Za-z0-9_-]{1,40}$/.test(code) || codes.has(code) || !name || name.length > 120) throw new Error("Código único e nome do produto são obrigatórios.");
            codes.add(code); return {code,name,cents};
        }
        const [name,qty] = parts;
        if (!name || name.length > 120 || !/^\d{1,5}$/.test(qty) || Number(qty)<1 || Number(qty)>10000) throw new Error("Informe nome e quantidade válida.");
        return {name,quantity:Number(qty),unit_cents:cents,status:"planned"};
    });
}
function _buildBriefingSpec(sku, title, audience, details, scopeConfirmed, rawItems = "") {
    const aud = audience || "Clientes e parceiros interessados na solução";
    const common = {
        demo: false,
        locale: "pt-BR",
        brand: title,
        title: title,
        audience: aud,
        objective: details,
        description: details.slice(0, 340),
    };
    if (sku === "redacao_comercial" || sku === "legendas20" || sku === "calendario30") {
        return { marca: title, titulo: title, publico: aud, objetivo: details, tom: "Profissional, claro e objetivo", restricoes: "Não inventar depoimentos, valores ou prazos não acordados.", demo: false };
    }
    if (sku === "site_profissional" || sku === "landing_page") {
        return {
            ...common,
            layout: sku === "landing_page" ? "editorial" : "studio",
            theme: "navy",
            eyebrow: sku === "landing_page" ? "Landing Page" : "Presença Digital",
            headline: title,
            intro: details.slice(0, 340),
            cta: "Solicitar atendimento",
            services_title: "Soluções",
            contact_title: "Contato",
            contact_text: details.slice(0, 340),
            services: [
                { title: "Solução principal", description: details.slice(0, 250) },
                { title: "Atendimento", description: "Fluxo estruturado para " + aud },
            ],
        };
    }
    if (sku === "loja_virtual") {
        return { ...common, scope: "catalog_quote_only", scope_confirmed: scopeConfirmed === true, notes: details, data_origin:"customer_entered_v1", catalog:_parseRealBriefingItems(sku,rawItems) };
    }
    if (sku === "planilhas_inteligentes" || sku === "relatorio") {
        return {...common, data_origin:"customer_entered_v1", items:_parseRealBriefingItems(sku,rawItems)};
    }
    if (sku === "sistema_personalizado") {
        return { scope: "service_orders_local", scope_confirmed: scopeConfirmed === true, brand: title, title: title, objective: details, notes: details };
    }
    if (sku === "automacao_processos") {
        return { scope: "csv_summary", scope_confirmed: scopeConfirmed === true, brand: title, title: title, objective: details, notes: details };
    }
    return { ...common, palette: "navy", subtitle: "Material técnico personalizado", sections: [{ heading: title, body: details }] };
}

function _toggleModularScope() {
    const sel = $("briefing-order");
    const opt = sel && sel.selectedOptions ? sel.selectedOptions[0] : null;
    const sku = opt ? opt.dataset.sku : "";
    const wrap = $("briefing-scope-wrap");
    const chk = $("briefing-scope-confirmed");
    if (!wrap || !chk) return;
    const isMod = MODULAR_SKUS.has(sku);
    wrap.hidden = !isMod;
    chk.required = isMod;
    if (!isMod) chk.checked = false;
    const requiresData = ["loja_virtual","planilhas_inteligentes","relatorio"].includes(sku);
    const dataWrap = $("briefing-data-wrap"), dataInput = $("briefing-data"), help = $("briefing-data-help");
    if (dataWrap && dataInput && help) {
        dataWrap.hidden = !requiresData; dataInput.required = requiresData;
        dataInput.value = "";
        help.textContent = sku === "loja_virtual" ? "Uma linha por produto: código;nome;preço em centavos. Informe 0 apenas se for gratuito." : "Uma linha por item: nome;quantidade;valor unitário em centavos. Ex.: o valor 1234 representa R$ 12,34.";
    }
}

async function _fileMetadata(fileInput) {
    if (!fileInput || !fileInput.files || !fileInput.files.length) return [];
    const out = [];
    for (const f of Array.from(fileInput.files).slice(0, 5)) {
        const buf = await f.arrayBuffer();
        const dig = await crypto.subtle.digest("SHA-256", buf);
        const sha = Array.from(new Uint8Array(dig)).map(b => b.toString(16).padStart(2, "0")).join("");
        out.push({ name: f.name, size_bytes: f.size, mime: f.type || "application/octet-stream", sha256: sha });
    }
    return out;
}

async function loadSubscription() {
    const pandoraLink = document.getElementById("pandora-one-link");
    if (pandoraLink) {
        try {
            const access = await request("/api/pandora-one/session");
            pandoraLink.hidden = !(access.status === 200 && access.data.allowed === true);
        } catch {
            pandoraLink.hidden = true;
        }
    }
    const res = await request("/api/portal/assinatura");
    const box = $("assinatura-resumo");
    const itemsEl = $("workspace-items");
    const form = $("workspace-form");
    const guide = $("assinatura-orientacao");
    if (!box || !itemsEl || !form) return;

    if (res.status !== 200 || res.data.success !== true) {
        box.textContent = "Assinatura indisponível no momento.";
        form.hidden = true;
        return;
    }
    const d = res.data.data || {};
    const statusMap = {
        active: "Ativa",
        expired: "Expirada",
        canceled: "Cancelada",
        refunded: "Reembolsada",
        past_due: "Pagamento pendente / atrasado",
        none: "Sem assinatura vinculada",
    };
    const statusLabel = statusMap[d.status] || d.status;
    box.textContent = "Plano: " + String(d.plan_sku || "none").toUpperCase() + " · Situação: " + statusLabel + (d.period_end ? (" · Ciclo até " + String(d.period_end).slice(0, 10)) : "");
    const lim = d.limits || { marcas: 0, canais: 0, tarefas: 0 };
    const use = d.usage || { marcas: 0, canais: 0, tarefas: 0 };
    $("quota-marcas").textContent = use.marcas + " / " + lim.marcas;
    $("quota-canais").textContent = use.canais + " / " + lim.canais;
    $("quota-tarefas").textContent = use.tarefas + " / " + lim.tarefas;
    if (guide) guide.textContent = d.financial_guidance || "";

    form.hidden = d.entitlement_active !== true;
    itemsEl.replaceChildren();
    const list = Array.isArray(d.items) ? d.items : [];
    if (!list.length) {
        const p = document.createElement("p");
        p.textContent = d.entitlement_active ? "Nenhum recurso criado neste ciclo ainda." : "Ative ou regularize uma assinatura para usar marcas, canais e tarefas no workspace.";
        itemsEl.append(p);
        return;
    }
    for (const it of list) {
        const row = document.createElement("p");
        row.textContent = "[" + String(it.kind).toUpperCase() + "] " + it.name + " · ciclo " + it.period_key;
        itemsEl.append(row);
    }
}

async function loadOrders() {
    const list = $("pedidos-lista");
    const select = $("briefing-order");
    const form = $("briefing-form");
    if (!list || !select || !form) return;
    list.replaceChildren();
    select.replaceChildren();
    const res = await request("/api/portal/pedidos");
    if (res.status !== 200 || res.data.success !== true) {
        list.textContent = "Não foi possível carregar os pedidos.";
        form.hidden = true;
        return;
    }
    const items = Array.isArray(res.data.data) ? res.data.data : [];
    if (!items.length) {
        list.textContent = "Nenhum pedido autenticado registrado ainda.";
        form.hidden = true;
        return;
    }
    let eligibleCount = 0;
    for (const item of items) {
        const card = document.createElement("article");
        card.style.cssText = "padding:12px;border:1px solid #30445a;border-radius:12px;margin:8px 0;";
        const stageText = STAGE_LABELS[item.delivery_stage] || (item.fulfilled ? "Entregue" : (item.eligible ? "Pago e elegível" : "Aguardando pagamento (" + item.phase + ")"));
        const verText = item.briefing_version > 0 ? (" · Briefing v" + item.briefing_version + " (" + (item.review_status || item.briefing_status) + ")") : "";
        const head = document.createElement("p");
        head.style.margin = "0";
        head.textContent = item.sku + " · " + _formatBRL(item.cents) + " · " + stageText + verText;
        card.append(head);

        if (item.review_notes) {
            const notes = document.createElement("p");
            notes.style.cssText = "margin:6px 0 0;font-size:.9rem;color:#fcd34d;";
            notes.textContent = "Revisão / Observação: " + item.review_notes;
            card.append(notes);
        }
        if (item.package_sha256) {
            const shaEl = document.createElement("p");
            shaEl.style.cssText = "margin:4px 0 0;font-size:.82rem;opacity:.8;";
            shaEl.textContent = "SHA-256 do pacote: " + item.package_sha256;
            card.append(shaEl);
        }
        if (!item.eligible && item.checkout_url && item.phase === "issued") {
            const a = document.createElement("a");
            a.href = item.checkout_url;
            a.rel = "noreferrer";
            a.textContent = "Continuar pagamento no Mercado Pago";
            card.append(a);
        }
        list.append(card);

        const canEditBriefing = item.eligible && !item.fulfilled && !["package_ready", "download_authorized", "delivered"].includes(item.delivery_stage);
        if (canEditBriefing) {
            const opt = document.createElement("option");
            opt.value = item.order_ref;
            opt.dataset.sku = item.sku;
            opt.textContent = item.sku + " (" + item.order_ref.slice(0, 18) + "...)" + (item.briefing_version > 0 ? " [Atualizar v" + (item.briefing_version + 1) + "]" : "");
            select.append(opt);
            eligibleCount++;
        }
    }
    form.hidden = eligibleCount === 0;
    _toggleModularScope();
}

async function loadProjects() {
    const response = await request("/api/portal/detalhes");
    if (response.status !== 200) throw new Error("Projetos indisponíveis.");
    const data = response.data.data;
    $("projetos-lista").replaceChildren();
    $("chamados-lista").replaceChildren();
    $("support-project").replaceChildren();

    for (const item of data.projects) {
        const row = document.createElement("p");
        row.textContent = item.title + " | " + item.stage;
        $("projetos-lista").append(row);
        const option = document.createElement("option");
        option.value = item.project_id;
        option.textContent = item.title;
        $("support-project").append(option);
    }
    for (const item of data.tickets) {
        const row = document.createElement("p");
        row.textContent = item.subject + " | " + item.status;
        if (typeof item.reply === "string" && item.reply.trim()) {
            const reply = document.createElement("span");
            reply.style.display = "block";
            reply.textContent = "Resposta do suporte: " + item.reply;
            row.append(reply);
        }
        $("chamados-lista").append(row);
    }
    $("support-form").hidden = data.projects.length === 0;
    if (!data.projects.length) $("projetos-lista").textContent = "Nenhum projeto vinculado.";
}

$("login-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.target.querySelector("button");
    button.disabled = true;
    try {
        token = null;
        const email = $("email").value.trim().toLowerCase();
        if (/\.(?:coom|con|cpm)$|@gmai\.com$|@gnail\.com$/i.test(email)) {
            $("email").focus();
            throw new Error("Verifique o e-mail digitado (ex.: .com) e tente novamente.");
        }
        const response = await request("/auth/login", { email, senha: $("senha").value });
        if (response.status !== 200) {
            throw new Error("Não foi possível autenticar. Confira o e-mail (ex.: .com), a senha (12+ caracteres) ou use Esqueci minha senha.");
        }
        token = response.data.token ?? response.data.data?.token ?? response.data.accessToken ?? response.data.data?.accessToken;
        if (typeof token !== "string") throw new Error("Sessão não confirmada.");
        try { sessionStorage.setItem("gaia_session_token", token); } catch {}
        await refresh();
        await Promise.allSettled([loadOrders(), loadSubscription(), loadProjects()]);
        $("status").textContent = "";
    } catch (error) {
        clearLocalUi();
        $("status").textContent = error.message;
    } finally {
        $("senha").value = "";
        button.disabled = false;
    }
});

$("refresh").onclick = async () => {
    try {
        await refresh();
        await Promise.allSettled([loadOrders(), loadSubscription()]);
        $("status").textContent = "Dados atualizados.";
    } catch (error) {
        $("status").textContent = error.message;
    }
};

$("logout").onclick = async () => {
    await logoutRemote();
    $("status").textContent = "Sessão encerrada com segurança no navegador e no servidor.";
};

$("listar-entregas").onclick = async () => {
    const target = $("entregas");
    target.replaceChildren();
    try {
        const result = await request("/api/portal/entregas");
        if (result.status !== 200) throw new Error("Entrega indisponível.");
        const items = result.data.data;
        if (!Array.isArray(items)) throw new Error("Resposta inválida.");
        if (!items.length) {
            target.textContent = "Nenhuma entrega autorizada no momento.";
            return;
        }
        for (const item of items) {
            if (!/^[a-f0-9]{64}$/.test(item.id)) continue;
            const wrap = document.createElement("div");
            wrap.style.cssText = "display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:8px 0;";
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "Baixar ZIP: " + item.sku;
            button.onclick = async () => {
                button.disabled = true;
                try {
                    const headers = token ? { Authorization: "Bearer " + token } : {};
                    const response = await fetch("/api/portal/entregas/" + item.id, {
                        headers,
                        credentials: "same-origin",
                        cache: "no-store",
                        redirect: "error",
                        signal: AbortSignal.timeout(90000),
                    });
                    if (!response.ok) throw new Error("Download não autorizado (HTTP " + response.status + ").");
                    const blob = await response.blob();
                    const disp = response.headers.get("Content-Disposition") || "";
                    const m = /filename="([^"]+)"/.exec(disp);
                    const fname = (m && m[1]) || item.filename || ("gaia-entrega-" + item.id.slice(0, 12) + ".zip");
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = fname;
                    document.body.append(link);
                    link.click();
                    link.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                } catch (error) {
                    $("status").textContent = error.message;
                } finally {
                    button.disabled = false;
                }
            };
            const meta = document.createElement("small");
            meta.textContent = "SHA-256: " + String(item.sha256 || "").slice(0, 16) + "… · " + String(item.bytes || 0) + " bytes";
            wrap.append(button, meta);
            target.append(wrap);
        }
    } catch (error) {
        target.textContent = error.message;
    }
};

$("consultar-projetos").onclick = async () => {
    try { await loadProjects(); } catch (error) { $("status").textContent = error.message; }
};

$("consultar-pedidos")?.addEventListener("click", () => {
    loadOrders().catch(e => { $("status").textContent = e.message; });
});

$("briefing-order")?.addEventListener("change", _toggleModularScope);

$("briefing-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const btn = event.target.querySelector("button[type='submit']");
    btn.disabled = true;
    try {
        const sel = $("briefing-order");
        const opt = sel.selectedOptions[0];
        if (!opt) throw new Error("Nenhum pedido selecionado.");
        const sku = opt.dataset.sku || "";
        const scopeOk = $("briefing-scope-confirmed") ? $("briefing-scope-confirmed").checked : false;
        if (MODULAR_SKUS.has(sku) && !scopeOk) {
            throw new Error("Confirme expressamente o escopo modular antes de enviar.");
        }
        const attachments = await _fileMetadata($("briefing-attach"));
        const spec = _buildBriefingSpec(sku, $("briefing-title").value.trim(), $("briefing-audience").value.trim(), $("briefing-details").value.trim(), scopeOk, $("briefing-data")?.value || "");
        const res = await request("/api/portal/briefings", { order_ref: sel.value, briefing: spec, attachments });
        if (![200, 201].includes(res.status) || !res.data.success) {
            throw new Error(res.data.message || "Não foi possível enviar o briefing.");
        }
        $("briefing-title").value = "";
        $("briefing-audience").value = "";
        $("briefing-details").value = "";
        if ($("briefing-attach")) $("briefing-attach").value = "";
        const ver = res.data.data?.version || 1;
        $("status").textContent = "Briefing (v" + ver + ") salvo e sincronizado para produção.";
        await loadOrders();
    } catch (e) {
        $("status").textContent = e.message;
    } finally {
        btn.disabled = false;
    }
});

$("claim-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const btn = event.target.querySelector("button[type='submit']");
    btn.disabled = true;
    try {
        const res = await request("/api/portal/reivindicar-pedido", {
            order_ref: $("claim-ref").value.trim(),
            proof_token: $("claim-proof").value.trim(),
        });
        if (res.status !== 200 || !res.data.success) {
            throw new Error(res.data.message || "Não foi possível vincular o pedido.");
        }
        $("claim-ref").value = "";
        $("claim-proof").value = "";
        $("status").textContent = "Pedido vinculado com segurança após comprovação de titularidade.";
        await loadOrders();
        await loadSubscription();
    } catch (e) {
        $("status").textContent = e.message;
    } finally {
        btn.disabled = false;
    }
});

$("workspace-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const btn = event.target.querySelector("button[type='submit']");
    btn.disabled = true;
    try {
        const res = await request("/api/portal/workspace", {
            kind: $("ws-kind").value,
            name: $("ws-name").value.trim(),
            idempotency_key: crypto.randomUUID(),
            metadata: { origin: "cliente_portal" },
        });
        if (![200, 201].includes(res.status) || !res.data.success) {
            throw new Error(res.data.message || "Não foi possível criar o item no workspace.");
        }
        $("ws-name").value = "";
        $("status").textContent = "Item criado no workspace dentro dos limites do seu plano.";
        await loadSubscription();
    } catch (e) {
        $("status").textContent = e.message;
    } finally {
        btn.disabled = false;
    }
});

let requestId = null;
$("support-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.target.querySelector("button");
    button.disabled = true;
    try {
        requestId = requestId ?? crypto.randomUUID();
        const result = await request("/api/portal/chamados", {
            project_id: $("support-project").value,
            request_id: requestId,
            title: $("support-title").value,
            description: $("support-description").value,
        });
        if (result.status !== 201) throw new Error("Chamado não registrado.");
        requestId = null;
        $("support-title").value = "";
        $("support-description").value = "";
        $("status").textContent = "Chamado registrado.";
        await loadProjects();
    } catch (error) {
        $("status").textContent = error.message;
    } finally {
        button.disabled = false;
    }
});

$("support-form").addEventListener("input", () => { requestId = null; });

(async () => {
    let saved = null;
    try { saved = sessionStorage.getItem("gaia_session_token"); } catch {}
    if (saved && /^[A-Za-z0-9._-]{20,4096}$/.test(saved)) token = saved;
    try {
        if (!token) {
            const probe = await request("/api/pandora-one/session");
            if (!probe || probe.status !== 200 || !probe.data || probe.data.role === "guest") {
                clearLocalUi();
                return;
            }
        }
        await refresh();
        await Promise.allSettled([loadOrders(), loadSubscription(), loadProjects()]);
    } catch {
        clearLocalUi();
    }
})();
const CLIENT_CHAT_STATE = { history: [] };

function sanitizeClientChatText(value, maxLength = 2000) {
    return String(value == null ? "" : value)
        .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
        .trim()
        .slice(0, maxLength);
}

function normalizeClientChatHistory(history) {
    if (!Array.isArray(history)) return [];
    return history.slice(-6).flatMap(item => {
        if (!item || typeof item !== "object") return [];
        const role = item.role === "assistant" ? "assistant" : item.role === "user" ? "user" : "";
        const content = sanitizeClientChatText(item.content, 500);
        return role && content ? [{ role, content }] : [];
    });
}

async function readClientChatJson(response, stage) {
    const raw = await response.text();
    if (!raw || !raw.trim()) throw new Error(stage + "_EMPTY_RESPONSE");
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error(stage + "_INVALID_JSON"); }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error(stage + "_INVALID_PAYLOAD");
    return data;
}

function validateClientChatStart(response, data) {
    if (!response.ok) throw new Error(sanitizeClientChatText(data.error, 120) || ("CHAT_START_HTTP_" + response.status));
    if (typeof data.job_id === "string" && /^[a-f0-9]{24,64}$/i.test(data.job_id) &&
        ["queued", "running", "pending"].includes(String(data.status || "queued"))) return "job";
    if (data.status === "completed" && typeof data.reply === "string") {
        if (data.reply.trim()) return "completed";
        throw new Error("CHAT_START_EMPTY_REPLY");
    }
    if (data.ok === true && typeof data.reply === "string" && data.reply.trim()) return "completed";
    throw new Error("CHAT_START_INVALID");
}

function validateClientChatStatus(response, data) {
    if (!response.ok) throw new Error(sanitizeClientChatText(data.error, 120) || ("CHAT_STATUS_HTTP_" + response.status));
    if (data.ok === false) throw new Error(sanitizeClientChatText(data.error, 120) || "CHAT_STATUS_REJECTED");
    if (!["queued", "running", "completed", "failed", "cancelled"].includes(data.status)) throw new Error("CHAT_STATUS_INVALID");
    if (data.status === "failed") throw new Error(sanitizeClientChatText(data.error, 120) || "CHAT_GENERATION_FAILED");
    if (data.status === "cancelled") throw new Error("Geração interrompida.");
    if (data.status === "completed" && typeof data.reply !== "string") throw new Error("CHAT_COMPLETED_WITHOUT_REPLY");
}


function appendClientAiMsg(kind, meta, text) {
    const thread = $("client-ai-thread");
    if (!thread) return null;
    const msg = document.createElement("div");
    msg.className = "ai-msg " + (kind === "user" ? "ai-msg-user" : "ai-msg-bot");
    const mEl = document.createElement("div");
    mEl.className = "ai-msg-meta";
    mEl.textContent = meta;
    const bEl = document.createElement("div");
    bEl.textContent = text;
    msg.append(mEl, bEl);
    thread.appendChild(msg);
    thread.scrollTop = thread.scrollHeight;
    return { box: msg, metaEl: mEl, bodyEl: bEl, thread };
}

if ($("client-ai-clear")) {
    $("client-ai-clear").addEventListener("click", () => {
        CLIENT_CHAT_STATE.history = [];
        const thread = $("client-ai-thread");
        if (!thread) return;
        thread.replaceChildren();
        appendClientAiMsg(
            "bot",
            "GUARDIAN · Chat consultivo em tempo real",
            "Conversa limpa. Envie sua dúvida sobre projetos, planos ou GAIA TAX. O chat segue liberado após cadastro; entregas iniciam após confirmação do pagamento."
        );
    });
}

if ($("client-ai-prompt") && $("client-ai-form")) {
    $("client-ai-prompt").addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            $("client-ai-form").requestSubmit();
        }
    });
}

let CLIENT_CHAT_ACTIVE_JOB = null;
let CLIENT_CHAT_CANCELLED = false;
if ($("client-ai-form")) {
    $("client-ai-form").addEventListener("submit", async event => {
        event.preventDefault();
        const promptEl = $("client-ai-prompt");
        const agentEl = $("client-ai-agent");
        const sendBtn = $("client-ai-send");
        if (CLIENT_CHAT_ACTIVE_JOB) {
            CLIENT_CHAT_CANCELLED = true;
            const cancelId = CLIENT_CHAT_ACTIVE_JOB;
            const hdrC = { Accept: "application/json", "Content-Type": "application/json", "X-Requested-With": "fetch" };
            if (token) hdrC.Authorization = "Bearer " + token;
            fetch("/api/tax/v1/client/ai-chat/status", {
                method: "POST", headers: hdrC, credentials: "same-origin", cache: "no-store",
                body: JSON.stringify({ job_id: cancelId, action: "cancel" })
            }).catch(() => {});
            $("status").textContent = "Interrompendo resposta...";
            return;
        }

        const msg = sanitizeClientChatText(promptEl ? promptEl.value : "", 2000);
        const agent = sanitizeClientChatText(agentEl ? agentEl.value : "SUPPORT", 24).toUpperCase() || "SUPPORT";
        if (msg.length < 3) {
            $("status").textContent = "Digite pelo menos 3 caracteres para enviar ao agente IA.";
            return;
        }
        if (promptEl) promptEl.value = "";
        appendClientAiMsg("user", "Você · " + agent, msg);
        const origLabel = sendBtn ? sendBtn.textContent : "Enviar";
        if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "■ Parar"; }
        CLIENT_CHAT_CANCELLED = false;
        const botNodes = appendClientAiMsg("bot", agent + " · conectando...", "Conectando...");
        $("status").textContent = "Conectando ao agente " + agent + "...";
        const headers = { Accept: "application/json", "Content-Type": "application/json", "X-Requested-With": "fetch" };
        if (token) headers.Authorization = "Bearer " + token;
        try {
            const payload = { agent, message: msg, history: normalizeClientChatHistory(CLIENT_CHAT_STATE.history) };
            const startResp = await fetch("/api/tax/v1/client/ai-chat/start", {
                method: "POST", headers, credentials: "same-origin", cache: "no-store",
                body: JSON.stringify(payload),
            });
            let data = await readClientChatJson(startResp, "CHAT_START");
            let mode = "";
            if (startResp.status === 404) {
                const syncResp = await fetch("/api/tax/v1/client/ai-chat", {
                    method: "POST", headers, credentials: "same-origin", cache: "no-store",
                    body: JSON.stringify(payload),
                });
                data = await readClientChatJson(syncResp, "CHAT_SYNC");
                if (!syncResp.ok || data.ok !== true || typeof data.reply !== "string") {
                    throw new Error(sanitizeClientChatText(data.error, 120) || ("CHAT_SYNC_HTTP_" + syncResp.status));
                }
                mode = "completed";
            } else {
                mode = validateClientChatStart(startResp, data);
            }

            let fullRep = mode === "completed" ? data.reply : "";
            if (mode === "job") {
                CLIENT_CHAT_ACTIVE_JOB = data.job_id;
                let cursor = 0;
                const tStart = Date.now();
                let completed = false;
                while (Date.now() - tStart < 120000) {
                    if (CLIENT_CHAT_CANCELLED) throw new Error("Geração interrompida.");
                    const stResp = await fetch("/api/tax/v1/client/ai-chat/status", {
                        method: "POST", headers, credentials: "same-origin", cache: "no-store",
                        body: JSON.stringify({ job_id: data.job_id, cursor, wait_ms: 450 }),
                    });
                    const st = await readClientChatJson(stResp, "CHAT_STATUS");
                    validateClientChatStatus(stResp, st);
                    const nextTxt = typeof st.reply === "string"
                        ? sanitizeClientChatText(st.reply, 12000)
                        : fullRep + sanitizeClientChatText(st.delta, 12000 - fullRep.length);
                    if (nextTxt.length >= fullRep.length && nextTxt !== fullRep) {
                        fullRep = nextTxt;
                        cursor = typeof st.cursor === "number" && Number.isFinite(st.cursor)
                            ? Math.max(cursor, st.cursor) : fullRep.length;
                        if (botNodes) {
                            botNodes.metaEl.textContent = (st.agent_label || agent) + " · streaming";
                            botNodes.bodyEl.textContent = fullRep;
                            botNodes.thread.scrollTop = botNodes.thread.scrollHeight;
                        }
                    }
                    if (st.status === "completed") { completed = true; data = st; break; }
                    $("status").textContent = fullRep ? "Recebendo resposta..." : "Processando resposta...";
                }
                if (!completed) throw new Error("CHAT_TIMEOUT");
            }

            const finalReply = mode === "completed"
                ? data.reply
                : (fullRep || (data && typeof data.reply === "string" ? data.reply : ""));
            const rep = sanitizeClientChatText(finalReply, 12000);
            if (!rep) throw new Error("CHAT_EMPTY_REPLY");
            CLIENT_CHAT_STATE.history = normalizeClientChatHistory([
                ...CLIENT_CHAT_STATE.history,
                { role: "user", content: msg },
                { role: "assistant", content: rep },
            ]);
            if (botNodes) {
                botNodes.metaEl.textContent = (data.agent_label || agent) + " · " + (data.elapsed_ms || 0) + "ms · Chat liberado";
                botNodes.bodyEl.textContent = rep;
                botNodes.thread.scrollTop = botNodes.thread.scrollHeight;
            }
            $("status").textContent = "Resposta recebida (" + (data.elapsed_ms || 0) + "ms).";
        } catch (err) {
            const code = sanitizeClientChatText(err && err.message, 160) || "CHAT_UNEXPECTED_ERROR";
            if (botNodes) {
                botNodes.metaEl.textContent = "GUARDIAN · Aviso";
                botNodes.bodyEl.textContent = "Não foi possível obter resposta agora. Código: " + code;
            }
            $("status").textContent = "Falha no chat IA: " + code;
        } finally {
            CLIENT_CHAT_ACTIVE_JOB = null;
            CLIENT_CHAT_CANCELLED = false;
            if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = origLabel; }
        }
    });
}

/* LGPD self-service (aditivo) */
(function(){function tok(){try{var ks=[];for(var i=0;i<localStorage.length;i++)ks.push(localStorage.key(i));for(var j=0;j<sessionStorage.length;j++)ks.push(sessionStorage.key(j));for(var n=0;n<ks.length;n++){var k=ks[n];if(/token|session/i.test(k)){var v=localStorage.getItem(k)||sessionStorage.getItem(k);if(v&&v.length>20)return v.replace(/^Bearer\s+/,'').replace(/^"|"$/g,'')}}}catch(e){}return ''}
function msg(t){var m=document.getElementById('lgpd-msg');if(m)m.textContent=t}
var ex=document.getElementById('lgpd-export'),del=document.getElementById('lgpd-delete');
if(ex)ex.addEventListener('click',function(){fetch('/api/portal/lgpd/export',{headers:{'Authorization':'Bearer '+tok()}}).then(function(r){return r.json()}).then(function(d){if(!d.success){msg('Faça login para exportar seus dados.');return}var b=new Blob([JSON.stringify(d.data,null,2)],{type:'application/json'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='gaia-meus-dados-lgpd.json';a.click();msg('Exportação gerada.')}).catch(function(){msg('Falha ao exportar.')})});
if(del)del.addEventListener('click',function(){var email=prompt('Excluir conta definitivamente. Digite seu e-mail para confirmar:');if(!email)return;var senha=prompt('Digite sua senha para confirmar:');if(!senha)return;if(!confirm('Última confirmação: excluir sua conta agora?'))return;fetch('/api/portal/lgpd/delete',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+tok()},body:JSON.stringify({email:email,senha:senha})}).then(function(r){return r.json()}).then(function(d){if(d.success){try{localStorage.clear();sessionStorage.clear()}catch(e){}msg('Conta excluída.');location.href='/'}else msg('Não foi possível excluir: '+(d.code||'erro'))}).catch(function(){msg('Falha ao excluir.')})});
})();
