"use strict";
(function () {
  var root = document.getElementById("tx-audit-mockup");
  if (!root) return;

  var SCENARIOS = {
    industria: {
      xml: {
        vProd: "148500.00",
        ncm: "8421.23.00",
        cfop: "6101",
        cst: "000"
      },
      atualCents: 2673000,
      atualLabel: "PIS/COFINS 9,25% + ICMS 12%",
      phases: {
        "2026": {
          novoCents: 148500,
          novoSub: "Alíquota-teste compensável (1,0%)",
          deltaText: "+1,0% teste",
          deltaTone: "amber",
          rows: [
            { label: "CBS (Federal)", base: 14850000, rate: "0,90%", cred: 133650, val: 133650 },
            { label: "IBS (Estadual/Municipal)", base: 14850000, rate: "0,10%", cred: 14850, val: 14850 },
            { label: "Imposto Seletivo (IS)", base: 14850000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "1336.50",
          vIBS: "148.50"
        },
        "2027": {
          novoCents: 2548150,
          novoSub: "CBS + IS + transição ICMS (crédito amplo)",
          deltaText: "-4,7%",
          deltaTone: "ok",
          rows: [
            { label: "CBS (Federal)", base: 14850000, rate: "8,80%", cred: 384000, val: 922800 },
            { label: "IBS (Estadual/Municipal)", base: 14850000, rate: "0,10%", cred: 0, val: 14850 },
            { label: "Imposto Seletivo (IS)", base: 14850000, rate: "1,00%", cred: 0, val: 148500 }
          ],
          vCBS: "9228.00",
          vIBS: "148.50"
        },
        "2033": {
          novoCents: 2587650,
          novoSub: "Regime pleno CBS + IBS com crédito financeiro",
          deltaText: "-3,2%",
          deltaTone: "ok",
          rows: [
            { label: "CBS (Federal)", base: 14850000, rate: "8,80%", cred: 415800, val: 891000 },
            { label: "IBS (Estadual/Municipal)", base: 14850000, rate: "17,70%", cred: 931800, val: 1696650 },
            { label: "Imposto Seletivo (IS)", base: 14850000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "8910.00",
          vIBS: "16966.50"
        }
      }
    },
    servicos: {
      xml: {
        vProd: "82000.00",
        ncm: "0000.00.00",
        cfop: "5933",
        cst: "000"
      },
      atualCents: 1168500,
      atualLabel: "PIS/COFINS 9,25% + ISS 5,00%",
      phases: {
        "2026": {
          novoCents: 82000,
          novoSub: "Alíquota-teste compensável (1,0%)",
          deltaText: "+1,0% teste",
          deltaTone: "amber",
          rows: [
            { label: "CBS (Federal)", base: 8200000, rate: "0,90%", cred: 73800, val: 73800 },
            { label: "IBS (Estadual/Municipal)", base: 8200000, rate: "0,10%", cred: 8200, val: 8200 },
            { label: "Imposto Seletivo (IS)", base: 8200000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "738.00",
          vIBS: "82.00"
        },
        "2027": {
          novoCents: 1091800,
          novoSub: "Extinção PIS/COFINS + ISS em transição",
          deltaText: "+1,4%",
          deltaTone: "amber",
          rows: [
            { label: "CBS (Federal)", base: 8200000, rate: "8,80%", cred: 148000, val: 573600 },
            { label: "IBS (Estadual/Municipal)", base: 8200000, rate: "0,10%", cred: 0, val: 8200 },
            { label: "Imposto Seletivo (IS)", base: 8200000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "5736.00",
          vIBS: "82.00"
        },
        "2033": {
          novoCents: 1184860,
          novoSub: "CBS + IBS plenos sobre serviços B2B",
          deltaText: "+1,4%",
          deltaTone: "amber",
          rows: [
            { label: "CBS (Federal)", base: 8200000, rate: "8,80%", cred: 162000, val: 559600 },
            { label: "IBS (Estadual/Municipal)", base: 8200000, rate: "17,70%", cred: 826140, val: 625260 },
            { label: "Imposto Seletivo (IS)", base: 8200000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "5596.00",
          vIBS: "6252.60"
        }
      }
    },
    reduzida: {
      xml: {
        vProd: "64200.00",
        ncm: "3004.90.99",
        cfop: "5102",
        cst: "200"
      },
      atualCents: 950160,
      atualLabel: "PIS/COFINS + ICMS 12% (Saúde/Essencial)",
      phases: {
        "2026": {
          novoCents: 25680,
          novoSub: "Teste com redutor de 60% (LC 214/2025)",
          deltaText: "-60,0% alíq.",
          deltaTone: "ok",
          rows: [
            { label: "CBS (Federal)", base: 6420000, rate: "0,36%", cred: 23112, val: 23112 },
            { label: "IBS (Estadual/Municipal)", base: 6420000, rate: "0,04%", cred: 2568, val: 2568 },
            { label: "Imposto Seletivo (IS)", base: 6420000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "231.12",
          vIBS: "25.68"
        },
        "2027": {
          novoCents: 513600,
          novoSub: "CBS reduzida (-60%) + transição estadual",
          deltaText: "-45,9%",
          deltaTone: "ok",
          rows: [
            { label: "CBS (Federal)", base: 6420000, rate: "3,52%", cred: 45197, val: 180787 },
            { label: "IBS (Estadual/Municipal)", base: 6420000, rate: "0,04%", cred: 0, val: 2568 },
            { label: "Imposto Seletivo (IS)", base: 6420000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "1807.87",
          vIBS: "25.68"
        },
        "2033": {
          novoCents: 544416,
          novoSub: "Anexo III Saúde · Alíquota reduzida 60%",
          deltaText: "-42,7%",
          deltaTone: "ok",
          rows: [
            { label: "CBS (Federal)", base: 6420000, rate: "3,52%", cred: 45197, val: 180787 },
            { label: "IBS (Estadual/Municipal)", base: 6420000, rate: "7,08%", cred: 90907, val: 363629 },
            { label: "Imposto Seletivo (IS)", base: 6420000, rate: "0,00%", cred: 0, val: 0 }
          ],
          vCBS: "1807.87",
          vIBS: "3636.29"
        }
      }
    }
  };

  function fmtBRLCents(cents) {
    var v = (Math.round(cents) / 100).toFixed(2);
    var parts = v.split(".");
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return "R$ " + intPart + "," + parts[1];
  }

  var state = { scenario: "industria", phase: "2033" };
  var currentNums = { atual: 2673000, novo: 2587650, r0c: 415800, r0v: 891000, r1c: 931800, r1v: 1696650, r2c: 0, r2v: 0 };
  var animRaf = 0;
  var scanTimer = 0;

  var statusEl = document.getElementById("txm-engine-status");
  var atualValEl = document.getElementById("txm-atual-val");
  var atualSubEl = document.getElementById("txm-atual-sub");
  var novoValEl = document.getElementById("txm-novo-val");
  var novoSubEl = document.getElementById("txm-novo-sub");
  var deltaBadgeEl = document.getElementById("txm-delta-badge");
  var tbodyEl = document.getElementById("txm-memory-tbody");
  var xmlPreEl = document.getElementById("txm-xml-preview");

  function renderXmlSnippet(scData, phData) {
    if (!xmlPreEl) return;
    xmlPreEl.replaceChildren();
    var lines = [
      ['  <det nItem="1">', "tag"],
      ['    <prod><NCM>' + scData.xml.ncm + "</NCM><CFOP>" + scData.xml.cfop + "</CFOP>", "mix"],
      ["      <vProd>" + scData.xml.vProd + "</vProd></prod>", "hl"],
      ["    <imposto><IBSCBS><CST>" + scData.xml.cst + "</CST>", "tag"],
      ["      <vCBS>" + phData.vCBS + "</vCBS><vIBS>" + phData.vIBS + "</vIBS>", "hl"],
      ["    </IBSCBS></imposto>", "tag"],
      ["  </det>", "tag"]
    ];
    lines.forEach(function (item, idx) {
      var span = document.createElement("span");
      span.className = "txm-xml-line txm-xml-" + item[1];
      span.textContent = item[0] + (idx < lines.length - 1 ? "\n" : "");
      xmlPreEl.appendChild(span);
    });
  }

  function applyValues(animate) {
    var sc = SCENARIOS[state.scenario] || SCENARIOS.industria;
    var ph = sc.phases[state.phase] || sc.phases["2033"];

    root.querySelectorAll(".txm-scenario-btn").forEach(function (btn) {
      var active = btn.getAttribute("data-scenario") === state.scenario;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    root.querySelectorAll(".txm-phase-btn").forEach(function (btn) {
      var active = btn.getAttribute("data-phase") === state.phase;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (atualSubEl) atualSubEl.textContent = sc.atualLabel;
    if (novoSubEl) novoSubEl.textContent = ph.novoSub;
    if (deltaBadgeEl) {
      deltaBadgeEl.textContent = ph.deltaText;
      deltaBadgeEl.className = "txm-delta-badge txm-delta--" + ph.deltaTone;
    }

    renderXmlSnippet(sc, ph);

    var target = {
      atual: sc.atualCents,
      novo: ph.novoCents,
      r0c: ph.rows[0].cred,
      r0v: ph.rows[0].val,
      r1c: ph.rows[1].cred,
      r1v: ph.rows[1].val,
      r2c: ph.rows[2].cred,
      r2v: ph.rows[2].val
    };

    if (tbodyEl) {
      var trs = tbodyEl.querySelectorAll("tr");
      ph.rows.forEach(function (row, idx) {
        var tr = trs[idx];
        if (!tr) return;
        tr.children[0].textContent = row.label;
        tr.children[1].textContent = fmtBRLCents(row.base);
        tr.children[2].textContent = row.rate;
      });
    }

    if (!animate) {
      currentNums = target;
      if (atualValEl) atualValEl.textContent = fmtBRLCents(target.atual);
      if (novoValEl) novoValEl.textContent = fmtBRLCents(target.novo);
      if (tbodyEl) {
        var trs0 = tbodyEl.querySelectorAll("tr");
        trs0[0].children[3].textContent = fmtBRLCents(target.r0c);
        trs0[0].children[4].textContent = fmtBRLCents(target.r0v);
        trs0[1].children[3].textContent = fmtBRLCents(target.r1c);
        trs0[1].children[4].textContent = fmtBRLCents(target.r1v);
        trs0[2].children[3].textContent = fmtBRLCents(target.r2c);
        trs0[2].children[4].textContent = fmtBRLCents(target.r2v);
      }
      return;
    }

    cancelAnimationFrame(animRaf);
    clearTimeout(scanTimer);
    root.classList.add("is-scanning");
    if (statusEl) {
      statusEl.textContent = "● RECALCULANDO MOTOR...";
      statusEl.classList.add("is-busy");
    }

    var from = Object.assign({}, currentNums);
    var tStart = performance.now();
    var duration = 300;

    function step(now) {
      var p = Math.min(1, (now - tStart) / duration);
      var ease = 1 - Math.pow(1 - p, 3);
      var lerp = function (a, b) { return a + (b - a) * ease; };

      var frameVals = {
        atual: lerp(from.atual, target.atual),
        novo: lerp(from.novo, target.novo),
        r0c: lerp(from.r0c, target.r0c),
        r0v: lerp(from.r0v, target.r0v),
        r1c: lerp(from.r1c, target.r1c),
        r1v: lerp(from.r1v, target.r1v),
        r2c: lerp(from.r2c, target.r2c),
        r2v: lerp(from.r2v, target.r2v)
      };

      if (atualValEl) atualValEl.textContent = fmtBRLCents(frameVals.atual);
      if (novoValEl) novoValEl.textContent = fmtBRLCents(frameVals.novo);
      if (tbodyEl) {
        var trs = tbodyEl.querySelectorAll("tr");
        trs[0].children[3].textContent = fmtBRLCents(frameVals.r0c);
        trs[0].children[4].textContent = fmtBRLCents(frameVals.r0v);
        trs[1].children[3].textContent = fmtBRLCents(frameVals.r1c);
        trs[1].children[4].textContent = fmtBRLCents(frameVals.r1v);
        trs[2].children[3].textContent = fmtBRLCents(frameVals.r2c);
        trs[2].children[4].textContent = fmtBRLCents(frameVals.r2v);
      }

      if (p < 1) {
        animRaf = requestAnimationFrame(step);
      } else {
        currentNums = target;
      }
    }
    animRaf = requestAnimationFrame(step);

    scanTimer = setTimeout(function () {
      root.classList.remove("is-scanning");
      if (statusEl) {
        statusEl.textContent = "● PRONTO PARA AUDITORIA";
        statusEl.classList.remove("is-busy");
      }
    }, 320);
  }

  root.querySelectorAll(".txm-scenario-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var val = btn.getAttribute("data-scenario");
      if (!val || val === state.scenario) return;
      state.scenario = val;
      applyValues(true);
    });
  });

  root.querySelectorAll(".txm-phase-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var val = btn.getAttribute("data-phase");
      if (!val || val === state.phase) return;
      state.phase = val;
      applyValues(true);
    });
  });

  applyValues(false);
})();
/*stripe-tax-en-order*/
(function(){try{var q=new URLSearchParams(location.search);var lang=(q.get('lang')||localStorage.getItem('gaia-lang')||localStorage.getItem('gaia-lang-v1')||'pt').toLowerCase();if(lang.indexOf('en')!==0||location.pathname.indexOf('/tax')!==0)return;var L=['https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U','https://buy.stripe.com/28EcN7bcy9mR6ttePqgnK0V','https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W','https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X','https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y'];function apply(){var els=[].slice.call(document.querySelectorAll('a.tx-btn')).filter(function(el){return /checkout coming soon|request a quote|Subscribe with Stripe/i.test(el.textContent||'');});els.slice(0,5).forEach(function(el,i){el.href=L[i];el.target='_blank';el.rel='noopener';el.style.pointerEvents='auto';el.style.opacity='1';el.removeAttribute('aria-disabled');el.textContent='Subscribe with Stripe';});}apply();setTimeout(apply,800);setTimeout(apply,2200);setTimeout(apply,4500);}catch(e){}})();
