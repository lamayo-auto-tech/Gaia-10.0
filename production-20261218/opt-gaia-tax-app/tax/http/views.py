"""Views HTML acessiveis do GAIA TAX (mobile 360px, contraste >= 4.5:1, zero inline <script> e atribuicao MIT)."""
import html
import json
from typing import Any


def _esc(val: Any) -> str:
    return html.escape(str(val or ""), quote=True)


def _fmt_brl(cents: Any) -> str:
    if cents is None:
        return "Em implantacao"
    val = int(cents) / 100.0
    return f"R$ {val:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


GAIA_BRAND_SVG = (
    '<svg class="tx-brand-svg" viewBox="0 0 40 40" width="32" height="32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
    '<defs><linearGradient id="txBrandBg" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse"><stop stop-color="#0B1324"/><stop offset="1" stop-color="#142850"/></linearGradient>'
    '<linearGradient id="txBrandStar" x1="12" y1="12" x2="28" y2="28" gradientUnits="userSpaceOnUse"><stop stop-color="#FCD34D"/><stop offset="1" stop-color="#F59E0B"/></linearGradient></defs>'
    '<rect x="1" y="1" width="38" height="38" rx="10" fill="url(#txBrandBg)" stroke="#F59E0B" stroke-opacity="0.4" stroke-width="1.2"/>'
    '<path d="M29.4 15.1A10.4 10.4 0 1 0 30.4 20.1H22.2" stroke="#F8FAFC" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
    '<path d="M20 12.2L21.9 18.1L27.8 20L21.9 21.9L20 27.8L18.1 21.9L12.2 20L18.1 18.1L20 12.2Z" fill="url(#txBrandStar)"/>'
    '</svg>'
)


def render_shell(
    title: str,
    body_html: str,
    *,
    active_nav: str = "tax",
    include_app_js: bool = False,
) -> str:
    theme_script = '<script src="/tax/theme.js?v=20261214w9" defer></script>'
    mockup_script = '<script src="/tax/mockup.js?v=20261214w9" defer></script>' if active_nav in ("tax", "planos") else ""
    script_tag = '<script src="/tax/app.js?v=20261214w9" defer></script>' if include_app_js else ""
    nav_links = [
        ("/", "GAIA NEMISIS", "home"),
        ("/tax", "GAIA TAX", "tax"),
        ("/tax/planos", "Planos", "planos"),
        ("/cliente.html", "Área do Cliente", "cliente"),
        ("/tax/app", "Workspace", "app"),
    ]
    more_active = " active" if active_nav in ("exp", "fontes") else ""
    more_menu = (
        f'<details class="tx-nav-more{more_active}"><summary>Mais</summary>'
        '<div class="tx-nav-more-menu">'
        '<a href="/tax/experiencia/">Experiência 3D</a>'
        '<a href="/tax/fontes-e-limites">Fontes &amp; Limites</a>'
        '</div></details>'
    )
    nav_html = (
        "".join(
            f'<a href="{href}" class="{"tx-cta-nav " if key == "app" else ""}{"active" if key == active_nav else ""}">{label}</a>'
            for href, label, key in nav_links
        )
        + more_menu
        + '<button id="tx-pwa-install-btn" type="button" class="tx-theme-toggle tx-pwa-nav-btn">Baixar App</button>'
        + '<button id="tx-theme-toggle" type="button" class="tx-theme-toggle" aria-pressed="false">Modo Claro</button>'
    )
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{_esc(title)} — GAIA TAX | GAIA NEMISIS</title>
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=gaia-g-20261214" />
  <link rel="icon" type="image/png" href="/pandora-one/icon-192.png?v=gaia-g-20261214" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta name="theme-color" content="#090A0F" />
  <link rel="stylesheet" href="/tax/styles.css?v=20261214w9" />
  <link rel="stylesheet" href="/tax/gaia-experience.css?v=20261214w9" />
  <script src="/tax/gaia-experience.js?v=20261214w9" defer></script>
  {theme_script}
  {mockup_script}
  {script_tag}
</head>
<body class="tx-fintech-ui">
  <header class="tx-header">
    <div class="tx-wrap tx-header-inner">
      <a class="tx-brand" href="/tax">
        {GAIA_BRAND_SVG}
        <span>GAIA TAX <small class="tx-muted">· Inteligência Tributária</small></span>
      </a>
      <nav class="tx-nav" aria-label="Navegação GAIA TAX">{nav_html}</nav>
    </div>
  </header>
  <main class="tx-wrap">
    {body_html}
  </main>
  <footer class="tx-wrap tx-footer">
    <div class="tx-banner tx-banner-legal tx-banner-footer" role="note">
      <strong>Aviso Legal:</strong> Produto comercial independente desenvolvido por GAIA NEMISIS sobre motor open-source da Receita Federal (Licença MIT). Não homologado pela Receita Federal; resultados exigem revisão profissional habilitada. <a href="/tax/termos" data-tx-legal="termos">Ler Termos de Uso</a> · <a href="/tax/privacidade" data-tx-legal="privacidade">Política de Privacidade (LGPD)</a>.
    </div>
    <p><strong>GAIA TAX</strong> · GAIA NEMISIS · Escopo ativo: Regime Regular (CBS, IBS e IS + XML NF-e modelo 55), Simples Nacional (CBS/IBS) e Gerador DANFSe PDF (NFS-e) sobre motores oficiais open-source MIT da RFB.</p>
    <p>Canais e Documentos: <a href="/">Portal GAIA NEMISIS</a> · <a href="/assinaturas">Assinaturas</a> · <a href="/tax/experiencia/">Experiência 3D</a> · <a href="/tax/termos">Termos de Uso</a> · <a href="/tax/privacidade">Privacidade (LGPD)</a> · <a href="/tax/fontes-e-limites">Fontes e Limites MIT</a> · <a href="https://wa.me/5521975867586">WhatsApp</a></p>
  </footer>
  <div id="tx-legal-modal" class="tx-legal-modal" hidden role="dialog" aria-modal="true" aria-labelledby="tx-legal-modal-title">
    <div class="tx-legal-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <h2 id="tx-legal-modal-title" style="margin:0;">Termos Legais — GAIA TAX</h2>
        <button id="tx-legal-modal-close" type="button" class="secondary">Fechar</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
        <button type="button" class="secondary" data-tx-legal="termos">Termos de Uso</button>
        <button type="button" class="secondary" data-tx-legal="privacidade">Política de Privacidade (LGPD)</button>
        <a id="tx-legal-modal-full" href="/tax/termos" target="_blank" rel="noopener" style="align-self:center;margin-left:auto;">Abrir página completa</a>
      </div>
      <div id="tx-legal-modal-body" class="tx-legal-body">Carregando documento...</div>
      <div class="tx-actions" style="justify-content:flex-end;">
        <button id="tx-legal-accept-btn" type="button">Li e concordo com os Termos</button>
      </div>
    </div>
  </div>
</body>
</html>"""


def render_public_home(plans: list[dict[str, Any]], sales_enabled: bool, *, active_tab: str = "tax") -> str:
    cards: list[str] = []
    for p in plans:
        sku = str(p.get("sku") or "")
        is_feat = sku == "tax_escritorio"
        buyable = bool(p.get("sale_enabled") and p.get("cents"))
        price_txt = f"{_fmt_brl(p.get('cents'))} <small class='tx-muted'>/ mês</small>" if buyable else "Em implantação"
        limits = p.get("limits") or {}
        lim_items = []
        if limits:
            if limits.get("cnpjs") is not None:
                lim_items.append(f"Até {int(limits['cnpjs'])} CNPJ(s) ativos na carteira")
            if limits.get("xml_ciclo") is not None:
                lim_items.append(f"Até {int(limits['xml_ciclo']):,} XMLs NF-e 55 / mês".replace(",", "."))
            if limits.get("manuais_ciclo") is not None:
                lim_items.append(f"Até {int(limits['manuais_ciclo']):,} simulações manuais / mês".replace(",", "."))
            if limits.get("usuarios") is not None:
                lim_items.append(f"Até {int(limits['usuarios'])} usuário(s) com controle RBAC")
        else:
            lim_items.append("Simulador CBS / IBS / IS e auditoria XML NF-e 55")
        if buyable:
            lim_items.append("Inclui Pandora One (300 chamadas/dia)")
        lis = "".join(f"<li>{_esc(x)}</li>" for x in lim_items)
        cta = (
            f'<a class="tx-btn" href="/tax/app?sku={_esc(sku)}">Assinar no Workspace</a>'
            if buyable
            else '<span class="tx-badge">Venda ainda não habilitada</span>'
        )
        is_feat = is_feat or (sku == "tax_contador")
        badge = '<span class="tx-badge tx-badge-ok">Recomendado</span>' if sku == "tax_contador" else ('<span class="tx-badge tx-badge-ok">Disponível agora</span>' if buyable else f'<span class="tx-badge">{_esc(p.get("availability_label"))}</span>')
        cards.append(
            f'<article class="tx-card {"tx-card-featured" if is_feat else ""}" data-sku="{_esc(sku)}">'
            f'{badge}'
            f'<h3>{_esc(p.get("display_name"))}</h3>'
            f'<div class="tx-price">{price_txt}</div>'
            f'<p class="tx-muted">{_esc(p.get("benefit_summary"))}</p>'
            f'<ul class="tx-list">{lis}</ul>'
            f'<div class="tx-card-footer">{cta}</div>'
            f'</article>'
        )

    icon_calc = '<div class="tx-card-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#F59E0B" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11.01"/><line x1="12" y1="11" x2="12" y2="11.01"/><line x1="16" y1="11" x2="16" y2="11.01"/><line x1="8" y1="15" x2="8" y2="15.01"/><line x1="12" y1="15" x2="12" y2="15.01"/><line x1="16" y1="15" x2="16" y2="19"/></svg></div>'
    icon_xml = '<div class="tx-card-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#F59E0B" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="m9 15 2 2 4-4"/></svg></div>'
    icon_legal = '<div class="tx-card-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#F59E0B" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg></div>'
    icon_multi = '<div class="tx-card-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#F59E0B" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01"/><path d="M9 12v.01"/><path d="M9 15v.01"/></svg></div>'

    modules_html = f"""
    <section class="tx-section">
      <h2>O que o GAIA TAX entrega na prática</h2>
      <p class="tx-muted">Plataforma construída para contadores, escritórios de contabilidade, advogados tributaristas e departamentos fiscais economizarem horas de conferência na transição da Reforma Tributária.</p>
      <div class="tx-grid">
        <article class="tx-card tx-feature-card">
          {icon_calc}
          <span class="tx-badge">CÁLCULO REGIME REGULAR</span>
          <h3>Calculadora Tributária CBS, IBS e IS</h3>
          <p class="tx-muted">Simulação item a item por NCM, CST e cClassTrib com separação automática entre 2026 (simulação sem alíquota nominal) e 2027+ (alíquota nominal completa).</p>
        </article>
        <article class="tx-card tx-feature-card">
          {icon_xml}
          <span class="tx-badge">NF-E MODELO 55 EM LOTE</span>
          <h3>Auditoria Fiscal Automática XML</h3>
          <p class="tx-muted">Envie até 25 XMLs por lote para comparação campo a campo do declarado vs calculado, detecção de divergências e itens sem classificação, sem inventar CST/cClassTrib.</p>
        </article>
        <article class="tx-card tx-feature-card">
          {icon_legal}
          <span class="tx-badge">RASTREABILIDADE JURÍDICA</span>
          <h3>Fundamentação Legal &amp; Revisão Humana</h3>
          <p class="tx-muted">Consulta às fundamentações normativas do motor RTC, trilha de revisão por analista/revisor/gestor e geração de dossiê PDF com SHA-256 e carimbo de escopo.</p>
        </article>
        <article class="tx-card tx-feature-card">
          {icon_multi}
          <span class="tx-badge">ISOLAMENTO RLS POSTGRESQL</span>
          <h3>Gestão Multiempresa (Múltiplos CNPJs)</h3>
          <p class="tx-muted">Carteiras isoladas por organização com suporte a CNPJ numérico e alfanumérico (DV RFB), controle de permissões e zero compartilhamento de XML entre clientes.</p>
        </article>
      </div>
    </section>
    """

    sales_notice = ""
    if not sales_enabled:
        sales_notice = '<div class="tx-banner tx-banner-warn"><strong>Status Comercial:</strong> Contratação online desabilitada neste ambiente (TAX_SALES=false).</div>'

    mockup_html = """
    <section id="tx-audit-mockup" class="txm-window" aria-label="Simulador Interativo XML e Reforma Tributária">
      <div class="txm-scanline" aria-hidden="true"></div>
      <div class="txm-topbar">
        <div class="txm-dots" aria-hidden="true"><span></span><span></span><span></span></div>
        <div class="txm-title">GAIA TAX ENGINE v2.6 · MOTOR OPEN-SOURCE RFB (MIT)</div>
        <div id="txm-engine-status" class="txm-status">● PRONTO PARA AUDITORIA</div>
      </div>
      <div class="txm-body">
        <div class="txm-col-input">
          <div class="txm-label">Simular NF-e Modelo 55 (XML)</div>
          <div class="txm-scenarios">
            <button type="button" class="txm-scenario-btn is-active" data-scenario="industria" aria-pressed="true">1. NF-e #004.892 · Indústria / Operação Interestadual</button>
            <button type="button" class="txm-scenario-btn" data-scenario="servicos" aria-pressed="false">2. NF-e #009.104 · Serviços B2B / Regime Regular</button>
            <button type="button" class="txm-scenario-btn" data-scenario="reduzida" aria-pressed="false">3. NF-e #012.330 · Alíquota Reduzida (Cesta / Saúde)</button>
          </div>
          <div class="txm-label" style="margin-top:14px;">Fase da Transição Tributária</div>
          <div class="txm-phases" role="group" aria-label="Fase da transição">
            <button type="button" class="txm-phase-btn" data-phase="2026" aria-pressed="false">2026 · Teste 1%</button>
            <button type="button" class="txm-phase-btn" data-phase="2027" aria-pressed="false">2027 · Extinção PIS/COFINS</button>
            <button type="button" class="txm-phase-btn is-active" data-phase="2033" aria-pressed="true">2033 · Pleno CBS/IBS</button>
          </div>
          <div class="txm-xml-wrap">
            <div class="txm-label" style="margin-top:14px;">Preview XML NF-e 55 (NCM · CFOP · vCBS · vIBS)</div>
            <pre id="txm-xml-preview" class="txm-xml-box"></pre>
          </div>
        </div>
        <div class="txm-col-output">
          <div class="txm-metrics">
            <div class="txm-metric-card">
              <small>Sistema Atual (PIS/COFINS + ICMS/ISS)</small>
              <strong id="txm-atual-val">R$ 26.730,00</strong>
              <span id="txm-atual-sub" class="txm-metric-sub">PIS/COFINS 9,25% + ICMS 12%</span>
            </div>
            <div class="txm-metric-card txm-metric-card--new">
              <div class="txm-metric-head">
                <small>Novo Sistema (CBS + IBS)</small>
                <span id="txm-delta-badge" class="txm-delta-badge txm-delta--ok">-3,2%</span>
              </div>
              <strong id="txm-novo-val">R$ 25.876,50</strong>
              <span id="txm-novo-sub" class="txm-metric-sub">Regime pleno CBS + IBS com crédito financeiro</span>
            </div>
          </div>
          <div class="txm-table-wrap">
            <table class="txm-table">
              <thead>
                <tr>
                  <th>Tributo</th>
                  <th>Base de Cálculo</th>
                  <th>Alíq. Efetiva</th>
                  <th>Crédito</th>
                  <th>Valor Final</th>
                </tr>
              </thead>
              <tbody id="txm-memory-tbody">
                <tr><td>CBS (Federal)</td><td>R$ 148.500,00</td><td>8,80%</td><td>R$ 4.158,00</td><td>R$ 8.910,00</td></tr>
                <tr><td>IBS (Estadual/Municipal)</td><td>R$ 148.500,00</td><td>17,70%</td><td>R$ 9.318,00</td><td>R$ 16.966,50</td></tr>
                <tr><td>Imposto Seletivo (IS)</td><td>R$ 148.500,00</td><td>0,00%</td><td>R$ 0,00</td><td>R$ 0,00</td></tr>
              </tbody>
            </table>
          </div>
          <div class="txm-seal-bar">
            <span class="txm-seal-text">✓ XML Validado sem divergências · Fundamentação: LC 214/2025</span>
            <a class="txm-export-btn" href="/tax/app">Exportar Dossiê PDF Auditável →</a>
          </div>
        </div>
      </div>
    </section>
    """

    hero = f"""
    <section class="tx-hero">
      <div class="tx-hero-inner">
        <span class="tx-eyebrow">Reforma Tributária do Consumo · CBS · IBS · IS</span>
        <h1>GAIA TAX — Inteligência Tributária para Contadores e Advocacia</h1>
        <p class="tx-lead">Auditoria automática de notas fiscais XML NF-e 55, simulação tributária CBS/IBS/IS, gestão multi-CNPJ e dossiês em PDF auditáveis com assinatura mensal acessível.</p>
        <div class="tx-actions">
          <a class="tx-btn tx-btn-primary" href="/tax/app">Abrir Workspace Tributário</a>
          <a class="tx-btn tx-btn-secondary" href="#planos-tax">Ver Planos Oficiais</a>
        </div>
      </div>
    </section>
    {mockup_html}
    """

    dev_ag_compare = """
    <section id="planos-dev-ag" class="tx-card" style="margin-top:20px;">
      <span class="tx-badge tx-badge-ok">DEVELOPER CORE &amp; ANTIGRAVITY INCLUSOS</span>
      <h2 style="margin-top:8px;">Limites de Engenharia IA (Pandora One) por Categoria de Assinatura</h2>
      <div class="tx-tier-compare">
        <article class="tx-card">
          <span class="tx-badge">VISITANTE · FREE</span>
          <h3>10 chamadas no total</h3>
          <p class="tx-muted">Cota única de entrada, não diária, para experimentar Developer Core e Antigravity em projetos próprios, sem acesso administrativo.</p>
        </article>
        <article class="tx-card">
          <span class="tx-badge">STARTER</span>
          <h3>50 chamadas/dia</h3>
          <p class="tx-muted">Cota diária do Developer Core e Antigravity para projetos próprios.</p>
        </article>
        <article class="tx-card">
          <span class="tx-badge">PRO</span>
          <h3>150 chamadas/dia</h3>
          <p class="tx-muted">Cota diária ampliada do Developer Core e Antigravity para projetos próprios.</p>
        </article>
        <article class="tx-card tx-card-featured">
          <span class="tx-badge tx-badge-ok">STUDIO</span>
          <h3>400 chamadas/dia</h3>
          <p class="tx-muted">Cota diária com execução robusta e sandbox pessoal, isolado da administração da infraestrutura GAIA.</p>
        </article>
        <article class="tx-card">
          <span class="tx-badge tx-badge-ok">GAIA TAX PAGO</span>
          <h3>300 chamadas/dia</h3>
          <p class="tx-muted">Cota diária vinculada à assinatura GAIA TAX ativa.</p>
        </article>
      </div>
    </section>
    """

    plans_section = f"""
    <section id="planos-tax">
      <h2>Planos Mensais Oficiais — GAIA TAX</h2>
      <p class="tx-muted"><strong>Planos a partir de R$ 49,90/mês</strong> — assinatura recorrente via Mercado Pago com liberação automática após confirmação de pagamento. Todos os planos pagos GAIA TAX incluem <strong>300 chamadas/dia no Developer Core &amp; Antigravity</strong> (modo usuário). <a href="/tax/termos" data-tx-legal="termos">Ler Termos de Uso</a> · <a href="/tax/privacidade" data-tx-legal="privacidade">Política de Privacidade</a>.</p>
      {sales_notice}
      <div class="tx-grid-5">{''.join(cards)}</div>
      {dev_ag_compare}
    </section>
    """

    return render_shell("Planos e Visão Geral" if active_tab == "planos" else "Início", hero + modules_html + plans_section, active_nav=active_tab)


def render_fontes_limites(manifest: dict[str, Any], flags: dict[str, Any] | None = None) -> str:
    repos = manifest.get("upstream_repositories") or {}
    reg = repos.get("calculadora-rtc-regime-regular") or manifest.get("regular") or {}
    smp = repos.get("calculadora-rtc-simples-nacional") or manifest.get("simples") or {}
    dan = repos.get("calculadora-rtc-gerador-danfse") or manifest.get("danfse") or {}
    fl = flags or {}
    smp_on = bool(fl.get("TAX_SIMPLES", True))
    dan_on = bool(fl.get("TAX_DANFSE", True))
    smp_label = "ativo em produção — TAX_SIMPLES=true" if smp_on else "desativado — TAX_SIMPLES=false"
    dan_label = "ativo em produção — TAX_DANFSE=true" if dan_on else "desativado — TAX_DANFSE=false"
    db_sha = reg.get("sqlite_db_sha256") or reg.get("db_sha256") or "unknown"
    body = (
        "<h1>Fontes Oficiais, Atribuição MIT e Limites de Escopo</h1>"
        "<div class='tx-card'>"
        "<h2>Motores Referenciados (Licença MIT)</h2>"
        f"<ul class='tx-list'><li><strong>Regime Regular v{_esc(reg.get('version') or '1.7.3')} (ativo em produção):</strong> commit <code>{_esc(reg.get('commit'))}</code> — SQLite verificada: <code>{_esc(db_sha)}</code></li>"
        f"<li><strong>Simples Nacional v{_esc(smp.get('version') or '1.0.2')} ({smp_label}):</strong> commit <code>{_esc(smp.get('commit'))}</code> — JAR SHA-256: <code>{_esc(smp.get('jar_sha256') or 'n/a')}</code></li>"
        f"<li><strong>Gerador DANFSe v{_esc(dan.get('version') or '1.0.0')} ({dan_label}):</strong> commit <code>{_esc(dan.get('commit'))}</code> — Binário SHA-256: <code>{_esc(dan.get('binary_sha256') or 'n/a')}</code></li></ul>"
        "<h2>Limites Conhecidos</h2>"
        "<ul class='tx-list'><li>Motores ativos em isolamento loopback: Regime Regular (NF-e 55 + simulação CBS/IBS/IS), Simples Nacional (CBS/IBS) e Gerador DANFSe PDF (NFS-e).</li>"
        "<li>CST e cClassTrib nunca são inventados ou inferidos quando ausentes no XML; itens sem classificação permanecem como <code>entrada_invalida / pendente</code>.</li>"
        "<li>Cálculos com <code>CALCULO_SIMULADO</code> ou <code>X-Warning-Dados-Simulados</code> exibem obrigatoriamente marca d'água <strong>SIMULACAO / RESULTADO PARCIAL</strong> em relatórios PDF e telas.</li>"
        "<li>Todos os resultados exigem revisão por contador ou advogado tributarista habilitado antes de uso fiscal ou jurídico definitivo (não homologado pela RFB).</li></ul>"
        "</div>"
    )
    return render_shell("Fontes e Limites", body, active_nav="fontes")


def render_workspace_shell(org_name: str = "Workspace GAIA TAX") -> str:
    body = f"""
    <div id="tx-en-workspace-banner" class="tx-banner tx-banner-legal" role="note" style="display:none">
      <strong>Workspace available in Portuguese:</strong> GAIA TAX fiscal workspace operates in Portuguese (Brazilian NF-e / CBS / IBS / IS terminology). Commercial plans and billing in English use USD via Stripe (from US$ 9.90/month). Not certified by Receita Federal.
    </div>
    <script>(function(){{if((document.documentElement.lang||'').toLowerCase().indexOf('en')===0||new URLSearchParams(location.search).get('lang')==='en'){{var b=document.getElementById('tx-en-workspace-banner');if(b)b.style.display='block';}}}})();</script>
    <section class="tx-card" style="margin-bottom:18px;">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <span class="tx-badge">Regime Regular · Simples Nacional · DANFSe</span>
          <h1 style="margin:8px 0 4px;font-size:1.8rem;">{_esc(org_name)}</h1>
          <p id="tx-user-line" class="tx-muted">Verificando sessão autenticada...</p>
        </div>
        <div class="tx-actions">
          <a href="/tax/planos" class="tx-btn tx-btn-secondary">Ver Planos</a>
        </div>
      </div>
    </section>

    <section id="tx-auth-gate" class="tx-card hidden">
      <p id="tx-selected-plan-banner" class="tx-badge hidden" style="margin-bottom:10px;"></p>
      <h2>Entre na sua conta GAIA para assinar e acessar o Workspace</h2>
      <p class="tx-muted">O GAIA TAX utiliza a mesma conta verificada da Área do Cliente para isolar suas organizações, CNPJs, assinaturas no Mercado Pago e XMLs NF-e 55 com segurança.</p>
      <form id="tx-inline-login-form" class="tx-form-grid" style="margin-top:12px;">
        <div><label for="tx-login-email">E-mail da conta GAIA</label><input id="tx-login-email" type="email" autocomplete="email" required placeholder="seu@email.com.br" /></div>
        <div><label for="tx-login-pass">Senha (12+ caracteres)</label><input id="tx-login-pass" type="password" autocomplete="current-password" required minlength="12" placeholder="••••••••••••" /></div>
      </form>
      <p id="tx-login-status" class="tx-muted" role="status" aria-live="polite" style="margin-top:8px;"></p>
      <div class="tx-actions" style="justify-content:flex-start;margin-top:12px;flex-wrap:wrap;gap:10px;">
        <button id="tx-login-btn" type="submit" form="tx-inline-login-form">Entrar e Continuar para Assinatura</button>
        <a href="/cadastro.html" class="tx-btn tx-btn-secondary">Criar conta gratuita</a>
      </div>
      <div class="tx-auth-divider" style="display:flex;align-items:center;gap:10px;margin:14px 0;color:var(--tx-muted);font-size:0.84rem;">
        <span style="flex:1;height:1px;background:var(--tx-border);"></span><span>ou</span><span style="flex:1;height:1px;background:var(--tx-border);"></span>
      </div>
      <div class="tx-actions" style="justify-content:flex-start;gap:12px;flex-wrap:wrap;align-items:center;">
        <a href="/api/auth/google/start?next=/tax/app" class="tx-btn tx-btn-secondary" style="gap:8px;">Continuar com Google</a>
        <a href="/recuperar.html" style="font-size:0.88rem;">Esqueci minha senha</a>
        <a href="/cliente.html" style="font-size:0.88rem;opacity:0.85;">Área do Cliente</a>
      </div>
    </section>

    <div id="tx-app-shell" class="hidden">
      <section class="tx-card" style="margin-bottom:16px;">
        <div class="tx-form-grid">
          <div>
            <label for="tx-org-select">Organização / Escritório ativo</label>
            <select id="tx-org-select"></select>
          </div>
          <div>
            <label for="tx-new-org-name">Ou criar nova organização</label>
            <input id="tx-new-org-name" maxlength="120" placeholder="Ex.: Silva Contabilidade LTDA" />
          </div>
          <div>
            <label for="tx-new-org-kind">Perfil</label>
            <select id="tx-new-org-kind">
              <option value="escritorio_contabil">Escritório Contábil</option>
              <option value="advocacia_tributaria">Advocacia Tributária</option>
              <option value="empresa">Departamento Fiscal / Empresa</option>
              <option value="autonomo">Contador / Consultor Autônomo</option>
            </select>
          </div>
          <div>
            <label for="tx-new-org-uf">UF</label>
            <select id="tx-new-org-uf">
              <option value="SP">SP</option><option value="RJ">RJ</option><option value="MG">MG</option><option value="PR">PR</option>
              <option value="RS">RS</option><option value="SC">SC</option><option value="BA">BA</option><option value="DF">DF</option>
              <option value="GO">GO</option><option value="CE">CE</option><option value="PE">PE</option><option value="ES">ES</option>
              <option value="AM">AM</option><option value="PA">PA</option><option value="MT">MT</option><option value="MS">MS</option>
              <option value="MA">MA</option><option value="PB">PB</option><option value="RN">RN</option><option value="AL">AL</option>
              <option value="PI">PI</option><option value="SE">SE</option><option value="RO">RO</option><option value="TO">TO</option>
              <option value="AC">AC</option><option value="AP">AP</option><option value="RR">RR</option>
            </select>
          </div>
        </div>
        <div class="tx-actions" style="justify-content:flex-start;margin-top:12px;">
          <button id="tx-create-org-btn" type="button">Criar Organização</button>
          <button id="tx-refresh-btn" type="button" class="secondary">Atualizar Dados</button>
        </div>
        <div id="tx-quota-kpis" class="tx-kpi-row"></div>
      </section>

      <div class="tx-banner tx-banner-warn" role="alert">
        <strong>Separação de Resultados:</strong> Totais <em>CALCULADO</em> e <em>CALCULO_SIMULADO</em> são apresentados em quadros distintos e exigem revisão profissional.
      </div>

      <nav class="tx-tabs" role="tablist">
        <button type="button" class="tx-tab active" data-tab="planos">1. Planos &amp; Assinatura</button>
        <button type="button" class="tx-tab" data-tab="empresas">2. Empresas &amp; Equipe (RBAC)</button>
        <button type="button" class="tx-tab" data-tab="simulador">3. Simulador CBS/IBS/IS</button>
        <button type="button" class="tx-tab" data-tab="xml">4. Auditoria XML NF-e 55 &amp; PDF</button>
        <button type="button" class="tx-tab" data-tab="catalogo">5. Fundamentação Legal &amp; NCM</button>
        <button type="button" class="tx-tab" data-tab="chat">6. Chat IA em Tempo Real</button>
        <button type="button" class="tx-tab" data-tab="simples">7. Simples Nacional (RTC)</button>
        <button type="button" class="tx-tab" data-tab="danfse">8. Gerador DANFSe (PDF)</button>
      </nav>

      <p id="tx-status-line" class="tx-muted" role="status" aria-live="polite"></p>

      <section id="panel-planos" class="tx-panel active">
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Assinar ou alterar plano oficial (Mercado Pago)</h3>
          <p class="tx-muted">Ao clicar em Assinar, o pedido é registrado com aceite de termos e você será direcionado ao checkout oficial do Mercado Pago.</p>
          <div class="tx-form-grid" style="margin:12px 0;">
            <div>
              <label for="tx-payer-email">E-mail do pagador no Mercado Pago (para recibo e assinatura)</label>
              <input id="tx-payer-email" type="email" autocomplete="email" required placeholder="financeiro@suacontabilidade.com.br" />
            </div>
          </div>
          <label style="display:flex;align-items:flex-start;gap:10px;color:var(--tx-text);font-weight:500;">
            <input id="tx-accept-terms" type="checkbox" style="width:18px;height:18px;margin-top:3px;" />
            <span>Declaro ter lido e aceito os <a href="/tax/termos" data-tx-legal="termos">Termos de Uso (v.2026-12-13)</a> e a <a href="/tax/privacidade" data-tx-legal="privacidade">Política de Privacidade (LGPD)</a>, ciente de que o GAIA TAX utiliza motor open-source MIT da Receita Federal, não é homologado pela RFB e exige revisão por profissional habilitado. <button type="button" class="secondary" data-tx-legal="termos" style="padding:4px 12px;min-height:30px;font-size:0.82rem;margin-left:6px;">Ler termos por escrito</button></span>
          </label>
          <div id="tx-checkout-feedback" class="tx-banner tx-banner-warn hidden" style="margin-top:14px;"></div>
          <div id="tx-plans-grid" class="tx-grid-5" style="margin-top:14px;"></div>
        </div>
        <div class="tx-card">
          <h3>Histórico de Pedidos &amp; Assinaturas</h3>
          <div id="tx-orders-wrap" class="tx-table-wrap"></div>
        </div>
      </section>

      <section id="panel-empresas" class="tx-panel">
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Cadastrar CNPJ na Carteira</h3>
          <form id="tx-company-form" class="tx-form-grid">
            <div><label for="tx-comp-cnpj">CNPJ (numérico ou alfanumérico)</label><input id="tx-comp-cnpj" required placeholder="00000000000191" /></div>
            <div><label for="tx-comp-name">Razão Social</label><input id="tx-comp-name" required minlength="2" maxlength="160" placeholder="Empresa Exemplo LTDA" /></div>
            <div><label for="tx-comp-uf">UF</label><input id="tx-comp-uf" required maxlength="2" value="SP" /></div>
            <div><label for="tx-comp-mun">Código Município IBGE (7 dígitos)</label><input id="tx-comp-mun" required pattern="[0-9]{{7}}" value="3550308" /></div>
          </form>
          <div style="margin-top:12px;"><button type="submit" form="tx-company-form">Adicionar CNPJ</button></div>
        </div>
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>CNPJs da Organização</h3>
          <div id="tx-companies-list"></div>
        </div>
        <div class="tx-card">
          <h3>Equipe &amp; Permissões RBAC</h3>
          <p class="tx-muted">Gerencie os membros da organização conforme o limite de usuários do plano contratado (papéis: leitor, analista, revisor, financeiro, gestor).</p>
          <form id="tx-member-form" class="tx-form-grid">
            <div><label for="tx-mem-subject">UUID da Conta GAIA (account_subject)</label><input id="tx-mem-subject" required placeholder="xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx" /></div>
            <div><label for="tx-mem-role">Papel RBAC</label><select id="tx-mem-role"><option value="analista">Analista</option><option value="revisor">Revisor</option><option value="financeiro">Financeiro</option><option value="gestor">Gestor</option><option value="leitor">Leitor</option></select></div>
            <div><label for="tx-mem-status">Status</label><select id="tx-mem-status"><option value="active">Ativo</option><option value="revoked">Revogado</option></select></div>
          </form>
          <div style="margin-top:12px;"><button type="submit" form="tx-member-form">Adicionar / Atualizar Membro</button></div>
          <div id="tx-members-list" class="tx-table-wrap" style="margin-top:12px;"></div>
        </div>
      </section>

      <section id="panel-simulador" class="tx-panel">
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Simulação Manual Regime Regular (Motor RTC 1.7.3)</h3>
          <form id="tx-sim-form" class="tx-form-grid">
            <div><label for="tx-sim-company">Empresa da carteira</label><select id="tx-sim-company" required></select></div>
            <div><label for="tx-sim-date">Data/Hora Fato Gerador (ISO com fuso)</label><input id="tx-sim-date" required value="2026-10-20T10:00:00-03:00" /></div>
            <div><label for="tx-sim-uf">UF Destino/Operação</label><input id="tx-sim-uf" required maxlength="2" value="SP" /></div>
            <div><label for="tx-sim-mun">Município IBGE (7 dígitos)</label><input id="tx-sim-mun" required value="3550308" /></div>
            <div><label for="tx-sim-ncm">NCM (8 dígitos)</label><input id="tx-sim-ncm" required value="84713012" /></div>
            <div><label for="tx-sim-cst">CST (3 dígitos)</label><input id="tx-sim-cst" required value="000" /></div>
            <div><label for="tx-sim-cclass">cClassTrib (6 dígitos)</label><input id="tx-sim-cclass" required value="000001" /></div>
            <div><label for="tx-sim-bc">Base de Cálculo (R$)</label><input id="tx-sim-bc" type="number" step="0.01" min="0.01" required value="1000.00" /></div>
            <div><label for="tx-sim-qty">Quantidade</label><input id="tx-sim-qty" type="number" step="0.0001" min="0.0001" required value="1" /></div>
            <div><label for="tx-sim-mode">Modo RTC</label><select id="tx-sim-mode"><option value="observabilidade">Observabilidade (aceita simulação)</option><option value="integral">Integral (estrito)</option></select></div>
            <div><label for="tx-sim-rate-cbs">Alíquota CBS % (2027+)</label><input id="tx-sim-rate-cbs" type="number" step="0.01" min="0" value="0.90" /></div>
            <div><label for="tx-sim-rate-ibs-uf">IBS Estadual % (2027+)</label><input id="tx-sim-rate-ibs-uf" type="number" step="0.01" min="0" value="0.10" /></div>
            <div><label for="tx-sim-rate-ibs-mun">IBS Municipal % (2027+)</label><input id="tx-sim-rate-ibs-mun" type="number" step="0.01" min="0" value="0.00" /></div>
          </form>
          <div style="margin-top:12px;"><button type="submit" form="tx-sim-form">Executar Simulação CBS / IBS / IS</button></div>
        </div>
        <div id="tx-sim-result" class="tx-card hidden"></div>
      </section>

      <section id="panel-xml" class="tx-panel">
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Auditoria Fiscal em Lote — XML NF-e Modelo 55</h3>
          <p class="tx-muted">Envie até 25 arquivos <code>.xml</code> (até 5 MB por lote HTTPS). O motor valida segurança XXE, calcula item a item e aponta diferenças em relação ao XML declarado.</p>
          <div class="tx-form-grid">
            <div><label for="tx-xml-company">Empresa</label><select id="tx-xml-company"></select></div>
            <div><label for="tx-xml-mode">Modo</label><select id="tx-xml-mode"><option value="observabilidade">Observabilidade</option><option value="integral">Integral</option></select></div>
            <div><label for="tx-xml-files">Arquivos XML NF-e 55</label><input id="tx-xml-files" type="file" accept=".xml" multiple /></div>
          </div>
          <div style="margin-top:12px;"><button id="tx-xml-upload-btn" type="button">Enviar e Auditar XMLs</button></div>
        </div>
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Execuções &amp; Auditorias Recentes</h3>
          <div id="tx-runs-wrap" class="tx-table-wrap"></div>
        </div>
        <div id="tx-run-detail" class="tx-card hidden"></div>
      </section>

      <section id="panel-catalogo" class="tx-panel">
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Consulta Oficial RFB RTC 1.7.3 — NCM · cClassTrib · Fundamentação Legal</h3>
          <p class="tx-muted">Consultas executadas diretamente na base local offline da Receita Federal (Licença MIT).</p>
          <div class="tx-form-grid">
            <div><label for="tx-cat-date">Data de Vigência</label><input id="tx-cat-date" value="2026-10-20" /></div>
            <div><label for="tx-cat-ncm">Consultar NCM (8 dígitos)</label><input id="tx-cat-ncm" value="84713012" maxlength="8" placeholder="84713012" /></div>
            <div><label for="tx-cat-q">Filtro Texto / CST / cClassTrib</label><input id="tx-cat-q" placeholder="Ex.: 000001, integralmente, alimentos..." /></div>
          </div>
          <div class="tx-actions" style="justify-content:flex-start;margin-top:12px;">
            <button id="tx-cat-ncm-btn" type="button">Consultar NCM</button>
            <button id="tx-cat-class-btn" type="button" class="secondary">Listar cClassTrib CBS/IBS</button>
            <button id="tx-cat-legal-btn" type="button" class="secondary">Fundamentações Legais</button>
          </div>
        </div>
        <div id="tx-cat-result" class="tx-card hidden"></div>
      </section>

      <section id="panel-chat" class="tx-panel">
        <div class="tx-card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
            <h3>Chat em Tempo Real com Agentes IA (Ollama qwen3:8b + GUARDIAN)</h3>
            <span class="tx-badge tx-badge-ok">Chat Liberado após Cadastro • Entrega/Auditoria após Pagamento</span>
          </div>
          <p class="tx-muted">Converse em tempo real com os agentes IA para tirar dúvidas, planejar escopo e escolher o plano ideal. Simulações fiscais, auditorias XML NF-e 55 e entregas técnicas são liberadas automaticamente após a confirmação do pagamento.</p>
          <div id="tx-chat-thread" class="tx-chat-thread" aria-live="polite">
            <div class="tx-chat-msg tx-chat-msg-bot">
              <div class="tx-chat-meta">GUARDIAN · Chat consultivo ativo</div>
              <div>Olá! O chat em tempo real já está liberado para você após o cadastro. Selecione um agente IA abaixo e envie sua dúvida sobre Reforma Tributária, GAIA TAX ou escopo de projeto.</div>
            </div>
          </div>
          <form id="tx-chat-form" style="margin-top:12px;">
            <div class="tx-form-grid" style="margin-bottom:10px;">
              <div>
                <label for="tx-chat-agent">Agente IA</label>
                <select id="tx-chat-agent">
                  <option value="TAX">GAIA TAX — Inteligência Tributária</option>
                  <option value="HUNTER">GAIA HUNTER — Qualificação</option>
                  <option value="SALES">GAIA SALES — Planos &amp; Proposta Comercial</option>
                  <option value="QUALITY">GAIA QUALITY — Revisão &amp; QA</option>
                  <option value="SUPPORT">GAIA SUPPORT — Atendimento</option>
                  <option value="CREATIVE">GAIA CREATIVE — Editorial &amp; Design</option>
                  <option value="DEVELOPER">GAIA DEVELOPER — Arquitetura &amp; Código</option>
                </select>
              </div>
            </div>
            <label for="tx-chat-prompt">Sua mensagem para a IA</label>
            <textarea id="tx-chat-prompt" rows="3" maxlength="2000" required placeholder="Ex.: Tenho 30 CNPJs no Lucro Real e preciso auditar XML NF-e 55. Qual plano atende?"></textarea>
            <div class="tx-actions" style="justify-content:flex-start;margin-top:10px;">
              <button id="tx-chat-send" type="submit">Enviar Mensagem</button>
              <button id="tx-chat-clear" type="button" class="secondary">Limpar Conversa</button>
            </div>
          </form>
        </div>
      </section>

      <section id="panel-simples" class="tx-panel">
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Simulador RTC Simples Nacional 1.0.2 (NT 2026.005 — Offline RFB V0074)</h3>
          <p class="tx-muted">Cálculo assistido e não-assistido de CBS/IBS no Simples Nacional em base local sincronizada com a Receita Federal.</p>
          <div class="tx-form-grid">
            <div><label for="tx-sn-data">Data do Fato Gerador</label><input id="tx-sn-data" value="2027-03-15" placeholder="YYYY-MM-DD" /></div>
            <div><label for="tx-sn-tpdoc">Documento (tpDoc)</label><select id="tx-sn-tpdoc"><option value="55">55 — NF-e</option><option value="65">65 — NFC-e</option></select></div>
            <div><label for="tx-sn-crt">CRT Emitente</label><select id="tx-sn-crt"><option value="1">1 — Simples Nacional</option><option value="2">2 — Excesso Sublimite</option><option value="3">3 — Normal (Apuração por fora)</option></select></div>
            <div><label for="tx-sn-regime">tpRegimeIBSCBS (Opcional CRT=3)</label><select id="tx-sn-regime"><option value="">Padrão / Não aplicável</option><option value="2">2 — Apuração por fora</option></select></div>
            <div><label for="tx-sn-modo">Modo de Cálculo</label><select id="tx-sn-modo"><option value="assistido">Assistido (/simples/simulate)</option><option value="nao-assistido">Não-Assistido (/simples/simulate-nao-assistido)</option></select></div>
            <div><label for="tx-sn-ativ">Atividade Simples (cAtivSN)</label><input id="tx-sn-ativ" list="tx-sn-ativ-list" value="01" maxlength="4" placeholder="01" /><datalist id="tx-sn-ativ-list"></datalist></div>
            <div><label for="tx-sn-classtrib">cClassTrib (6 dígitos)</label><input id="tx-sn-classtrib" value="000001" maxlength="6" placeholder="000001" /></div>
            <div><label for="tx-sn-ncm">NCM (8 dígitos)</label><input id="tx-sn-ncm" value="22030000" maxlength="8" placeholder="22030000" /></div>
            <div><label for="tx-sn-base">Base de Cálculo (R$)</label><input id="tx-sn-base" value="1000.00" placeholder="1000.00" /></div>
            <div><label for="tx-sn-vis">Valor IS (vIS)</label><input id="tx-sn-vis" value="0.00" placeholder="0.00" /></div>
            <div><label for="tx-sn-pibssn">Alíquota pIBSSN (%)</label><input id="tx-sn-pibssn" value="1.25" placeholder="1.25" /></div>
            <div><label for="tx-sn-pcbssn">Alíquota pCBSSN (%)</label><input id="tx-sn-pcbssn" value="2.75" placeholder="2.75" /></div>
          </div>
          <div class="tx-actions" style="justify-content:flex-start;margin-top:12px;">
            <button id="tx-sn-run-btn" type="button">Simular Simples Nacional 1.0.2</button>
            <button id="tx-sn-ativ-btn" type="button" class="secondary">Consultar Atividades RFB</button>
          </div>
        </div>
        <div id="tx-sn-result" class="tx-card hidden"></div>
      </section>

      <section id="panel-danfse" class="tx-panel">
        <div class="tx-card" style="margin-bottom:16px;">
          <h3>Gerador Oficial DANFSe PDF 1.0.0 (NFS-e Padrão Nacional)</h3>
          <p class="tx-muted">Envie ou cole o XML da NFS-e Padrão Nacional para gerar o PDF oficial offline via motor Go 1.27.1 em loopback privado.</p>
          <div class="tx-form-grid">
            <div><label for="tx-danfse-file">Arquivo XML NFS-e (.xml)</label><input id="tx-danfse-file" type="file" accept=".xml" /></div>
            <div><label for="tx-danfse-canhoto">Exibir Canhoto</label><select id="tx-danfse-canhoto"><option value="true">Sim (true)</option><option value="false">Não (false)</option></select></div>
            <div><label for="tx-danfse-stc">Sobrescrever cStat (Opcional)</label><select id="tx-danfse-stc"><option value="">Padrão do XML</option><option value="100">100 — Autorizada</option><option value="101">101 — Cancelada</option><option value="102">102 — Substituída</option></select></div>
          </div>
          <div style="margin-top:12px;">
            <label for="tx-danfse-xml">Conteúdo XML da NFS-e</label>
            <textarea id="tx-danfse-xml" rows="8" placeholder="Cole aqui o XML da NFS-e Padrão Nacional (&lt;NFSe ...&gt;) ou carregue um arquivo .xml acima..."></textarea>
          </div>
          <div class="tx-actions" style="justify-content:flex-start;margin-top:12px;">
            <button id="tx-danfse-btn" type="button">Gerar PDF DANFSe Oficial (Motor 1.0.0)</button>
          </div>
        </div>
        <div id="tx-danfse-result" class="tx-card hidden"></div>
      </section>
    </div>
    """
    return render_shell("Workspace", body, active_nav="app", include_app_js=True)


def render_retorno_page(status_label: str, order_ref: str = "") -> str:
    body = (
        "<h1>Retorno de Pagamento GAIA TAX</h1>"
        f"<div class='tx-card'><p><strong>Situação informada:</strong> <span class='tx-badge'>{_esc(status_label)}</span></p>"
        f"<p><strong>Referência:</strong> <code>{_esc(order_ref or 'aguardando reconciliação')}</code></p>"
        "<p class='tx-muted'>Clique abaixo para retornar ao Workspace e sincronizar automaticamente a liberação da sua assinatura com o Mercado Pago.</p>"
        "<div class='tx-actions' style='justify-content:flex-start;margin-top:10px;'>"
        "<a href='/tax/app?reconcile=1' class='tx-btn'>Voltar e Ativar Workspace GAIA TAX</a>"
        "<a href='/tax/planos' class='tx-btn tx-btn-secondary'>Ver Planos</a></div></div>"
    )
    return render_shell("Retorno de Pagamento", body, active_nav="planos")


def render_admin_precos(catalog: dict[str, Any]) -> str:
    rows = []
    for p in catalog.get("products") or []:
        rows.append(
            f"<tr><td><code>{_esc(p['sku'])}</code></td><td>{_esc(p['display_name'])}</td>"
            f"<td>{'SIM' if p['sale_enabled'] else 'NÃO'}</td><td>v{_esc(p['current_published_version'])}</td></tr>"
        )
    vers = []
    for v in catalog.get("versions") or []:
        vers.append(
            f"<tr><td><code>{_esc(v['sku'])}</code></td><td>v{_esc(v['version_no'])}</td>"
            f"<td>{_esc(_fmt_brl(v['cents']))}</td><td><code>{_esc(v['effective_at'])}</code></td></tr>"
        )
    drafts = []
    for d in catalog.get("drafts") or []:
        pub_btn = (
            f'<button type="button" class="tx-admin-pub-btn" data-draft-id="{_esc(d["id"])}">Publicar Agora</button>'
            if d["status"] == "draft"
            else f'<span class="tx-badge">{_esc(d["status"])}</span>'
        )
        drafts.append(
            f"<tr><td><code>{_esc(d['id'])}</code></td><td>{_esc(d['sku'])}</td>"
            f"<td>{_esc(_fmt_brl(d['cents']))}</td><td>{pub_btn}</td></tr>"
        )

    body = (
        "<h1>Backoffice de Preços GAIA TAX</h1>"
        "<p id='tx-status-line' class='tx-muted' role='status'></p>"
        "<div class='tx-card' style='margin-bottom:16px;'><h2>Criar Novo Rascunho de Preço</h2>"
        "<form id='tx-admin-draft-form' class='tx-form-grid'>"
        "<div><label for='tx-ad-sku'>SKU</label><select id='tx-ad-sku'>"
        "<option value='tax_individual'>tax_individual</option><option value='tax_contador'>tax_contador</option>"
        "<option value='tax_advocacia'>tax_advocacia</option><option value='tax_escritorio'>tax_escritorio</option>"
        "<option value='tax_empresarial'>tax_empresarial</option></select></div>"
        "<div><label for='tx-ad-cents'>Valor (centavos BRL)</label><input id='tx-ad-cents' type='number' min='100' value='9990' required /></div>"
        "<div><label for='tx-ad-reason'>Motivo auditável</label><input id='tx-ad-reason' minlength='5' required value='Atualização comercial autorizada' /></div>"
        "<div><label for='tx-ad-limits'>Limites JSON</label><input id='tx-ad-limits' required value='{\"cnpjs\":10,\"usuarios\":3,\"xml_ciclo\":300,\"manuais_ciclo\":300}' /></div>"
        "</form><div style='margin-top:12px;'><button type='submit' form='tx-admin-draft-form'>Criar Rascunho</button></div></div>"
        f"<div class='tx-card' style='margin-bottom:16px;'><h2>Produtos Fechados</h2><div class='tx-table-wrap'><table class='tx-table'><thead><tr><th>SKU</th><th>Plano</th><th>Venda Ativa</th><th>Versão</th></tr></thead><tbody>{''.join(rows)}</tbody></table></div></div>"
        f"<div class='tx-card' style='margin-bottom:16px;'><h2>Versões Imutáveis Publicadas</h2><div class='tx-table-wrap'><table class='tx-table'><thead><tr><th>SKU</th><th>Versão</th><th>Valor</th><th>Vigência</th></tr></thead><tbody>{''.join(vers)}</tbody></table></div></div>"
        f"<div class='tx-card'><h2>Rascunhos</h2><div class='tx-table-wrap'><table class='tx-table'><thead><tr><th>ID</th><th>SKU</th><th>Valor</th><th>Ação</th></tr></thead><tbody>{''.join(drafts)}</tbody></table></div></div>"
    )
    return render_shell("Admin Preços", body, active_nav="tax", include_app_js=True)


def render_admin_operacao(flags_dict: dict[str, Any], rtc_health: dict[str, Any], ufs_count: int) -> str:
    flag_items = "".join(
        f"<tr><td><code>{_esc(k)}</code></td><td><span class='tx-badge {'tx-badge-ok' if v is True else ''}'>{_esc(v)}</span></td></tr>"
        for k, v in flags_dict.items()
    )
    body = (
        "<h1>Backoffice Operacional &amp; Prospecção Nacional (27 UFs)</h1>"
        "<div class='tx-actions' style='justify-content:flex-start;margin-bottom:16px;'>"
        "<a class='tx-btn' href='/admin/tax/whatsapp'>Configurar Token Admin WhatsApp &amp; Automação</a>"
        "<a class='tx-btn tx-btn-secondary' href='/admin/tax/precos'>Preços GAIA TAX</a>"
        "<a class='tx-btn tx-btn-secondary' href='/admin.html'>Painel Admin Geral</a>"
        "</div>"
        "<div class='tx-grid'>"
        f"<div class='tx-card'><h2>Flags Fail-Closed</h2><div class='tx-table-wrap'><table class='tx-table'><tbody>{flag_items}</tbody></table></div></div>"
        f"<div class='tx-card'><h2>Motor RTC Local (Offline 127.0.0.1)</h2><pre class='tx-pre'>{_esc(json.dumps(rtc_health, indent=2, ensure_ascii=False))}</pre>"
        f"<p class='tx-muted'>Cobertura geográfica configurada: <strong>{ufs_count}/27 UFs</strong>.</p></div>"
        "</div>"
        "<div id='tx-admin-prosp-root' class='tx-card'><h2>Prospecção Nacional B2B &amp; Outreach em Tempo Real</h2><p class='tx-muted'>Carregando métricas nacionais...</p></div>"
    )
    return render_shell("Admin Operação", body, active_nav="tax", include_app_js=True)


def render_admin_whatsapp() -> str:
    body = """
    <section class="tx-card" style="margin-bottom:16px;">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <span class="tx-badge">Cofre Administrativo · Meta WhatsApp Business Cloud API</span>
          <h1 style="margin:8px 0 4px;font-size:1.7rem;">Token Administrador do WhatsApp &amp; Automação de Prospecção</h1>
          <p class="tx-muted">Salve o Token da Meta com criptografia em trânsito (HTTPS) e armazenamento isolado em servidor (<code>chmod 0600</code>), sem expor segredos no chat ou em HTML.</p>
        </div>
        <div class="tx-actions">
          <a href="/admin/tax/operacao" class="tx-btn tx-btn-secondary">Operação Nacional</a>
          <a href="/admin.html" class="tx-btn tx-btn-secondary">Painel Admin</a>
        </div>
      </div>
    </section>

    <section id="tx-wa-auth-gate" class="tx-card hidden">
      <h2>Autenticação de Administrador Obrigatória</h2>
      <p class="tx-muted">Acesso restrito a contas autorizadas em <code>gaia_portal_v1.admin_principals</code>.</p>
      <form id="tx-wa-login-form" class="tx-form-grid" style="margin-top:12px;">
        <div><label for="tx-wa-login-email">E-mail Administrador</label><input id="tx-wa-login-email" type="email" required placeholder="admin@lamayoai.com" /></div>
        <div><label for="tx-wa-login-pass">Senha</label><input id="tx-wa-login-pass" type="password" required minlength="12" placeholder="••••••••••••" /></div>
      </form>
      <p id="tx-wa-login-status" class="tx-muted" role="status" aria-live="polite" style="margin-top:8px;"></p>
      <div class="tx-actions" style="justify-content:flex-start;margin-top:12px;">
        <button id="tx-wa-login-btn" type="submit" form="tx-wa-login-form">Autenticar Administrador</button>
      </div>
    </section>

    <div id="tx-wa-admin-shell" class="hidden">
      <div id="tx-wa-kpis" class="tx-kpi-row"></div>

      <section class="tx-card" style="margin-bottom:16px;">
        <h2>URL Pública do Webhook Oficial (Meta for Developers)</h2>
        <p class="tx-muted">Cadastre esta URL exata e o mesmo <strong>Verify Token</strong> na seção <em>WhatsApp &gt; Configuration &gt; Webhook</em> do seu App na Meta (assine o campo <code>messages</code>):</p>
        <div class="tx-form-grid">
          <div>
            <label for="tx-wa-webhook-url">Callback URL Oficial</label>
            <input id="tx-wa-webhook-url" type="text" readonly value="https://gaia.lamayoai.com/api/tax/v1/webhooks/whatsapp" />
          </div>
          <div>
            <label for="tx-wa-bridge-badge">Status do Bridge Local (127.0.0.1:8096)</label>
            <input id="tx-wa-bridge-badge" type="text" readonly value="Verificando..." />
          </div>
        </div>
      </section>

      <section class="tx-card" style="margin-bottom:16px;">
        <h2>Disparo Manual &amp; Controle de Envio WhatsApp B2B</h2>
        <p id="tx-wa-dispatch-status" class="tx-muted" role="status" aria-live="polite" style="margin-bottom:12px;"></p>
        <div class="tx-form-grid">
          <div>
            <label for="tx-wa-batch-limit">Quantidade por lote manual (1 a 20)</label>
            <input id="tx-wa-batch-limit" type="number" min="1" max="20" value="5" />
          </div>
          <div>
            <label for="tx-wa-test-phone">Teste para 1 número (opcional, com DDI+DDD)</label>
            <input id="tx-wa-test-phone" type="tel" inputmode="numeric" placeholder="Ex.: 5521999999999" />
          </div>
        </div>
        <div class="tx-actions" style="justify-content:flex-start;margin-top:16px;">
          <button id="tx-wa-dispatch-btn" type="button">Disparar Lote WhatsApp Agora</button>
          <button id="tx-wa-send-test-btn" type="button" class="secondary">Enviar Template de Teste</button>
        </div>
        <small class="tx-muted" style="display:block;margin-top:10px;">Respeita o limite diário configurado, opt-out (&quot;PARAR&quot;), deduplicação e exige template com status APPROVED na Meta.</small>
      </section>

      <section class="tx-card">
        <h2>Credenciais da Meta Cloud API &amp; Prospecção Autônoma</h2>
        <p id="tx-wa-status" class="tx-muted" role="status" aria-live="polite"></p>
        <form id="tx-wa-config-form" autocomplete="off">
          <div class="tx-form-grid">
            <div>
              <label for="tx-wa-access-token">Access Token (System User / Administrador Meta)</label>
              <input id="tx-wa-access-token" type="password" autocomplete="new-password" placeholder="EAA..." />
              <small id="tx-wa-token-hint" class="tx-muted">Deixe em branco para manter o token atual salvo.</small>
            </div>
            <div>
              <label for="tx-wa-phone-id">Phone Number ID (ID numérico do número na Meta)</label>
              <input id="tx-wa-phone-id" type="text" inputmode="numeric" placeholder="Ex.: 123456789012345" />
            </div>
            <div>
              <label for="tx-wa-verify-token">Webhook Verify Token (Meta Challenge)</label>
              <input id="tx-wa-verify-token" type="text" autocomplete="off" placeholder="Clique em Gerar Token Aleatório" />
              <small id="tx-wa-vtoken-hint" class="tx-muted"></small>
            </div>
            <div>
              <label for="tx-wa-app-secret">App Secret (opcional — valida X-Hub-Signature-256)</label>
              <input id="tx-wa-app-secret" type="password" autocomplete="new-password" placeholder="App Secret da Meta" />
              <small id="tx-wa-secret-hint" class="tx-muted"></small>
            </div>
            <div>
              <label for="tx-wa-waba-id">WhatsApp Business Account ID (WABA ID, opcional)</label>
              <input id="tx-wa-waba-id" type="text" inputmode="numeric" placeholder="Opcional" />
            </div>
            <div>
              <label for="tx-wa-template-name">Nome do Template Aprovado na Meta (disparo ativo B2B)</label>
              <input id="tx-wa-template-name" type="text" placeholder="Ex.: gaia_tax_apresentacao_b2b" />
            </div>
            <div>
              <label for="tx-wa-template-lang">Idioma do Template</label>
              <input id="tx-wa-template-lang" type="text" value="pt_BR" />
            </div>
            <div>
              <label for="tx-wa-daily-cap">Limite Diário de Disparos Ativos WhatsApp</label>
              <input id="tx-wa-daily-cap" type="number" min="1" max="200" value="20" />
            </div>
          </div>
          <label style="display:flex;align-items:flex-start;gap:10px;color:var(--tx-text);font-weight:500;margin-top:14px;">
            <input id="tx-wa-auto-prosp" type="checkbox" style="width:18px;height:18px;margin-top:3px;" />
            <span>Ativar disparo ativo autônomo de prospecção B2B via template aprovado (com opt-out automático por "parar" e captura de leads inbound 24h)</span>
          </label>
          <div class="tx-actions" style="justify-content:flex-start;margin-top:16px;">
            <button id="tx-wa-save-btn" type="submit">Salvar Credenciais com Segurança</button>
            <button id="tx-wa-gen-vtok-btn" type="button" class="secondary">Gerar Verify Token Aleatório</button>
            <button id="tx-wa-test-btn" type="button" class="secondary">Testar Conexão Meta Graph API</button>
          </div>
        </form>
      </section>
    </div>
    """
    return render_shell("Admin WhatsApp Meta API", body, active_nav="tax", include_app_js=True)


def render_legal_doc(kind: str) -> str:
    if kind == "privacidade":
        article = """
        <article id="tx-legal-doc-article" class="tx-card">
          <span class="tx-badge tx-badge-ok">Conformidade LGPD · Lei nº 13.709/2018 · Versão 2026-12-13</span>
          <h1 style="margin-top:10px;">Política de Privacidade e Proteção de Dados — GAIA TAX &amp; GAIA NEMISIS</h1>
          <h2>1. Controladora e Encarregado (DPO)</h2>
          <p>O tratamento de dados no <strong>GAIA TAX</strong>, <strong>GAIA NEMISIS</strong> e <strong>Pandora One</strong> (<em>gaia.lamayoai.com</em>) segue rigorosamente a <strong>LGPD (Lei nº 13.709/2018)</strong> e o <strong>Marco Civil da Internet (Lei nº 12.965/2014)</strong>. Canal do DPO/encarregado: <strong>usaesuporte@gmail.com</strong>.</p>
          <h2>2. Dados Tratados no Workspace Tributário e Assinaturas</h2>
          <ul>
            <li><strong>Conta e Autenticação:</strong> nome, e-mail, hash seguro de senha e registro de aceite dos termos.</li>
            <li><strong>Faturamento Mercado Pago:</strong> referências de pedido, SKU contratado e status validado por webhook HMAC; sem armazenamento de cartão de crédito.</li>
            <li><strong>Carteiras Fiscais (RLS PostgreSQL):</strong> CNPJs da organização, XMLs NF-e 55, simulações CBS/IBS/IS, Simples Nacional, DANFSe e dossiês PDF SHA-256 em isolamento estrito por organização.</li>
            <li><strong>Logs Legais (Art. 15, Lei nº 12.965/2014):</strong> registros de acesso protegidos pelo prazo legal de 6 meses.</li>
          </ul>
          <h2>3. IA Privada Local e Segurança</h2>
          <p>Os motores IA executam localmente em rede privada sem repasse de XMLs ou prompts para treinamento de modelos públicos externos. Recomenda-se não informar CPF, dados bancários ou senhas no chat aberto.</p>
          <h2>4. Direitos do Titular (Art. 18 da LGPD)</h2>
          <p>Confirmação, acesso, correção, portabilidade, revogação e eliminação de dados podem ser solicitadas via <strong>usaesuporte@gmail.com</strong> ou Portal do Cliente.</p>
          <p><a href="/tax/termos">Ler Termos de Uso</a> · <a href="/tax/planos">Voltar aos Planos GAIA TAX</a> · <a href="/tax/app">Ir ao Workspace</a></p>
        </article>
        """
        return render_shell("Política de Privacidade (LGPD)", article, active_nav="tax")

    article = """
    <article id="tx-legal-doc-article" class="tx-card">
      <span class="tx-badge tx-badge-ok">Documento Legal Oficial · Versão 2026-12-13</span>
      <h1 style="margin-top:10px;">Termos de Uso — GAIA TAX, GAIA NEMISIS &amp; Pandora One</h1>
      <h2>1. Objeto, Legislação Aplicável e Aceitação</h2>
      <p>Estes Termos regem a assinatura e o uso do <strong>GAIA TAX</strong>, <strong>GAIA NEMISIS</strong> e <strong>Pandora One</strong>, conforme o <strong>Código Civil (Lei nº 10.406/2002)</strong>, <strong>Marco Civil da Internet (Lei nº 12.965/2014)</strong>, <strong>CDC (Lei nº 8.078/1990)</strong> e <strong>Lei de Software (Lei nº 9.609/1998)</strong>.</p>
      <h2>2. Limites dos Planos e Developer Core / Antigravity</h2>
      <ul>
        <li><strong>Visitante e Free:</strong> até <strong>10 chamadas no total</strong> nos módulos Developer Core &amp; Antigravity em modo usuário. A cota não é diária.</li>
        <li><strong>Starter:</strong> até <strong>50 chamadas por dia</strong> nos módulos Developer Core &amp; Antigravity.</li>
        <li><strong>Pro:</strong> até <strong>150 chamadas por dia</strong> nos módulos Developer Core &amp; Antigravity.</li>
        <li><strong>Studio:</strong> até <strong>400 chamadas por dia</strong> nos módulos Developer Core &amp; Antigravity.</li>
        <li><strong>Assinantes GAIA TAX pagos:</strong> até <strong>300 chamadas por dia</strong> no Developer Core &amp; Antigravity, conforme a assinatura ativa.</li>
        <li><strong>Provedor de pagamento:</strong> Mercado Pago para contratação e cobrança em português. A liberação de recursos pagos ocorre somente após confirmação do pagamento.</li>
        <li><strong>Liberação após Pagamento:</strong> auditoria XML em lote, Simples Nacional RTC, geração de DANFSe PDF e entregas comerciais dependem de pagamento confirmado via Mercado Pago.</li>
      </ul>
      <h2>3. Sem Fidelidade e Arrependimento em 7 Dias (Art. 49 do CDC)</h2>
      <p>Assinaturas mensais sem fidelidade, com cancelamento direto no portal e direito de arrependimento de 7 dias corridos na contratação inicial à distância.</p>
      <h2>4. Transparência Fiscal MIT / RFB (Não Homologado)</h2>
      <p>Os cálculos do GAIA TAX operam sobre motores open-source MIT com referência técnica à RFB, <strong>não possuem homologação oficial da Receita Federal</strong> e <strong>exigem validação por profissional contábil ou jurídico habilitado</strong> antes de escrituração oficial.</p>
      <p><a href="/tax/privacidade">Ler Política de Privacidade (LGPD)</a> · <a href="/tax/planos">Ver Planos GAIA TAX</a> · <a href="/tax/app">Abrir Workspace</a></p>
    </article>
    """
    return render_shell("Termos de Uso", article, active_nav="tax")


def translate_en(document: str) -> str:
    """Translate public GAIA TAX HTML server-side for ?lang=en; preserve numeric prices."""
    replacements = [
        ("<strong>Planos a partir de R$ 49,90/mês</strong> — assinatura recorrente via Mercado Pago com liberação automática após confirmação de pagamento. Todos os planos pagos GAIA TAX incluem <strong>300 chamadas/dia no Developer Core &amp; Antigravity</strong> (modo usuário).", "<strong>Plans from US$ 9.90/month</strong> — recurring subscription via Stripe with automatic activation after payment confirmation. All paid GAIA TAX plans include <strong>300 calls/day in Developer Core &amp; Antigravity</strong> (user mode)."),
        ("<html lang=\"pt-BR\">", "<html lang=\"en\">"),
        ("· Inteligência Tributária", "· Tax Intelligence"),
        ("Experiência 3D", "3D Experience"),
        ("Fontes &amp; Limites", "Sources &amp; Limits"),
        ("Área do Cliente", "Customer Area"),
        ("Baixar App", "Download App"),
        ("Modo Claro", "Light Mode"),
        ("Modo Escuro", "Dark Mode"),
        ("Navegação GAIA TAX", "GAIA TAX Navigation"),
        ("Aviso Legal:", "Legal Notice:"),
        ("Produto comercial independente desenvolvido por GAIA NEMISIS sobre motor open-source da Receita Federal (Licença MIT). Não homologado pela Receita Federal; resultados exigem revisão profissional habilitada.", "Independent commercial product developed by GAIA NEMISIS on the Brazilian Federal Revenue open-source engine (MIT License). Not certified by the Brazilian Federal Revenue; results require review by a qualified professional."),
        ("Ler Termos de Uso", "Read Terms of Use"),
        ("Política de Privacidade (LGPD)", "Privacy Policy (LGPD)"),
        ("Privacidade (LGPD)", "Privacy (LGPD)"),
        ("Canais e Documentos:", "Channels and Documents:"),
        ("Termos Legais — GAIA TAX", "Legal Terms — GAIA TAX"),
        ("Fechar", "Close"),
        ("Termos de Uso", "Terms of Use"),
        ("Abrir página completa", "Open full page"),
        ("Carregando documento...", "Loading document..."),
        ("Li e concordo com os Termos", "I have read and agree to the Terms"),
        ("Reforma Tributária do Consumo · CBS · IBS · IS", "Consumption Tax Reform · CBS · IBS · IS"),
        ("GAIA TAX — Inteligência Tributária para Contadores e Advocacia", "GAIA TAX — Tax Intelligence for Accountants and Law Firms"),
        ("Auditoria automática de notas fiscais XML NF-e 55, simulação tributária CBS/IBS/IS, gestão multi-CNPJ e dossiês em PDF auditáveis com assinatura mensal acessível.", "Automated NF-e 55 XML invoice audits, CBS/IBS/IS tax simulations, multi-CNPJ management and auditable PDF dossiers with an affordable monthly subscription."),
        ("Abrir Workspace Tributário", "Open Tax Workspace"),
        ("Ver Planos Oficiais", "View Official Plans"),
        ("Planos Mensais Oficiais — GAIA TAX", "Official Monthly Plans — GAIA TAX"),
        ("Assinatura recorrente via Mercado Pago com liberação automática após confirmação de pagamento.", "Recurring subscription via Stripe with automatic access after payment confirmation."),
        ("Todos os planos pagos GAIA TAX incluem", "All paid GAIA TAX plans include"),
        ("chamadas/dia no Developer Core &amp; Antigravity", "calls/day in Developer Core &amp; Antigravity"),
        ("Limites de Engenharia IA (Pandora One) por Categoria de Assinatura", "AI Engineering Limits (Pandora One) by Subscription Tier"),
        ("DEVELOPER CORE &amp; ANTIGRAVITY INCLUSOS", "DEVELOPER CORE &amp; ANTIGRAVITY INCLUDED"),
        ("10 chamadas no total", "10 calls total"),
        ("50 chamadas/dia", "50 calls/day"),
        ("150 chamadas/dia", "150 calls/day"),
        ("400 chamadas/dia", "400 calls/day"),
        ("300 chamadas/dia", "300 calls/day"),
        ("Cota única de entrada, não diária, para experimentar Developer Core e Antigravity em projetos próprios, sem acesso administrativo.", "One-time introductory allowance, not daily, to try Developer Core and Antigravity on your own projects, without administrative access."),
        ("Cota diária do Developer Core e Antigravity para projetos próprios.", "Daily Developer Core and Antigravity allowance for your own projects."),
        ("Cota diária ampliada do Developer Core e Antigravity para projetos próprios.", "Expanded daily Developer Core and Antigravity allowance for your own projects."),
        ("Cota diária com execução robusta e sandbox pessoal, isolado da administração da infraestrutura GAIA.", "Daily allowance with robust execution and a personal sandbox, isolated from GAIA infrastructure administration."),
        ("Cota diária vinculada à assinatura GAIA TAX ativa.", "Daily allowance linked to an active GAIA TAX subscription."),
        ("VISITANTE · FREE", "VISITOR · FREE"),
        ("GAIA TAX PAGO", "PAID GAIA TAX"),
        ("STARTER", "STARTER"), ("STUDIO", "STUDIO"), ("PRO", "PRO"),
        ("Objeto, Legislação Aplicável e Aceitação", "Purpose, Applicable Law and Acceptance"),
        ("Limites dos Planos e Developer Core / Antigravity", "Plan Limits and Developer Core / Antigravity"),
        ("Sem Fidelidade e Arrependimento em 7 Dias", "No Lock-in and 7-Day Right of Withdrawal"),
        ("Transparência Fiscal MIT / RFB (Não Homologado)", "MIT / Brazilian Federal Revenue Tax Transparency (Not Certified)"),
        ("Estes Termos regem a assinatura e o uso do", "These Terms govern the subscription and use of"),
        ("conforme o", "under the"),
        ("Visitante e Free:", "Visitor and Free:"),
        ("até <strong>10 chamadas no total</strong>", "up to <strong>10 calls total</strong>"),
        ("A cota não é diária.", "This is not a daily quota."),
        ("Starter:</strong> até <strong>50 chamadas por dia", "Starter:</strong> up to <strong>50 calls per day"),
        ("Pro:</strong> até <strong>150 chamadas por dia", "Pro:</strong> up to <strong>150 calls per day"),
        ("Studio:</strong> até <strong>400 chamadas por dia", "Studio:</strong> up to <strong>400 calls per day"),
        ("Assinantes GAIA TAX pagos:</strong> até <strong>300 chamadas por dia", "Paid GAIA TAX subscribers:</strong> up to <strong>300 calls per day"),
        ("Provedor de pagamento:</strong> Mercado Pago para contratação e cobrança em português.", "Payment provider:</strong> Stripe for subscriptions and payments in the English-language experience."),
        ("Liberação de recursos pagos ocorre somente após confirmação do pagamento.", "Paid features are unlocked only after payment confirmation."),
        ("Assinaturas mensais sem fidelidade, com cancelamento direto no portal e direito de arrependimento de 7 dias corridos na contratação inicial à distância.", "Monthly subscriptions have no lock-in, can be cancelled directly in the portal, and include a 7-calendar-day right of withdrawal for the initial distance purchase."),
        ("Os cálculos do GAIA TAX operam sobre motores open-source MIT com referência técnica à RFB, <strong>não possuem homologação oficial da Receita Federal</strong> e <strong>exigem validação por profissional contábil ou jurídico habilitado</strong> antes de escrituração oficial.", "GAIA TAX calculations use MIT-licensed open-source engines with technical references to the Brazilian Federal Revenue. They are <strong>not officially certified by the Brazilian Federal Revenue</strong> and <strong>must be reviewed by a qualified accounting or legal professional</strong> before official tax filing."),
        ("Ler Política de Privacidade", "Read Privacy Policy"),
        ("Ver Planos GAIA TAX", "View GAIA TAX Plans"),
        ("Abrir Workspace", "Open Workspace"),
        ("Mercado Pago", "Stripe"),
        ("lang=\"pt-BR\"", "lang=\"en\""),
    ]
    replacements.extend([
        ("O que o GAIA TAX entrega na prática", "What GAIA TAX delivers in practice"),
        ("Plataforma construída para contadores, escritórios de contabilidade, advogados tributaristas e departamentos fiscais economizarem horas de conferência na transição da Reforma Tributária.", "A platform built for accountants, accounting firms, tax lawyers and tax departments to save hours of review during the Tax Reform transition."),
        ("CÁLCULO REGIME REGULAR", "REGULAR REGIME CALCULATION"),
        ("Calculadora Tributária CBS, IBS e IS", "CBS, IBS and IS Tax Calculator"),
        ("Simulação item a item por NCM, CST e cClassTrib com separação automática entre 2026 (simulação sem alíquota nominal) e 2027+ (alíquota nominal completa).", "Item-by-item simulation by NCM, CST and cClassTrib, automatically separating 2026 (simulation without nominal rates) from 2027 onward (full nominal rates)."),
        ("NF-E MODELO 55 EM LOTE", "BATCH NF-E MODEL 55"),
        ("Auditoria Fiscal Automática XML", "Automated XML Tax Audit"),
        ("Envie até 25 XMLs por lote para comparação campo a campo do declarado vs calculado, detecção de divergências e itens sem classificação, sem inventar CST/cClassTrib.", "Submit up to 25 XML files per batch for field-by-field comparison of declared versus calculated values, discrepancy detection and unclassified items, without inventing CST/cClassTrib."),
        ("RASTREABILIDADE JURÍDICA", "LEGAL TRACEABILITY"),
        ("Fundamentação Legal &amp; Revisão Humana", "Legal Basis &amp; Human Review"),
        ("Consulta às fundamentações normativas do motor RTC, trilha de revisão por analista/revisor/gestor e geração de dossiê PDF com SHA-256 e carimbo de escopo.", "Access RTC engine regulatory sources, review trail by analyst/reviewer/manager, and PDF dossier generation with SHA-256 and scope stamp."),
        ("ISOLAMENTO RLS POSTGRESQL", "POSTGRESQL RLS ISOLATION"),
        ("Gestão Multiempresa (Múltiplos CNPJs)", "Multi-Company Management (Multiple CNPJs)"),
        ("Carteiras isoladas por organização com suporte a CNPJ numérico e alfanumérico (DV RFB), controle de permissões e zero compartilhamento de XML entre clientes.", "Organization-isolated workspaces supporting numeric and alphanumeric CNPJs (Brazilian Federal Revenue check digit), permission controls and no XML sharing between customers."),
        ("Status Comercial:", "Commercial Status:"),
        ("Contratação online desabilitada neste ambiente (TAX_SALES=false).", "Online contracting is disabled in this environment (TAX_SALES=false)."),
        ("Simulador Interativo XML e Reforma Tributária", "Interactive XML and Tax Reform Simulator"),
        ("MOTOR OPEN-SOURCE RFB (MIT)", "BRAZILIAN FEDERAL REVENUE OPEN-SOURCE ENGINE (MIT)"),
        ("PRONTO PARA AUDITORIA", "READY FOR AUDIT"),
        ("Simular NF-e Modelo 55 (XML)", "Simulate NF-e Model 55 (XML)"),
        ("Indústria / Operação Interestadual", "Industry / Interstate Operation"),
        ("Serviços B2B / Regime Regular", "B2B Services / Regular Regime"),
        ("Alíquota Reduzida (Cesta / Saúde)", "Reduced Rate (Food Basket / Healthcare)"),
        ("Fase da Transição Tributária", "Tax Transition Phase"),
        ("2026 · Teste 1%", "2026 · 1% Test"),
        ("2027 · Extinção PIS/COFINS", "2027 · PIS/COFINS Phase-Out"),
        ("2033 · Pleno CBS/IBS", "2033 · Full CBS/IBS"),
        ("Preview XML NF-e 55", "NF-e 55 XML Preview"),
        ("Sistema Atual (PIS/COFINS + ICMS/ISS)", "Current System (PIS/COFINS + ICMS/ISS)"),
        ("Novo Sistema (CBS + IBS)", "New System (CBS + IBS)"),
        ("Regime pleno CBS + IBS com crédito financeiro", "Full CBS + IBS regime with financial credits"),
        ("Tributo", "Tax"),
        ("Base de Cálculo", "Tax Base"),
        ("Alíq. Efetiva", "Effective Rate"),
        ("Crédito", "Credit"),
        ("Valor Final", "Final Amount"),
        ("XML Validado sem divergências", "XML validated with no discrepancies"),
        ("Fundamentação:", "Legal basis:"),
        ("Exportar Dossiê PDF Auditável", "Export Auditable PDF Dossier"),
        ("Assinar no Workspace", "Subscribe in Workspace"),
        ("Venda ainda não habilitada", "Sales not yet enabled"),
        ("Disponível agora", "Available now"),
        ("Em implantação", "Under implementation"),
        ("Planos e Visão Geral", "Plans and Overview"),
        ("Início", "Home"),
        ("Escopo ativo:", "Active scope:"),
        ("Gerador DANFSe PDF", "DANFSe PDF Generator"),
        ("sobre motores oficiais open-source MIT da RFB.", "using official Brazilian Federal Revenue MIT open-source engines."),
                ("Portal GAIA NEMISIS", "GAIA NEMISIS Portal"),
        ("Regime Regular · Simples Nacional · DANFSe", "Regular Regime · Simples Nacional · DANFSe"),
        ("Entre na sua conta GAIA para assinar e acessar o Workspace", "Sign in with your GAIA account to complete your subscription and open the Workspace"),
        ("Entrar e Continuar para Assinatura", "Sign in and Continue to Subscription"),
        ("Criar conta gratuita", "Create free account"),
        ("Continuar com Google", "Continue with Google"),
        ("Esqueci minha senha", "Forgot my password"),
        ("Inclui Pandora One (300 chamadas/dia)", "Includes Pandora One (300 calls/day)"),
        ("Inclui Pandora One", "Includes Pandora One"),
        ("XML NF-e modelo 55", "NF-e model 55 XML"),
        ("CBS, IBS e IS", "CBS, IBS and IS"),
        (") e Gerador DANFSe PDF", ") and DANFSe PDF Generator"),
        (") e DANFSe PDF Generator", ") and DANFSe PDF Generator"),
        ("Regime Regular (", "Regular Regime ("),
        ("Regime Regular", "Regular Regime"),
        ("Modo Claro", "Light Mode"),
        ("Mais</summary>", "More</summary>"),
        ("<span>ou</span>", "<span>or</span>"),
        ("Recomendado", "Recommended"),
        ("<summary>Mais</summary>", "<summary>More</summary>"),
        ("Ver Planos", "View Plans"),
        ("<span>ou</span>", "<span>or</span>"),
        ("Assinaturas", "Subscriptions"),
        ("Workspace", "Workspace"),
    ])
    for source, target in replacements:
        document = document.replace(source, target)
    return document
