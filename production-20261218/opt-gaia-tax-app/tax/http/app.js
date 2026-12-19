/*pendencias2-lang*/(function(){try{var q=new URLSearchParams(location.search).get('lang');var h=(document.documentElement.lang||'').toLowerCase();if(q==='en'||q==='pt')localStorage.setItem('gaia_lang',q);else if(h.indexOf('pt')===0)localStorage.setItem('gaia_lang','pt');else if(h.indexOf('en')===0)localStorage.setItem('gaia_lang','en');}catch(e){}})();
(function () {
  "use strict";

  function readToken() {
    try {
      var t = sessionStorage.getItem("gaia_session_token") || sessionStorage.getItem("gaia_admin_token");
      if (t && /^[A-Za-z0-9._-]{20,4096}$/.test(t)) return t;
    } catch (e) {}
    return null;
  }

  function hdrs(isJson) {
    var h = { Accept: "application/json", "X-Requested-With": "fetch" };
    if (isJson) h["Content-Type"] = "application/json";
    var tok = readToken();
    if (tok) h["Authorization"] = "Bearer " + tok;
    return h;
  }

  async function apiFetch(url, opts) {
    var cfg = Object.assign({ credentials: "same-origin", cache: "no-store" }, opts || {});
    if (!cfg.headers) cfg.headers = hdrs(Boolean(cfg.body));
    var resp = await fetch(url, cfg);
    var ctype = (resp.headers.get("content-type") || "").toLowerCase();
    if (ctype.indexOf("application/pdf") >= 0) {
      if (!resp.ok) throw new Error("HTTP_" + resp.status);
      return await resp.blob();
    }
    var data = {};
    try { data = await resp.json(); } catch (e) {}
    if (!resp.ok) {
      var err = new Error((data && (data.error || data.message)) || ("HTTP_" + resp.status));
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  function clearEl(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "className") node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function fmtBrl(cents) {
    if (cents === null || cents === undefined) return "Indisponível";
    return "R$ " + (Number(cents) / 100).toFixed(2).replace(".", ",");
  }

  function setStatus(msg, isError) {
    var st = document.getElementById("tx-status-line");
    if (!st) return;
    st.textContent = msg || "";
    st.style.color = isError ? "#fda4af" : "#6ee7b7";
  }

  // --- ADMIN PRECOS & PROSPECCAO ---
  async function initAdminPages() {
    var draftForm = document.getElementById("tx-admin-draft-form");
    if (draftForm) {
      draftForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        try {
          var lim = JSON.parse(document.getElementById("tx-ad-limits").value);
          await apiFetch("/api/tax/v1/admin/prices/drafts", {
            method: "POST",
            body: JSON.stringify({
              sku: document.getElementById("tx-ad-sku").value,
              cents: Number(document.getElementById("tx-ad-cents").value),
              reason: document.getElementById("tx-ad-reason").value.trim(),
              limits_json: lim
            })
          });
          setStatus("Rascunho criado. Recarregando...", false);
          location.reload();
        } catch (err) {
          setStatus("Erro ao criar rascunho: " + err.message, true);
        }
      });
      document.querySelectorAll(".tx-admin-pub-btn").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          var did = btn.getAttribute("data-draft-id");
          btn.disabled = true;
          try {
            await apiFetch("/api/tax/v1/admin/prices/drafts/" + encodeURIComponent(did) + "/publish", {
              method: "POST",
              body: JSON.stringify({ enable_sale: true })
            });
            setStatus("Versão publicada com sucesso. Recarregando...", false);
            location.reload();
          } catch (err) {
            btn.disabled = false;
            setStatus("Falha ao publicar: " + err.message, true);
          }
        });
      });
    }

    var prospRoot = document.getElementById("tx-admin-prosp-root");
    if (prospRoot) {
      try {
        var s = await apiFetch("/api/tax/v1/admin/prospecting/summary");
        clearEl(prospRoot);
        prospRoot.appendChild(el("h2", null, "Prospecção Nacional B2B & Outreach em Tempo Real"));
        var t = s.totals || {};
        var o = s.outreach || {};
        var kpis = el("div", { className: "tx-kpi-row" });
        [
          ["Leads Públicos", t.total_leads || 0],
          ["UFs Cobertas", (t.ufs_active || 0) + " / 27"],
          ["Com E-mail B2B", t.with_b2b_email || 0],
          ["Com WhatsApp", t.with_whatsapp || 0],
          ["E-mails Enviados", o.sent_total || 0],
          ["Enviados Hoje (UTC)", o.sent_today || 0]
        ].forEach(function (pair) {
          var k = el("div", { className: "tx-kpi" });
          k.appendChild(el("small", null, pair[0]));
          k.appendChild(el("strong", null, pair[1]));
          kpis.appendChild(k);
        });
        prospRoot.appendChild(kpis);

        var wrap = el("div", { className: "tx-table-wrap" });
        var tbl = el("table", { className: "tx-table" });
        var thead = el("thead");
        var hr = el("tr");
        ["UF", "Entidade", "Segmento", "SKU", "Fonte", "Fit", "Contato", "Etapa"].forEach(function (c) {
          hr.appendChild(el("th", null, c));
        });
        thead.appendChild(hr);
        tbl.appendChild(thead);
        var tb = el("tbody");
        (s.recent_leads || []).forEach(function (ld) {
          var tr = el("tr");
          [
            ld.uf,
            ld.entity_name + (ld.city ? " (" + ld.city + ")" : ""),
            ld.segment,
            ld.recommended_sku,
            ld.source_kind || ld.source_channel,
            ld.fit_score,
            ld.contact_email_masked || "-",
            ld.stage
          ].forEach(function (v) { tr.appendChild(el("td", null, v)); });
          tb.appendChild(tr);
        });
        tbl.appendChild(tb);
        wrap.appendChild(tbl);
        prospRoot.appendChild(wrap);
      } catch (err) {
        clearEl(prospRoot);
        prospRoot.appendChild(el("p", { className: "tx-muted" }, "Não foi possível carregar o resumo de prospecção: " + err.message));
      }
    }
  }

  // --- WORKSPACE /tax/app ---
  var state = { orgs: [], orgId: "", plans: [], companies: [], runs: [] };

  function bindTabs() {
    document.querySelectorAll(".tx-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-tab");
        document.querySelectorAll(".tx-tab").forEach(function (b) { b.classList.remove("active"); });
        document.querySelectorAll(".tx-panel").forEach(function (p) { p.classList.remove("active"); });
        btn.classList.add("active");
        var panel = document.getElementById("panel-" + name);
        if (panel) panel.classList.add("active");
      });
    });
  }

  function currentOrgId() {
    var sel = document.getElementById("tx-org-select");
    return sel ? sel.value : state.orgId;
  }

  function renderCompanies() {
    var list = document.getElementById("tx-companies-list");
    var simSel = document.getElementById("tx-sim-company");
    var xmlSel = document.getElementById("tx-xml-company");
    clearEl(list);
    clearEl(simSel);
    clearEl(xmlSel);
    if (!state.companies.length) {
      list.appendChild(el("p", { className: "tx-muted" }, "Nenhuma empresa cadastrada nesta organização (requer plano ativo)."));
      return;
    }
    var wrap = el("div", { className: "tx-table-wrap" });
    var tbl = el("table", { className: "tx-table" });
    var tb = el("tbody");
    state.companies.forEach(function (c) {
      var tr = el("tr");
      tr.appendChild(el("td", null, c.cnpj_masked));
      tr.appendChild(el("td", null, c.legal_name));
      tr.appendChild(el("td", null, c.uf + " / " + c.municipio_ibge));
      tr.appendChild(el("td", null, c.default_regime));
      tb.appendChild(tr);

      [simSel, xmlSel].forEach(function (sel) {
        if (sel) sel.appendChild(el("option", { value: c.id }, c.legal_name + " (" + c.cnpj_masked + ")"));
      });
    });
    tbl.appendChild(tb);
    wrap.appendChild(tbl);
    list.appendChild(wrap);
  }

  function showCheckoutFeedback(msg, isError, linkUrl) {
    var box = document.getElementById("tx-checkout-feedback");
    setStatus(msg, isError);
    if (!box) return;
    if (!msg && !linkUrl) {
      box.classList.add("hidden");
      clearEl(box);
      return;
    }
    box.className = "tx-banner " + (isError ? "tx-banner-warn" : "");
    box.style.borderColor = isError ? "#f59e0b" : "#10b981";
    box.style.background = isError ? "#3b2606" : "#092c25";
    box.style.color = isError ? "#fde68a" : "#6ee7b7";
    clearEl(box);
    box.appendChild(el("p", { style: "margin:0;font-weight:600;" }, msg));
    if (linkUrl && linkUrl.indexOf("https://") === 0) {
      var act = el("div", { className: "tx-actions", style: "justify-content:flex-start;margin-top:10px;" });
      act.appendChild(el("a", { href: linkUrl, className: "tx-btn" }, "Abrir Checkout Oficial no Mercado Pago"));
      box.appendChild(act);
    }
  }

  async function ensureOrgExists() {
    var oid = currentOrgId();
    if (oid) return oid;
    var nmEl = document.getElementById("tx-new-org-name");
    var kdEl = document.getElementById("tx-new-org-kind");
    var ufEl = document.getElementById("tx-new-org-uf");
    var nm = (nmEl && nmEl.value.trim()) ? nmEl.value.trim() : "Minha Organização GAIA TAX";
    var kd = (kdEl && kdEl.value) ? kdEl.value : "escritorio_contabil";
    var uf = (ufEl && ufEl.value) ? ufEl.value : "SP";
    var res = await apiFetch("/api/tax/v1/orgs", {
      method: "POST",
      body: JSON.stringify({ name: nm, kind: kd, uf: uf })
    });
    var fresh = await apiFetch("/api/tax/v1/orgs");
    state.orgs = fresh.orgs || [];
    var orgSel = document.getElementById("tx-org-select");
    if (orgSel) {
      clearEl(orgSel);
      state.orgs.forEach(function (o) {
        orgSel.appendChild(el("option", { value: o.org_id }, o.name + " (" + o.role + (o.uf ? " · " + o.uf : "") + ")"));
      });
      orgSel.value = res.org.id;
    }
    return res.org.id;
  }

  async function subscribePlan(sku, btnEl) {
    var emailInput = document.getElementById("tx-payer-email");
    var payerEmail = emailInput ? emailInput.value.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
      showCheckoutFeedback("Informe um e-mail válido no campo acima para emitir sua assinatura no Mercado Pago.", true);
      if (emailInput) { emailInput.focus(); emailInput.scrollIntoView({ behavior: "smooth", block: "center" }); }
      return;
    }
    try { sessionStorage.setItem("gaia_tax_payer_email", payerEmail); } catch (e) {}

    var termsBox = document.getElementById("tx-accept-terms");
    if (!termsBox || !termsBox.checked) {
      showCheckoutFeedback("Marque a caixa de ciência legal acima dos planos antes de prosseguir para o Mercado Pago.", true);
      if (termsBox) { termsBox.focus(); termsBox.scrollIntoView({ behavior: "smooth", block: "center" }); }
      return;
    }

    var origText = btnEl ? btnEl.textContent : "";
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = "Conectando ao Mercado Pago..."; }
    try {
      showCheckoutFeedback("Preparando sua organização, oferta e sessão oficial no Mercado Pago...", false);
      var oid = await ensureOrgExists();
      var termsText = "Termos comerciais GAIA TAX v1.0 — Motor MIT RFB sem homologação oficial, revisão profissional obrigatória.";
      var termsHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(termsText))))
        .map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
      var idemOffer = "ui-off-" + oid.slice(0, 8) + "-" + sku + "-" + Date.now();
      var offRes = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/offers", {
        method: "POST",
        body: JSON.stringify({ sku: sku, terms_hash: termsHash, idem_key: idemOffer })
      });
      var ordRes = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/orders", {
        method: "POST",
        body: JSON.stringify({
          offer_id: offRes.offer.id,
          terms_version: "1.0",
          terms_hash: termsHash,
          terms_accepted: true,
          payer_email: payerEmail,
          idem_key: "ui-ord-" + oid.slice(0, 8) + "-" + Date.now()
        })
      });
      var url = ordRes.order && ordRes.order.checkout_url;
      if (url && url.indexOf("https://") === 0) {
        showCheckoutFeedback("Checkout oficial gerado! Redirecionando ao Mercado Pago...", false, url);
        location.assign(url);
      } else {
        var provErr = (ordRes.order && ordRes.order.provider_error) ? (" — Detalhe: " + ordRes.order.provider_error) : "";
        showCheckoutFeedback("Pedido registrado (" + (ordRes.order ? ordRes.order.status : "criado") + "), mas o link de checkout não foi retornado" + provErr, true);
        await loadOrgDetails();
      }
    } catch (err) {
      showCheckoutFeedback("Erro ao iniciar assinatura: " + err.message, true);
    } finally {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = origText; }
    }
  }

  function renderPlansInWorkspace() {
    var grid = document.getElementById("tx-plans-grid");
    clearEl(grid);
    var urlParams = new URLSearchParams(location.search);
    var preSku = urlParams.get("sku") || "";
    state.plans.forEach(function (p) {
      var card = el("article", { className: "tx-card" + (p.sku === preSku ? " tx-card-featured" : "") });
      card.appendChild(el("h4", { style: "margin:0" }, p.display_name));
      card.appendChild(el("div", { className: "tx-price" }, fmtBrl(p.cents)));
      card.appendChild(el("p", { className: "tx-muted" }, p.benefit_summary));
      if (p.sale_enabled) {
        var btn = el("button", { type: "button" }, "Assinar " + p.display_name.replace("GAIA TAX ", ""));
        btn.addEventListener("click", function () { subscribePlan(p.sku, btn); });
        card.appendChild(btn);
      } else {
        card.appendChild(el("span", { className: "tx-badge" }, p.availability_label));
      }
      grid.appendChild(card);
    });
  }

  function renderTotalsBox(container, title, totalsMap, highlightSimulated) {
    if (!totalsMap || !Object.keys(totalsMap).length) return;
    var hasAny = Object.keys(totalsMap).some(function (k) { return Number(totalsMap[k] || 0) !== 0; });
    if (!hasAny && highlightSimulated) return;
    container.appendChild(el("h4", { style: "margin:12px 0 6px" }, title));
    var kpis = el("div", { className: "tx-kpi-row" });
    [
      ["Base Cálculo", totalsMap.vBCIBSCBS],
      ["CBS", totalsMap.vCBS],
      ["IBS Total", totalsMap.vIBS],
      ["IBS UF", totalsMap.vIBSUF],
      ["IBS Mun", totalsMap.vIBSMun],
      ["Imposto Seletivo", totalsMap.vIS]
    ].forEach(function (pair) {
      var card = el("div", { className: "tx-kpi" });
      card.appendChild(el("small", null, pair[0]));
      card.appendChild(el("strong", { style: highlightSimulated ? "color:#fde68a" : "" }, fmtBrl(Math.round(Number(pair[1] || 0) * 100))));
      kpis.appendChild(card);
    });
    container.appendChild(kpis);
  }

  function renderRunSummary(container, r, items, findings) {
    var tot = r.totals_json || {};
    if (tot.warning_dados_simulados || r.is_simulated) {
      var w = el("div", { className: "tx-banner tx-banner-warn" }, "SIMULACAO / RESULTADO PARCIAL: contém valores calculados com alíquotas nominais simuladas; exige revisão profissional.");
      container.appendChild(w);
    }
    renderTotalsBox(container, "Totais Efetivos (CALCULADO)", tot.totals_efetivos, false);
    renderTotalsBox(container, "Totais Simulados (CALCULO_SIMULADO)", tot.totals_simulados, true);

    if (items && items.length) {
      container.appendChild(el("h4", { style: "margin:14px 0 6px" }, "Detalhamento Item a Item & Fundamentação Legal"));
      var iWrap = el("div", { className: "tx-table-wrap" });
      var iTbl = el("table", { className: "tx-table" });
      var iHead = el("thead");
      var ihRow = el("tr");
      ["Item", "Estado", "Base (R$)", "CBS", "IBS", "IS", "Fundamentação Legal"].forEach(function (c) { ihRow.appendChild(el("th", null, c)); });
      iHead.appendChild(ihRow);
      iTbl.appendChild(iHead);
      var iTb = el("tbody");
      items.forEach(function (it) {
        var c = it.calculated || it.calculated_json || {};
        var lbList = it.legal_basis || it.legal_basis_json || [];
        var tr = el("tr");
        [
          it.n_obj,
          it.estado_item,
          c.vBC || "0.00",
          c.vCBS || "0.00",
          c.vIBS || "0.00",
          c.vIS || "0.00",
          Array.isArray(lbList) && lbList.length ? lbList.join(" | ") : "-"
        ].forEach(function (v) { tr.appendChild(el("td", null, v)); });
        iTb.appendChild(tr);
      });
      iTbl.appendChild(iTb);
      iWrap.appendChild(iTbl);
      container.appendChild(iWrap);
    }

    if (findings && findings.length) {
      container.appendChild(el("h4", { style: "margin:14px 0 6px" }, "Diferenças Declarado vs Calculado"));
      var wrap = el("div", { className: "tx-table-wrap" });
      var tbl = el("table", { className: "tx-table" });
      var fHead = el("thead");
      var fhRow = el("tr");
      ["Item", "Tributo", "Declarado", "Calculado", "Delta", "Status"].forEach(function (c) { fhRow.appendChild(el("th", null, c)); });
      fHead.appendChild(fhRow);
      tbl.appendChild(fHead);
      var tb = el("tbody");
      findings.forEach(function (f) {
        var tr = el("tr");
        [f.n_obj, f.tax_field, f.declared_val || "-", f.calculated_val || "-", f.delta_val || "-", f.status]
          .forEach(function (v) { tr.appendChild(el("td", null, v)); });
        tb.appendChild(tr);
      });
      tbl.appendChild(tb);
      wrap.appendChild(tbl);
      container.appendChild(wrap);
    }

    var det = el("details", { style: "margin-top:12px;" });
    det.appendChild(el("summary", { className: "tx-muted", style: "cursor:pointer;" }, "Ver JSON técnico completo"));
    det.appendChild(el("pre", { className: "tx-pre" }, JSON.stringify({ totals: tot, items: items || [] }, null, 2)));
    container.appendChild(det);
  }

  function exportRunCsv(runObj, items, findings) {
    var rows = [["tipo", "n_obj", "estado_ou_campo", "base_ou_declarado", "cbs_ou_calculado", "ibs_ou_delta", "is", "fundamentacao_ou_status"]];
    (items || []).forEach(function (it) {
      var c = it.calculated || it.calculated_json || {};
      var lb = it.legal_basis || it.legal_basis_json || [];
      rows.push(["ITEM", it.n_obj, it.estado_item, c.vBC || "", c.vCBS || "", c.vIBS || "", c.vIS || "", Array.isArray(lb) ? lb.join(" | ") : ""]);
    });
    (findings || []).forEach(function (f) {
      rows.push(["DIVERGENCIA", f.n_obj, f.tax_field, f.declared_val || "", f.calculated_val || "", f.delta_val || "", "", f.status]);
    });
    var csv = "\uFEFF" + rows.map(function (r) {
      return r.map(function (v) { return '"' + String(v === null || v === undefined ? "" : v).replace(/"/g, '""') + '"'; }).join(";");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gaia-tax-run-" + String(runObj.id || "auditoria").slice(0, 8) + ".csv";
    a.click();
  }

  async function showRunDetail(runId) {
    var oid = currentOrgId();
    var box = document.getElementById("tx-run-detail");
    box.classList.remove("hidden");
    clearEl(box);
    box.appendChild(el("p", { className: "tx-muted" }, "Carregando auditoria completa..."));
    try {
      var d = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/runs/" + encodeURIComponent(runId));
      clearEl(box);
      var r = d.run;
      box.appendChild(el("h3", null, "Auditoria Run " + r.id.slice(0, 8) + " (Rev. " + r.revision_no + " · " + r.state + ")"));
      renderRunSummary(box, r, d.items || [], d.findings || []);

      var acts = el("div", { className: "tx-actions", style: "justify-content:flex-start;margin-top:14px;" });
      var revBtn = el("button", { type: "button" }, "Registrar Revisão Humana");
      revBtn.addEventListener("click", async function () {
        var just = prompt("Justificativa da revisão técnica (mín. 5 caracteres):", "Conferência validada pela equipe fiscal.");
        if (!just) return;
        try {
          await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/runs/" + encodeURIComponent(runId) + "/reviews", {
            method: "POST",
            body: JSON.stringify({ decision: "conferido", justification: just })
          });
          setStatus("Revisão registrada.", false);
          await showRunDetail(runId);
        } catch (err) {
          setStatus("Erro ao revisar: " + err.message, true);
        }
      });
      var recBtn = el("button", { type: "button", className: "secondary" }, "Recalcular Execução");
      recBtn.addEventListener("click", async function () {
        recBtn.disabled = true;
        try {
          var rres = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/runs/" + encodeURIComponent(runId) + "/recalculate", {
            method: "POST",
            body: JSON.stringify({})
          });
          setStatus("Nova revisão recalculada com sucesso.", false);
          await loadOrgDetails();
          if (rres.run && rres.run.id) await showRunDetail(rres.run.id);
        } catch (err) {
          setStatus("Erro ao recalcular: " + err.message, true);
        } finally {
          recBtn.disabled = false;
        }
      });
      var pdfBtn = el("button", { type: "button", className: "secondary" }, "Gerar e Baixar PDF");
      pdfBtn.addEventListener("click", async function () {
        try {
          var rep = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/runs/" + encodeURIComponent(runId) + "/reports", {
            method: "POST",
            body: JSON.stringify({ scope: "conferencia_completa" })
          });
          var blob = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/reports/" + encodeURIComponent(rep.report.id) + "/download");
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "gaia-tax-" + rep.report.id + ".pdf";
          a.click();
          setStatus("Relatório PDF gerado e baixado (SHA-256 registrado).", false);
        } catch (err) {
          setStatus("Erro ao gerar PDF: " + err.message, true);
        }
      });
      var csvBtn = el("button", { type: "button", className: "secondary" }, "Exportar CSV (Excel)");
      csvBtn.addEventListener("click", function () {
        exportRunCsv(r, d.items || [], d.findings || []);
        setStatus("Planilha CSV (Excel) exportada.", false);
      });
      acts.appendChild(revBtn);
      acts.appendChild(recBtn);
      acts.appendChild(pdfBtn);
      acts.appendChild(csvBtn);
      box.appendChild(acts);
    } catch (err) {
      clearEl(box);
      box.appendChild(el("p", { className: "tx-muted" }, "Erro ao carregar run: " + err.message));
    }
  }

  function renderMembers(members) {
    var mWrap = document.getElementById("tx-members-list");
    if (!mWrap) return;
    clearEl(mWrap);
    if (!members || !members.length) {
      mWrap.appendChild(el("p", { className: "tx-muted", style: "padding:12px" }, "Nenhum membro listado."));
      return;
    }
    var tbl = el("table", { className: "tx-table" });
    var th = el("thead");
    var hr = el("tr");
    ["UUID Conta", "Papel RBAC", "Status", "Versão"].forEach(function (c) { hr.appendChild(el("th", null, c)); });
    th.appendChild(hr);
    tbl.appendChild(th);
    var tb = el("tbody");
    members.forEach(function (m) {
      var tr = el("tr");
      [m.subject_ref, m.role, m.status, "v" + (m.version || 1)].forEach(function (v) { tr.appendChild(el("td", null, v)); });
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    mWrap.appendChild(tbl);
  }

  async function loadOrgDetails() {
    var oid = currentOrgId();
    if (!oid) return;
    try {
      var results = await Promise.all([
        apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/usage"),
        apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/companies"),
        apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/orders"),
        apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/runs"),
        apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/memberships").catch(function () { return { memberships: [] }; })
      ]);
      var usg = results[0], comps = results[1], ords = results[2], runs = results[3], mems = results[4];
      state.companies = comps.companies || [];
      state.runs = runs.runs || [];

      var kpiBox = document.getElementById("tx-quota-kpis");
      clearEl(kpiBox);
      var lim = usg.limits || {};
      var used = usg.used || {};
      [
        ["Plano Ativo", usg.has_active_plan ? usg.sku : "Nenhum"],
        ["CNPJs", (used.cnpjs || 0) + " / " + (lim.cnpjs || 0)],
        ["XMLs no Ciclo", (used.xml || 0) + " / " + (lim.xml_ciclo || 0)],
        ["Simulações Manuais", (used.manual || 0) + " / " + (lim.manuais_ciclo || 0)],
        ["Usuários RBAC", (mems.memberships || []).filter(function (x) { return x.status === "active"; }).length + " / " + (lim.usuarios || 1)]
      ].forEach(function (pair) {
        var card = el("div", { className: "tx-kpi" });
        card.appendChild(el("small", null, pair[0]));
        card.appendChild(el("strong", null, pair[1]));
        kpiBox.appendChild(card);
      });

      renderCompanies();
      renderMembers(mems.memberships || []);

      var ordWrap = document.getElementById("tx-orders-wrap");
      clearEl(ordWrap);
      var ordList = ords.orders || [];
      if (!ordList.length) {
        ordWrap.appendChild(el("p", { className: "tx-muted", style: "padding:12px" }, "Nenhum pedido iniciado ainda."));
      } else {
        var otbl = el("table", { className: "tx-table" });
        var oh = el("thead");
        var ohr = el("tr");
        ["SKU", "Valor", "Status", "Referência", "Ações"].forEach(function (c) { ohr.appendChild(el("th", null, c)); });
        oh.appendChild(ohr);
        otbl.appendChild(oh);
        var otb = el("tbody");
        ordList.forEach(function (o) {
          var tr = el("tr");
          tr.appendChild(el("td", null, o.sku));
          tr.appendChild(el("td", null, fmtBrl(o.amount_cents)));
          tr.appendChild(el("td", null, o.status));
          tr.appendChild(el("td", null, o.external_reference));
          var tdLink = el("td");
          if (o.status === "active") {
            var cBtn = el("button", { type: "button", className: "secondary" }, "Cancelar Assinatura");
            cBtn.addEventListener("click", async function () {
              if (!confirm("Confirma cancelar a assinatura " + o.external_reference + "? O acesso pago segue ativo até o fim do ciclo.")) return;
              cBtn.disabled = true;
              try {
                var cr = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/orders/" + encodeURIComponent(o.id) + "/cancel", {
                  method: "POST",
                  body: JSON.stringify({})
                });
                showCheckoutFeedback("Assinatura cancelada. Protocolo: " + ((cr.order && cr.order.cancel_protocol) || "-"), false);
                await loadOrgDetails();
              } catch (err) {
                showCheckoutFeedback("Erro ao cancelar: " + err.message, true);
                cBtn.disabled = false;
              }
            });
            tdLink.appendChild(cBtn);
          } else {
            if (o.checkout_url && o.status !== "cancelled") {
              tdLink.appendChild(el("a", { href: o.checkout_url, style: "margin-right:8px;" }, "Abrir Checkout MP"));
            }
            if (o.status === "pending_payment" || o.status === "unknown" || o.status === "creating") {
              var sBtn = el("button", { type: "button", className: "secondary" }, "Verificar Pagamento");
              sBtn.addEventListener("click", async function () {
                sBtn.disabled = true;
                try {
                  var sr = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/orders/" + encodeURIComponent(o.id) + "/sync", {
                    method: "POST",
                    body: JSON.stringify({})
                  });
                  if (sr.synced) {
                    showCheckoutFeedback("Assinatura ativada e cotas liberadas (" + ((sr.order && sr.order.sku) || o.sku) + ")!", false);
                    await loadOrgDetails();
                  } else {
                    showCheckoutFeedback(sr.message || "Pagamento ainda pendente no Mercado Pago.", true);
                    sBtn.disabled = false;
                  }
                } catch (err) {
                  showCheckoutFeedback("Erro ao sincronizar pagamento: " + err.message, true);
                  sBtn.disabled = false;
                }
              });
              tdLink.appendChild(sBtn);
            } else if (!o.checkout_url) {
              tdLink.textContent = o.cancel_protocol || o.subscription_status || "-";
            }
          }
          tr.appendChild(tdLink);
          otb.appendChild(tr);
        });
        otbl.appendChild(otb);
        ordWrap.appendChild(otbl);

        if (new URLSearchParams(location.search).get("reconcile") === "1" && !state._autoReconciled) {
          state._autoReconciled = true;
          var pendingOrd = ordList.filter(function (x) { return x.status === "pending_payment" || x.status === "unknown"; })[0];
          if (pendingOrd) {
            apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/orders/" + encodeURIComponent(pendingOrd.id) + "/sync", {
              method: "POST",
              body: JSON.stringify({})
            }).then(function (sr) {
              if (sr && sr.synced) {
                showCheckoutFeedback("Assinatura confirmada e ativada automaticamente no Workspace!", false);
                loadOrgDetails();
              } else if (sr && sr.message) {
                showCheckoutFeedback(sr.message, false);
              }
            }).catch(function () {});
          }
        }
      }

      var rWrap = document.getElementById("tx-runs-wrap");
      clearEl(rWrap);
      if (!state.runs.length) {
        rWrap.appendChild(el("p", { className: "tx-muted", style: "padding:12px" }, "Nenhuma execução/auditoria registrada."));
      } else {
        var rtbl = el("table", { className: "tx-table" });
        var rtb = el("tbody");
        state.runs.forEach(function (r) {
          var tr = el("tr");
          tr.appendChild(el("td", null, r.id.slice(0, 8) + " (v" + r.revision_no + ")"));
          tr.appendChild(el("td", null, r.mode));
          tr.appendChild(el("td", null, r.state));
          tr.appendChild(el("td", null, (r.coverage_ok || 0) + "/" + (r.coverage_total || 0)));
          var actTd = el("td");
          var b = el("button", { type: "button", className: "secondary" }, "Inspecionar");
          b.addEventListener("click", function () { showRunDetail(r.id); });
          actTd.appendChild(b);
          tr.appendChild(actTd);
          rtb.appendChild(tr);
        });
        rtbl.appendChild(rtb);
        rWrap.appendChild(rtbl);
      }
    } catch (err) {
      setStatus("Erro ao carregar dados da organização: " + err.message, true);
    }
  }

  function bindInlineLogin() {
    var form = document.getElementById("tx-inline-login-form");
    if (!form || form.dataset.txBound === "1") return;
    form.dataset.txBound = "1";
    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var btn = document.getElementById("tx-login-btn");
      var st = document.getElementById("tx-login-status");
      var emailEl = document.getElementById("tx-login-email");
      var passEl = document.getElementById("tx-login-pass");
      var email = emailEl ? emailEl.value.trim().toLowerCase() : "";
      var senha = passEl ? passEl.value : "";
      if (btn) btn.disabled = true;
      if (st) { st.textContent = "Autenticando sua conta GAIA..."; st.style.color = "#a6b7d0"; }
      try {
        var r = await fetch("/auth/login", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ email: email, senha: senha })
        });
        var d = await r.json().catch(function () { return {}; });
        var tok = d && (d.token || (d.data && d.data.token) || d.accessToken || (d.data && d.data.accessToken));
        if (!r.ok || !tok) {
          if (st) { st.textContent = (d && d.message) || "Não foi possível entrar. Verifique e-mail e senha (12+ caracteres)."; st.style.color = "#fda4af"; }
          return;
        }
        try {
          sessionStorage.setItem("gaia_session_token", tok);
          sessionStorage.setItem("gaia_tax_payer_email", email);
        } catch (e) {}
        if (passEl) passEl.value = "";
        if (st) st.textContent = "";
        await initWorkspace();
      } catch (err) {
        if (st) { st.textContent = "Erro de conexão ao autenticar."; st.style.color = "#fda4af"; }
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  async function initWorkspace() {
    var gate = document.getElementById("tx-auth-gate");
    var shell = document.getElementById("tx-app-shell");
    var userLine = document.getElementById("tx-user-line");
    if (!shell) return;
    bindTabs();
    bindInlineLogin();

    try {
      var plansData = await apiFetch("/api/tax/v1/plans");
      state.plans = plansData.plans || [];
    } catch (e) {}

    var preSku = new URLSearchParams(location.search).get("sku") || "";
    var prePlan = state.plans.filter(function (p) { return p.sku === preSku; })[0];
    var banner = document.getElementById("tx-selected-plan-banner");
    if (banner && prePlan) {
      banner.textContent = "Plano selecionado: " + prePlan.display_name + " (" + fmtBrl(prePlan.cents) + "/mês)";
      banner.classList.remove("hidden");
    }

    try {
      var orgData = await apiFetch("/api/tax/v1/orgs");
      gate.classList.add("hidden");
      shell.classList.remove("hidden");
      state.orgs = orgData.orgs || [];
      userLine.textContent = "Sessão autenticada ativa · " + state.orgs.length + " organização(ões) vinculada(s).";
    } catch (err) {
      userLine.textContent = "Entre com sua conta GAIA para concluir a assinatura e abrir o Workspace.";
      gate.classList.remove("hidden");
      shell.classList.add("hidden");
      return;
    }

    var payerEl = document.getElementById("tx-payer-email");
    if (payerEl && !payerEl.value) {
      try {
        var savedMail = sessionStorage.getItem("gaia_tax_payer_email");
        if (savedMail) payerEl.value = savedMail;
      } catch (e) {}
    }

    if (prePlan) {
      showCheckoutFeedback("Plano pré-selecionado: " + prePlan.display_name + " (" + fmtBrl(prePlan.cents) + "/mês). Preencha o e-mail do pagador, marque a ciência legal e clique em Assinar.", false);
    }

    var orgSel = document.getElementById("tx-org-select");
    function refillOrgSelect() {
      clearEl(orgSel);
      state.orgs.forEach(function (o) {
        orgSel.appendChild(el("option", { value: o.org_id }, o.name + " (" + o.role + (o.uf ? " · " + o.uf : "") + ")"));
      });
    }
    refillOrgSelect();
    renderPlansInWorkspace();
    if (state.orgs.length) await loadOrgDetails();

    if (shell.dataset.txBound !== "1") {
      shell.dataset.txBound = "1";
      orgSel.addEventListener("change", loadOrgDetails);
      document.getElementById("tx-refresh-btn").addEventListener("click", loadOrgDetails);

      document.getElementById("tx-create-org-btn").addEventListener("click", async function () {
      var nm = document.getElementById("tx-new-org-name").value.trim();
      if (nm.length < 2) { setStatus("Informe o nome da organização.", true); return; }
      try {
        var res = await apiFetch("/api/tax/v1/orgs", {
          method: "POST",
          body: JSON.stringify({
            name: nm,
            kind: document.getElementById("tx-new-org-kind").value,
            uf: document.getElementById("tx-new-org-uf").value
          })
        });
        var fresh = await apiFetch("/api/tax/v1/orgs");
        state.orgs = fresh.orgs || [];
        refillOrgSelect();
        orgSel.value = res.org.id;
        setStatus("Organização criada com sucesso.", false);
        await loadOrgDetails();
      } catch (err) {
        setStatus("Erro ao criar organização: " + err.message, true);
      }
    });

    document.getElementById("tx-company-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var oid = currentOrgId();
      if (!oid) return;
      try {
        await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/companies", {
          method: "POST",
          body: JSON.stringify({
            cnpj: document.getElementById("tx-comp-cnpj").value.trim(),
            legal_name: document.getElementById("tx-comp-name").value.trim(),
            uf: document.getElementById("tx-comp-uf").value.trim().toUpperCase(),
            municipio_ibge: document.getElementById("tx-comp-mun").value.trim()
          })
        });
        setStatus("CNPJ adicionado com sucesso.", false);
        await loadOrgDetails();
      } catch (err) {
        setStatus("Erro ao cadastrar CNPJ: " + err.message, true);
      }
    });

    document.getElementById("tx-sim-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var oid = currentOrgId();
      var compId = document.getElementById("tx-sim-company").value;
      if (!oid || !compId) { setStatus("Cadastre/selecione uma empresa primeiro.", true); return; }
      var dh = document.getElementById("tx-sim-date").value.trim();
      var yr = parseInt(dh.slice(0, 4), 10) || 2026;
      var itemObj = {
        numero: 1,
        ncm: document.getElementById("tx-sim-ncm").value.trim(),
        cst: document.getElementById("tx-sim-cst").value.trim(),
        cClassTrib: document.getElementById("tx-sim-cclass").value.trim(),
        baseCalculo: parseFloat(document.getElementById("tx-sim-bc").value),
        quantidade: parseFloat(document.getElementById("tx-sim-qty").value),
        unidade: "UN"
      };
      if (yr >= 2027) {
        itemObj.aliquotasNominais = {
          cbs: parseFloat(document.getElementById("tx-sim-rate-cbs").value || "0.9"),
          ibsEstadual: parseFloat(document.getElementById("tx-sim-rate-ibs-uf").value || "0.1"),
          ibsMunicipal: parseFloat(document.getElementById("tx-sim-rate-ibs-mun").value || "0.0")
        };
      }
      try {
        setStatus("Calculando no motor RTC Regime Regular...", false);
        var res = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/simulate", {
          method: "POST",
          body: JSON.stringify({
            company_id: compId,
            mode: document.getElementById("tx-sim-mode").value,
            operation: {
              id: "ui-" + Date.now(),
              versao: "1.0.0",
              dhFatoGerador: dh,
              uf: document.getElementById("tx-sim-uf").value.trim().toUpperCase(),
              municipio: parseInt(document.getElementById("tx-sim-mun").value.trim(), 10),
              itens: [itemObj]
            }
          })
        });
        var box = document.getElementById("tx-sim-result");
        box.classList.remove("hidden");
        clearEl(box);
        box.appendChild(el("h3", null, "Resultado RTC (" + res.run.state + ")"));
        renderRunSummary(box, res.run, res.run.items || [], []);
        setStatus("Simulação concluída com sucesso.", false);
        await loadOrgDetails();
      } catch (err) {
        setStatus("Erro na simulação: " + err.message, true);
      }
    });

    var memForm = document.getElementById("tx-member-form");
    if (memForm) {
      memForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var oid = currentOrgId();
        if (!oid) return;
        try {
          await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/memberships", {
            method: "POST",
            body: JSON.stringify({
              subject_ref: document.getElementById("tx-mem-subject").value.trim(),
              role: document.getElementById("tx-mem-role").value,
              status: document.getElementById("tx-mem-status").value
            })
          });
          setStatus("Membro atualizado com sucesso.", false);
          await loadOrgDetails();
        } catch (err) {
          setStatus("Erro ao salvar membro: " + err.message, true);
        }
      });
    }

    function showCatalogOut(title, payload) {
      var box = document.getElementById("tx-cat-result");
      if (!box) return;
      box.classList.remove("hidden");
      clearEl(box);
      box.appendChild(el("h3", null, title));
      box.appendChild(el("pre", { className: "tx-pre" }, JSON.stringify(payload, null, 2)));
    }

    var ncmBtn = document.getElementById("tx-cat-ncm-btn");
    if (ncmBtn) {
      ncmBtn.addEventListener("click", async function () {
        var oid = currentOrgId();
        if (!oid) return;
        try {
          var dt = encodeURIComponent(document.getElementById("tx-cat-date").value.trim() || "2026-10-20");
          var ncm = encodeURIComponent(document.getElementById("tx-cat-ncm").value.trim());
          var d = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/catalog/ncm?ncm=" + ncm + "&date=" + dt);
          showCatalogOut("Consulta NCM " + d.ncm, d);
        } catch (err) {
          setStatus("Erro ao consultar NCM: " + err.message, true);
        }
      });
    }

    var clsBtn = document.getElementById("tx-cat-class-btn");
    if (clsBtn) {
      clsBtn.addEventListener("click", async function () {
        var oid = currentOrgId();
        if (!oid) return;
        try {
          var dt = encodeURIComponent(document.getElementById("tx-cat-date").value.trim() || "2026-10-20");
          var q = encodeURIComponent(document.getElementById("tx-cat-q").value.trim());
          var d = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/catalog/classifications?date=" + dt + "&q=" + q);
          showCatalogOut("Classificações cClassTrib CBS/IBS (" + d.count + ")", d);
        } catch (err) {
          setStatus("Erro ao listar cClassTrib: " + err.message, true);
        }
      });
    }

    var legBtn = document.getElementById("tx-cat-legal-btn");
    if (legBtn) {
      legBtn.addEventListener("click", async function () {
        var oid = currentOrgId();
        if (!oid) return;
        try {
          var dt = encodeURIComponent(document.getElementById("tx-cat-date").value.trim() || "2026-10-20");
          var q = encodeURIComponent(document.getElementById("tx-cat-q").value.trim());
          var d = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/catalog/legal-basis?date=" + dt + "&q=" + q);
          showCatalogOut("Fundamentações Legais RFB (" + d.count + ")", d);
        } catch (err) {
          setStatus("Erro ao buscar fundamentações: " + err.message, true);
        }
      });
    }

    document.getElementById("tx-xml-upload-btn").addEventListener("click", async function () {
      var oid = currentOrgId();
      var compId = document.getElementById("tx-xml-company").value;
      var inp = document.getElementById("tx-xml-files");
      if (!oid || !compId || !inp || !inp.files.length) {
        setStatus("Selecione a empresa e ao menos um XML NF-e 55.", true);
        return;
      }
      if (inp.files.length > 25) { setStatus("Máximo de 25 arquivos por lote.", true); return; }
      try {
        setStatus("Validando e enviando XMLs...", false);
        var filesPayload = [];
        for (var i = 0; i < inp.files.length; i++) {
          var f = inp.files[i];
          var buf = new Uint8Array(await f.arrayBuffer());
          var bin = "";
          for (var j = 0; j < buf.length; j += 8192) {
            bin += String.fromCharCode.apply(null, buf.subarray(j, j + 8192));
          }
          filesPayload.push({ filename: f.name, content_b64: btoa(bin) });
        }
        var upRes = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/xml-batches", {
          method: "POST",
          body: JSON.stringify({
            company_id: compId,
            mode: document.getElementById("tx-xml-mode").value,
            process_sync: true,
            files: filesPayload
          })
        });
        setStatus("Lote processado: " + (upRes.accepted_count || 0) + " aceito(s), " + ((upRes.rejected || []).length) + " rejeitado(s).", false);
        await loadOrgDetails();
      } catch (err) {
        setStatus("Erro no envio do lote XML: " + err.message, true);
      }
    });

    // Tab 6: Chat IA em Tempo Real (liberado apos cadastro; entrega/auditoria apos pagamento)
    var txChatForm = document.getElementById("tx-chat-form");
    var txChatThread = document.getElementById("tx-chat-thread");
    var txChatPrompt = document.getElementById("tx-chat-prompt");
    var txChatAgent = document.getElementById("tx-chat-agent");
    var txChatSend = document.getElementById("tx-chat-send");
    var txChatClear = document.getElementById("tx-chat-clear");
    var txChatHistory = [];

    function appendTxChatMsg(kind, meta, text) {
      if (!txChatThread) return null;
      var box = el("div", { className: "tx-chat-msg " + (kind === "user" ? "tx-chat-msg-user" : "tx-chat-msg-bot") });
      var metaEl = el("div", { className: "tx-chat-meta" }, meta);
      var bodyEl = el("div", null, text);
      box.appendChild(metaEl);
      box.appendChild(bodyEl);
      txChatThread.appendChild(box);
      txChatThread.scrollTop = txChatThread.scrollHeight;
      return { box: box, metaEl: metaEl, bodyEl: bodyEl };
    }

    if (txChatClear && txChatThread) {
      txChatClear.addEventListener("click", function () {
        txChatHistory = [];
        clearEl(txChatThread);
        appendTxChatMsg("bot", "GUARDIAN · Chat consultivo ativo", "Conversa reiniciada. Pergunte sobre planos GAIA TAX, Reforma Tributária (CBS/IBS/IS) ou escopo de projetos.");
      });
    }
    if (txChatPrompt && txChatForm) {
      txChatPrompt.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          txChatForm.requestSubmit();
        }
      });
    }
    var txActiveJobId = null;
    var txCancelReq = false;
    if (txChatForm) {
      txChatForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        if (txActiveJobId) {
          txCancelReq = true;
          var cId = txActiveJobId;
          apiFetch("/api/tax/v1/client/ai-chat/status", {
            method: "POST",
            body: JSON.stringify({ job_id: cId, action: "cancel" })
          }).catch(function () {});
          setStatus("Interrompendo geração...", false);
          return;
        }
        var msg = txChatPrompt ? txChatPrompt.value.trim() : "";
        var ag = txChatAgent ? txChatAgent.value : "TAX";
        if (msg.length < 3) {
          setStatus("Digite pelo menos 3 caracteres para conversar com a IA.", true);
          return;
        }
        if (txChatPrompt) txChatPrompt.value = "";
        appendTxChatMsg("user", "Você · " + ag, msg);
        var origBtn = txChatSend ? txChatSend.textContent : "Enviar";
        if (txChatSend) txChatSend.textContent = "■ Parar";
        txCancelReq = false;
        var botBox = appendTxChatMsg("bot", ag + " · conectando...", "Digitando...");
        setStatus("Conectando ao agente " + ag + "...", false);
        try {
          var res;
          try {
            res = await apiFetch("/api/tax/v1/client/ai-chat/start", {
              method: "POST",
              body: JSON.stringify({ agent: ag, message: msg, history: txChatHistory.slice(-6) })
            });
          } catch (startErr) {
            if (startErr && startErr.status === 404) {
              res = await apiFetch("/api/tax/v1/client/ai-chat", {
                method: "POST",
                body: JSON.stringify({ agent: ag, message: msg, history: txChatHistory.slice(-6) })
              });
            } else {
              throw startErr;
            }
          }
          var fullRep = "";
          if (res && res.job_id && res.status !== "completed") {
            txActiveJobId = res.job_id;
            var cur = 0;
            var t0 = Date.now();
            var completed = false;
            while (Date.now() - t0 < 120000) {
              if (txCancelReq) throw new Error("Geração interrompida.");
              var st = await apiFetch("/api/tax/v1/client/ai-chat/status", {
                method: "POST",
                body: JSON.stringify({ job_id: res.job_id, cursor: cur, wait_ms: 450 })
              });
              if (!st || typeof st !== "object" || !["queued", "running", "completed", "failed", "cancelled"].includes(st.status)) {
                throw new Error("CHAT_STATUS_INVALID");
              }
              if (txCancelReq || st.status === "cancelled") throw new Error("Geração interrompida.");
              var nxt = typeof st.reply === "string" && st.reply.length >= fullRep.length ? st.reply : (fullRep + String(st.delta || ""));
              if (nxt.length > fullRep.length && botBox) {
                fullRep = nxt;
                cur = typeof st.cursor === "number" ? st.cursor : fullRep.length;
                botBox.metaEl.textContent = (st.agent_label || ag) + " · streaming";
                botBox.bodyEl.textContent = fullRep;
                if (txChatThread) txChatThread.scrollTop = txChatThread.scrollHeight;
              } else if (!fullRep && Date.now() - t0 > 4000) {
                setStatus("Processando resposta na Pandora 3...", false);
              }
              if (st.status === "failed") throw new Error(st.error || "CHAT_UNAVAILABLE");
              if (st.status === "completed") { res = st; completed = true; break; }
            }
            if (!completed) {
              apiFetch("/api/tax/v1/client/ai-chat/status", {
                method: "POST",
                body: JSON.stringify({ job_id: res.job_id, action: "cancel" })
              }).catch(function () {});
              throw new Error("CHAT_TIMEOUT");
            }
          }
          var rep = res && typeof res.reply === "string" && res.reply.trim() ? String(res.reply) : fullRep;
          if (!rep.trim()) throw new Error("CHAT_EMPTY_REPLY");
          txChatHistory.push({ role: "user", content: msg.slice(0, 800) });
          txChatHistory.push({ role: "assistant", content: rep.slice(0, 800) });
          if (botBox) {
            botBox.metaEl.textContent = (res.agent_label || ag) + " · " + (res.elapsed_ms || 0) + "ms · Chat liberado";
            botBox.bodyEl.textContent = rep;
            if (txChatThread) txChatThread.scrollTop = txChatThread.scrollHeight;
          }
          setStatus("Resposta recebida em tempo real (" + (res.elapsed_ms || 0) + "ms).", false);
        } catch (err) {
          if (botBox) {
            botBox.metaEl.textContent = "GUARDIAN · Aviso";
            botBox.bodyEl.textContent = "Não foi possível responder agora (" + (err.message || "erro") + "). Tente novamente em instantes.";
          }
          setStatus("Erro no chat IA: " + (err.message || "erro"), true);
        } finally {
          txActiveJobId = null;
          txCancelReq = false;
          if (txChatSend) {
            txChatSend.disabled = false;
            txChatSend.textContent = origBtn;
          }
        }
      });
    }

    // Tab 7: Simples Nacional (RTC 1.0.2)
    var snRunBtn = document.getElementById("tx-sn-run-btn");
    var snAtivBtn = document.getElementById("tx-sn-ativ-btn");
    var snResBox = document.getElementById("tx-sn-result");

    if (snAtivBtn) {
      snAtivBtn.addEventListener("click", async function () {
        var oid = currentOrgId();
        if (!oid) { setStatus("Crie ou selecione uma organização primeiro.", true); return; }
        var dt = (document.getElementById("tx-sn-data") && document.getElementById("tx-sn-data").value.trim()) || "2027-03-15";
        snAtivBtn.disabled = true;
        setStatus("Consultando catálogo de atividades Simples Nacional RFB...", false);
        try {
          var res = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/simples/atividades?data=" + encodeURIComponent(dt));
          var items = Array.isArray(res) ? res : (res.atividades || res.items || []);
          var dl = document.getElementById("tx-sn-ativ-list");
          if (dl) {
            clearEl(dl);
            items.forEach(function (it) {
              dl.appendChild(el("option", { value: String(it.codigo || "") }, String(it.codigo || "") + " — " + String(it.descricao || "")));
            });
          }
          if (snResBox) {
            clearEl(snResBox);
            snResBox.classList.remove("hidden");
            snResBox.appendChild(el("h3", null, "Catálogo Oficial de Atividades Simples Nacional (" + items.length + ")"));
            var tw = el("div", { className: "tx-table-wrap" });
            var tbl = el("table", { className: "tx-table" });
            var th = el("thead");
            var hr = el("tr");
            ["Código", "Anexo", "Fator R", "Docs Permitidos", "Descrição"].forEach(function (c) { hr.appendChild(el("th", null, c)); });
            th.appendChild(hr);
            tbl.appendChild(th);
            var tb = el("tbody");
            items.forEach(function (it) {
              var tr = el("tr");
              [
                it.codigo || "-",
                it.rotuloAnexo || it.anexoSemFatorR || "-",
                it.sujeitaFatorR ? "Sim" : "Não",
                Array.isArray(it.tpDocsAdmissiveis) ? it.tpDocsAdmissiveis.join(", ") : "-",
                it.descricao || "-"
              ].forEach(function (v) { tr.appendChild(el("td", null, v)); });
              tb.appendChild(tr);
            });
            tbl.appendChild(tb);
            tw.appendChild(tbl);
            snResBox.appendChild(tw);
          }
          setStatus("Atividades RFB carregadas (" + items.length + ").", false);
        } catch (err) {
          setStatus("Erro ao consultar atividades Simples: " + err.message, true);
        } finally {
          snAtivBtn.disabled = false;
        }
      });
    }

    if (snRunBtn) {
      snRunBtn.addEventListener("click", async function () {
        var oid = currentOrgId();
        if (!oid) { setStatus("Crie ou selecione uma organização primeiro.", true); return; }
        var dt = (document.getElementById("tx-sn-data") && document.getElementById("tx-sn-data").value.trim()) || "2027-03-15";
        var tpDoc = (document.getElementById("tx-sn-tpdoc") && document.getElementById("tx-sn-tpdoc").value) || "55";
        var crt = (document.getElementById("tx-sn-crt") && document.getElementById("tx-sn-crt").value) || "1";
        var regime = document.getElementById("tx-sn-regime") ? document.getElementById("tx-sn-regime").value : "";
        var modo = (document.getElementById("tx-sn-modo") && document.getElementById("tx-sn-modo").value) || "assistido";
        var cAtivSN = (document.getElementById("tx-sn-ativ") && document.getElementById("tx-sn-ativ").value.trim()) || "01";
        var cClassTrib = (document.getElementById("tx-sn-classtrib") && document.getElementById("tx-sn-classtrib").value.trim()) || "000001";
        var ncm = document.getElementById("tx-sn-ncm") ? document.getElementById("tx-sn-ncm").value.trim() : "";
        var baseCalculo = (document.getElementById("tx-sn-base") && document.getElementById("tx-sn-base").value.trim()) || "1000.00";
        var valorImpostoSeletivo = (document.getElementById("tx-sn-vis") && document.getElementById("tx-sn-vis").value.trim()) || "0.00";
        var pIBSSN = (document.getElementById("tx-sn-pibssn") && document.getElementById("tx-sn-pibssn").value.trim()) || "1.25";
        var pCBSSN = (document.getElementById("tx-sn-pcbssn") && document.getElementById("tx-sn-pcbssn").value.trim()) || "2.75";

        var itemObj = {
          numero: 1,
          cAtivSN: cAtivSN,
          cClassTrib: cClassTrib,
          baseCalculo: baseCalculo,
          valorImpostoSeletivo: valorImpostoSeletivo,
          pIBSSN: pIBSSN,
          pCBSSN: pCBSSN
        };
        if (ncm) itemObj.ncm = ncm;

        var payload = {
          id: "ui-" + String(Date.now()),
          versao: "1.0.2",
          data: dt,
          tpDoc: tpDoc,
          CRT: crt,
          itens: [itemObj]
        };
        if (regime) payload.tpRegimeIBSCBS = regime;
        if (modo === "nao-assistido") {
          var par = { pIBSSN: pIBSSN, pCBSSN: pCBSSN };
          payload.aliquotasEfetivas = { anexoI: par, anexoII: par, anexoIII: par, anexoIV: par, anexoV: par };
        }

        snRunBtn.disabled = true;
        setStatus("Calculando no motor Simples Nacional 1.0.2...", false);
        try {
          var ep = modo === "nao-assistido" ? "/simples/simulate-nao-assistido" : "/simples/simulate";
          var res = await apiFetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + ep, {
            method: "POST",
            body: JSON.stringify(payload)
          });
          if (snResBox) {
            clearEl(snResBox);
            snResBox.classList.remove("hidden");
            var rdata = res.result || res;
            var tot = rdata.total || {};
            var obj0 = (Array.isArray(rdata.objetos) && rdata.objetos[0]) ? rdata.objetos[0] : {};
            var tc = obj0.tribCalc || {};
            snResBox.appendChild(el("h3", null, "Resultado Simples Nacional (" + (res.engine || "rtc-simples-nacional") + ")"));
            var kpis = el("div", { className: "tx-kpi-row" });
            [
              ["Motor / Modo", (res.engine || "rtc-simples-nacional") + (res.nao_assistido ? " (não-assistido)" : " (assistido)")],
              ["Estado Item", obj0.estadoItem || "-"],
              ["Total Tributos", "R$ " + String(tot.totalTributos !== undefined ? tot.totalTributos : (tc.totalItem || "0.00"))],
              ["vIBSSN", "R$ " + String(tot.vIBSSNtot !== undefined ? tot.vIBSSNtot : (tc.vIBSSN || "0.00"))],
              ["vCBSSN", "R$ " + String(tot.vCBSSNtot !== undefined ? tot.vCBSSNtot : (tc.vCBSSN || "0.00"))]
            ].forEach(function (pair) {
              var card = el("div", { className: "tx-kpi" });
              card.appendChild(el("small", null, pair[0]));
              card.appendChild(el("strong", null, pair[1]));
              kpis.appendChild(card);
            });
            snResBox.appendChild(kpis);
            var pre = el("pre", { style: "white-space:pre-wrap;word-break:break-word;background:#0f172a;padding:12px;border-radius:10px;border:1px solid #334155;overflow:auto;max-height:360px;" }, JSON.stringify(res, null, 2));
            snResBox.appendChild(pre);
          }
          setStatus("Simulação Simples Nacional concluída.", false);
        } catch (err) {
          if (snResBox) {
            clearEl(snResBox);
            snResBox.classList.remove("hidden");
            snResBox.appendChild(el("p", { style: "color:#fda4af" }, "Erro: " + err.message));
          }
          setStatus("Erro na simulação Simples: " + err.message, true);
        } finally {
          snRunBtn.disabled = false;
        }
      });
    }

    // Tab 8: Gerador DANFSe (PDF 1.0.0)
    var danfseFile = document.getElementById("tx-danfse-file");
    var danfseXmlEl = document.getElementById("tx-danfse-xml");
    var danfseBtn = document.getElementById("tx-danfse-btn");
    var danfseResBox = document.getElementById("tx-danfse-result");
    var lastDanfseBlobUrl = null;

    if (danfseFile && danfseXmlEl) {
      danfseFile.addEventListener("change", function () {
        var f = danfseFile.files && danfseFile.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          danfseXmlEl.value = String(reader.result || "");
          setStatus("Arquivo XML carregado (" + f.name + "). Clique em Gerar PDF DANFSe Oficial.", false);
        };
        reader.readAsText(f, "UTF-8");
      });
    }

    if (danfseBtn) {
      danfseBtn.addEventListener("click", async function () {
        var oid = currentOrgId();
        if (!oid) { setStatus("Crie ou selecione uma organização primeiro.", true); return; }
        var rawXml = danfseXmlEl ? danfseXmlEl.value.trim() : "";
        if (!rawXml || rawXml.indexOf("<") < 0) {
          setStatus("Cole um XML NFS-e válido ou selecione um arquivo .xml.", true);
          return;
        }
        var canhoto = (document.getElementById("tx-danfse-canhoto") && document.getElementById("tx-danfse-canhoto").value) !== "false";
        var stcStr = document.getElementById("tx-danfse-stc") ? document.getElementById("tx-danfse-stc").value.trim() : "";
        var xmlB64;
        try {
          var bytes = new TextEncoder().encode(rawXml);
          var bin = "";
          for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          xmlB64 = btoa(bin);
        } catch (encErr) {
          setStatus("Erro ao codificar XML para base64: " + encErr.message, true);
          return;
        }

        danfseBtn.disabled = true;
        setStatus("Gerando PDF oficial DANFSe (Motor Go 1.0.0)...", false);
        try {
          var resp = await fetch("/api/tax/v1/orgs/" + encodeURIComponent(oid) + "/danfse/pdf", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: hdrs(true),
            body: JSON.stringify({
              xml_b64: xmlB64,
              canhoto: canhoto,
              stc: stcStr ? Number(stcStr) : null
            })
          });
          if (!resp.ok) {
            var errData = {};
            try { errData = await resp.json(); } catch (e) {}
            throw new Error((errData && (errData.detail || errData.error)) || ("HTTP_" + resp.status));
          }
          var blob = await resp.blob();
          var sha = resp.headers.get("X-GAIA-DANFSE-SHA256") || "";
          if (lastDanfseBlobUrl) URL.revokeObjectURL(lastDanfseBlobUrl);
          lastDanfseBlobUrl = URL.createObjectURL(blob);

          if (danfseResBox) {
            clearEl(danfseResBox);
            danfseResBox.classList.remove("hidden");
            danfseResBox.appendChild(el("h3", null, "DANFSe PDF Gerada com Sucesso"));
            var infoTxt = "Tamanho: " + String(blob.size) + " bytes" + (sha ? (" · SHA-256: " + sha) : "");
            danfseResBox.appendChild(el("p", { className: "tx-muted" }, infoTxt));
            var acts = el("div", { className: "tx-actions", style: "justify-content:flex-start;margin:12px 0;" });
            acts.appendChild(el("a", { className: "tx-btn", href: lastDanfseBlobUrl, download: "danfse.pdf" }, "Baixar danfse.pdf"));
            acts.appendChild(el("a", { className: "tx-btn tx-btn-secondary", href: lastDanfseBlobUrl, target: "_blank", rel: "noopener noreferrer" }, "Abrir PDF em Nova Aba"));
            danfseResBox.appendChild(acts);
          }
          setStatus("PDF DANFSe gerado com sucesso (" + blob.size + " bytes).", false);
        } catch (err) {
          if (danfseResBox) {
            clearEl(danfseResBox);
            danfseResBox.classList.remove("hidden");
            danfseResBox.appendChild(el("p", { style: "color:#fda4af" }, "Falha na geração DANFSe: " + err.message));
          }
          setStatus("Erro ao gerar DANFSe: " + err.message, true);
        } finally {
          danfseBtn.disabled = false;
        }
      });
    }
    }
  }

  // --- ADMIN WHATSAPP META API & PROSPECCAO ---
  function renderWaState(cfg) {
    var kpis = document.getElementById("tx-wa-kpis");
    if (kpis) {
      clearEl(kpis);
      var st = cfg.stats || {};
      var lo = (cfg.last_outreach && cfg.last_outreach.whatsapp) || {};
      var tplSt = lo.template_status || (cfg.template_name ? "VERIFICAR" : "NÃO CONFIGURADO");
      [
        ["Access Token Meta", cfg.access_token_set ? "Configurado" : "Pendente"],
        ["Bridge Local", (cfg.bridge_health && cfg.bridge_health.ok) ? "Ativo (8096)" : "Indisponível"],
        ["Status do Template", tplSt],
        ["Leads WhatsApp B2B", st.whatsapp_leads_ready || 0],
        ["Disparos Ativos", st.proactive_sent_total || 0],
        ["Capturas Inbound", st.inbound_captured || 0],
        ["Opt-outs ('parar')", st.optouts_count || 0]
      ].forEach(function (pair) {
        var card = el("div", { className: "tx-kpi" });
        card.appendChild(el("small", null, pair[0]));
        card.appendChild(el("strong", null, pair[1]));
        kpis.appendChild(card);
      });
    }
    var dstEl = document.getElementById("tx-wa-dispatch-status");
    if (dstEl) {
      var lo2 = (cfg.last_outreach && cfg.last_outreach.whatsapp) || {};
      var curTplSt = lo2.template_status || (cfg.template_name ? "VERIFICAR" : "NÃO CONFIGURADO");
      var curTplName = cfg.template_name || "-";
      if (curTplSt === "PENDING" || curTplSt === "IN_APPEAL") {
        dstEl.textContent = "Template '" + curTplName + "' ainda está " + curTplSt + " (aguardando aprovação da Meta). Disparos ativos (" + ((cfg.stats && cfg.stats.proactive_sent_total) || 0) + ") liberam automaticamente assim que mudar para APPROVED.";
        dstEl.style.color = "#fcd34d";
      } else if (curTplSt === "APPROVED") {
        dstEl.textContent = "Template '" + curTplName + "' APROVADO na Meta — pronto para disparo manual ou autônomo.";
        dstEl.style.color = "#6ee7b7";
      } else if (curTplSt === "REJECTED" || curTplSt === "NOT_FOUND") {
        dstEl.textContent = "Template '" + curTplName + "' com status " + curTplSt + (lo2.rejected_reason ? (" (" + lo2.rejected_reason + ")") : "") + ". Ajuste o nome ou template na Meta antes de disparar.";
        dstEl.style.color = "#fda4af";
      } else {
        dstEl.textContent = "Template '" + curTplName + "' · status: " + curTplSt + ". Use 'Testar Conexão Meta Graph API' para consultar a Meta ao vivo.";
        dstEl.style.color = "#a6b7d0";
      }
    }
    var badge = document.getElementById("tx-wa-bridge-badge");
    if (badge) {
      var bOk = cfg.bridge_health && cfg.bridge_health.ok;
      var metaOk = cfg.bridge_health && cfg.bridge_health.meta_credentials_configured;
      badge.value = (bOk ? "Online (127.0.0.1:8096)" : "Offline") + " · Credenciais carregadas no Bridge: " + (metaOk ? "SIM" : (cfg.access_token_set ? "Dinâmico" : "NÃO"));
    }
    var th = document.getElementById("tx-wa-token-hint");
    if (th) th.textContent = cfg.access_token_set ? ("Salvo com segurança: " + cfg.access_token_masked + " (deixe em branco para manter)") : "Cole seu Token Permanente da Meta (armazenado com chmod 0600).";
    var vh = document.getElementById("tx-wa-vtoken-hint");
    if (vh) vh.textContent = cfg.verify_token_set ? ("Verify Token salvo: " + cfg.verify_token_masked) : "Defina ou gere um Verify Token para o Webhook da Meta.";
    var sh = document.getElementById("tx-wa-secret-hint");
    if (sh) sh.textContent = cfg.app_secret_set ? "App Secret já configurado (deixe vazio para manter)." : "Opcional: valida assinatura HMAC X-Hub-Signature-256 dos webhooks.";

    var pid = document.getElementById("tx-wa-phone-id");
    if (pid) pid.value = cfg.phone_number_id || "";
    var waba = document.getElementById("tx-wa-waba-id");
    if (waba) waba.value = cfg.waba_id || "";
    var tname = document.getElementById("tx-wa-template-name");
    if (tname) tname.value = cfg.template_name || "";
    var tlang = document.getElementById("tx-wa-template-lang");
    if (tlang) tlang.value = cfg.template_lang || "pt_BR";
    var cap = document.getElementById("tx-wa-daily-cap");
    if (cap) cap.value = cfg.daily_cap || 20;
    var autoCb = document.getElementById("tx-wa-auto-prosp");
    if (autoCb) autoCb.checked = Boolean(cfg.auto_prospecting);
  }

  async function initAdminWhatsApp() {
    var gate = document.getElementById("tx-wa-auth-gate");
    var shell = document.getElementById("tx-wa-admin-shell");
    var st = document.getElementById("tx-wa-status");
    if (!shell || !gate) return;

    function setWaStatus(msg, isErr) {
      if (!st) return;
      st.textContent = msg || "";
      st.style.color = isErr ? "#fda4af" : "#6ee7b7";
    }

    function setWaDispatchStatus(msg, color) {
      var dst = document.getElementById("tx-wa-dispatch-status");
      if (!dst) return;
      dst.textContent = msg || "";
      dst.style.color = color || "#6ee7b7";
    }

    var loginForm = document.getElementById("tx-wa-login-form");
    if (loginForm && loginForm.dataset.txBound !== "1") {
      loginForm.dataset.txBound = "1";
      loginForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var lbtn = document.getElementById("tx-wa-login-btn");
        var lst = document.getElementById("tx-wa-login-status");
        var email = document.getElementById("tx-wa-login-email").value.trim().toLowerCase();
        var pass = document.getElementById("tx-wa-login-pass").value;
        if (lbtn) lbtn.disabled = true;
        if (lst) { lst.textContent = "Autenticando administrador..."; lst.style.color = "#a6b7d0"; }
        try {
          var r = await fetch("/auth/login", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify({ email: email, senha: pass })
          });
          var d = await r.json().catch(function () { return {}; });
          var tok = d && (d.token || (d.data && d.data.token) || d.accessToken || (d.data && d.data.accessToken));
          if (!r.ok || !tok) {
            if (lst) { lst.textContent = (d && d.message) || "Credenciais inválidas."; lst.style.color = "#fda4af"; }
            return;
          }
          try {
            sessionStorage.setItem("gaia_admin_token", tok);
            sessionStorage.setItem("gaia_session_token", tok);
          } catch (e) {}
          document.getElementById("tx-wa-login-pass").value = "";
          if (lst) lst.textContent = "";
          await initAdminWhatsApp();
        } catch (err) {
          if (lst) { lst.textContent = "Erro ao conectar com /auth/login."; lst.style.color = "#fda4af"; }
        } finally {
          if (lbtn) lbtn.disabled = false;
        }
      });
    }

    try {
      var cfg = await apiFetch("/api/tax/v1/admin/whatsapp/config");
      gate.classList.add("hidden");
      shell.classList.remove("hidden");
      renderWaState(cfg);
    } catch (err) {
      gate.classList.remove("hidden");
      shell.classList.add("hidden");
      var lst2 = document.getElementById("tx-wa-login-status");
      if (err.status === 403 && lst2) {
        lst2.textContent = "Conta autenticada não possui permissão de administrador (admin_principals).";
        lst2.style.color = "#fda4af";
      }
      return;
    }

    if (shell.dataset.txBound === "1") return;
    shell.dataset.txBound = "1";

    var genBtn = document.getElementById("tx-wa-gen-vtok-btn");
    if (genBtn) {
      genBtn.addEventListener("click", function () {
        var arr = new Uint8Array(18);
        crypto.getRandomValues(arr);
        var hex = Array.from(arr).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
        document.getElementById("tx-wa-verify-token").value = "gaia_wa_" + hex;
        setWaStatus("Verify Token aleatório gerado no campo acima. Clique em 'Salvar Credenciais com Segurança' para persistir.", false);
      });
    }

    var cfgForm = document.getElementById("tx-wa-config-form");
    if (cfgForm) {
      cfgForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var saveBtn = document.getElementById("tx-wa-save-btn");
        if (saveBtn) saveBtn.disabled = true;
        setWaStatus("Gravando credenciais em cofre protegido (0600)...", false);
        try {
          var payload = {
            access_token: document.getElementById("tx-wa-access-token").value.trim(),
            phone_number_id: document.getElementById("tx-wa-phone-id").value.trim(),
            verify_token: document.getElementById("tx-wa-verify-token").value.trim(),
            app_secret: document.getElementById("tx-wa-app-secret").value.trim(),
            waba_id: document.getElementById("tx-wa-waba-id").value.trim(),
            template_name: document.getElementById("tx-wa-template-name").value.trim(),
            template_lang: document.getElementById("tx-wa-template-lang").value.trim() || "pt_BR",
            daily_cap: Number(document.getElementById("tx-wa-daily-cap").value || 20),
            auto_prospecting: document.getElementById("tx-wa-auto-prosp").checked
          };
          var saved = await apiFetch("/api/tax/v1/admin/whatsapp/config", {
            method: "POST",
            body: JSON.stringify(payload)
          });
          document.getElementById("tx-wa-access-token").value = "";
          document.getElementById("tx-wa-app-secret").value = "";
          renderWaState(saved);
          setWaStatus("Credenciais e configuração de prospecção salvas com segurança. Use 'Testar Conexão Meta Graph API' para validar.", false);
        } catch (err) {
          setWaStatus("Erro ao salvar configuração: " + err.message, true);
        } finally {
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    }

    var testBtn = document.getElementById("tx-wa-test-btn");
    if (testBtn) {
      testBtn.addEventListener("click", async function () {
        testBtn.disabled = true;
        setWaStatus("Testando conexão ao vivo com Meta Graph API v21.0...", false);
        try {
          var res = await apiFetch("/api/tax/v1/admin/whatsapp/test", {
            method: "POST",
            body: JSON.stringify({})
          });
          var m = res.meta || {};
          var tpl = res.template || {};
          setWaStatus(
            "Conexão Meta OK! Número: " + (m.display_phone_number || "-") +
            " · Nome verificado: " + (m.verified_name || "-") +
            " · Qualidade: " + (m.quality_rating || "-") +
            " · Verificação: " + (m.code_verification_status || "-") +
            " · Template (" + (tpl.name || "-") + "): " + (tpl.status || "-"),
            false
          );
          if (tpl.status === "APPROVED") {
            setWaDispatchStatus("Template '" + (tpl.name || "-") + "' APROVADO na Meta — pronto para disparo manual ou autônomo.", "#6ee7b7");
          } else if (tpl.status === "PENDING" || tpl.status === "IN_APPEAL") {
            setWaDispatchStatus("Template '" + (tpl.name || "-") + "' ainda está " + tpl.status + " na Meta. Assim que mudar para APPROVED, os disparos liberam automaticamente.", "#fcd34d");
          } else if (tpl.name) {
            setWaDispatchStatus("Template '" + tpl.name + "' · status na Meta: " + (tpl.status || "-") + (tpl.rejected_reason ? (" (" + tpl.rejected_reason + ")") : ""), "#fda4af");
          }
        } catch (err) {
          setWaStatus("Falha na validação Meta Graph API: " + err.message, true);
        } finally {
          testBtn.disabled = false;
        }
      });
    }

    var dispatchBtn = document.getElementById("tx-wa-dispatch-btn");
    if (dispatchBtn) {
      dispatchBtn.addEventListener("click", async function () {
        dispatchBtn.disabled = true;
        setWaDispatchStatus("Consultando Meta API e executando lote de disparo WhatsApp...", "#a6b7d0");
        try {
          var limEl = document.getElementById("tx-wa-batch-limit");
          var lim = Number((limEl && limEl.value) || 5);
          var res = await apiFetch("/api/tax/v1/admin/whatsapp/dispatch", {
            method: "POST",
            body: JSON.stringify({ mode: "batch", limit: lim })
          });
          if (res.config) renderWaState(res.config);
          var d = res.dispatch || {};
          if (d.waiting_approval) {
            setWaDispatchStatus("Template '" + (d.template_name || "-") + "' ainda está " + (d.template_status || "PENDING") + " na Meta (0 enviados). Aguarde a aprovação para liberar o disparo.", "#fcd34d");
          } else if (d.template_status && d.template_status !== "APPROVED" && d.template_status !== "UNKNOWN") {
            setWaDispatchStatus("Template '" + (d.template_name || "-") + "' bloqueado com status " + d.template_status + (d.rejected_reason ? (" — " + d.rejected_reason) : ""), "#fda4af");
          } else {
            var color = (d.failed || 0) > 0 && (d.sent || 0) === 0 ? "#fda4af" : ((d.failed || 0) > 0 ? "#fcd34d" : "#6ee7b7");
            setWaDispatchStatus(
              "Lote finalizado — Enviados: " + (d.sent || 0) +
              " · Pulados: " + (d.skipped || 0) +
              " · Falhas: " + (d.failed || 0) +
              " · Restante hoje: " + (d.remaining_daily_cap !== undefined ? d.remaining_daily_cap : "-") +
              (d.last_error ? (" · Último erro: " + d.last_error) : ""),
              color
            );
          }
        } catch (err) {
          setWaDispatchStatus("Erro ao disparar lote WhatsApp: " + err.message, "#fda4af");
        } finally {
          dispatchBtn.disabled = false;
        }
      });
    }

    var sendTestBtn = document.getElementById("tx-wa-send-test-btn");
    if (sendTestBtn) {
      sendTestBtn.addEventListener("click", async function () {
        var phoneEl = document.getElementById("tx-wa-test-phone");
        var phone = phoneEl ? phoneEl.value.trim() : "";
        var digits = phone.replace(/\D+/g, "");
        if (digits.length < 10) {
          setWaDispatchStatus("Informe um número com DDD (ex.: 5521999999999) para testar.", "#fda4af");
          return;
        }
        sendTestBtn.disabled = true;
        setWaDispatchStatus("Enviando template aprovado via Meta Graph API...", "#a6b7d0");
        try {
          var res = await apiFetch("/api/tax/v1/admin/whatsapp/dispatch", {
            method: "POST",
            body: JSON.stringify({ mode: "single_test", test_phone: phone })
          });
          if (res.config) renderWaState(res.config);
          var d = res.dispatch || {};
          if (d.ok) {
            setWaDispatchStatus("Template enviado para " + (d.to_masked || "-") + "! ID Meta: " + (d.message_id || "-"), "#6ee7b7");
          } else if (d.error === "TEMPLATE_NOT_APPROVED") {
            setWaDispatchStatus("Não enviado: TEMPLATE_NOT_APPROVED (status: " + (d.template_status || "-") + ")" + (d.rejected_reason ? (" — " + d.rejected_reason) : ""), "#fcd34d");
          } else {
            setWaDispatchStatus("Falha no envio de teste: " + (d.error || "ERRO_DESCONHECIDO"), "#fda4af");
          }
        } catch (err) {
          setWaDispatchStatus("Erro no envio de teste: " + err.message, "#fda4af");
        } finally {
          sendTestBtn.disabled = false;
        }
      });
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    initAdminPages();
    initWorkspace();
    initAdminWhatsApp();
  });
})();
/*stripe-tax-en-order*/
(function(){try{var q=new URLSearchParams(location.search);var lang=(q.get('lang')||localStorage.getItem('gaia-lang')||localStorage.getItem('gaia-lang-v1')||'pt').toLowerCase();if(lang.indexOf('en')!==0||location.pathname.indexOf('/tax')!==0)return;var L=['https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U','https://buy.stripe.com/28EcN7bcy9mR6ttePqgnK0V','https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W','https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X','https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y'];function apply(){var els=[].slice.call(document.querySelectorAll('a.tx-btn')).filter(function(el){return /checkout coming soon|request a quote|Subscribe with Stripe/i.test(el.textContent||'');});els.slice(0,5).forEach(function(el,i){el.href=L[i];el.target='_blank';el.rel='noopener';el.style.pointerEvents='auto';el.style.opacity='1';el.removeAttribute('aria-disabled');el.textContent='Subscribe with Stripe';});}apply();setTimeout(apply,800);setTimeout(apply,2200);setTimeout(apply,4500);}catch(e){}})();
