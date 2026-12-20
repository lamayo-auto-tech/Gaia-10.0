import os,ssl,http.client,base64,json,re,gzip
EXTRA_ROUTES={
    'GET /auth/google/callback','POST /auth/google','GET /auth-app.js','GET /gaia-planos-cliente-20261215.js','GET /manifest.webmanifest','GET /sw.js','GET /favicon.ico',
    'GET /gaia-experience.js','GET /gaia-experience.js?v=20261217v6','GET /gaia-experience.css','GET /gaia-experience-worker.js',
    'GET /apple-touch-icon.png','GET /pandora-one/icon-maskable-512.png',
    'GET /api/admin/users','POST /api/admin/users/delete','GET /api/admin/expansion','GET /api/admin/expansion.csv','GET /api/portal/lgpd/export','POST /api/portal/lgpd/delete','GET /planos.html','GET /cliente',
    'GET /pandora-one/openhands-ui.js','GET /api/pandora-one/openhands/runs','POST /api/pandora-one/openhands/run','POST /api/pandora-one/video/queue','POST /api/pandora-one/openhands/action','GET /api/pandora-one/openhands/share','GET /gaia-live-bg.js','GET /gaia-my-projects.js'
}
ROUTES=set(json.loads(os.environ['ROUTES']))|EXTRA_ROUTES
BODY_LIMITS={'/api/pandora-one/files/upload':8000000,'/api/pandora-one/voice/transcribe':2100000}
DEFAULT_BODY_LIMIT=1048576

CTX=ssl.create_default_context(cadata=os.environ['PINNED_CERT'])
CTX.minimum_version=ssl.TLSVersion.TLSv1_2
def fail(code):return {'statusCode':code,'headers':{'content-type':'application/json','cache-control':'no-store','strict-transport-security':'max-age=31536000; includeSubDomains','permissions-policy':'camera=(), microphone=(self), geolocation=(), payment=()'},'body':'{"success":false}'}
GOOGLE_CALLBACK_QUERY={'code','state','scope','authuser','prompt','hd','error','error_description','error_uri','iss','session_state'}
def _google_callback_query(route,q):
    if route!='GET /auth/google/callback' or len(q)>4096:return False
    return all('=' in x and x.split('=',1)[0] in GOOGLE_CALLBACK_QUERY and 0<len(x.split('=',1)[1])<=2048 for x in q.split('&'))
def handler(event,context):
    route=event.get('routeKey',''); path=event.get('rawPath',''); method=event.get('requestContext',{}).get('http',{}).get('method','')
    if route not in ROUTES:return fail(404)
    if route=='GET /api/portal/entregas/{key}':
        if method!='GET' or not re.fullmatch(r'/api/portal/entregas/[a-f0-9]{64}',path):return fail(404)
    elif route!=method+' '+path:return fail(404)
    if method=='GET' and path=='/pandora-one/manifest.webmanifest':return _manifest()
    q=event.get('rawQueryString','')
    q='&'.join(x for x in q.split('&') if x.split('=',1)[0] not in {'fbclid','gclid','utm_source','utm_medium','utm_campaign','utm_term','utm_content','ref','mc_cid','mc_eid'}) if q else q
    q='' if q in ('lang=en','lang=pt') else q
    if q and route=='GET /api/admin/users' and re.fullmatch(r'((search=[A-Za-z0-9@._%+-]{0,120}|limit=[0-9]{1,3}|offset=[0-9]{1,6})&?){0,3}',q): pass
    elif q and route=='GET /api/pandora-one/openhands/share' and re.fullmatch(r'token=[A-Za-z0-9_-]{16,64}',q): pass
    elif q and not _google_callback_query(route,q) and not (method=='GET' and path.endswith(('.js','.css','.html','.png','.ico')) and re.fullmatch(r'v=[a-zA-Z0-9._-]{1,80}',q)):return fail(400)
    incoming={str(k).lower():str(v) for k,v in (event.get('headers') or {}).items()}
    headers={'Accept':'application/json,text/html,application/zip,application/manifest+json,image/png,image/x-icon,*/*'}
    if incoming.get('origin'):headers['Origin']=incoming['origin']
    if incoming.get('authorization'):headers['Authorization']=incoming['authorization']
    if event.get('cookies'):headers['Cookie']='; '.join(str(c) for c in event['cookies'])
    elif incoming.get('cookie'):headers['Cookie']=incoming['cookie']
    body=None
    if method=='POST':
        ct=incoming.get('content-type','').split(';')[0].strip().lower()
        try:raw_b=base64.b64decode(event.get('body') or '',validate=True) if event.get('isBase64Encoded') else (event.get('body') or '').encode()
        except Exception:return fail(400)
        if route=='POST /auth/logout' and len(raw_b)==0:
            body=b'{}'; headers['Content-Type']='application/json'
        else:
            if ct!='application/json':return fail(415)
            if not 2<=len(raw_b)<=BODY_LIMITS.get(path,DEFAULT_BODY_LIMIT):return fail(400)
            body=raw_b; headers['Content-Type']='application/json'
    conn=http.client.HTTPSConnection(os.environ['TARGET_IP'],8445,timeout=28,context=CTX)
    try:
        conn.request(method,path+('?' + q if q else ''),body=body,headers=headers)
        r=conn.getresponse();data=r.read(4000001)
        if len(data)>4000000 or (300<=r.status<400 and route!='GET /auth/google/callback'):return fail(502)
        keep={'content-type','content-disposition','content-security-policy','x-content-type-options','x-frame-options','referrer-policy','cache-control','service-worker-allowed'}
        h={k.lower():v for k,v in r.getheaders() if k.lower() in keep}
        if 300<=r.status<400:
            loc=r.getheader('Location') or ''
            if (loc.startswith('/') and not loc.startswith('//')) or loc.startswith('https://gaia.lamayoai.com/'):h['location']=loc
            else:return fail(502)
        h['strict-transport-security']='max-age=31536000; includeSubDomains'; h['permissions-policy']='camera=(), microphone=(self), geolocation=(), payment=()'
        is_versioned_static=(method=='GET' and r.status==200 and bool(q) and path.endswith(('.css','.js','.png','.ico')))
        if 'content-disposition' in h:
            h['cache-control']='private, no-store'
        elif is_versioned_static:
            h['cache-control']='public, max-age=86400'
        else:
            h['cache-control']='no-store'
        ctype=h.get('content-type','').lower()
        if (method=='GET' and r.status==200 and 'content-disposition' not in h
            and len(data)>=512 and any(t in ctype for t in ('text/html','text/css','javascript','application/json'))
            and False):
            data=gzip.compress(data,compresslevel=6)
            h['content-encoding']='gzip'
            h['vary']='Accept-Encoding'
        out={'statusCode':r.status,'headers':h,'body':base64.b64encode(data).decode(),'isBase64Encoded':True}
        sc=[v for k,v in r.getheaders() if k.lower()=='set-cookie']
        if sc:out['cookies']=sc
        return out
    except Exception:return fail(503)
    finally:conn.close()

def _manifest():
    body=json.dumps({
        'name':'GAIA NEMISIS — Automação IA, TAX & Pandora One',
        'short_name':'GAIA NEMISIS',
        'description':'Plataforma corporativa GAIA-NEMISIS, GAIA TAX (CBS/IBS/IS) e Pandora One.',
        'start_url':'/',
        'scope':'/',
        'display':'standalone',
        'orientation':'any',
        'background_color':'#050507',
        'theme_color':'#050507',
        'icons':[
            {'src':'/pandora-one/icon-192.png?v=gaia-g-20261214','sizes':'192x192','type':'image/png','purpose':'any'},
            {'src':'/pandora-one/icon-512.png?v=gaia-g-20261214','sizes':'512x512','type':'image/png','purpose':'any'},
            {'src':'/pandora-one/icon-maskable-512.png?v=gaia-g-20261214','sizes':'512x512','type':'image/png','purpose':'maskable'}
        ]
    }).encode()
    return {'statusCode':200,'headers':{'content-type':'application/manifest+json','cache-control':'no-store','x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000; includeSubDomains'},'body':base64.b64encode(body).decode(),'isBase64Encoded':True}

# --- GAIA EN server-side 2026-12-16: /tax e home shell (PT intacto) ---
_GAIA_TAX_EN=[
('lang="pt-BR"','lang="en"'),
('Início — GAIA TAX','Home — GAIA TAX'),
('Inicio — GAIA TAX','Home — GAIA TAX'),
('Inteligência fiscal para contadores e advocacia','Tax intelligence for accountants and law firms'),
('Inteligencia fiscal para contadores e advocacia','Tax intelligence for accountants and law firms'),
('Auditoria automatizada de XML NF-e 55, simulação CBS/IBS/IS e dossiê jurídico com SHA-256','Automated NF-e 55 XML auditing, CBS/IBS/IS simulation and legal dossier with SHA-256'),
('Auditoria automatizada de XML NF-e 55, simulacao CBS/IBS/IS e dossie juridico com SHA-256','Automated NF-e 55 XML auditing, CBS/IBS/IS simulation and legal dossier with SHA-256'),
('Ir para planos','Go to plans'),
('Pular para o conteúdo','Skip to content'),
('Pular para o conteudo','Skip to content'),
('GAIA TAX — inteligência fiscal','GAIA TAX — tax intelligence'),
('GAIA TAX — inteligencia fiscal','GAIA TAX — tax intelligence'),
('Planos e preços','Plans and pricing'),
('Planos e precos','Plans and pricing'),
('Entrar no Workspace','Open Workspace'),
('Abrir Workspace','Open Workspace'),
('NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA (CBS • IBS • IS)','NEW NATIONWIDE EXPANSION • TAX REFORM (CBS • IBS • IS)'),
('NOVA EXPANSAO NACIONAL • REFORMA TRIBUTARIA (CBS • IBS • IS)','NEW NATIONWIDE EXPANSION • TAX REFORM (CBS • IBS • IS)'),
('Inteligência Fiscal para Contadores e Advocacia','Tax Intelligence for Accountants and Law Firms'),
('Inteligencia Fiscal para Contadores e Advocacia','Tax Intelligence for Accountants and Law Firms'),
('Plataforma SaaS para auditoria automatizada de XML NF-e 55, simulação CBS/IBS estadual/IBS municipal/IS, fundamentação jurídica e dossiê executivo em PDF com SHA-256.','SaaS platform for automated auditing of NF-e 55 XML invoices, CBS/state IBS/municipal IBS/IS simulation, legal grounding and executive PDF dossier with SHA-256.'),
('Plataforma SaaS para auditoria automatizada de XML NF-e 55, simulacao CBS/IBS estadual/IBS municipal/IS, fundamentacao juridica e dossie executivo em PDF com SHA-256.','SaaS platform for automated auditing of NF-e 55 XML invoices, CBS/state IBS/municipal IBS/IS simulation, legal grounding and executive PDF dossier with SHA-256.'),
('Começar grátis','Start free'),
('Comecar gratis','Start free'),
('Ver planos','View plans'),
('Ver demonstração','Watch demo'),
('Ver demonstracao','Watch demo'),
('Demonstração interativa','Interactive demo'),
('Demonstracao interativa','Interactive demo'),
('Exemplo ilustrativo do Workspace GAIA TAX','Illustrative example of the GAIA TAX Workspace'),
('Calculadora CBS / IBS / IS','CBS / IBS / IS Calculator'),
('Simulação no motor do Regime Regular com separação automática 2026 x 2027+ e alíquotas nominais.','Simulation in the Regular Regime engine with automatic 2026 vs. 2027+ separation and nominal rates.'),
('Simulacao no motor do Regime Regular com separacao automatica 2026 x 2027+ e aliquotas nominais.','Simulation in the Regular Regime engine with automatic 2026 vs. 2027+ separation and nominal rates.'),
('Auditoria XML NF-e 55','NF-e 55 XML Audit'),
('Upload de até 25 XMLs por lote com detecção de divergências item a item e revisão humana auditável.','Upload up to 25 XML files per batch with item-by-item discrepancy detection and auditable human review.'),
('Upload de ate 25 XMLs por lote com deteccao de divergencias item a item e revisao humana auditavel.','Upload up to 25 XML files per batch with item-by-item discrepancy detection and auditable human review.'),
('Fundamentação Jurídica & Dossiê PDF','Legal Grounding & PDF Dossier'),
('Fundamentacao Juridica & Dossie PDF','Legal Grounding & PDF Dossier'),
('Consulta normativa no motor RTC, recálculo v2 e relatórios executivos em PDF com SHA-256.','Regulatory lookup in the RTC engine, v2 recalculation and executive PDF reports with SHA-256.'),
('Consulta normativa no motor RTC, recalculo v2 e relatorios executivos em PDF com SHA-256.','Regulatory lookup in the RTC engine, v2 recalculation and executive PDF reports with SHA-256.'),
('Gestão Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'),
('Gestao Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'),
('Carteira isolada por empresa (CNPJ numérico e alfanumérico) com controle de acesso por papéis da equipe.','Isolated portfolio per company (numeric and alphanumeric CNPJ) with team role-based access control.'),
('Carteira isolada por empresa (CNPJ numerico e alfanumerico) com controle de acesso por papeis da equipe.','Isolated portfolio per company (numeric and alphanumeric CNPJ) with team role-based access control.'),
]
_GAIA_TAX_EN2=[
('Início','Home'),('Planos','Plans'),('Entrar','Sign in'),('Começar','Get started'),
('Calculadora CBS/IBS/IS · Auditoria XML NF-e 55 · Dossiê Jurídico','CBS/IBS/IS Calculator · NF-e 55 XML Audit · Legal Dossier'),
('EXPANSÃO NACIONAL — REFORMA TRIBUTÁRIA (CBS · IBS · IS)','NATIONWIDE EXPANSION — TAX REFORM (CBS · IBS · IS)'),
('Inteligência Fiscal para','Tax Intelligence for'),('Contadores & Advocacia','Accountants & Law Firms'),
('Auditoria automatizada de XML NF-e 55, simulação CBS/IBS estadual/IBS municipal/IS, fundamentação jurídica e dossiê executivo em PDF com SHA-256 para escritórios de contabilidade, advocacia tributária e departamentos fiscais.','Automated NF-e 55 XML auditing, CBS/state IBS/municipal IBS/IS simulation, legal grounding and executive PDF dossier with SHA-256 for accounting firms, tax law practices and tax departments.'),
('Começar Agora','Get Started Now'),('Ver Planos Mensais','View Monthly Plans'),
('Simulação CBS/IBS 2027+','CBS/IBS 2027+ Simulation'),
('Exemplo ilustrativo — valores simulados, sem dados reais de clientes','Illustrative example — simulated values, no real customer data'),
('Produto / Descrição','Product / Description'),('Produto Exemplo LTDA','Example Product LTDA'),('Valor da Operação','Transaction Amount'),
('Base de Cálculo CBS/IBS','CBS/IBS Tax Base'),('IBS (Estadual/Municipal)','IBS (State/Municipal)'),('Imposto Seletivo (IS)','Selective Tax (IS)'),
('XML Validado sem divergências · Fundamentação: LC 214/2025','XML validated with no discrepancies · Legal basis: LC 214/2025'),
('Exportar Dossiê PDF Auditável','Export Auditable PDF Dossier'),
('O que o GAIA TAX entrega na prática','What GAIA TAX delivers in practice'),
('Plataforma construída para contadores, escritórios de contabilidade, advogados tributaristas e departamentos fiscais economizarem horas de conferência na transição da Reforma Tributária.','Platform built for accountants, accounting firms, tax lawyers and tax departments to save hours of checking during the Tax Reform transition.'),
('CÁLCULO REGIME REGULAR','REGULAR REGIME CALCULATION'),('Calculadora Tributária CBS, IBS e IS','CBS, IBS and IS Tax Calculator'),
('Simulação item a item por NCM, CST e cClassTrib com separação automática entre 2026 (simulação sem alíquota nominal) e 2027+ (alíquota nominal completa).','Item-by-item simulation by NCM, CST and cClassTrib with automatic separation between 2026 (simulation without nominal rate) and 2027+ (full nominal rate).'),
('NF-E MODELO 55 EM LOTE','NF-E MODEL 55 IN BATCHES'),('Auditoria Fiscal Automática XML','Automatic XML Tax Audit'),
('Envie até 25 XMLs por lote para comparação campo a campo do declarado vs calculado, detecção de divergências e itens sem classificação, sem inventar CST/cClassTrib.','Send up to 25 XML files per batch for field-by-field comparison of declared vs. calculated values, discrepancy detection and unclassified items, without inventing CST/cClassTrib.'),
('RASTREABILIDADE JURÍDICA','LEGAL TRACEABILITY'),('Fundamentação Legal & Revisão Humana','Legal Grounding & Human Review'),
('Consulta às fundamentações normativas do motor RTC, trilha de revisão por analista/revisor/gestor e geração de dossiê PDF com SHA-256 e carimbo de escopo.','Lookup of the RTC engine regulatory grounds, analyst/reviewer/manager review trail and PDF dossier generation with SHA-256 and scope stamp.'),
('ISOLAMENTO RLS POSTGRESQL','POSTGRESQL RLS ISOLATION'),('Gestão Multiempresa (Múltiplos CNPJs)','Multi-Company Management (Multiple CNPJs)'),
('Carteiras isoladas por organização com suporte a CNPJ numérico e alfanumérico (DV RFB), controle de permissões e zero compartilhamento de XML entre clientes.','Portfolios isolated by organization with support for numeric and alphanumeric CNPJ (RFB check digit), permission control and zero XML sharing between customers.'),
]
_GAIA_TAX_EN2+=[
('Planos Mensais Oficiais — GAIA TAX','Official Monthly Plans — GAIA TAX'),
('Preços transparentes para contadores e escritórios. Sem taxa de implantação oculta. Assinatura mensal via Mercado Pago (Pix, cartão ou boleto).','Transparent pricing for accountants and firms. No hidden setup fee. Monthly subscription via Stripe (card).'),
('Preços transparentes para contadores e escritórios. Sem taxa de implantação oculta.','Transparent pricing for accountants and firms. No hidden setup fee.'),
('Assinatura mensal via Mercado Pago (Pix, cartão ou boleto).','Monthly subscription via Stripe (card).'),
('Mercado Pago','Stripe'),
('STUDIO (R$ 149,90/mês) & ASSINANTES GAIA TAX','STUDIO (US$ 79.90/month) & GAIA TAX SUBSCRIBERS'),
('R$ 49,90','US$ 9.90'),('R$ 99,90','US$ 19.90'),('R$ 299,90','US$ 59.90'),('R$ 599,90','US$ 119.90'),('R$ 149,90','US$ 29.90'),
('/mês','/month'),('XMLs/mês','XMLs/month'),('usuários','users'),('usuário','user'),
('Individual','Individual'),('Contador','Accountant'),('Advocacia','Law Firm'),('Escritório','Firm'),('Empresarial','Enterprise'),
('Assinar Individual','Subscribe Individual'),('Assinar Contador','Subscribe Accountant'),('Assinar Advocacia','Subscribe Law Firm'),('Assinar Escritório','Subscribe Firm'),('Assinar Empresarial','Subscribe Enterprise'),('Assinar','Subscribe'),
('MAIS POPULAR','MOST POPULAR'),
('Para profissionais autônomos e pequenas carteiras','For independent professionals and small portfolios'),
('Ideal para contadores e escritórios de pequeno porte','Ideal for accountants and small firms'),
('Para bancas tributárias e departamentos jurídicos','For tax law practices and legal departments'),
('Escritórios contábeis em crescimento','Growing accounting firms'),
('Grandes carteiras e operações multi-filial','Large portfolios and multi-branch operations'),
('1 CNPJ (numérico ou alfanumérico)','1 CNPJ (numeric or alphanumeric)'),('10 CNPJs na carteira','10 CNPJs in portfolio'),('15 CNPJs na carteira','15 CNPJs in portfolio'),('50 CNPJs na carteira','50 CNPJs in portfolio'),('150 CNPJs na carteira','150 CNPJs in portfolio'),
('100 XMLs/month','100 XMLs/month'),
('Calculadora CBS/IBS/IS','CBS/IBS/IS Calculator'),('Dossiê PDF com SHA-256','PDF Dossier with SHA-256'),
('Auditoria XML em lote (25/lote)','Batch XML audit (25/batch)'),('Revisão humana (analista/revisor)','Human review (analyst/reviewer)'),
('Fundamentação jurídica completa','Full legal grounding'),('Dossiês ilimitados no período','Unlimited dossiers in the period'),
('Gestão de equipe (RBAC)','Team management (RBAC)'),('Suporte prioritário','Priority support'),
('API e integrações','API and integrations'),('Gerente de conta dedicado','Dedicated account manager'),
('href="/tax/app?sku=gaia-tax-individual"','href="https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U"'),
('href="/tax/app?sku=gaia-tax-contador"','href="https://buy.stripe.com/28EcN7bcy9mR6ttePqgnK0V"'),
('href="/tax/app?sku=gaia-tax-advocacia"','href="https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X"'),
('href="/tax/app?sku=gaia-tax-escritorio"','href="https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W"'),
('href="/tax/app?sku=gaia-tax-empresarial"','href="https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y"'),
]
_GAIA_TAX_EN2+=[
('Perguntas Frequentes (FAQ)','Frequently Asked Questions (FAQ)'),
('O GAIA TAX substitui o contador ou advogado?','Does GAIA TAX replace the accountant or lawyer?'),
('Não. O GAIA TAX é uma ferramenta de automação e simulação. Os resultados exigem revisão e validação por profissional habilitado (contador/advogado).','No. GAIA TAX is an automation and simulation tool. Results require review and validation by a qualified professional (accountant/lawyer).'),
('Como funciona a separação 2026 vs 2027+?','How does the 2026 vs. 2027+ separation work?'),
('Em 2026 as alíquotas nominais de CBS/IBS são de simulação (sem valor nominal completo). A partir de 2027 aplica-se a alíquota nominal conforme a LC 214/2025 e regulamentações vigentes.','In 2026 the CBS/IBS nominal rates are for simulation (without full nominal value). From 2027 the nominal rate applies under LC 214/2025 and current regulations.'),
('Meus XMLs ficam isolados?','Are my XML files kept isolated?'),
('Sim. Isolamento por organização via RLS no PostgreSQL, sem compartilhamento entre clientes e com trilha de auditoria.','Yes. Isolation by organization via PostgreSQL RLS, with no sharing between customers and an audit trail.'),
('O cálculo inventa CST ou cClassTrib?','Does the calculation invent CST or cClassTrib?'),
('Não. Itens sem classificação são sinalizados para revisão humana, sem preenchimento inventado.','No. Unclassified items are flagged for human review, with no invented filling.'),
('Posso cancelar quando quiser?','Can I cancel at any time?'),
('Sim, a assinatura é mensal e pode ser cancelada a qualquer momento, sem multa.','Yes, the subscription is monthly and can be cancelled at any time, with no penalty.'),
('GAIA TAX + Pandora One','GAIA TAX + Pandora One'),
('Pandora One é o agente de código pessoal do GAIA NEMISIS: ele lê, edita e executa projetos no seu sandbox isolado, com cota diária de chamadas.','Pandora One is the GAIA NEMISIS personal code agent: it reads, edits and runs projects in your isolated sandbox, with a daily call quota.'),
('chamadas/dia','calls/day'),('chamadas/dia + Execução Robusta','calls/day + Robust Execution'),('Cota diária ampla de','Broad daily quota of'),
(', janela de contexto estendida, leitura de anexos de código e geração robusta de projetos no sandbox pessoal do usuário (isolado da administração da infraestrutura GAIA).',', extended context window, code attachment reading and robust project generation in the user personal sandbox (isolated from GAIA infrastructure administration).'),
('no Pandora One (projetos e código do próprio usuário, sem acesso administrativo). Ao atingir 10 chamadas, exibe convite para assinatura superior.','in Pandora One (user own projects and code, without administrative access). Upon reaching 10 calls, it shows an invitation to a higher subscription.'),
('Aviso Legal:','Legal Notice:'),
('Produto comercial independente desenvolvido por GAIA NEMISIS sobre motor open-source da Receita Federal (Licença MIT). Não homologado pela Receita Federal; resultados exigem revisão profissional habilitada.','Independent commercial product developed by GAIA NEMISIS on the Brazilian Federal Revenue Service open-source engine (MIT License). Not endorsed by the Federal Revenue Service; results require qualified professional review.'),
('Ler Termos de Uso','Read Terms of Use'),('Política de Privacidade (LGPD)','Privacy Policy (LGPD)'),
('Fontes e Limites (MIT)','Sources and Limits (MIT)'),('Abrir Workspace TAX','Open TAX Workspace'),
('GAIA NEMISIS — Inteligência corporativa, automação e produtos digitais.','GAIA NEMISIS — Corporate intelligence, automation and digital products.'),
('Todos os direitos reservados.','All rights reserved.'),
('aria-label="Navegação principal"','aria-label="Main navigation"'),('aria-label="Navegacao principal"','aria-label="Main navigation"'),
('content="GAIA TAX — Inteligência Fiscal para Contadores e Advocacia. Auditoria XML NF-e 55, calculadora CBS/IBS/IS e dossiê jurídico."','content="GAIA TAX — Tax Intelligence for Accountants and Law Firms. NF-e 55 XML audit, CBS/IBS/IS calculator and legal dossier."'),
]
_GAIA_HOME_EN=[('Inteligência Corporativa 3D','3D Corporate Intelligence'),('Inteligencia Corporativa 3D','3D Corporate Intelligence'),
('lang="pt-BR"','lang="en"'),
('Inteligência corporativa 3D, GAIA TAX, Pandora One e automação para empresas.','3D corporate intelligence, GAIA TAX, Pandora One and automation for companies.'),
('Inteligência corporativa, automação e produtos digitais','Corporate intelligence, automation and digital products'),
('gaia-planos-cliente-20261215.js?v=20261215gpc2','gaia-planos-cliente-20261215.js?v=20261215gpc6'),
('Mercado Pago','Stripe'),
]
_GAIA_TAX_EN2+=[
('GAIA TAX | Inteligencia Tributaria para Contadores e Advogados','GAIA TAX | Tax Intelligence for Accountants and Lawyers'),
('Experiencia 3D','3D Experience'),('Area do Cliente','Customer Area'),
('GAIA TAX — Inteligencia Fiscal para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms'),
('EXPANSAO NACIONAL — REFORMA TRIBUTARIA (CBS · IBS · IS)','NATIONWIDE EXPANSION — TAX REFORM (CBS · IBS · IS)'),
('Inteligencia Fiscal para','Tax Intelligence for'),
('Plataforma SaaS para auditoria automatizada de XML NF-e 55, simulacao CBS/IBS estadual/IBS municipal/IS, fundamentacao juridica e dossie executivo em PDF com SHA-256.','SaaS platform for automated NF-e 55 XML auditing, CBS/state IBS/municipal IBS/IS simulation, legal grounding and executive PDF dossier with SHA-256.'),
('Comecar Agora','Get Started Now'),('Simulacao CBS/IBS 2027+','CBS/IBS 2027+ Simulation'),
('Exemplo ilustrativo — valores simulados','Illustrative example — simulated values'),
('Produto / Descricao','Product / Description'),('Produto Exemplo','Example Product'),('Valor da Operacao','Transaction Amount'),
('Base de Calculo CBS/IBS','CBS/IBS Tax Base'),('IBS (Estadual/Municipal)','IBS (State/Municipal)'),('Imposto Seletivo (IS)','Selective Tax (IS)'),
('XML Validado sem divergencias','XML validated with no discrepancies'),('Fundamentacao: LC 214/2025','Legal basis: LC 214/2025'),
('Exportar Dossie PDF Auditavel','Export Auditable PDF Dossier'),
('O que o GAIA TAX entrega na pratica','What GAIA TAX delivers in practice'),
('Plataforma construida para contadores, escritorios de contabilidade, advogados tributaristas e departamentos fiscais economizarem horas de conferencia na transicao da Reforma Tributaria.','Platform built for accountants, accounting firms, tax lawyers and tax departments to save hours of checking during the Tax Reform transition.'),
('CALCULO REGIME REGULAR','REGULAR REGIME CALCULATION'),('Calculadora Tributaria CBS, IBS e IS','CBS, IBS and IS Tax Calculator'),
('Simulacao item a item por NCM, CST e cClassTrib com separacao automatica entre 2026 (simulacao) e 2027+ (aliquota nominal).','Item-by-item simulation by NCM, CST and cClassTrib with automatic separation between 2026 (simulation) and 2027+ (nominal rate).'),
('NF-E MODELO 55 EM LOTE','NF-E MODEL 55 IN BATCHES'),('Auditoria Fiscal Automatica XML','Automatic XML Tax Audit'),
('Envie ate 25 XMLs por lote para comparacao campo a campo do declarado vs calculado, deteccao de divergencias e itens sem classificacao.','Send up to 25 XML files per batch for field-by-field comparison of declared vs. calculated values, discrepancy detection and unclassified items.'),
('RASTREABILIDADE JURIDICA','LEGAL TRACEABILITY'),('Fundamentacao Legal & Revisao Humana','Legal Grounding & Human Review'),
('Consulta as fundamentacoes normativas do motor RTC, trilha de revisao por analista/revisor/gestor e geracao de dossie PDF com SHA-256.','Lookup of the RTC engine regulatory grounds, analyst/reviewer/manager review trail and PDF dossier generation with SHA-256.'),
('ISOLAMENTO RLS POSTGRESQL','POSTGRESQL RLS ISOLATION'),('Gestao Multiempresa (Multiplos CNPJs)','Multi-Company Management (Multiple CNPJs)'),
('Carteiras isoladas por organizacao com suporte a CNPJ numerico e alfanumerico (DV RFB), controle de permissoes e zero compartilhamento de XML entre clientes.','Portfolios isolated by organization with support for numeric and alphanumeric CNPJ (RFB check digit), permission control and zero XML sharing between customers.'),
('Planos Mensais Oficiais — GAIA TAX','Official Monthly Plans — GAIA TAX'),
('Planos mensais com pagamento seguro via Mercado Pago no Workspace.','Monthly plans with secure payment via Stripe.'),
('Planos mensais com pagamento seguro via Stripe no Workspace.','Monthly plans with secure payment via Stripe.'),
('no Workspace.','.'),('Disponivel agora','Available now'),('Assinar no Workspace','Subscribe with Stripe'),
('R$49,90','US$ 9.90'),('R$99,90','US$ 19.90'),('R$299,90','US$ 59.90'),('R$599,90','US$ 119.90'),('R$149,90','US$ 29.90'),
('STUDIO (US$ 29.90/month) & ASSINANTES GAIA TAX','STUDIO (US$ 79.90/month) & GAIA TAX SUBSCRIBERS'),
('STUDIO (R$149,90/mes) & ASSINANTES GAIA TAX','STUDIO (US$ 79.90/month) & GAIA TAX SUBSCRIBERS'),
('/ mes','/ month'),('XMLs NF-e 55 / mes','NF-e 55 XMLs / month'),('simulacoes manuais / mes','manual simulations / month'),
('Calculo manual, conferencia de NF-e, historico e PDF rastreavel para 1 CNPJ e 1 usuario.','Manual calculation, NF-e checking, history and traceable PDF for 1 CNPJ and 1 user.'),
('Inclui carteira multi-CNPJ (ate 10 empresas), 3 usuarios e fila compartilhada com historico e PDF.','Includes multi-CNPJ portfolio (up to 10 companies), 3 users and shared queue with history and PDF.'),
('Carteira ate 15 CNPJs, 5 usuarios, dossie tecnico com fundamentacao legal e anotacoes por caso.','Portfolio up to 15 CNPJs, 5 users, technical dossier with legal grounding and case notes.'),
('Ate 50 CNPJs, 10 usuarios, conferencia em lote, dossie e fluxo de revisao por segundo usuario.','Up to 50 CNPJs, 10 users, batch checking, dossier and second-user review flow.'),
('Ate 150 CNPJs, 25 usuarios, gestao por equipes, revisao e consolidacao multi-unidades.','Up to 150 CNPJs, 25 users, team management, review and multi-unit consolidation.'),
('Ate 1 CNPJ(s) ativos na carteira','Up to 1 active CNPJ(s) in portfolio'),('Ate 10 CNPJ(s) ativos na carteira','Up to 10 active CNPJ(s) in portfolio'),('Ate 15 CNPJ(s) ativos na carteira','Up to 15 active CNPJ(s) in portfolio'),('Ate 50 CNPJ(s) ativos na carteira','Up to 50 active CNPJ(s) in portfolio'),('Ate 150 CNPJ(s) ativos na carteira','Up to 150 active CNPJ(s) in portfolio'),
('Ate 100 XMLs NF-e 55 / mes','Up to 100 NF-e 55 XMLs / month'),('Ate 1.000 XMLs NF-e 55 / mes','Up to 1,000 NF-e 55 XMLs / month'),('Ate 1.500 XMLs NF-e 55 / mes','Up to 1,500 NF-e 55 XMLs / month'),('Ate 5.000 XMLs NF-e 55 / mes','Up to 5,000 NF-e 55 XMLs / month'),('Ate 15.000 XMLs NF-e 55 / mes','Up to 15,000 NF-e 55 XMLs / month'),
('Ate 100 simulacoes manuais / mes','Up to 100 manual simulations / month'),('Ate 500 simulacoes manuais / mes','Up to 500 manual simulations / month'),('Ate 1.000 simulacoes manuais / mes','Up to 1,000 manual simulations / month'),('Ate 2.500 simulacoes manuais / mes','Up to 2,500 manual simulations / month'),('Ate 7.500 simulacoes manuais / mes','Up to 7,500 manual simulations / month'),
('Ate 1 usuario(s) com controle RBAC','Up to 1 user(s) with RBAC control'),('Ate 3 usuario(s) com controle RBAC','Up to 3 user(s) with RBAC control'),('Ate 5 usuario(s) com controle RBAC','Up to 5 user(s) with RBAC control'),('Ate 10 usuario(s) com controle RBAC','Up to 10 user(s) with RBAC control'),('Ate 25 usuario(s) com controle RBAC','Up to 25 user(s) with RBAC control'),
('Pandora One: Developer Core & Antigravity (300 chamadas/dia, contexto ampliado e projetos robustos — sem acesso admin)','Pandora One: Developer Core & Antigravity (300 calls/day, extended context and robust projects — no admin access)'),
('GAIA TAX Individual','GAIA TAX Individual'),('GAIA TAX Contador','GAIA TAX Accountant'),('GAIA TAX Advocacia','GAIA TAX Law Firm'),('GAIA TAX Escritorio','GAIA TAX Firm'),('GAIA TAX Empresarial','GAIA TAX Enterprise'),
('href="/tax/app?sku=tax_individual"','href="https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U"'),
('href="/tax/app?sku=tax_contador"','href="https://buy.stripe.com/28EcN7bcy9mR6ttePqgnK0V"'),
('href="/tax/app?sku=tax_advocacia"','href="https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X"'),
('href="/tax/app?sku=tax_escritorio"','href="https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W"'),
('href="/tax/app?sku=tax_empresarial"','href="https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y"'),
]
_GAIA_TAX_EN2+=[
('Baixar App','Download App'),('Modo Claro','Light Mode'),('Português','Portuguese'),('Área do Cliente','Customer Area'),('Experiência 3D','3D Experience'),
('GAIA TAX — Inteligência Tributária para Contadores e Advogados','GAIA TAX — Tax Intelligence for Accountants and Lawyers'),
('Inteligência Tributária para','Tax Intelligence for'),('Contadores e Advogados','Accountants and Lawyers'),
('EXPANSÃO NACIONAL — REFORMA TRIBUTÁRIA (CBS · IBS · IS)','NATIONWIDE EXPANSION — TAX REFORM (CBS · IBS · IS)'),
('Inteligência Fiscal para','Tax Intelligence for'),('Contadores & Advocacia','Accountants & Law Firms'),
('Plataforma SaaS para auditoria automatizada de XML NF-e 55, simulação CBS/IBS estadual/IBS municipal/IS, fundamentação jurídica e dossiê executivo em PDF com SHA-256.','SaaS platform for automated NF-e 55 XML auditing, CBS/state IBS/municipal IBS/IS simulation, legal grounding and executive PDF dossier with SHA-256.'),
('Começar Agora','Get Started Now'),('Ver Planos Mensais','View Monthly Plans'),('Simulação CBS/IBS 2027+','CBS/IBS 2027+ Simulation'),
('Exemplo ilustrativo — valores simulados','Illustrative example — simulated values'),
('Produto / Descrição','Product / Description'),('Produto Exemplo','Example Product'),('Valor da Operação','Transaction Amount'),
('Base de Cálculo CBS/IBS','CBS/IBS Tax Base'),('IBS (Estadual/Municipal)','IBS (State/Municipal)'),('Imposto Seletivo (IS)','Selective Tax (IS)'),
('XML Validado sem divergências','XML validated with no discrepancies'),('Fundamentação: LC 214/2025','Legal basis: LC 214/2025'),
('Exportar Dossiê PDF Auditável','Export Auditable PDF Dossier'),
('O que o GAIA TAX entrega na prática','What GAIA TAX delivers in practice'),
('Plataforma construída para contadores, escritórios de contabilidade, advogados tributaristas e departamentos fiscais economizarem horas de conferência na transição da Reforma Tributária.','Platform built for accountants, accounting firms, tax lawyers and tax departments to save hours of checking during the Tax Reform transition.'),
('CÁLCULO REGIME REGULAR','REGULAR REGIME CALCULATION'),('Calculadora Tributária CBS, IBS e IS','CBS, IBS and IS Tax Calculator'),
('Simulação item a item por NCM, CST e cClassTrib com separação automática entre 2026 (simulação) e 2027+ (alíquota nominal).','Item-by-item simulation by NCM, CST and cClassTrib with automatic separation between 2026 (simulation) and 2027+ (nominal rate).'),
('NF-E MODELO 55 EM LOTE','NF-E MODEL 55 IN BATCHES'),('Auditoria Fiscal Automática XML','Automatic XML Tax Audit'),
('Envie até 25 XMLs por lote para comparação campo a campo do declarado vs calculado, detecção de divergências e itens sem classificação.','Send up to 25 XML files per batch for field-by-field comparison of declared vs. calculated values, discrepancy detection and unclassified items.'),
('RASTREABILIDADE JURÍDICA','LEGAL TRACEABILITY'),('Fundamentação Legal & Revisão Humana','Legal Grounding & Human Review'),
('Consulta às fundamentações normativas do motor RTC, trilha de revisão por analista/revisor/gestor e geração de dossiê PDF com SHA-256.','Lookup of the RTC engine regulatory grounds, analyst/reviewer/manager review trail and PDF dossier generation with SHA-256.'),
('ISOLAMENTO RLS POSTGRESQL','POSTGRESQL RLS ISOLATION'),('Gestão Multiempresa (Múltiplos CNPJs)','Multi-Company Management (Multiple CNPJs)'),
('Carteiras isoladas por organização com suporte a CNPJ numérico e alfanumérico (DV RFB), controle de permissões e zero compartilhamento de XML entre clientes.','Portfolios isolated by organization with support for numeric and alphanumeric CNPJ (RFB check digit), permission control and zero XML sharing between customers.'),
('Assinatura recorrente via Mercado Pago com liberação automática após confirmação de pagamento. Todos os planos pagos GAIA TAX incluem','Recurring subscription via Stripe with automatic activation after payment confirmation. All paid GAIA TAX plans include'),
('Assinatura recorrente via Stripe com liberação automática após confirmação de pagamento. Todos os planos pagos GAIA TAX incluem','Recurring subscription via Stripe with automatic activation after payment confirmation. All paid GAIA TAX plans include'),
('chamadas/dia no Developer Core & Antigravity','calls/day in Developer Core & Antigravity'),('(modo usuário)','(user mode)'),
('Disponível agora','Available now'),('Assinar no Workspace','Subscribe with Stripe'),
('Acesso inicial para experimentar','Initial access to try it out'),
('Pandora One: Developer Core & Antigravity (300 chamadas/dia, contexto ampliado e projetos robustos — sem acesso admin)','Pandora One: Developer Core & Antigravity (300 calls/day, extended context and robust projects — no admin access)'),
('Perguntas Frequentes (FAQ)','Frequently Asked Questions (FAQ)'),
('O GAIA TAX substitui o contador ou advogado?','Does GAIA TAX replace the accountant or lawyer?'),
('Não. O GAIA TAX é uma ferramenta de automação e simulação. Os resultados exigem revisão e validação por profissional habilitado (contador/advogado).','No. GAIA TAX is an automation and simulation tool. Results require review and validation by a qualified professional (accountant/lawyer).'),
('Como funciona a separação 2026 vs 2027+?','How does the 2026 vs. 2027+ separation work?'),
('Em 2026 as alíquotas nominais de CBS/IBS são de simulação (sem valor nominal completo). A partir de 2027 aplica-se a alíquota nominal conforme a LC 214/2025 e regulamentações vigentes.','In 2026 the CBS/IBS nominal rates are for simulation (without full nominal value). From 2027 the nominal rate applies under LC 214/2025 and current regulations.'),
('Meus XMLs ficam isolados?','Are my XML files kept isolated?'),
('Sim. Isolamento por organização via RLS no PostgreSQL, sem compartilhamento entre clientes e com trilha de auditoria.','Yes. Isolation by organization via PostgreSQL RLS, with no sharing between customers and an audit trail.'),
('O cálculo inventa CST ou cClassTrib?','Does the calculation invent CST or cClassTrib?'),
('Não. Itens sem classificação são sinalizados para revisão humana, sem preenchimento inventado.','No. Unclassified items are flagged for human review, with no invented filling.'),
('Posso cancelar quando quiser?','Can I cancel at any time?'),
('Sim, a assinatura é mensal e pode ser cancelada a qualquer momento, sem multa.','Yes, the subscription is monthly and can be cancelled at any time, with no penalty.'),
('Produto comercial independente desenvolvido por GAIA NEMISIS sobre motor open-source da Receita Federal (Licença MIT). Não homologado pela Receita Federal; resultados exigem revisão profissional habilitada.','Independent commercial product developed by GAIA NEMISIS on the Brazilian Federal Revenue Service open-source engine (MIT License). Not endorsed by the Federal Revenue Service; results require qualified professional review.'),
('Aviso Legal:','Legal Notice:'),('Ler Termos de Uso','Read Terms of Use'),('Política de Privacidade (LGPD)','Privacy Policy (LGPD)'),
('Fontes e Limites (MIT)','Sources and Limits (MIT)'),('Abrir Workspace TAX','Open TAX Workspace'),
('GAIA NEMISIS — Inteligência corporativa, automação e produtos digitais.','GAIA NEMISIS — Corporate intelligence, automation and digital products.'),
('Todos os direitos reservados.','All rights reserved.'),
('Contadores','Accountants'),('Advocacia','Law Firm'),('Escritório','Firm'),('Empresarial','Enterprise'),
]
_GAIA_TAX_EN2+=[
('STUDIO (US$ 29.90/month) & ASSINANTES GAIA TAX','STUDIO (US$ 79.90/month) & GAIA TAX SUBSCRIBERS'),
('STUDIO (US$ 29.90/mês) & ASSINANTES GAIA TAX','STUDIO (US$ 79.90/month) & GAIA TAX SUBSCRIBERS'),
('DEVELOPER CORE & ANTIGRAVITY INCLUSOS','DEVELOPER CORE & ANTIGRAVITY INCLUDED'),
('Limites de Engenharia IA (Pandora One) por Categoria de Assinatura','AI Engineering Limits (Pandora One) by Subscription Category'),
('10 chamadas combinadas','10 combined calls'),('chamadas combinadas','combined calls'),
('Inclui carteira multi-CNPJs (ate 10 empresas), 3 usuarios e fila compartilhada com historico e PDF.','Includes multi-CNPJ portfolio (up to 10 companies), 3 users and shared queue with history and PDF.'),
('contexto ampliado e projetos robustos — sem acesso admin','extended context and robust projects — no admin access'),
('Até ','Up to '),('ativos na carteira','active in portfolio'),('simulações manuais','manual simulations'),
('usuário(s) com controle RBAC','user(s) with RBAC control'),('usuario(s) com controle RBAC','user(s) with RBAC control'),
('/ mês','/ month'),('/mês','/month'),('ASSINANTES','SUBSCRIBERS'),('INCLUSOS','INCLUDED'),
]
_GAIA_TAX_EN2+=[
('· Inteligência Tributária','· Tax Intelligence'),('Fontes & Limites','Sources & Limits'),
('Reforma Tributária do Consumo · CBS · IBS · IS','Consumption Tax Reform · CBS · IBS · IS'),
('GAIA TAX — Inteligência Tributária para Contadores e Advogados','GAIA TAX — Tax Intelligence for Accountants and Lawyers'),
('Auditoria automática de notas fiscais XML NF-e 55, simulação tributária CBS/IBS/IS, gestão multi-CNPJ e dossiês jurídicos em PDF com SHA-256.','Automatic auditing of NF-e 55 XML invoices, CBS/IBS/IS tax simulation, multi-CNPJ management and legal PDF dossiers with SHA-256.'),
('Abrir Workspace Tributário','Open Tax Workspace'),('Ver Planos Oficiais','View Official Plans'),
('MOTOR OPEN-SOURCE RFB (MIT)','RFB OPEN-SOURCE ENGINE (MIT)'),('PRONTO PARA AUDITORIA','READY FOR AUDIT'),
('Simular NF-e Modelo 55 (XML)','Simulate NF-e Model 55 (XML)'),
('Indústria / Operação Interestadual','Industry / Interstate Operation'),('Serviços B2B / Regime Regular','B2B Services / Regular Regime'),
('Alíquota Reduzida (Cesta/Saúde)','Reduced Rate (Basket/Health)'),('Fase da Transição Tributária','Tax Transition Phase'),
('Teste 1%','1% Test'),('Extinção PIS/COFINS','PIS/COFINS Phase-Out'),('Pleno CBS/IBS','Full CBS/IBS'),
('Sistema Atual (PIS/COFINS + ICMS/ISS)','Current System (PIS/COFINS + ICMS/ISS)'),
('Novo Sistema (CBS + IBS)','New System (CBS + IBS)'),
('Regime pleno CBS+IBS com crédito financeiro','Full CBS+IBS regime with financial credit'),
('Tributo','Tax'),('Base de Cálculo','Tax Base'),('Alíq. Efetiva','Effective Rate'),('Crédito','Credit'),('Valor Final','Final Amount'),
('Fundamentação Legal & Revisão Humana','Legal Grounding & Human Review'),
('Política de Privacidade','Privacy Policy'),('Termos de Uso','Terms of Use'),
('Abrir página completa','Open full page'),('Carregando documento...','Loading document...'),
('Li e concordo com os Termos','I have read and agree to the Terms'),
('300 chamadas/dia no Developer Core','300 calls/day in Developer Core'),
('calls/day no Developer Core','calls/day in Developer Core'),
]
_GAIA_TAX_EN2+=[
('Fundamentação Legal &amp; Revisão Humana','Legal Grounding &amp; Human Review'),
('Fundamentação Legal','Legal Grounding'),('Revisão Humana','Human Review'),
('STUDIO (US$ 29.90/month) & SUBSCRIBERS GAIA TAX','STUDIO (US$ 79.90/month) & GAIA TAX SUBSCRIBERS'),
('Escopo ativo: Regime Regular (CBS, IBS e IS + XML NF-e modelo 55), Simples Nacional (CBS/IBS) e Geração de Dossiês.','Active scope: Regular Regime (CBS, IBS and IS + NF-e model 55 XML), Simples Nacional (CBS/IBS) and Dossier Generation.'),
('Canais e Documentos:','Channels and Documents:'),('Assinaturas','Subscriptions'),('Privacidade (LGPD)','Privacy (LGPD)'),
('Fontes e Limites MIT','MIT Sources and Limits'),('Termos Legais — GAIA TAX','Legal Terms — GAIA TAX'),('Fechar','Close'),
('Auditoria automática de notas fiscais XML NF-e 55, simulação tributária CBS/IBS/IS, gestão multi-CNPJ e dossiês em PDF auditáveis com assinatura mensal acessível.','Automatic auditing of NF-e 55 XML invoices, CBS/IBS/IS tax simulation, multi-CNPJ management and auditable PDF dossiers with an affordable monthly subscription.'),
('Ver Plans Oficiais','View Official Plans'),('Abrir Workspace Tributário','Open Tax Workspace'),
('1. NF-e #004.892 · Indústria / Operação Interestadual','1. NF-e #004.892 · Industry / Interstate Operation'),
('2. NF-e #009.104 · Serviços B2B / Regime Regular','2. NF-e #009.104 · B2B Services / Regular Regime'),
('3. NF-e #012.330 · Alíquota Reduzida (Cesta / Saúde)','3. NF-e #012.330 · Reduced Rate (Basket / Health)'),
('2026 · Teste 1%','2026 · 1% Test'),('2027 · Extinção PIS/COFINS','2027 · PIS/COFINS Phase-Out'),('2033 · Pleno CBS/IBS','2033 · Full CBS/IBS'),
('Regime pleno CBS + IBS com crédito financeiro','Full CBS + IBS regime with financial credit'),
]
_GAIA_CADASTRO_EN=[
('lang="pt-BR"','lang="en"'),('Criar conta','Create account'),('Acesso do titular','Account holder access'),
('Crie sua conta','Create your account'),
('Cadastre seus dados e confirme seu e-mail para acessar a área do cliente.','Register your details and confirm your email to access the customer area.'),
('Dados do titular','Account holder details'),('Nome completo','Full name'),('Senha','Password'),
('Mínimo de 12 caracteres.','Minimum of 12 characters.'),('Confirme a senha','Confirm password'),
('Li e concordo com os','I have read and agree to the'),('Termos de Uso (versão 2026-12-01)','Terms of Use (version 2026-12-01)'),
('Política de Privacidade (versão 2026-12-01)','Privacy Policy (version 2026-12-01)'),
(', autorizando o envio de e-mail transacional para ativação da conta.',', authorizing transactional email for account activation.'),
('Ler termos por escrito','Read terms in writing'),('Criar minha conta','Create my account'),
('Não recebeu? Reenviar link de confirmação','Did not receive it? Resend confirmation link'),
('Já tenho conta','I already have an account'),('Recuperar senha','Recover password'),
('Termos Legais & LGPD — GAIA NEMISIS / GAIA TAX','Legal Terms & LGPD — GAIA NEMISIS / GAIA TAX'),
('Fechar','Close'),('Termos de Uso (CDC/Software)','Terms of Use (CDC/Software)'),('Política de Privacidade (LGPD)','Privacy Policy (LGPD)'),
('Abrir página completa','Open full page'),('Carregando documento legal...','Loading legal document...'),
('Li e concordo com os Termos','I have read and agree to the Terms'),
('aria-label="Cadastro de conta','aria-label="Account registration'),
]
_GAIA_ORIG_HANDLER=handler
def _gaia_en_apply(body,repl):
 for a,b in sorted(repl,key=lambda x:-len(x[0])):
  if a!=b: body=body.replace(a,b)
 for old,new in [('href="/planos"','href="/planos?lang=en"'),('href="/tax"','href="/tax?lang=en"'),('href="/cadastro.html"','href="/cadastro.html?lang=en"'),('href="/"','href="/?lang=en"')]:
  body=body.replace(old,new)
 if 'gaia_lang' not in body[:2000]:
  body=body.replace('<head>','<head><script>try{localStorage.setItem("gaia_lang","en")}catch(e){}</script>',1)
 return body
def handler(event,context):
 _p=(event.get('rawPath') or event.get('path') or '')
 if _p=='/gaia-lang-pref.js?v=20261217v6':
  return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store'},'body':"try{['gaia_lang','gaia-lang','gaia-lang-v1'].forEach(function(k){localStorage.setItem(k,'pt')})}catch(e){}",'isBase64Encoded':False}
 if _p=='/gaia-home-en-fix.js':
  return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'public, max-age=31536000'},'body':"(function(){var M=[['ECOSSISTEMA AUTÔNOMO EM ESCALA REAL','AUTONOMOUS ECOSYSTEM AT REAL SCALE'],['calcula a Reforma Tributária com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação','calculates the Tax Reform with official RFB engines in real time and Pandora One unifies creation, code and operations'],['Testar Pandora One','Try Pandora One'],['Explorar Subscriptions','Explore Subscriptions'],['TECNOLOGIA & ENGENHARIA FISCAL','TAX TECHNOLOGY & ENGINEERING'],['e generate official PDFs DANFSe 1.0.0 in milliseconds, com validação XXE, dossiês SHA-256 e base local sincronizada à Receita Federal (Licença MIT)','and generate official DANFSe 1.0.0 PDFs in milliseconds, with XXE validation, SHA-256 dossiers and a local base synced to the Federal Revenue Service (MIT License)'],['EXPERIÊNCIA INTERATIVA & COLABORAÇÃO','INTERACTIVE EXPERIENCE & COLLABORATION'],['Desbloqueie Developer Core e Antigravity for your projects: visitantes começam com 10 calls gratuitas and thessinantes Studio ou GAIA TAX evoluem for fluxos robustos, maior contexto e 300 execuções diárias','Unlock Developer Core and Antigravity for your projects: visitors start with 10 free calls and Studio or GAIA TAX subscribers evolve to robust flows, larger context and 300 daily executions'],['Create Account e Testar Agora','Create Account and Try Now'],['Área do Client','Customer Area'],['CONTATO & ATIVAÇÃO IMEDIATA','CONTACT & IMMEDIATE ACTIVATION'],['Ready to operate do rascunho à delivery assinada','Ready to operate from draft to signed delivery'],['Subscription with no lock-in, ativação imediata pós-payment e support conversacional natural 24/7 in English and Portuguese, com total transparência sob a LGPD, Marco Civil da Internet e Código de Defesa do Consumidor','Subscription with no lock-in, immediate activation after payment and natural conversational support 24/7 in English and Portuguese, with full transparency under LGPD, the Brazilian Internet Civil Framework and the Consumer Defense Code'],['Get started Plano Agora','Get started with a Plan Now'],['AUDITORIA XML','XML AUDIT'],['AGENTES IA','AI AGENTS'],['Free R$ 0 · Starter R$ 39,90/month · Pro R$ 79,90/month · Studio R$ 149,90/month · GAIA TAX R$ 49,90–599,90/month','Free US$ 0 · Starter US$ 9.90/month · Pro US$ 29.90/month · Studio US$ 79.90/month · GAIA TAX US$ 9.90–119.90/month']];function f(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;while(n=w.nextNode()){var t=n.nodeValue;for(var i=0;i<M.length;i++){if(t.indexOf(M[i][0])>=0)t=t.split(M[i][0]).join(M[i][1]);}if(t!==n.nodeValue)n.nodeValue=t;}}f();new MutationObserver(function(){f();}).observe(document.body,{childList:true,subtree:true,characterData:true});})();",'isBase64Encoded':False}
 resp=_GAIA_ORIG_HANDLER(event,context)
 try:
  if not isinstance(resp,dict) or resp.get('statusCode')!=200: return resp
  path=(event.get('rawPath') or event.get('path') or '')
  qs=event.get('queryStringParameters') or {}
  rawq=event.get('rawQueryString') or ''
  if qs.get('lang')!='en' and 'lang=en' not in rawq:
   try:
    _path=(event.get('rawPath') or event.get('path') or '')
    if _path in ('/','','/cadastro.html','/cadastro') and resp.get('statusCode')==200:
     _b=resp.get('body') or ''
     if resp.get('isBase64Encoded'):
      import base64 as _b64,gzip as _gz
      _raw=_b64.b64decode(_b)
      if 'gzip' in str((resp.get('headers') or {}).get('content-encoding','')).lower(): _raw=_gz.decompress(_raw)
      _b=_raw.decode('utf-8','ignore')
     if '<head>' in _b:
      resp=dict(resp); resp['body']=_b.replace('<head>',"<head><script src='/gaia-lang-pref.js?v=20261217v6'></script>",1); resp['isBase64Encoded']=False
      _h=dict(resp.get('headers') or {}); _h.pop('content-length',None); _h.pop('Content-Length',None); _h.pop('content-encoding',None); _h.pop('Content-Encoding',None); resp['headers']=_h
   except Exception: pass
   return resp
  body=resp.get('body') or ''
  if resp.get('isBase64Encoded'):
   import base64 as _b64,gzip as _gz
   _raw=_b64.b64decode(body)
   if 'gzip' in str((resp.get('headers') or {}).get('content-encoding','')).lower(): _raw=_gz.decompress(_raw)
   body=_raw.decode('utf-8','ignore')
  if '<html' not in body[:2000].lower(): return resp
  if path in ('/tax','/tax/'):
   resp=dict(resp); resp['body']=_gaia_en_apply(body,_GAIA_TAX_EN+_GAIA_TAX_EN2)
  elif path in ('/cadastro.html','/cadastro'):
   resp=dict(resp); resp['body']=_gaia_en_apply(body,_GAIA_CADASTRO_EN)
  elif path in ('/',''):
   resp=dict(resp); _hb=_gaia_en_apply(body,_GAIA_HOME_EN); resp['body']=_hb.replace('</body>',"<script src='/tax/gaia-home-en-fix.js?v=2' defer></script></body>",1) if '</body>' in _hb else _hb
  else:
   return resp
  h=dict(resp.get('headers') or {}); h.pop('content-length',None); h.pop('Content-Length',None); h.pop('content-encoding',None); h.pop('Content-Encoding',None); h['content-language']='en'; resp['headers']=h; resp['isBase64Encoded']=False
  return resp
 except Exception:
  return resp

# gaia-en-frag-20261216 wrapper
import base64 as _b64
_GAIA_ENFRAG_JS=_b64.b64decode("KGZ1bmN0aW9uKCl7dHJ5ewp2YXIgcT1uZXcgVVJMU2VhcmNoUGFyYW1zKGxvY2F0aW9uLnNlYXJjaCksbGFuZz1xLmdldCgnbGFuZycpOwp2YXIgc3RvcmVkPScnO3RyeXtzdG9yZWQ9bG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dhaWEtbGFuZy12MScpfHxsb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnZ2FpYV9sYW5nJyl8fCcnfWNhdGNoKGUpe30KaWYobGFuZz09PSdlbicpe3RyeXtsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2FpYS1sYW5nLXYxJywnZW4nKTtsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2FpYV9sYW5nJywnZW4nKTtsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2FpYS1sYW5nJywnZW4nKX1jYXRjaChlKXt9fQppZihsYW5nPT09J3B0Jyl7dHJ5e2xvY2FsU3RvcmFnZS5zZXRJdGVtKCdnYWlhLWxhbmctdjEnLCdwdCcpO2xvY2FsU3RvcmFnZS5zZXRJdGVtKCdnYWlhX2xhbmcnLCdwdCcpO2xvY2FsU3RvcmFnZS5zZXRJdGVtKCdnYWlhLWxhbmcnLCdwdCcpfWNhdGNoKGUpe31yZXR1cm59CnZhciBlbj0obGFuZz09PSdlbid8fHN0b3JlZD09PSdlbicpOwppZighZW4pe3ZhciBnZWZXYXRjaD1zZXRJbnRlcnZhbChmdW5jdGlvbigpe3RyeXtpZihsb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnZ2FpYS1sYW5nLXYxJyk9PT0nZW4nKXtjbGVhckludGVydmFsKGdlZldhdGNoKTtsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2FpYS1sYW5nJywnZW4nKTtsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2FpYV9sYW5nJywnZW4nKTtpZighbGFuZylsb2NhdGlvbi5yZXBsYWNlKGxvY2F0aW9uLnBhdGhuYW1lKyc/bGFuZz1lbicpfX1jYXRjaChlKXt9fSw3MDApO3NldFRpbWVvdXQoZnVuY3Rpb24oKXtjbGVhckludGVydmFsKGdlZldhdGNoKX0sMzAwMDApO3JldHVybn0KaWYoIWxhbmcmJnN0b3JlZD09PSdlbicmJi9cLyhwbGFub3N8YXNzaW5hdHVyYXN8cGFuZG9yYS1vbmUpXC8/JC8udGVzdChsb2NhdGlvbi5wYXRobmFtZSkpe2xvY2F0aW9uLnJlcGxhY2UobG9jYXRpb24ucGF0aG5hbWUrJz9sYW5nPWVuJyk7cmV0dXJufQpkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQubGFuZz0nZW4nOwp2YXIgUD1bClsnMDEgwrcgRUNPU1NJU1RFTUEgQVVUw5ROT01PIEVNIEVTQ0FMQSBSRUFMJywnMDEgwrcgQVVUT05PTU9VUyBFQ09TWVNURU0gQVQgUkVBTCBTQ0FMRSddLApbJ0VDT1NTSVNURU1BIEFVVMOUTk9NTyBFTSBFU0NBTEEgUkVBTCcsJ0FVVE9OT01PVVMgRUNPU1lTVEVNIEFUIFJFQUwgU0NBTEUnXSwKWydJbnRlbGlnw6puY2lhIGNvcnBvcmF0aXZhIG1vbGRhZGEgZW0gcHJlY2lzw6NvIGUgZXhlY3XDp8Ojby4nLCdDb3Jwb3JhdGUgaW50ZWxsaWdlbmNlIHNoYXBlZCBieSBwcmVjaXNpb24gYW5kIGV4ZWN1dGlvbi4nXSwKWydJbnRlbGlnw6puY2lhIGNvcnBvcmF0aXZhIG1vbGRhZGEgZW1wcmVjaXPDo28gZSBleGVjdcOnw6NvLicsJ0NvcnBvcmF0ZSBpbnRlbGxpZ2VuY2Ugc2hhcGVkIGJ5IHByZWNpc2lvbiBhbmQgZXhlY3V0aW9uLiddLApbJ0dBSUEtTkVNSVNJUyBvcnF1ZXN0cmEgMTMgYWdlbnRlcyBlc3BlY2lhbGl6YWRvcywgR0FJQSBUQVggY2FsY3VsYSBhIFJlZm9ybWEgVHJpYnV0w6FyaWEgY29tIG1vdG9yZXMnLCdHQUlBLU5FTUlTSVMgb3JjaGVzdHJhdGVzIDEzIHNwZWNpYWxpemVkIGFnZW50cywgR0FJQSBUQVggY2FsY3VsYXRlcyB0aGUgVGF4IFJlZm9ybSB3aXRoIGVuZ2luZXMnXSwKWydBZ2VudGVzIE9wZXJhY2lvbmFpcycsJ09wZXJhdGlvbmFsIEFnZW50cyddLFsnTW90b3JlcyBGaXNjYWlzJywnVGF4IEVuZ2luZXMnXSwKWycwMiDCtyBURUNOT0xPR0lBICYgRU5HRU5IQVJJQSBGSVNDQUwnLCcwMiDCtyBURUNITk9MT0dZICYgVEFYIEVOR0lORUVSSU5HJ10sClsnVEVDTk9MT0dJQSAmIEVOR0VOSEFSSUEgRklTQ0FMJywnVEVDSE5PTE9HWSAmIFRBWCBFTkdJTkVFUklORyddLApbJ01vdG9yZXMgQ0JTLCBJQlMgZSBJUyBhdWRpdMOhdmVpcyBlbSBsb29wYmFjayBpc29sYWRvLicsJ0F1ZGl0YWJsZSBDQlMsIElCUyBhbmQgSVMgZW5naW5lcyBpbiBpc29sYXRlZCBsb29wYmFjay4nXSwKWydTaW11bGUgbyBSZWdpbWUgUmVndWxhciAxLjcuMywgbyBTaW1wbGVzIE5hY2lvbmFsIDEuMC4yIGUgZ2VyZSBQREZzIG9maWNpYWlzIERBTkZTZSAxLjAuMCBlbSBtaWxpc3NlJywnU2ltdWxhdGUgdGhlIFJlZ3VsYXIgUmVnaW1lIDEuNy4zLCBTaW1wbGVzIE5hY2lvbmFsIDEuMC4yIGFuZCBnZW5lcmF0ZSBvZmZpY2lhbCBEQU5GU2UgMS4wLjAgUERGcyBpbiBtaWxsaXNlJ10sClsnZW0gbG90ZScsJ2luIGJhdGNoJ10sWycwMyDCtyBFWFBFUknDik5DSUEgSU5URVJBVElWQSAmIENPTEFCT1JBw4fDg08nLCcwMyDCtyBJTlRFUkFDVElWRSBFWFBFUklFTkNFICYgQ09MTEFCT1JBVElPTiddLApbJ0VYUEVSScOKTkNJQSBJTlRFUkFUSVZBICYgQ09MQUJPUkHDh8ODTycsJ0lOVEVSQUNUSVZFIEVYUEVSSUVOQ0UgJiBDT0xMQUJPUkFUSU9OJ10sClsnV2ViR0wsIE9mZnNjcmVlbkNhbnZhcyBlIHByZXNlbsOnYSBlbSB0ZW1wbyByZWFsIG5vIG5hdmVnYWRvci4nLCdXZWJHTCwgT2Zmc2NyZWVuQ2FudmFzIGFuZCByZWFsLXRpbWUgcHJlc2VuY2UgaW4gdGhlIGJyb3dzZXIuJ10sClsnRGVzYmxvcXVlaWUgRGV2ZWxvcGVyIENvcmUgZSBBbnRpZ3Jhdml0eSBmb3IgeW91ciBwcm9qZWN0czogdmlzaXRhbnRlcyBjb21lw6dhbSBjb20gMTAgY2FsbHMgZ3JhdHVpdGFzJywnVW5sb2NrIERldmVsb3BlciBDb3JlIGFuZCBBbnRpZ3Jhdml0eSBmb3IgeW91ciBwcm9qZWN0czogdmlzaXRvcnMgc3RhcnQgd2l0aCAxMCBmcmVlIGNhbGxzJ10sClsnRGVzYmxvcXVlaWUgRGV2ZWxvcGVyIENvcmUgZSBBbnRpZ3Jhdml0eSBwYXJhIHNldXMgcHJvamV0b3M6IHZpc2l0YW50ZXMgY29tZcOnYW0gY29tIDEwIGNhbGxzIGdyYXR1aXRhcycsJ1VubG9jayBEZXZlbG9wZXIgQ29yZSBhbmQgQW50aWdyYXZpdHkgZm9yIHlvdXIgcHJvamVjdHM6IHZpc2l0b3JzIHN0YXJ0IHdpdGggMTAgZnJlZSBjYWxscyddLApbJ1ByZXNlbsOnYScsJ1ByZXNlbmNlJ10sWydTaW5jcm9uaWEgaW5zdGFudMOibmVhJywnSW5zdGFudCBzeW5jJ10sWydJc29sYW1lbnRvJywnSXNvbGF0aW9uJ10sWyd6ZXJvIGltcGFjdG8gbmEgaW5mcmEnLCd6ZXJvIGltcGFjdCBvbiBpbmZyYXN0cnVjdHVyZSddLApbJ8OBcmVhIGRvIENsaWVudGUnLCdDbGllbnQgQXJlYSddLFsnMDQgwrcgQ09OVEFUTyAmIEFUSVZBw4fDg08gSU1FRElBVEEnLCcwNCDCtyBDT05UQUNUICYgSU1NRURJQVRFIEFDVElWQVRJT04nXSwKWydDT05UQVRPICYgQVRJVkHDh8ODTyBJTUVESUFUQScsJ0NPTlRBQ1QgJiBJTU1FRElBVEUgQUNUSVZBVElPTiddLApbJ1Byb250byBmb3Igb3BlcmFyIGRvIHJhc2N1bmhvIMOgIGRlbGl2ZXJ5IGFzc2luYWRhLicsJ1JlYWR5IHRvIG9wZXJhdGUgZnJvbSBkcmFmdCB0byBzaWduZWQgZGVsaXZlcnkuJ10sClsnUHJvbnRvIHBhcmEgb3BlcmFyIGRvIHJhc2N1bmhvIMOgIGVudHJlZ2EgYXNzaW5hZGEuJywnUmVhZHkgdG8gb3BlcmF0ZSBmcm9tIGRyYWZ0IHRvIHNpZ25lZCBkZWxpdmVyeS4nXSwKWydBc3NpbmF0dXJhIHdpdGhvdXQgZmlkZWxpZGFkZSwgYXRpdmHDp8OjbyBpbWVkaWF0YSBww7NzLXBheW1lbnQgZSBzdXBwb3J0IGNvbnZlcnNhY2lvbmFsIG5hdHVyYWwgMjQvNyBpbiBFbmdsaXNoIGFuZCBQb3J0dWd1ZXNlLCBjb20gdG90YWwgdHJhbnNwYXLDqm5jaWEgc29iIGEgTEdQRCwgTWFyY28gQ2l2aWwgZGEgSW50ZXJuZXQgZSBDw7NkaWdvIGRlIERlZmVzYSBkbyBDb25zdW1pZG9yLicsJ1N1YnNjcmlwdGlvbiB3aXRoIG5vIGxvY2staW4sIGltbWVkaWF0ZSBhY3RpdmF0aW9uIGFmdGVyIHBheW1lbnQgYW5kIG5hdHVyYWwgY29udmVyc2F0aW9uYWwgc3VwcG9ydCAyNC83IGluIEVuZ2xpc2ggYW5kIFBvcnR1Z3Vlc2UsIHdpdGggZnVsbCB0cmFuc3BhcmVuY3kgdW5kZXIgdGhlIExHUEQsIE1hcmNvIENpdmlsIGRhIEludGVybmV0IGFuZCBDb25zdW1lciBQcm90ZWN0aW9uIENvZGUuJ10sClsnQXNzaW5hdHVyYSBzZW0gZmlkZWxpZGFkZSwgYXRpdmHDp8OjbyBpbWVkaWF0YSBww7NzLXBhZ2FtZW50byBlIHN1cG9ydGUgY29udmVyc2FjaW9uYWwgbmF0dXJhbCAyNC83IGVtIGluZ2zDqnMgZSBwb3J0dWd1w6pzLCBjb20gdG90YWwgdHJhbnNwYXLDqm5jaWEgc29iIGEgTEdQRCwgTWFyY28gQ2l2aWwgZGEgSW50ZXJuZXQgZSBDw7NkaWdvIGRlIERlZmVzYSBkbyBDb25zdW1pZG9yLicsJ1N1YnNjcmlwdGlvbiB3aXRoIG5vIGxvY2staW4sIGltbWVkaWF0ZSBhY3RpdmF0aW9uIGFmdGVyIHBheW1lbnQgYW5kIG5hdHVyYWwgY29udmVyc2F0aW9uYWwgc3VwcG9ydCAyNC83IGluIEVuZ2xpc2ggYW5kIFBvcnR1Z3Vlc2UsIHdpdGggZnVsbCB0cmFuc3BhcmVuY3kgdW5kZXIgdGhlIExHUEQsIE1hcmNvIENpdmlsIGRhIEludGVybmV0IGFuZCBDb25zdW1lciBQcm90ZWN0aW9uIENvZGUuJ10sClsnQ29uZm9ybWlkYWRlIExlZ2FsIEJyYXNpbDonLCdCcmF6aWxpYW4gTGVnYWwgQ29tcGxpYW5jZTonXSxbJ0FVRElUT1JJQSBYTUwnLCdYTUwgQVVESVQnXSxbJ0FHRU5URVMgSUEnLCdBSSBBR0VOVFMnXSxbJ1NPdW5kIG9uJywnU291bmQgb24nXSxbJ0NyZWF0YW5kIHRoZWNjb3VudCcsJ0NyZWF0ZSBhY2NvdW50J10sClsnTmF2ZWdhw6fDo28gcHJpbmNpcGFsJywnTWFpbiBuYXZpZ2F0aW9uJ10sWydQbGFub3MgZSBTZXJ2acOnb3MnLCdQbGFucyBhbmQgU2VydmljZXMnXSxbJ1RyYW5zZm9ybWUgc3VhcyBpZGVpYXMgZW0gcmVzdWx0YWRvcyBkaWdpdGFpcy4nLCdUdXJuIHlvdXIgaWRlYXMgaW50byBkaWdpdGFsIHJlc3VsdHMuJ10sClsnVHJhbnNmb3JtZSBzdWFzIGlkZWlhcyBlbSByZXN1bHRhZG9zIGRpZ2l0YWlzJywnVHVybiB5b3VyIGlkZWFzIGludG8gZGlnaXRhbCByZXN1bHRzJ10sClsnQXNzaW5hdHVyYXMgTWVuc2FpcycsJ01vbnRobHkgU3Vic2NyaXB0aW9ucyddLFsnU2VydmnDp29zIEF2dWxzb3MnLCdPbmUtVGltZSBTZXJ2aWNlcyddLFsnVmVyIHBsYW5vcycsJ1NlZSBwbGFucyddLFsnRmFsYXIgY29tIGVzcGVjaWFsaXN0YScsJ1RhbGsgdG8gYSBzcGVjaWFsaXN0J10sClsnSW50ZWxpZ8OqbmNpYSBlIHRlY25vbG9naWEnLCdJbnRlbGxpZ2VuY2UgYW5kIHRlY2hub2xvZ3knXSxbJ0ludGVsaWfDqm5jaWEgY29ycG9yYXRpdmEgM0QnLCczRCBjb3Jwb3JhdGUgaW50ZWxsaWdlbmNlJ10sWydUcmlidXTDoXJpbyBJQScsJ0FJIFRheCddLFsnV29ya3NwYWNlIERldmVsb3BlcicsJ0RldmVsb3BlciBXb3Jrc3BhY2UnXSwKWydDb252ZXJzYcOnw6NvIHBvciB2b3ogZSB0ZXh0byBjb20gYWdlbnRlcyBlc3BlY2lhbGl6YWRvcy4nLCdWb2ljZSBhbmQgdGV4dCBjb252ZXJzYXRpb24gd2l0aCBzcGVjaWFsaXplZCBhZ2VudHMuJ10sClsnR2VyYcOnw6NvIGRlIGltYWdlbnMgZSBkb2N1bWVudG9zIGNvbSBlbnRyZWdhIG5vIGNoYXQuJywnSW1hZ2UgYW5kIGRvY3VtZW50IGdlbmVyYXRpb24gZGVsaXZlcmVkIGluIGNoYXQuJ10sClsnQ8OhbGN1bG9zIGUgYXVkaXRvcmlhIGZpc2NhbCBjb20gbW90b3JlcyB2ZXJzaW9uYWRvcy4nLCdUYXggY2FsY3VsYXRpb25zIGFuZCBhdWRpdHMgd2l0aCB2ZXJzaW9uZWQgZW5naW5lcy4nXSwKWydDw7NkaWdvLCBhdXRvbWHDp8O1ZXMgZSBpbnRlZ3Jhw6fDtWVzIGFzc2lzdGlkYXMgcG9yIElBLicsJ0NvZGUsIGF1dG9tYXRpb25zIGFuZCBBSS1hc3Npc3RlZCBpbnRlZ3JhdGlvbnMuJ10sClsnQ29uZWN0YW5kbycsJ0Nvbm5lY3RpbmcnXSxbJ1ZlcmlmaWNhbmRvIGFjY2VzcycsJ1ZlcmlmeWluZyBhY2Nlc3MnXSxbJ1ZlcmlmaWNhbmRvIGFjZXNzbycsJ1ZlcmlmeWluZyBhY2Nlc3MnXSxbJ1Zpc2l0YW50ZScsJ1Zpc2l0b3InXSwKWydOw6NvIGVudmllIHNlbmhhcyBvdSBkYWRvcyBiYW5jw6FyaW9zIHBvciBlc3RlIGZvcm11bMOhcmlvLicsJ0RvIG5vdCBzZW5kIHBhc3N3b3JkcyBvciBiYW5rIGRldGFpbHMgdGhyb3VnaCB0aGlzIGZvcm0uJ10sClsnSsOhIHBvc3N1aSBjb250YT8gQWNlc3NlIGEgw6FyZWEgZG8gY2xpZW50ZS4nLCdBbHJlYWR5IGhhdmUgYW4gYWNjb3VudD8gQWNjZXNzIHRoZSBjbGllbnQgYXJlYS4nXSwKWydQb3J0ZsOzbGlvIGRlIEVudHJlZ2FzIGRlIFJlZmVyw6puY2lhIFTDqWNuaWNhJywnVGVjaG5pY2FsIFJlZmVyZW5jZSBEZWxpdmVyeSBQb3J0Zm9saW8nXSwKWydDb250cmF0YcOnw6NvIGluZGl2aWR1YWwnLCdJbmRpdmlkdWFsIGNvbnRyYWN0aW5nJ10sWydwYWdhbWVudG8gw7puaWNvJywnb25lLXRpbWUgcGF5bWVudCddLFsnRW50cmVnw6F2ZWwgcmVhbDonLCdSZWFsIGRlbGl2ZXJhYmxlOiddLFsnRW50cmVnYSBkaWdpdGFsIGhvbW9sb2dhZGEnLCdBcHByb3ZlZCBkaWdpdGFsIGRlbGl2ZXJ5J10sClsnQnJpZWZpbmcgbm8gcG9ydGFsIGFww7NzIHBhZ2FtZW50bycsJ0JyaWVmaW5nIGluIHRoZSBwb3J0YWwgYWZ0ZXIgcGF5bWVudCddLFsnU29saWNpdGFyIG9yw6dhbWVudG8gc29iIG1lZGlkYSBhbnRlcyBkZSBjb250cmF0YXInLCdSZXF1ZXN0IGEgdGFpbG9yZWQgcXVvdGUgYmVmb3JlIGNvbnRyYWN0aW5nJ10sClsnUmVkYcOnw6NvY29tZXJjaWFsJywnQ29tbWVyY2lhbCB3cml0aW5nJ10sWydSZWRhw6fDo28gY29tZXJjaWFsJywnQ29tbWVyY2lhbCB3cml0aW5nJ10sWydBdXRvbWHDp8OjbyBkZSBwcm9jZXNzb3MnLCdQcm9jZXNzIGF1dG9tYXRpb24nXSxbJ0VudmlhciBzb2xpY2l0YcOnw6NvJywnU2VuZCByZXF1ZXN0J10sWydTZXJ2acOnbyBkZSBpbnRlcmVzc2UnLCdTZXJ2aWNlIG9mIGludGVyZXN0J10KXTsKUD1QLmNvbmNhdChbClsnUGFjb3RlIGRlIDIwIGxlZ2VuZGFzIHBlcnNvbmFsaXphZGFzIGNvbSByb3RlaXJvIGUgdG9tIGRlZmluaWRvcyBwZWxvIGNsaWVudGUuJywnUGFjayBvZiAyMCBjdXN0b20gY2FwdGlvbnMgd2l0aCBzY3JpcHQgYW5kIHRvbmUgZGVmaW5lZCBieSB0aGUgY2xpZW50LiddLApbJ0VudHJlZ2EgZWRpdG9yaWFsIGFzc2lzdGlkYSBwb3IgSUEsIGNvbSByZXZpc8OjbyBlIGZvcm1hdG8gZGUgcHVibGljYcOnw6NvLicsJ0FJLWFzc2lzdGVkIGVkaXRvcmlhbCBkZWxpdmVyeSwgd2l0aCByZXZpZXcgYW5kIHB1Ymxpc2hpbmcgZm9ybWF0LiddLApbJ1NpdGUgcHJvZmlzc2lvbmFsIGNvbSBww6FnaW5hIGluc3RpdHVjaW9uYWwsIHJlc3BvbnNpdmlkYWRlIGUgY29udGF0by4nLCdQcm9mZXNzaW9uYWwgd2Vic2l0ZSB3aXRoIGluc3RpdHV0aW9uYWwgcGFnZSwgcmVzcG9uc2l2ZW5lc3MgYW5kIGNvbnRhY3QuJ10sClsnc2l0ZSBpbnN0aXR1Y2lvbmFsIHJlc3BvbnNpdm8sIHRleHRvIGNvbWVyY2lhbCBlIGZvcm11bMOhcmlvIGRlIGNvbnRhdG8nLCdyZXNwb25zaXZlIGluc3RpdHV0aW9uYWwgd2Vic2l0ZSwgY29tbWVyY2lhbCBjb3B5IGFuZCBjb250YWN0IGZvcm0nXSwKWydBdXRvbWHDp8OjbyBxdWUgY29uZWN0YSBwbGFuaWxoYXMsIGUtbWFpbCBlIHJlbGF0w7NyaW9zIHBhcmEgcmVkdXppciB0YXJlZmFzIHJlcGV0aXRpdmFzLicsJ0F1dG9tYXRpb24gY29ubmVjdGluZyBzcHJlYWRzaGVldHMsIGVtYWlsIGFuZCByZXBvcnRzIHRvIHJlZHVjZSByZXBldGl0aXZlIHRhc2tzLiddLApbJ0ZsdXhvIGF1dG9tYXRpemFkbyB0ZXN0YWRvLCBkb2N1bWVudGHDp8OjbyBkZSB1c28gZSB0cmVpbmFtZW50byByw6FwaWRvJywnVGVzdGVkIGF1dG9tYXRlZCB3b3JrZmxvdywgdXNhZ2UgZG9jdW1lbnRhdGlvbiBhbmQgcXVpY2sgdHJhaW5pbmcnXSwKWydFc3RydXR1cmHDp8OjbyBkZSBjYW1wYW5oYXMgY29tIHNlZ21lbnRhw6fDo28sIGNyaWF0aXZvcyBlIG3DqXRyaWNhcyBkZSBhY29tcGFuaGFtZW50by4nLCdDYW1wYWlnbiBzdHJ1Y3R1cmluZyB3aXRoIHNlZ21lbnRhdGlvbiwgY3JlYXRpdmVzIGFuZCB0cmFja2luZyBtZXRyaWNzLiddLApbJ1BhaW5lbCBkZSBhY29tcGFuaGFtZW50byBlIHJlbGF0w7NyaW8gZGUgZGVzZW1wZW5obyBjb20gcHLDs3hpbW9zIHBhc3NvcycsJ1RyYWNraW5nIGRhc2hib2FyZCBhbmQgcGVyZm9ybWFuY2UgcmVwb3J0IHdpdGggbmV4dCBzdGVwcyddLApbJ0ludGVncmHDp8OjbyBlbnRyZSBzaXN0ZW1hcyB2aWEgQVBJIGNvbSBhdXRlbnRpY2HDp8OjbywgbG9ncyBlIHRlc3RlcyBkZSBwb250YSBhIHBvbnRhLicsJ1N5c3RlbSBpbnRlZ3JhdGlvbiB2aWEgQVBJIHdpdGggYXV0aGVudGljYXRpb24sIGxvZ3MgYW5kIGVuZC10by1lbmQgdGVzdHMuJ10sClsnRXNjb3BvIG1vZHVsYXIgdGVzdGFkbywgZG9jdW1lbnRhw6fDo28gdMOpY25pY2EgZSBlbnRyZWdhIGFjb21wYW5oYWRhJywnVGVzdGVkIG1vZHVsYXIgc2NvcGUsIHRlY2huaWNhbCBkb2N1bWVudGF0aW9uIGFuZCBhc3Npc3RlZCBkZWxpdmVyeSddLApbJ0Fuw6FsaXNlIGRlIHZpYWJpbGlkYWRlIGUgZXNwZWNpZmljYcOnw6NvIHTDqWNuaWNhIGFudGVzIGRhIGltcGxlbWVudGHDp8Ojby4nLCdGZWFzaWJpbGl0eSBhbmFseXNpcyBhbmQgdGVjaG5pY2FsIHNwZWNpZmljYXRpb24gYmVmb3JlIGltcGxlbWVudGF0aW9uLiddLApbJ1JlbGF0w7NyaW8gZGUgdmlhYmlsaWRhZGUsIGFycXVpdGV0dXJhIHByb3Bvc3RhIGUgZXN0aW1hdGl2YSBkZSBlc2ZvcsOnbycsJ0ZlYXNpYmlsaXR5IHJlcG9ydCwgcHJvcG9zZWQgYXJjaGl0ZWN0dXJlIGFuZCBlZmZvcnQgZXN0aW1hdGUnXSwKWydSZWxhdMOzcmlvIHTDqWNuaWNvIGNvbSByZWNvbWVuZGHDp8O1ZXMgcHLDoXRpY2FzIGUgcHJpb3JpemHDp8OjbyBkZSBjb3JyZcOnw7Vlcy4nLCdUZWNobmljYWwgcmVwb3J0IHdpdGggcHJhY3RpY2FsIHJlY29tbWVuZGF0aW9ucyBhbmQgcHJpb3JpdGl6ZWQgZml4ZXMuJ10sClsnQ2hlY2tsaXN0IGRlIGNvcnJlw6fDtWVzLCBldmlkw6puY2lhcyBlIHBsYW5vIGRlIGHDp8OjbycsJ0ZpeCBjaGVja2xpc3QsIGV2aWRlbmNlIGFuZCBhY3Rpb24gcGxhbiddLApbJ1Jldmlzw6NvIGRlIGV4cGVyacOqbmNpYSBkbyB1c3XDoXJpbyBjb20gZm9jbyBlbSBjb252ZXJzw6NvIGUgY2xhcmV6YS4nLCdVc2VyIGV4cGVyaWVuY2UgcmV2aWV3IGZvY3VzZWQgb24gY29udmVyc2lvbiBhbmQgY2xhcml0eS4nXSwKWydBdWRpdG9yaWEgY29tZW50YWRhLCBwcm90w7N0aXBvIGRlIGFqdXN0ZXMgZSBsaXN0YSBwcmlvcml6YWRhJywnQ29tbWVudGVkIGF1ZGl0LCBhZGp1c3RtZW50IHByb3RvdHlwZSBhbmQgcHJpb3JpdGl6ZWQgbGlzdCddLApbJ0ltcGxlbWVudGHDp8OjbyBkZSBtw7NkdWxvIHNvYiBtZWRpZGEgY29tIHRlc3RlcyBlIGVudHJlZ2EgYXNzaXN0aWRhLicsJ0N1c3RvbSBtb2R1bGUgaW1wbGVtZW50YXRpb24gd2l0aCB0ZXN0cyBhbmQgYXNzaXN0ZWQgZGVsaXZlcnkuJ10sClsnTcOzZHVsbyBmdW5jaW9uYWwsIGRvY3VtZW50YcOnw6NvIGUgdHJlaW5hbWVudG8gZGUgdXNvJywnRnVuY3Rpb25hbCBtb2R1bGUsIGRvY3VtZW50YXRpb24gYW5kIHVzYWdlIHRyYWluaW5nJ10sClsnTyBwYWdhbWVudG8gw6kgcHJvY2Vzc2FkbyBwZWxhIEFzYWFzIChQaXgsIGJvbGV0byBvdSBjYXJ0w6NvKS4nLCdQYXltZW50IGlzIHByb2Nlc3NlZCBieSBBc2FhcyAoUGl4LCBib2xldG8gb3IgY2FyZCkuJ10sClsnQSBhdGl2YcOnw6NvIG9jb3JyZSBhcMOzcyBhIGNvbmZpcm1hw6fDo28gZG8gcGFnYW1lbnRvLicsJ0FjdGl2YXRpb24gb2NjdXJzIGFmdGVyIHBheW1lbnQgY29uZmlybWF0aW9uLiddLApbJ1NlcnZpw6dvcyBhdnVsc29zIHPDo28gY29udHJhdGFkb3MgaW5kaXZpZHVhbG1lbnRlLCBzZW0gbWVuc2FsaWRhZGUuJywnT25lLXRpbWUgc2VydmljZXMgYXJlIGNvbnRyYWN0ZWQgaW5kaXZpZHVhbGx5LCB3aXRoIG5vIG1vbnRobHkgZmVlLiddLApbJ0Fww7NzIG8gcGFnYW1lbnRvLCBvIGJyaWVmaW5nIMOpIGNvbGV0YWRvIG5vIHBvcnRhbCBkbyBjbGllbnRlLicsJ0FmdGVyIHBheW1lbnQsIHRoZSBicmllZmluZyBpcyBjb2xsZWN0ZWQgaW4gdGhlIGNsaWVudCBwb3J0YWwuJ10sClsnUHJvamV0b3Mgc29iIG1lZGlkYSBleGlnZW0gb3LDp2FtZW50byBwcsOpdmlvIGFwcm92YWRvLicsJ0N1c3RvbSBwcm9qZWN0cyByZXF1aXJlIGEgcHJldmlvdXNseSBhcHByb3ZlZCBxdW90ZS4nXSwKWydEw7p2aWRhcyBzb2JyZSBjb250cmF0YcOnw6NvIHBvZGVtIHNlciBlbnZpYWRhcyBwZWxvIGZvcm11bMOhcmlvLicsJ1F1ZXN0aW9ucyBhYm91dCBjb250cmFjdGluZyBjYW4gYmUgc2VudCB0aHJvdWdoIHRoZSBmb3JtLiddLApbJ05vbWUgY29tcGxldG8nLCdGdWxsIG5hbWUnXSxbJ1RlbGVmb25lIC8gV2hhdHNBcHAnLCdQaG9uZSAvIFdoYXRzQXBwJ10sWydNZW5zYWdlbScsJ01lc3NhZ2UnXSxbJ0Rlc2NyZXZhIHN1YSBuZWNlc3NpZGFkZScsJ0Rlc2NyaWJlIHlvdXIgbmVlZCddLApbJ2Fzc2luYXR1cmEgbWVuc2FsJywnbW9udGhseSBzdWJzY3JpcHRpb24nXSxbJ3NlbSBmaWRlbGlkYWRlJywnbm8gbG9jay1pbiddLFsnYXRpdmHDp8OjbyBpbWVkaWF0YScsJ2ltbWVkaWF0ZSBhY3RpdmF0aW9uJ10sWydzdXBvcnRlJywnc3VwcG9ydCddLApbJ3DDoWdpbmEnLCdwYWdlJ10sWydww6FnaW5hcycsJ3BhZ2VzJ10sWydyZWxhdMOzcmlvJywncmVwb3J0J10sWydyZWxhdMOzcmlvcycsJ3JlcG9ydHMnXSxbJ2ludGVncmHDp8OjbycsJ2ludGVncmF0aW9uJ10sWydpbnRlZ3Jhw6fDtWVzJywnaW50ZWdyYXRpb25zJ10sClsnYXV0b21hw6fDo28nLCdhdXRvbWF0aW9uJ10sWydhdXRvbWHDp8O1ZXMnLCdhdXRvbWF0aW9ucyddLFsnZW50cmVnYScsJ2RlbGl2ZXJ5J10sWydjb250cmF0YcOnw6NvJywnY29udHJhY3RpbmcnXSxbJ3BhZ2FtZW50bycsJ3BheW1lbnQnXSxbJ29yw6dhbWVudG8nLCdxdW90ZSddLApbJ3VzdcOhcmlvJywndXNlciddLFsnZXhwZXJpw6puY2lhJywnZXhwZXJpZW5jZSddLFsncmV2aXPDo28nLCdyZXZpZXcnXSxbJ2Fuw6FsaXNlJywnYW5hbHlzaXMnXSxbJ2RvY3VtZW50YcOnw6NvJywnZG9jdW1lbnRhdGlvbiddLFsndHJlaW5hbWVudG8nLCd0cmFpbmluZyddLApbJ2Zvcm11bMOhcmlvJywnZm9ybSddLFsnY29udGF0bycsJ2NvbnRhY3QnXSxbJ3NlcnZpw6dvJywnc2VydmljZSddLFsnc2VydmnDp29zJywnc2VydmljZXMnXSxbJ2NsaWVudGUnLCdjbGllbnQnXSxbJ2NsaWVudGVzJywnY2xpZW50cyddCl0pOwpQPVAuY29uY2F0KFtbJ0lOVEVMSUfDik5DSUEgRElHSVRBTCcsJ0RJR0lUQUwgSU5URUxMSUdFTkNFJ10sWydUcmFuc2Zvcm1lIGlkZWlhcyBlbSByZXN1bHRhZG9zIGRpZ2l0YWlzLicsJ1R1cm4gaWRlYXMgaW50byBkaWdpdGFsIHJlc3VsdHMuJ10sWydBdXRvbWHDp8OjbywgbWFya2V0aW5nLCBkZXNlbnZvbHZpbWVudG8gZSBzb2x1w6fDtWVzIHByb2Zpc3Npb25haXMgZW0gdW1hIMO6bmljYSBwbGF0YWZvcm1hLicsJ0F1dG9tYXRpb24sIG1hcmtldGluZywgZGV2ZWxvcG1lbnQgYW5kIHByb2Zlc3Npb25hbCBzb2x1dGlvbnMgb24gYSBzaW5nbGUgcGxhdGZvcm0uJ10sWydBc3NpbmF0dXJhcyBtZW5zYWlzJywnTW9udGhseSBzdWJzY3JpcHRpb25zJ10sWydDb25oZcOnYSBvcyBwbGFub3MgZGEgR0FJQSBORU1JU0lTLicsJ0V4cGxvcmUgR0FJQSBORU1JU0lTIHBsYW5zLiddLFsncG9yIG3DqnMnLCdwZXIgbW9udGgnXSxbJ1BsYW5vIHJlY29ycmVudGUg4oCiIExpbWl0ZXMgbWVuc2FpcyBkZWZpbmlkb3MnLCdSZWN1cnJpbmcgcGxhbiDigKIgRGVmaW5lZCBtb250aGx5IGxpbWl0cyddLFsnUExBTk8gRU0gREVTVEFRVUUnLCdGRUFUVVJFRCBQTEFOJ10sWydJZGVhbCBwYXJhIGluaWNpYXIgbmEgcGxhdGFmb3JtYSBzZW0gY3VzdG8gbWVuc2FsLicsJ0lkZWFsIHRvIHN0YXJ0IG9uIHRoZSBwbGF0Zm9ybSB3aXRoIG5vIG1vbnRobHkgY29zdC4nXSxbJ0NhcGFjaWRhZGUgZGnDoXJpYSBwYXJhIDEgbWFyY2EgZSBhdMOpIDUwIGNoYW1hZGFzL2RpYS4nLCdEYWlseSBjYXBhY2l0eSBmb3IgMSBicmFuZCBhbmQgdXAgdG8gNTAgY2FsbHMvZGF5LiddLFsnQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMiBtYXJjYXMgZSBhdMOpIDE1MCBjaGFtYWRhcy9kaWEuJywnRGFpbHkgY2FwYWNpdHkgZm9yIDIgYnJhbmRzIGFuZCB1cCB0byAxNTAgY2FsbHMvZGF5LiddLFsnQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgNSBtYXJjYXMgZSBhdMOpIDQwMCBjaGFtYWRhcy9kaWEuJywnRGFpbHkgY2FwYWNpdHkgZm9yIDUgYnJhbmRzIGFuZCB1cCB0byA0MDAgY2FsbHMvZGF5LiddLFsnbWFyY2EocyknLCdicmFuZChzKSddLFsnY2FuYWwoaXMpJywnY2hhbm5lbChzKSddLFsnY2hhbWFkYXMvZGlhJywnY2FsbHMvZGF5J10sWydBdGl2YXIgcGxhbm8gZ3JhdHVpdG8nLCdBY3RpdmF0ZSBmcmVlIHBsYW4nXSxbJ0lyIHBhcmEgbyBwYWdhbWVudG8nLCdHbyB0byBwYXltZW50J10sWydTZXJ2acOnb3MgYXZ1bHNvcycsJ09uZS10aW1lIHNlcnZpY2VzJ10sWydTb2x1w6fDtWVzIGluZGl2aWR1YWlzLCBzZW0gbWVuc2FsaWRhZGUuJywnSW5kaXZpZHVhbCBzb2x1dGlvbnMsIG5vIG1vbnRobHkgZmVlLiddLFsnRW50cmVnYSBlZGl0b3JpYWwgYXNzaXN0aWRhIOKAoiBCcmllZmluZyBhcMOzcyBjb25maXJtYcOnw6NvJywnQXNzaXN0ZWQgZWRpdG9yaWFsIGRlbGl2ZXJ5IOKAoiBCcmllZmluZyBhZnRlciBjb25maXJtYXRpb24nXSxbJ0VzY29wbyBlIHByYXpvIGEgY29uZmlybWFyJywnU2NvcGUgYW5kIGRlYWRsaW5lIHRvIGNvbmZpcm0nXSxbJ1NvbGljaXRlIHVtYSBwcm9wb3N0YSBwZXJzb25hbGl6YWRhJywnUmVxdWVzdCBhIHBlcnNvbmFsaXplZCBwcm9wb3NhbCddLFsnU2V1IG5vbWUnLCdZb3VyIG5hbWUnXSxbJ1NldSBlLW1haWwnLCdZb3VyIGVtYWlsJ10sWydFbXByZXNhIChvcGNpb25hbCknLCdDb21wYW55IChvcHRpb25hbCknXSxbJ09iamV0aXZvIGRvIHByb2pldG8gZSByZXF1aXNpdG9zIHByaW5jaXBhaXMnLCdQcm9qZWN0IGdvYWwgYW5kIG1haW4gcmVxdWlyZW1lbnRzJ10sWydBc3NpbmF0dXJhcycsJ1N1YnNjcmlwdGlvbnMnXSxbJ1NlcnZpw6dvcycsJ1NlcnZpY2VzJ10sWydJbnRlbGlnw6puY2lhIFRyaWJ1dMOhcmlhIHBhcmEgQ29udGFkb3JlcyBlIEFkdm9jYWNpYScsJ1RheCBJbnRlbGxpZ2VuY2UgZm9yIEFjY291bnRhbnRzIGFuZCBMYXcgRmlybXMnXSxbJ0NhbGN1bGFkb3JhIENCUyAvIElCUyAvIElTJywnQ0JTIC8gSUJTIC8gSVMgQ2FsY3VsYXRvciddLFsnQXVkaXRvcmlhIFhNTCBORi1lIDU1JywnWE1MIE5GLWUgNTUgQXVkaXQnXSxbJ0Z1bmRhbWVudGHDp8OjbyAmIERvc3Npw6ogUERGJywnTGVnYWwgR3JvdW5kaW5nICYgUERGIERvc3NpZXInXSxbJ0dlc3TDo28gTXVsdGktQ05QSiAoUkJBQyknLCdNdWx0aS1DTlBKIE1hbmFnZW1lbnQgKFJCQUMpJ10sWydFeHBsb3JhciBHQUlBIFRBWCcsJ0V4cGxvcmUgR0FJQSBUQVgnXSxbJ0FicmlyIFdvcmtzcGFjZSBUcmlidXTDoXJpbycsJ09wZW4gVGF4IFdvcmtzcGFjZSddLFsnRm9udGVzIGUgTGltaXRlcyBNSVQnLCdNSVQgU291cmNlcyBhbmQgTGltaXRzJ10sWydDb25oZWNlciBHQUlBIFRBWCBlIEFzc2luYXInLCdEaXNjb3ZlciBHQUlBIFRBWCBhbmQgU3Vic2NyaWJlJ11dKTsKUD1QLmNvbmNhdChbWydJbnRlbGlnw6puY2lhIGNvcnBvcmF0aXZhIG1vbGRhZGEnLCdDb3Jwb3JhdGUgaW50ZWxsaWdlbmNlIHNoYXBlZCddLFsnZW0gcHJlY2lzw6NvIGUgZXhlY3XDp8OjbycsJ2J5IHByZWNpc2lvbiBhbmQgZXhlY3V0aW9uJ10sWydwcmVjaXPDo28gZSBleGVjdcOnw6NvJywncHJlY2lzaW9uIGFuZCBleGVjdXRpb24nXV0pOwpQLnNvcnQoZnVuY3Rpb24oYSxiKXtyZXR1cm4gYlswXS5sZW5ndGgtYVswXS5sZW5ndGh9KTsKZnVuY3Rpb24gdHIocyl7aWYoIXMpcmV0dXJuIHM7dmFyIG89cztmb3IodmFyIGk9MDtpPFAubGVuZ3RoO2krKyl7aWYoby5pbmRleE9mKFBbaV1bMF0pPj0wKW89by5zcGxpdChQW2ldWzBdKS5qb2luKFBbaV1bMV0pfXJldHVybiBvfQpmdW5jdGlvbiBhcHBseSgpewogZG9jdW1lbnQudGl0bGU9dHIoZG9jdW1lbnQudGl0bGUpOwogdmFyIHc9ZG9jdW1lbnQuY3JlYXRlVHJlZVdhbGtlcihkb2N1bWVudC5ib2R5LE5vZGVGaWx0ZXIuU0hPV19URVhUKTt2YXIgbjsKIHdoaWxlKG49dy5uZXh0Tm9kZSgpKXt2YXIgdj1uLm5vZGVWYWx1ZTtpZih2JiZ2LnRyaW0oKSl7dmFyIHQ9dHIodik7aWYodCE9PXYpbi5ub2RlVmFsdWU9dH19CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdbcGxhY2Vob2xkZXJdLFthcmlhLWxhYmVsXSxbdGl0bGVdJykuZm9yRWFjaChmdW5jdGlvbihlbCl7WydwbGFjZWhvbGRlcicsJ2FyaWEtbGFiZWwnLCd0aXRsZSddLmZvckVhY2goZnVuY3Rpb24oYSl7dmFyIHY9ZWwuZ2V0QXR0cmlidXRlKGEpO2lmKHYpZWwuc2V0QXR0cmlidXRlKGEsdHIodikpfSl9KTsKIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2FbaHJlZl0nKS5mb3JFYWNoKGZ1bmN0aW9uKGEpe3RyeXt2YXIgdT1uZXcgVVJMKGEuZ2V0QXR0cmlidXRlKCdocmVmJyksbG9jYXRpb24ub3JpZ2luKTtpZih1Lm9yaWdpbj09PWxvY2F0aW9uLm9yaWdpbiYmL15cLyhwbGFub3N8YXNzaW5hdHVyYXN8cGFuZG9yYS1vbmV8Y2FkYXN0cm98Y2xpZW50ZSkvLnRlc3QodS5wYXRobmFtZSkmJiF1LnNlYXJjaFBhcmFtcy5nZXQoJ2xhbmcnKSl7dS5zZWFyY2hQYXJhbXMuc2V0KCdsYW5nJywnZW4nKTthLnNldEF0dHJpYnV0ZSgnaHJlZicsdS5wYXRobmFtZSt1LnNlYXJjaCt1Lmhhc2gpfX1jYXRjaChlKXt9fSk7Cn0KZnVuY3Rpb24gcnVuKCl7aWYoZG9jdW1lbnQuYm9keSlhcHBseSgpfQppZihkb2N1bWVudC5yZWFkeVN0YXRlPT09J2xvYWRpbmcnKWRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLHJ1bik7ZWxzZSBydW4oKTsKdmFyIGM9MCxpdj1zZXRJbnRlcnZhbChmdW5jdGlvbigpe3J1bigpO2lmKCsrYz4yNSljbGVhckludGVydmFsKGl2KX0sODAwKTsKdHJ5e25ldyBNdXRhdGlvbk9ic2VydmVyKGZ1bmN0aW9uKCl7aWYod2luZG93Ll9fZ2VmVClyZXR1cm47d2luZG93Ll9fZ2VmVD1zZXRUaW1lb3V0KGZ1bmN0aW9uKCl7d2luZG93Ll9fZ2VmVD1udWxsO3J1bigpfSw2MDApfSkub2JzZXJ2ZShkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQse2NoaWxkTGlzdDp0cnVlLHN1YnRyZWU6dHJ1ZX0pfWNhdGNoKGUpe30KfWNhdGNoKGUpe319KSgpOwo=").decode()
_GAIA_PREV_HANDLER=handler
def _handler_prev_pendencias2(event,context):
    resp=_GAIA_PREV_HANDLER(event,context)
    try:
        path=((event.get('requestContext') or {}).get('http') or {}).get('path') or event.get('rawPath') or event.get('path') or '/'
        method=((event.get('requestContext') or {}).get('http') or {}).get('method') or event.get('httpMethod') or 'GET'
        if method=='GET' and (path in ('/','/planos','/assinaturas','/pandora-one') or path.endswith(('/planos','/assinaturas','/pandora-one','planos','assinaturas','pandora-one'))) and isinstance(resp,dict):
            body=resp.get('body')
            if False and isinstance(body,str) and '</body>' in body:
                resp=dict(resp);resp['body']=body.replace('</body>','<script id="gaia-en-frag-20261216">'+_GAIA_ENFRAG_JS+'</script></body>',1)
                h=dict(resp.get('headers') or {});h.pop('content-length',None);h.pop('Content-Length',None);resp['headers']=h
    except Exception:
        pass
    return resp

# pendencias2-mobile-lite
def handler(event, context):
    try:
        h={str(k).lower():str(v) for k,v in (event.get('headers') or {}).items()}; ua=h.get('user-agent',''); path=event.get('rawPath') or event.get('path') or '/'; qs=event.get('queryStringParameters') or {}
        if ('Mobile' in ua or 'Android' in ua or 'iPhone' in ua or qs.get('lite')=='1') and path in ('/','/pandora-one'):
            en=qs.get('lang')=='en'; body="<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>GAIA NEMISIS</title></head><body style='font-family:system-ui;background:#05070d;color:#fff;padding:28px 20px'><p style='color:#f5b301;font-weight:700'>GAIA NEMISIS</p><h1>"+('3D Corporate Intelligence, TAX and Pandora One' if en else 'Inteligencia Corporativa 3D, TAX e Pandora One')+"</h1><p>"+('Light mobile version. Full 3D remains on desktop.' if en else 'Versao movel leve. O 3D completo continua no desktop.')+"</p><nav style='display:grid;gap:12px'><a style='color:#fff' href='/tax'>GAIA TAX</a><a style='color:#fff' href='/tax/planos'>Planos</a><a style='color:#fff' href='/cadastro.html'>Cadastro</a><a style='color:#fff' href='/cliente.html'>Cliente</a><a style='color:#fff' href='/pandora-one?lite=1'>Pandora One</a></nav></body></html>"
            return {'statusCode':200,'headers':{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'},'body':body}
    except Exception:
        pass
    return _handler_prev_pendencias2(event, context)

_prev_handler=handler
def handler(event,context):
 p=(event.get('rawPath') or event.get('path') or '')
 if p in ('/api/admin/users','/api/client/admin/users'):
  import urllib.request,urllib.error,os
  ip=os.environ.get('TARGET_IP','')
  h={k:v for k,v in (event.get('headers') or {}).items() if k.lower() not in ('host','content-length')}
  if event.get('cookies'): h['Cookie']='; '.join(event['cookies'])
  qs=event.get('rawQueryString') or ''
  url='https://'+ip+':8445'+p+('?'+qs if qs else '')
  m=(event.get('requestContext',{}).get('http',{}).get('method') or 'GET')
  req=urllib.request.Request(url,data=(event.get('body') or '').encode() or None,headers=h,method=m)
  try:
   r=urllib.request.urlopen(req,timeout=20,context=__import__('ssl')._create_unverified_context()); return {'statusCode':r.status,'headers':{'content-type':r.headers.get('content-type','application/json')},'body':r.read().decode('utf-8','replace')}
  except urllib.error.HTTPError as e:
   return {'statusCode':e.code,'headers':{'content-type':'application/json'},'body':e.read().decode('utf-8','replace')}
 return _prev_handler(event,context)

_prev_v2=handler
_HTML_PT='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GAIA NEMISIS</title><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#070b14;color:#eef2ff}header{position:sticky;top:0;z-index:50;background:#070b14;background:rgba(7,11,20,.94);padding:14px 20px;display:flex;justify-content:space-between;border-bottom:1px solid #1e293b}.logo{font-weight:800;letter-spacing:.12em}.logo b{color:#f5b301}nav a{color:#cbd5e1;text-decoration:none;margin-left:14px;font-size:14px}main{max-width:680px;margin:auto;padding:28px 20px 48px}.tag{display:inline-block;background:#16213a;color:#f5b301;border:1px solid #334155;padding:6px 12px;border-radius:999px;font-size:12px}h1{font-size:36px;line-height:1.12}h1 span{color:#f5b301}p{color:#aeb9cc;line-height:1.6}.cta{display:flex;gap:12px;flex-wrap:wrap;margin:22px 0}.btn{padding:14px 22px;border-radius:12px;text-decoration:none;font-weight:700}.primary{background:#f5b301;color:#111827}.ghost{border:1px solid #334155;color:#eef2ff}.grid{display:grid;gap:14px}.card{background:linear-gradient(160deg,#0d1526,#0a101d);border:1px solid #1e293b;border-radius:16px;padding:20px}.card a{color:#f5b301;text-decoration:none;font-weight:700}footer{color:#64748b;text-align:center;padding:24px;font-size:13px}header{background:#070b14!important;z-index:999!important}main{position:relative;z-index:1}@keyframes gaiaPulse{from{filter:brightness(.9);transform:scale(.98)}to{filter:brightness(1.25);transform:scale(1.02)}}</style></head><body><header><div class="logo">GAIA <b>NEMISIS</b></div><nav><a href="/planos">Planos</a><a href="/cliente.html">Área do Cliente</a><a href="/?lang=en&lite=1">EN</a></nav></header><main><div id="webgl-container" style="height:300px;position:relative;overflow:hidden;border-radius:18px;margin-bottom:18px;background:#070b14;"></div><div id="ui-overlay" style="display:none"></div><span class="tag">PLATAFORMA DE INTELIGÊNCIA</span><h1>Inteligência tributária e automação <span>para o seu escritório</span></h1><p>Auditoria de notas fiscais, gestão de clientes e agentes de IA em uma única plataforma — rápida no celular, completa no computador.</p><div class="cta"><a class="btn primary" href="/cadastro.html">Criar conta grátis</a><a class="btn ghost" href="/planos">Ver planos</a></div><section class="grid"><div class="card"><h2>GAIA TAX</h2><p>Auditoria automática de NF-e, reforma tributária CBS/IBS/IS e dossiês em PDF auditáveis.</p><a href="/tax">Acessar o GAIA TAX →</a></div><div class="card"><h2>Pandora</h2><p>Agentes inteligentes para pesquisa, documentos e rotinas do escritório.</p><a href="/pandora-one?lite=1">Conhecer a Pandora →</a></div><div class="card"><h2>Área do Cliente</h2><p>Acompanhe assinaturas, entregas e o andamento dos seus serviços.</p><a href="/cliente.html">Entrar na minha conta →</a></div></section></main><script src="/tax/experiencia/assets/index-BetyPpOO.js"></script><footer>GAIA NEMISIS © 2026 — Todos os direitos reservados.</footer></body></html>'
_HTML_EN='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GAIA NEMISIS</title><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#070b14;color:#eef2ff}header{position:sticky;top:0;z-index:50;background:#070b14;background:rgba(7,11,20,.94);padding:14px 20px;display:flex;justify-content:space-between;border-bottom:1px solid #1e293b}.logo{font-weight:800;letter-spacing:.12em}.logo b{color:#f5b301}nav a{color:#cbd5e1;text-decoration:none;margin-left:14px;font-size:14px}main{max-width:680px;margin:auto;padding:28px 20px 48px}.tag{display:inline-block;background:#16213a;color:#f5b301;border:1px solid #334155;padding:6px 12px;border-radius:999px;font-size:12px}h1{font-size:36px;line-height:1.12}h1 span{color:#f5b301}p{color:#aeb9cc;line-height:1.6}.cta{display:flex;gap:12px;flex-wrap:wrap;margin:22px 0}.btn{padding:14px 22px;border-radius:12px;text-decoration:none;font-weight:700}.primary{background:#f5b301;color:#111827}.ghost{border:1px solid #334155;color:#eef2ff}.grid{display:grid;gap:14px}.card{background:linear-gradient(160deg,#0d1526,#0a101d);border:1px solid #1e293b;border-radius:16px;padding:20px}.card a{color:#f5b301;text-decoration:none;font-weight:700}footer{color:#64748b;text-align:center;padding:24px;font-size:13px}</style></head><body><header><div class="logo">GAIA <b>NEMISIS</b></div><nav><a href="/planos">Plans</a><a href="/cliente.html">Client Area</a><a href="/?lang=pt&lite=1">PT</a></nav></header><main><span class="tag">INTELLIGENCE PLATFORM</span><h1>Tax intelligence and automation <span>for your firm</span></h1><p>Invoice auditing, client management and AI agents in a single platform — fast on mobile, complete on desktop.</p><div class="cta"><a class="btn primary" href="/cadastro.html">Create free account</a><a class="btn ghost" href="/planos">See plans</a></div><section class="grid"><div class="card"><h2>GAIA TAX</h2><p>Automated invoice auditing, CBS/IBS/IS tax reform and auditable PDF dossiers.</p><a href="/tax">Open GAIA TAX →</a></div><div class="card"><h2>Pandora</h2><p>Intelligent agents for research, documents and office routines.</p><a href="/pandora-one?lite=1">Meet Pandora →</a></div><div class="card"><h2>Client Area</h2><p>Track subscriptions, deliveries and service progress.</p><a href="/cliente.html">Sign in to my account →</a></div></section></main><script src="/tax/experiencia/assets/index-BetyPpOO.js"></script><footer>GAIA NEMISIS © 2026 — All rights reserved.</footer></body></html>'
def handler(event,context):
 p=(event.get('rawPath') or event.get('path') or '/'); qs=event.get('rawQueryString') or ''
 ua=((event.get('headers') or {}).get('user-agent') or '')
 if (any(x in ua for x in ('Mobile','Android','iPhone')) or 'lite=1' in qs) and p in ('/','/pandora-one','/pandora-one/'):
  return {'statusCode':200,'headers':{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'},'body':_HTML_EN if 'lang=en' in qs else _HTML_PT}
 r=_prev_v2(event,context)
 try:
  b=r.get('body') or ''
  if isinstance(b,str): r['body']=b.replace('20261214w9','20261217b').replace('20261215a','20261217b')
 except Exception: pass
 return r


_prev_v4=handler
def handler(event,context):
 r=_prev_v4(event,context)
 try:
  b=r.get('body') or ''
  if isinstance(b,str) and '</head>' in b and 'gaia-home-fix' not in b:
   r['body']=b.replace('</head>','<style id="gaia-home-fix">html,body{background:#070b14!important;color:#eef2ff}main{background:transparent}#gaia-hero-fallback{position:relative;z-index:9999;background:#070b14}#webgl-container{position:fixed;inset:0;z-index:0}canvas{touch-action:pan-y}</style></head>',1)
 except Exception: pass
 return r

_prev_v5=handler
_HERO='<section id="gaia-hero-fallback" translate="no" data-no-translate="1" style="background:#070b14;color:#eef2ff;padding:72px 8vw 48px;font-family:system-ui"><div style="color:#f5b301;letter-spacing:.15em;font-weight:800">GAIA NEMISIS</div><h1 style="font-size:52px;line-height:1.05;max-width:820px">Inteligência tributária e automação para o seu escritório</h1><p style="color:#aeb9cc;font-size:19px;max-width:680px;line-height:1.6">GAIA TAX, Pandora e agentes de IA em uma única plataforma.</p><p><a href="/cadastro.html" style="background:#f5b301;color:#111;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:800">Criar conta grátis</a> <a href="/planos" style="color:#fff;border:1px solid #334155;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:700">Ver planos</a></p></section>'
def handler(event,context):
 r=_prev_v5(event,context)
 try:
  b=r.get('body') or ''
  p=(event.get('rawPath') or event.get('path') or '')
  if p=='/' and 'lite=1' not in (event.get('rawQueryString') or '') and 'mobile' not in str((event.get('headers') or {}).get('user-agent') or '').lower() and isinstance(b,str) and '<main' in b:
   i=b.find('>',b.find('<main'))+1; r['body']=b[:i]+_HERO+b[i:]
 except Exception: pass
 return r

_prev_v6=handler
def handler(event,context):
 r=_prev_v6(event,context)
 try:
  b=r.get('body') or ''
  if isinstance(b,str):
   import re as _re
   r['body']=_re.sub(r'<script[^>]+(gaia-experience|gaia-nexus)[^>]*></script>','',b)
 except Exception: pass
 return r
_prev_v7=handler
def handler(event,context):
 p=(event.get('rawPath') or event.get('path') or '')
 if p.startswith('/assets/') or p in ('/gaia-mobile-lite.js','/gaia-lang-pref.js?v=20261217v6'):
  import urllib.request,urllib.error,os
  ip=os.environ.get('TARGET_IP','')
  url='https://'+ip+':8445'+p
  req=urllib.request.Request(url,headers={'host':'gaia.lamayoai.com'},method='GET')
  try:
   r=urllib.request.urlopen(req,timeout=20,context=__import__('ssl')._create_unverified_context())
   return {'statusCode':r.status,'headers':{'content-type':r.headers.get('content-type','application/octet-stream'),'cache-control':'public, max-age=31536000, immutable'},'body':r.read().decode('utf-8','replace')}
  except urllib.error.HTTPError as e:
   return {'statusCode':e.code,'headers':{'content-type':'text/plain'},'body':'not found'}
 return _prev_v7(event,context)
# cont1-20261217 planos/assinaturas/cliente/tax-app script + CSP self
_prev_handler_cont1=handler
def handler(event,context):
    resp=_prev_handler_cont1(event,context)
    try:
        path=((event.get('requestContext') or {}).get('http') or {}).get('path') or event.get('rawPath') or event.get('path') or ''
        method=((event.get('requestContext') or {}).get('http') or {}).get('method') or event.get('httpMethod') or 'GET'
        if method=='GET' and path in ('/planos','/planos/','/assinaturas','/assinaturas/','/cliente.html','/tax/app','/tax/app/') and isinstance(resp,dict):
            h=dict(resp.get('headers') or {})
            for k in list(h.keys()):
                if k.lower()=='content-security-policy' and "script-src 'self'" not in h[k]:
                    h[k]=h[k].replace('script-src ',"script-src 'self' ",1)
                if k.lower() in ('content-length','content-encoding'):
                    h.pop(k,None)
            resp=dict(resp); resp['headers']=h
    except Exception:
        pass
    return resp
# cont2 base64 body
_prev_handler_cont2=handler
def handler(event,context):
    resp=_prev_handler_cont2(event,context)
    try:
        import base64 as _b64
        path=((event.get('requestContext') or {}).get('http') or {}).get('path') or event.get('rawPath') or event.get('path') or ''
        if path in ('/planos','/planos/','/assinaturas','/assinaturas/','/cliente.html','/tax/app','/tax/app/') and isinstance(resp,dict) and isinstance(resp.get('body'),str):
            h=dict(resp.get('headers') or {})
            for k in list(h.keys()):
                if k.lower()=='content-security-policy':
                    v=h[k]
                    if 'script-src' in v and "script-src 'self'" not in v: v=v.replace('script-src ',"script-src 'self' ",1)
                    elif 'script-src' not in v: v=v.rstrip('; ')+"; script-src 'self' 'unsafe-inline'"
                    h[k]=v
                if k.lower() in ('content-length','content-encoding'): h.pop(k,None)
            resp=dict(resp); resp['headers']=h
    except Exception:
        pass
    return resp


# fix-en-js-20261217: spaced R$ prices + fragments in planos cliente script
_prev_handler_fix_en_js = handler
def handler(event, context=None):
    _r = _prev_handler_fix_en_js(event, context)
    try:
        _path = (event or {}).get('rawPath') or (event or {}).get('path') or ''
        if 'gaia-planos-cliente' in _path and isinstance(_r, dict) and isinstance(_r.get('body'), str) and 'fix-en-js-20261217' not in _r['body']:
            _js = ''';/*fix-en-js-20261217*/(function(){function en(){try{return new URLSearchParams(location.search).get('lang')==='en'||localStorage.getItem('gaia-lang-v1')==='en'||document.documentElement.lang==='en';}catch(e){return false;}}var M={'R$ 0,00':'US$ 0.00','R$ 39,90':'US$ 9.90','R$ 79,90':'US$ 29.90','R$ 149,90':'US$ 79.90','R$ 19,90':'US$ 5.90','R$ 49,90':'US$ 14.90','R$ 29,90':'US$ 8.90','R$ 997,00':'US$ 299','R$ 497,00':'US$ 149','R$ 2.497,00':'US$ 749','R$ 3.500,00':'US$ 999','R$ 197,00':'US$ 59','R$ 97,00':'US$ 29','R$ 797,00':'US$ 239','R$ 147,00':'US$ 44','R$ 99,90':'US$ 29.90','Escopo modular testado':'Tested modular scope','estoque':'inventory','gestão de papéis':'role management','fluxo configurável':'configurable workflow','conectores locais autorizados':'authorized local connectors','agendamento':'scheduling','idempotência':'idempotency','revisão':'review'};function walk(n){if(n.nodeType===3){var t=n.nodeValue,o=t;for(var k in M)t=t.split(k).join(M[k]);if(t!==o)n.nodeValue=t;}else if(n.nodeType===1&&!/SCRIPT|STYLE/.test(n.tagName)){for(var i=0;i<n.childNodes.length;i++)walk(n.childNodes[i]);}}function apply(){if(en()&&document.body)walk(document.body);}document.addEventListener('DOMContentLoaded',apply);setInterval(apply,1500);apply();})();'''
            _r = dict(_r); import base64 as _b64; _r['body'] = _b64.b64encode((_b64.b64decode(_r['body']).decode('utf-8','ignore') + _js).encode()).decode() if _r.get('isBase64Encoded') else _r['body'] + _js; _h=dict(_r.get('headers') or {}); _h.pop('content-length',None); _h.pop('Content-Length',None); _r['headers']=_h
    except Exception:
        pass
    return _r

# --- fix2-20261217: CSP hashes, fontes, mobile/print, gzip ---
import hashlib as _hl, base64 as _b64, re as _re, gzip as _gz
_FIX_CSS="""<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&display=swap"><style id="gaia-fix2">[hidden]{display:none!important}html,body{overflow-x:clip;max-width:100%}*,*::before,*::after{box-sizing:border-box}img,video,svg{max-width:100%;height:auto}body{font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased}code,pre,.mono{font-family:'JetBrains Mono',ui-monospace,monospace}@media(max-width:720px){body{font-size:16px}h1{font-size:clamp(26px,8.5vw,40px)!important;line-height:1.12!important;overflow-wrap:break-word}h2{font-size:clamp(20px,6vw,30px)!important;line-height:1.2!important}h3{overflow-wrap:break-word}nav,header,[class*=nav],[class*=header]{flex-wrap:wrap!important;height:auto!important;min-height:0!important;max-width:100vw!important}table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}pre{white-space:pre-wrap;overflow-wrap:break-word}input,select,textarea,button{max-width:100%;font-size:16px}[class*=grid]{grid-template-columns:1fr!important}[style*=width]{max-width:100%!important}}@media print{@page{margin:14mm}nav,header,footer,.no-print,button{display:none!important}body{background:#fff!important;color:#111!important;font-size:11pt}*{box-shadow:none!important;text-shadow:none!important}a{color:#111!important;text-decoration:none}h1,h2,h3{color:#111!important;break-after:avoid}section,article,li{break-inside:avoid}}</style>"""
def _fix2_lang(event):
 q=(event or {}).get('queryStringParameters') or {}
 if (q.get('lang') or '').lower()=='en': return 'en'
 return 'pt'
def _fix2_path(event):
 return ((event or {}).get('rawPath') or ((event or {}).get('requestContext') or {}).get('http',{}).get('path') or '')
def _fix2_csp(body,headers):
 hashes=[]
 for m in _re.finditer(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>',body,_re.S|_re.I):
  h="'sha256-"+_b64.b64encode(_hl.sha256(m.group(1).encode('utf-8')).digest()).decode()+"'"
  if h not in hashes: hashes.append(h)
 for k in list(headers.keys()):
  if k.lower()=='content-security-policy':
   csp=headers[k]
   def _add(m):
    cur=m.group(0)
    for h in hashes:
     if h not in cur: cur+=' '+h
    return cur
   if 'script-src' in csp:
    csp=_re.sub(r"script-src[^;]*",_add,csp,count=1)
   else:
    csp=csp.rstrip(';')+'; script-src '+(' '.join(hashes)) if hashes else csp
   if 'fonts.googleapis.com' not in csp:
    csp=_re.sub(r'style-src[^;]*',lambda m:m.group(0)+' https://fonts.googleapis.com',csp,count=1) if 'style-src' in csp else csp+'; style-src https://fonts.googleapis.com'
   if 'font-src' in csp:
    csp=_re.sub(r'font-src[^;]*',lambda m:m.group(0) if 'fonts.gstatic.com' in m.group(0) else m.group(0)+' https://fonts.gstatic.com',csp,count=1)
   else:
    csp=csp.rstrip(';')+'; font-src https://fonts.gstatic.com data:'
   headers[k]=csp
   break
 return headers
def _fix2_post(event,resp,extra=None):
 try:
  if not isinstance(resp,dict) or resp.get('statusCode') not in (200,None): return resp
  body=resp.get('body')
  if isinstance(body,str) and resp.get('isBase64Encoded'):
   try:
    try:raw=_b64.b64decode(body,validate=True)
    except Exception:raw=body.encode('latin-1','ignore')
    if raw[:2]==bytes([31,139]):raw=_gz.decompress(raw)
    body=raw.decode('utf-8','replace')
   except Exception:return resp
  if not isinstance(body,str) or '<html' not in body[:2000].lower(): return resp
  resp['isBase64Encoded']=False
  if extra: body=extra(event,body)
  if 'gaia-fix2' not in body:
   body=body.replace('</head>',_FIX_CSS+'</head>',1) if '</head>' in body else _FIX_CSS+body
  resp['body']=body
  headers=dict(resp.get('headers') or {})
  for k in list(headers.keys()):
   if k.lower() in ('content-encoding','content-length'): headers.pop(k)
  if not any(k.lower()=='content-type' for k in headers): headers['Content-Type']='text/html; charset=utf-8'
  resp['headers']=_fix2_csp(body,headers)
 except Exception:
  pass
 return resp

import json as _json
_EXTRA_EN={
"desenvolvimento e soluções":"development and solutions","profissionais em uma única plataforma.":"professional services on a single platform.","painel admin sem reutilizar o Mercado Pago da Gaia (integrações externas próprias sob quote).":"admin panel without reusing Gaia's Mercado Pago (your own external integrations quoted separately).","idempotência":"idempotency","alertas e controle de":"alerts and control of","Autorizo a GAIA NEMISIS a entrar em contato pelo e-mail informado sobre esta solicitação (você pode solicitar cancelamento respondendo \"parar\" a qualquer momento).":"I authorize GAIA NEMISIS to contact me at the email provided about this request (you may opt out by replying \"stop\" at any time).","Pacote Editorial & Planilha Dinâmica":"Editorial Package & Dynamic Spreadsheet","review automática QUALITY":"automatic QUALITY review","Acesso completo ao GAIA TAX para pessoas físicas: IRPF, MEI, carnê-leão, simuladores e exportações.":"Full GAIA TAX access for individuals: personal income tax (IRPF), MEI, monthly tax booklet (carnê-leão), simulators and exports.","Acesso completo ao GAIA TAX para contadores: clientes, obrigações, prazos e relatórios.":"Full GAIA TAX access for accountants: clients, obligations, deadlines and reports.","Acesso completo ao GAIA TAX para advogados tributaristas: casos, prazos processuais e relatórios.":"Full GAIA TAX access for tax lawyers: cases, procedural deadlines and reports.","Acesso completo ao GAIA TAX para escritórios: equipe, clientes, obrigações e relatórios consolidados.":"Full GAIA TAX access for firms: team, clients, obligations and consolidated reports.","Acesso completo ao GAIA TAX para empresas: obrigações fiscais, apurações, prazos e relatórios executivos.":"Full GAIA TAX access for companies: tax obligations, calculations, deadlines and executive reports.","Abrir Workspace GAIA TAX":"Open GAIA TAX Workspace","Contratar GAIA TAX":"Subscribe to GAIA TAX","Contratar":"Subscribe","por mês":"per month","/mês":"/month","pagamento único":"one-time payment","Planos e Serviços":"Plans and Services","Assinaturas":"Subscriptions","Serviços":"Services","Termos de Uso":"Terms of Use","Privacidade":"Privacy","Reembolso":"Refunds","Área do Cliente":"Client Area","Área do cliente":"Client area"}
_PRICE_EN={"R$ 49,90":"US$ 9.90","R$49,90":"US$ 9.90","R$ 149,90":"US$ 29.90","R$149,90":"US$ 29.90","R$ 399,90":"US$ 79.90","R$399,90":"US$ 79.90","R$ 99,90":"US$ 19.90","R$99,90":"US$ 19.90","R$ 299,90":"US$ 59.90","R$299,90":"US$ 59.90","R$ 599,90":"US$ 119.90","R$599,90":"US$ 119.90"}
def _translate_en(body):
 d=dict(_EXTRA_EN);d.update(_PRICE_EN)
 m=_re.search(r'const DICT_EN=\{(.*?)\n\};',body,_re.S)
 if m:
  for k,v in _re.findall(r'"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"',m.group(1)):
   try:d[_json.loads('"'+k+'"')]=_json.loads('"'+v+'"')
   except Exception:pass
 parts=_re.split(r'(<script.*?</script>|<style.*?</style>)',body,flags=_re.S|_re.I)
 for i,p in enumerate(parts):
  if p[:7].lower() in ('<script','<style>') or p.lower().startswith('<style'):continue
  for k in sorted(d,key=len,reverse=True):
   if k and k in p:p=p.replace(k,d[k])
  parts[i]=p
 body=''.join(parts)
 body=_re.sub(r'<html lang="[^"]*"','<html lang="en"',body,count=1)
 body=_re.sub(r'<script[^>]*id="gaia-ux-i18n"[^>]*>.*?</script>','',body,flags=_re.S|_re.I)
 if 'gaia-lang-static' not in body:
  body=body.replace('</body>','<nav id="gaia-lang-static" aria-label="Language" style="position:fixed;right:14px;bottom:76px;z-index:9999;background:#111827;border:1px solid #f59e0b;border-radius:999px;padding:6px 10px;font:600 13px Inter,system-ui"><a style="color:#fff;text-decoration:none" href="?lang=pt">PT</a> <span style="color:#f59e0b">|</span> <a style="color:#f59e0b;text-decoration:none" href="?lang=en">EN</a></nav></body>',1)
 return body
def _extra_catalog(event,body):
 if _fix2_lang(event)=='en' and _fix2_path(event) in ('/assinaturas','/planos','/servicos'):
  body=_translate_en(body)
  return _re.sub(r'<script[^>]*src="/(gaia-nexus|gaia-planos-cliente-20261215|gaia-experience)\.js[^"]*"[^>]*></script>','',body,flags=_re.I)
 return body
def _extra_checkout(event,body):
 if _fix2_lang(event)=='en' and _fix2_path(event) in ('/planos','/contratar','/assinaturas'):return _translate_en(body)
 return body

_LEGAL_NOTE='<p><strong>Informative English translation.</strong> The Portuguese version is the official, prevailing text in case of any divergence. <a href="?lang=pt">Read the official Portuguese version</a>.</p>'
_TERMS_EN=_LEGAL_NOTE+"""<h2>1. Purpose and Acceptance</h2><p>These Terms of Use govern access to and use of the digital services provided at <strong>gaia.lamayoai.com</strong> — including the <strong>GAIA NEMISIS</strong> portal (digital projects and services), <strong>GAIA TAX</strong> (tax transparency, simulations and fiscal analysis) and <strong>Pandora One</strong> (private local execution environment) — developed by <strong>USA-E GROUP</strong>, CNPJ 40.841.207/0001-08.</p><p>By completing registration, ticking the consent box or subscribing to any plan, the user declares that they have read these Terms in full and agree with them and with the <a href="/privacidade.html?lang=en">Privacy Policy</a>.</p><h2>2. Plans, Developer Core &amp; Antigravity Limits and Payment</h2><ul><li><strong>Visitor and Free (R$ 0):</strong> up to <strong>10 calls total</strong> in Developer Core and Antigravity. This is a lifetime introductory allowance, not a daily quota.</li><li><strong>Starter:</strong> up to <strong>50 calls/day</strong> in Developer Core and Antigravity.</li><li><strong>Pro:</strong> up to <strong>150 calls/day</strong> in Developer Core and Antigravity.</li><li><strong>Studio:</strong> up to <strong>400 calls/day</strong> in Developer Core and Antigravity.</li><li><strong>Paid GAIA TAX subscribers:</strong> up to <strong>300 calls/day</strong> in Developer Core and Antigravity, according to the active subscription.</li><li><strong>Payment provider:</strong> Stripe for subscriptions and payments on the English-language experience.</li><li><strong>Commercial execution &amp; paid deliveries:</strong> the free chat before contracting is strictly consultative. Custom projects, delivery packages authenticated by SHA-256, NF-e XML audits and paid integrations are executed only after payment confirmation through the official gateways.</li></ul><h2>3. Cancellation, No Lock-in and Right of Withdrawal (Consumer Defense Code)</h2><p>Recurring subscriptions have <strong>no lock-in period</strong> and may be cancelled directly in the Client Area or GAIA TAX Workspace, keeping access active until the end of the cycle already paid. In compliance with the Brazilian Consumer Defense Code, the user may request a full refund within <strong>7 calendar days</strong> of the first payment, provided there has been no substantial use or delivery of the contracted service.</p><h2>4. Tax Transparency and Technical Limits — GAIA TAX</h2><p><strong>GAIA TAX</strong> calculations (CBS/IBS/IS Regular Regime v1.7.3, Simples Nacional v1.0.2 and DANFSe generator v1.0.0) use databases and open-source engines published under the <strong>MIT License</strong>, with references to Brazil's 2023 tax reform. Results are <strong>simulations for transparency purposes</strong> and do not replace official tax filing, which remains the responsibility of the taxpayer or their accountant.</p><h2>5. Intellectual Property and Acceptable Use (Software Law)</h2><p>Under the <strong>Brazilian Software Law (Law No. 9,609/1998)</strong> and the <strong>Copyright Law (Law No. 9,610/1998)</strong>, the source code, trademarks and platform infrastructure belong to their respective owners. Access to the workspace does not transfer any ownership rights.</p><p>It is strictly prohibited to use any platform module to create malware, carry out cyberattacks, attempt privilege escalation, commit billing fraud, or send third-party banking data, CPF numbers or passwords.</p><h2>6. Privacy, Logs and Jurisdiction</h2><p>Personal data processing complies with the <strong>LGPD (Law No. 13,709/2018)</strong>, and application access records are kept confidential for the legal period set out in <strong>Article 15 of the Brazilian Civil Rights Framework for the Internet (Law No. 12,965/2014)</strong>. Any disputes shall be resolved in the courts of <strong>São José do Rio Preto/SP, Brazil</strong>.</p><p style="margin-top:20px;"><a href="/privacidade.html?lang=en">Read the Privacy Policy (LGPD)</a> · <a href="/cadastro.html">Back to Registration</a> · <a href="/assinaturas?lang=en">View Plans</a></p>"""
_PRIV_EN=_LEGAL_NOTE+"""<h2>1. Data Controller and Purpose</h2><p><strong>USA-E GROUP</strong>, CNPJ 40.841.207/0001-08, is the controller of personal data collected at <strong>gaia.lamayoai.com</strong> (GAIA NEMISIS, GAIA TAX and Pandora One), in compliance with the <strong>Brazilian General Data Protection Law — LGPD (Law No. 13,709/2018)</strong>. Data is processed to create and manage accounts, deliver contracted services, process payments, provide support and comply with legal obligations.</p><h2>2. Data Collected</h2><ul><li><strong>Registration:</strong> name, email, phone/WhatsApp and, where required for billing, CPF/CNPJ.</li><li><strong>Payments:</strong> processed by the official gateways; full card data is not stored on our servers.</li><li><strong>Use of the platform:</strong> access logs (IP, date/time, user agent), projects, files and tax simulations submitted by the user.</li><li><strong>Support:</strong> messages exchanged through the Client Area chat and email.</li></ul><h2>3. Legal Bases and Sharing</h2><p>Processing relies on contract performance, legal obligation, legitimate interest and, where applicable, consent. Data is shared only with providers essential to the service (cloud hosting, payment gateways and email), bound by confidentiality and security duties. We do not sell personal data.</p><h2>4. Pandora One and Local Processing</h2><p>Pandora One runs in a private local environment (loopback), without automatically sending your prompts or XML files to train third-party public commercial models. Even so, we recommend not entering sensitive third-party personal data, CPF numbers, Pix keys or passwords in chat boxes.</p><h2>5. Cybersecurity, Encryption and Retention</h2><p>Cloud storage volumes operate with encryption at rest (AES-256/KMS), external traffic exclusively over HTTPS/TLS, and access restricted by authentication and audit logs. Documents and simulations remain available in the Client Area while the account or subscription is active, plus the legal retention periods. Invoices and payment records are kept for the fiscal period required by law.</p><h2>6. Data Subject Rights (LGPD Article 18)</h2><p>You may request at any time, free of charge and easily, by emailing <a href="mailto:usaesuporte@gmail.com">usaesuporte@gmail.com</a> or through Client Area support:</p><ul><li>Confirmation of processing and full access to registered data;</li><li>Correction of incomplete, inaccurate or outdated data;</li><li>Anonymization, blocking or deletion of unnecessary data or data processed in non-compliance;</li><li>Data portability and review of any automated decisions;</li><li>Withdrawal of consent and account deletion (subject to legal retention duties).</li></ul><p style="margin-top:20px;"><a href="/termos.html?lang=en">Read the Terms of Use</a> · <a href="/cadastro.html">Back to Registration</a> · <a href="/cliente.html?lang=en">Client Area</a></p>"""
def _extra_portal(event,body):
 path=_fix2_path(event);lang=_fix2_lang(event)
 if path=='/cliente.html':
  body=body.replace('<section id="dashboard" hidden>','<section id="dashboard" hidden aria-hidden="true">')
  if lang=='en':body=_translate_en(body)
  return body
 if path in ('/termos.html','/privacidade.html') and lang!='en':
  body=body.replace('</head>','<script>try{if(localStorage.getItem("gaia-lang")==="en"&&!location.search.includes("lang="))location.replace(location.pathname+"?lang=en")}catch(e){}</script></head>',1)
  return body
 if lang=='en' and path in ('/termos.html','/privacidade.html'):
  is_terms=path.startswith('/termos')
  title='Terms of Use — GAIA NEMISIS, GAIA TAX &amp; Pandora One' if is_terms else 'Privacy Policy and Data Protection (LGPD)'
  intro='Contracting rules, software licensing, plan limits and responsibilities under current Brazilian law.' if is_terms else 'How we collect, use, protect and retain your data under the LGPD.'
  body=_re.sub(r'<html lang="[^"]*"','<html lang="en"',body,count=1)
  body=_re.sub(r'<title>.*?</title>','<title>GAIA NEMISIS &amp; GAIA TAX | '+title+' (v.2026-12-13)</title>',body,count=1,flags=_re.S)
  body=_re.sub(r'(<span class="nx-eyebrow">).*?(</span>)',r'\g<1>Official Legal Document · Version 2026-12-13\g<2>',body,count=1,flags=_re.S)
  body=_re.sub(r'<h1>.*?</h1>','<h1>'+title+'</h1>',body,count=1,flags=_re.S)
  body=_re.sub(r'(</h1>\s*<p>).*?(</p>)',r'\g<1>'+intro+r'\g<2>',body,count=1,flags=_re.S)
  content=_TERMS_EN if is_terms else _PRIV_EN
  body=_re.sub(r'(<section class="nx-formpanel"[^>]*>).*?(</section>)',lambda m:m.group(1)+content+m.group(2),body,count=1,flags=_re.S)
  body=_re.sub(r'<script[^>]*id="gaia-ux-i18n"[^>]*>.*?</script>','',body,flags=_re.S|_re.I)
  body=_re.sub(r'<script[^>]*src="/(gaia-nexus|gaia-planos-cliente-20261215|gaia-experience)\.js[^"]*"[^>]*></script>','',body,flags=_re.I)
 return body

_fix2_prev=handler
def handler(event,context):
 return _fix2_post(event,_fix2_prev(event,context),_extra_portal)
# === FIX17 2026-12-17: lang/Stripe/US$/seletor/admin ===
import re as _re17
_F17_JS=r'''
<script id="gaia-fix17">(function(){
var q=new URLSearchParams(location.search),ql=q.get('lang');
var stored=null;try{stored=localStorage.getItem('gaia-lang')}catch(e){}
var lang=(ql==='en'||ql==='pt')?ql:((stored==='en'||stored==='pt')?stored:((document.documentElement.lang||'').toLowerCase().indexOf('en')===0?'en':'pt'));
try{localStorage.setItem('gaia-lang',lang)}catch(e){}
var paths=['/','/planos','/assinaturas','/servicos','/contratar','/termos.html','/privacidade.html','/tax','/tax/','/tax/planos','/tax/termos','/tax/fontes-e-limites'];
if(!ql&&stored&&paths.indexOf(location.pathname)>=0){var srv=(document.documentElement.lang||'').toLowerCase().indexOf('en')===0?'en':'pt';if(stored!==srv){q.set('lang',stored);location.replace(location.pathname+'?'+q.toString()+location.hash);return}}
function go(l){try{localStorage.setItem('gaia-lang',l)}catch(e){}var u=new URL(location.href);u.searchParams.set('lang',l);location.href=u.toString()}
document.addEventListener('click',function(ev){var el=ev.target.closest&&ev.target.closest('button,a');if(!el)return;var t=(el.textContent||'').trim();if(t==='PT'||t==='EN'){ev.preventDefault();ev.stopPropagation();go(t.toLowerCase())}},true);
var STRIPE={starter:'https://buy.stripe.com/fZu7sN4Oa8iNbNN22EgnK0N',pro:'https://buy.stripe.com/9B6dRb3K66aF0555eQgnK0O',studio:'https://buy.stripe.com/00w9AV4OaeHb199cHignK0P'};
var RES=[['GAIA TAX — Inteligência Tributária para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms'],['NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA (CBS • IBS • IS)','NEW NATIONAL EXPANSION • TAX REFORM (CBS • IBS • IS)'],['Simulação no motor Regime Regular com separação automática 2026 vs 2027+ e alíquotas nominais.','Simulation in the Regular Regime engine with automatic 2026 vs 2027+ separation and nominal rates.'],['Upload de até 25 XMLs por lote com detecção de divergências item a item e review humana auditável.','Upload up to 25 XMLs per batch with item-by-item discrepancy detection and auditable human review.'],['Fundamentação & Dossiê PDF','Legal Basis & PDF Dossier'],['Consulta normativa do motor RTC, recálculo v2 e relatórios executivos PDF com SHA-256.','RTC engine regulatory lookup, v2 recalculation and executive PDF reports with SHA-256.'],['Gestão Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'],['Abrir Workspace Tributário','Open Tax Workspace'],['Ativar plano gratuito','Activate free plan'],['Continuar para o Mercado Pago','Continue to payment'],['E-mail do assinante','Subscriber email'],['por mês','per month'],['Modo Claro','Light Mode'],['Fontes & Limites','Sources & Limits'],['US$ 49.90','US$ 59.90'],['US$49.90','US$ 59.90'],['US$ 99.90','US$ 119.90'],['US$99.90','US$ 119.90']];
function fix(){
 document.querySelectorAll('#gaia-lang-static,.gaia-lang-selector,nav[aria-label="Language"],nav[aria-label="Idioma"]').forEach(function(n){n.remove()});
 var hasBtn=false;document.querySelectorAll('button').forEach(function(b){var t=(b.textContent||'').trim();if(t==='PT'||t==='EN')hasBtn=true});
 if(!hasBtn&&!document.getElementById('gaia-lang-fix17')){var d=document.createElement('div');d.id='gaia-lang-fix17';d.setAttribute('aria-label','Language');d.style.cssText='position:fixed;top:14px;right:14px;z-index:99999;display:flex;gap:4px;background:rgba(10,14,24,.92);border:1px solid #f5c518;border-radius:999px;padding:4px';['pt','en'].forEach(function(l){var a=document.createElement('a');a.textContent=l.toUpperCase();a.href='#';a.style.cssText='padding:6px 12px;border-radius:999px;font:700 13px system-ui;text-decoration:none;color:'+(lang===l?'#111827':'#f5c518')+';background:'+(lang===l?'#f5c518':'transparent');a.onclick=function(ev){ev.preventDefault();go(l)};d.appendChild(a)});document.body.appendChild(d)}
 document.querySelectorAll('a[href*="buy.stripe.com"]').forEach(function(a){try{var u=new URL(a.href);if(!u.searchParams.get('locale')){u.searchParams.set('locale',lang==='en'?'en':'pt-BR');a.href=u.toString()}}catch(e){}});
 if(lang==='en'){
  document.querySelectorAll('article,section,div').forEach(function(c){var h=c.querySelector&&c.querySelector('h3');if(!h)return;var name=(h.textContent||'').trim().toLowerCase();if(!STRIPE[name])return;c.querySelectorAll('button,a').forEach(function(b){var t=(b.textContent||'').trim();if(/checkout|assinar|contratar|mercado pago/i.test(t)&&!/stripe/i.test(t)){var a=document.createElement('a');a.href=STRIPE[name]+'?locale=en';a.textContent='Subscribe with Stripe';a.className=b.className;a.style.cssText=b.style.cssText;b.replaceWith(a)}})});
  var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue,o=v;RES.forEach(function(r){v=v.split(r[0]).join(r[1])});if(v!==o)n.nodeValue=v}
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fix);else fix();
setTimeout(fix,600);setTimeout(fix,1800);
try{new MutationObserver(function(){fix()}).observe(document.body,{childList:true,subtree:true})}catch(e){}
})();</script>
'''
_F17_PREV=handler
def _f17_lang(event):
 q=(event or {}).get('queryStringParameters') or {}
 if q.get('lang') in ('en','pt'):return q['lang']
 h={str(k).lower():str(v) for k,v in ((event or {}).get('headers') or {}).items()}
 if 'gaia-lang=en' in h.get('cookie',''):return 'en'
 return 'pt'
def handler(event,context=None):
 path=(event or {}).get('rawPath') or (event or {}).get('path') or ''
 if path in ('/admin','/admin/'):
  return {'statusCode':302,'headers':{'Location':'/cliente.html','Cache-Control':'no-store'},'body':''}
 resp=_F17_PREV(event,context)
 try:
  if not isinstance(resp,dict) or resp.get('isBase64Encoded'):return resp
  body=resp.get('body') or ''
  if not isinstance(body,str) or '<html' not in body[:2000].lower() and '<!doctype' not in body[:200].lower():return resp
  if any(path.startswith(p) for p in ('/api','/tax/app','/admin/','/cliente')):return resp
  lang=_f17_lang(event)
  if lang=='en':
   for a,b in [('Visitor and Free (R$ 0)','Visitor and Free (US$ 0)'),('Starter (R$ 39.90/month)','Starter (US$ 9.90/month)'),('Pro (R$ 79.90/month)','Pro (US$ 29.90/month)'),('Studio plan (R$ 149.90/month)','Studio plan (US$ 79.90/month)'),('paid GAIA TAX subscribers (R$ 49.90 to R$ 599.90/month)','paid GAIA TAX subscribers (US$ 9.90 to US$ 119.90/month)'),('Abrir Workspace Tributário','Open Tax Workspace'),('GAIA TAX — Inteligência Tributária para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms')]:body=body.replace(a,b)
   pass  # canonical Tax USD prices preserved (9.90/19.90/29.90/59.90/119.90)
   for p in ('/planos','/assinaturas','/termos.html','/privacidade.html','/tax/planos','/tax/termos','/tax'):
    body=body.replace('href="'+p+'"','href="'+p+'?lang=en"').replace("href='"+p+"'","href='"+p+"?lang=en'")
  loc='en' if lang=='en' else 'pt-BR'
  body=_re17.sub(r'(https://buy\.stripe\.com/[A-Za-z0-9]+)(?![?A-Za-z0-9])',r'\1?locale='+loc,body)
  body=_re17.sub(r'<html([^>]*?)lang="[^"]*"',r'<html\1lang="'+('en' if lang=='en' else 'pt-BR')+'"',body,count=1)
  pass  # legacy _F17_JS runtime overlay retired
  resp=dict(resp);resp['body']=body
  hd=dict(resp.get('headers') or {});hd.pop('Content-Length',None);hd.pop('content-length',None);hd.pop('ETag',None);hd.pop('etag',None)
  resp['headers']=hd
 except Exception:
  return resp
 return resp
# FIX17B seletor servidor + residuos EN
import re as _re17b
_F17B_PREV=handler
_F17B_RES=[('GAIA TAX — Inteligência Tributária para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms'),('NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA (CBS • IBS • IS)','NEW NATIONAL EXPANSION • TAX REFORM (CBS • IBS • IS)'),('Simulação no motor Regime Regular com separação automática 2026 vs 2027+ e alíquotas nominais.','Simulation in the Regular Regime engine with automatic 2026 vs 2027+ separation and nominal rates.'),('Upload de até 25 XMLs por lote com detecção de divergências item a item e review humana auditável.','Upload up to 25 XMLs per batch with item-by-item discrepancy detection and auditable human review.'),('Fundamentação & Dossiê PDF','Legal Basis & PDF Dossier'),('Consulta normativa do motor RTC, recálculo v2 e relatórios executivos PDF com SHA-256.','RTC engine regulatory lookup, v2 recalculation and executive PDF reports with SHA-256.'),('Gestão Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'),('Abrir Workspace Tributário','Open Tax Workspace'),('Ativar plano gratuito','Activate free plan'),('01 · ECOSSISTEMA AUTÔNOMO EM ESCALA REAL','01 · AUTONOMOUS ECOSYSTEM AT REAL SCALE'),('Inteligência corporativa moldada em','Corporate intelligence shaped by'),('precisão e','precision and'),('execução.','execution.'),('orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tributária com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação.','orchestrates 13 specialized agents, GAIA TAX calculates the Tax Reform with official RFB engines in real time and Pandora One unifies creation, code and operations.'),('Agentes Operacionais','Operational Agents'),('Motores Fiscais (Regular · Simples · DANFSe)','Tax Engines (Regular · Simples · DANFSe)'),('10 chamadas grátis','10 free calls'),('Planos Studio','Studio Plans'),('Criar Conta','Create Account'),('Baixar App','Download App'),('Som ativo','Sound on'),('Assinar GAIA TAX','Subscribe to GAIA TAX'),('Explorar livremente','Explore freely'),('Termos de Uso','Terms of Use'),('Política de Privacidade (LGPD)','Privacy Policy (LGPD)'),('US$49.90','US$ 59.90'),('US$ 49.90','US$ 59.90'),('US$99.90','US$ 119.90'),('US$ 99.90','US$ 119.90')]
def handler(event,context=None):
 resp=_F17B_PREV(event,context)
 try:
  path=(event or {}).get('rawPath') or ''
  if not isinstance(resp,dict) or resp.get('isBase64Encoded'):return resp
  body=resp.get('body') or ''
  if not isinstance(body,str) or '</body>' not in body:return resp
  if any(path.startswith(p) for p in ('/api','/tax/app','/admin/','/cliente','/oferta','/contratacao')):return resp
  q=(event or {}).get('queryStringParameters') or {};lang=q.get('lang') if q.get('lang') in ('en','pt') else 'pt'
  body=_re17b.sub(r'<nav[^>]*id="gaia-lang-static".*?</nav>','',body,flags=_re17b.S)
  body=_re17b.sub(r'<nav[^>]*aria-label="(?:Language|Idioma)"[^>]*>.*?</nav>','',body,flags=_re17b.S)
  if lang=='en':
   for a,b in _F17B_RES:
    if '49.90' in a or '99.90' in a:
     if path.startswith('/tax') or path in ('/planos','/assinaturas'):body=body.replace(a,b)
    else:body=body.replace(a,b)
  if 'gaia-lang-fix17' not in body:
   base=path or '/'
   sel=('<div id="gaia-lang-fix17" aria-label="Language" style="position:fixed;top:72px;right:14px;z-index:99999;display:flex;gap:4px;background:rgba(10,14,24,.94);border:1px solid #f5c518;border-radius:999px;padding:4px;font-family:system-ui">'
        '<a href="'+base+'?lang=pt" style="padding:6px 12px;border-radius:999px;font-weight:700;font-size:13px;text-decoration:none;color:'+('#111827' if lang=='pt' else '#f5c518')+';background:'+('#f5c518' if lang=='pt' else 'transparent')+'">PT</a>'
        '<a href="'+base+'?lang=en" style="padding:6px 12px;border-radius:999px;font-weight:700;font-size:13px;text-decoration:none;color:'+('#111827' if lang=='en' else '#f5c518')+';background:'+('#f5c518' if lang=='en' else 'transparent')+'">EN</a></div>')
   body=body.replace('</body>',sel+'</body>',1)
  resp=dict(resp);resp['body']=body
  hd=dict(resp.get('headers') or {});hd.pop('Content-Length',None);hd.pop('content-length',None);resp['headers']=hd
 except Exception:
  return resp
 return resp
# FIX17C seletor persistente head + residuos
import re as _re17c
_F17C_PREV=handler
_F17C_JS=r'''<script id="gaia-fix17c">(function(){var q=new URLSearchParams(location.search);var lang=q.get('lang')==='en'?'en':(q.get('lang')==='pt'?'pt':(localStorage.getItem('gaia-lang')==='en'?'en':'pt'));try{localStorage.setItem('gaia-lang',lang)}catch(e){}var RES=[['Inteligência corporativa moldada em','Corporate intelligence shaped by'],['precisão e','precision and'],['execução.','execution.'],['01 · ECOSSISTEMA AUTÔNOMO EM ESCALA REAL','01 · AUTONOMOUS ECOSYSTEM AT REAL SCALE'],['orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tributária com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação.','orchestrates 13 specialized agents, GAIA TAX calculates the Tax Reform with official RFB engines in real time and Pandora One unifies creation, code and operations.'],['Agentes Operacionais','Operational Agents'],['Motores Fiscais','Tax Engines'],['10 chamadas grátis','10 free calls'],['Planos Studio','Studio Plans'],['Criar Conta','Create Account'],['Baixar App','Download App'],['Som ativo','Sound on'],['Explorar livremente','Explore freely'],['Assinar GAIA TAX','Subscribe to GAIA TAX'],['Abrir Workspace Tributário','Open Tax Workspace'],['Termos de Uso','Terms of Use'],['Política de Privacidade (LGPD)','Privacy Policy (LGPD)'],['GAIA TAX — Inteligência Tributária para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms'],['Ativar plano gratuito','Activate free plan'],['US$49.90','US$ 59.90'],['US$ 49.90','US$ 59.90'],['US$99.90','US$ 119.90'],['US$ 99.90','US$ 119.90']];function fix(){if(!document.body)return;document.querySelectorAll('#gaia-lang-static,.gaia-lang-selector,nav[aria-label="Language"],nav[aria-label="Idioma"]').forEach(function(n){if(n.id!=='gaia-seletor-unico')n.remove()});if(false&&!document.getElementById('gaia-lang-fix17')){var d=document.createElement('div');d.id='gaia-lang-fix17';d.style.cssText='position:fixed;top:72px;right:14px;z-index:99999;display:flex;gap:4px;background:rgba(10,14,24,.94);border:1px solid #f5c518;border-radius:999px;padding:4px;font-family:system-ui';['pt','en'].forEach(function(l){var a=document.createElement('a');a.textContent=l.toUpperCase();a.href=location.pathname+'?lang='+l;a.style.cssText='padding:6px 12px;border-radius:999px;font-weight:700;font-size:13px;text-decoration:none;color:'+(lang===l?'#111827':'#f5c518')+';background:'+(lang===l?'#f5c518':'transparent');a.onclick=function(){try{localStorage.setItem('gaia-lang',l)}catch(e){}};d.appendChild(a)});document.body.appendChild(d)}document.querySelectorAll('a[href*="buy.stripe.com"]').forEach(function(a){try{var u=new URL(a.href);if(!u.searchParams.get('locale')){u.searchParams.set('locale',lang==='en'?'en':'pt-BR');a.href=u.toString()}}catch(e){}});if(lang==='en'){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue,o=v;RES.forEach(function(r){v=v.split(r[0]).join(r[1])});if(v!==o)n.nodeValue=v}}}document.addEventListener('DOMContentLoaded',fix);setInterval(fix,900);try{new MutationObserver(function(){fix()}).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}})();</script>'''
def handler(event,context=None):
 resp=_F17C_PREV(event,context)
 try:
  path=(event or {}).get('rawPath') or ''
  if not isinstance(resp,dict) or resp.get('isBase64Encoded'):return resp
  body=resp.get('body') or ''
  if not isinstance(body,str) or '</head>' not in body:return resp
  if any(path.startswith(p) for p in ('/api','/tax/app','/admin/','/cliente','/oferta','/contratacao')):return resp
  if 'gaia-fix17c' not in body:body=body.replace('</head>',_F17C_JS+'</head>',1)
  resp=dict(resp);resp['body']=body;hd=dict(resp.get('headers') or {});hd.pop('Content-Length',None);hd.pop('content-length',None);resp['headers']=hd
 except Exception:return resp
 return resp
# FIX17D JS externo (CSP self)
import re as _re17d,os as _os17d
_F17D_PREV=handler
_F17D_JS=open(_os17d.path.join(_os17d.path.dirname(__file__),'fix17.js')).read() if _os17d.path.exists(_os17d.path.join(_os17d.path.dirname(__file__),'fix17.js')) else ''
def handler(event,context=None):
 path=(event or {}).get('rawPath') or ''
 if path=='/gaia-fix17.js?v=20261217v6':
  return {'statusCode':200,'headers':{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-cache'},'body':_F17D_JS}
 resp=_F17D_PREV(event,context)
 try:
  if not isinstance(resp,dict) or resp.get('isBase64Encoded'):return resp
  body=resp.get('body') or ''
  if not isinstance(body,str) or '</head>' not in body:return resp
  if any(path.startswith(p) for p in ('/api','/tax/app','/admin/','/cliente','/oferta','/contratacao')):return resp
  body=_re17d.sub(r'<script id="gaia-fix17c?">.*?</script>','',body,flags=_re17d.S)
  if 'gaia-fix17.js?v=20261217v6' not in body:body=body.replace('</head>','</head>',1)
  resp=dict(resp);resp['body']=body;hd=dict(resp.get('headers') or {});hd.pop('Content-Length',None);hd.pop('content-length',None);resp['headers']=hd
 except Exception:return resp
 return resp

# FIX18 quotas/login/seletor/residuos/taxapp
_prev18=globals().get('lambda_handler') or globals().get('handler')
def _f18(event,context):
    p=(event.get('rawPath') or event.get('path') or '/') if isinstance(event,dict) else '/'
    red={'/login':'/cliente.html','/login.html':'/cliente.html','/contratar.html':'/contratar','/tax/contratar':'/planos'}
    if p in red:
        return {'statusCode':302,'headers':{'Location':red[p],'Cache-Control':'no-store'},'body':''}
    if p=='/gaia-fix18.js?v=20261217v6':
        import os
        js=open(os.path.join(os.path.dirname(__file__),'fix18.js'),encoding='utf-8').read()
        return {'statusCode':200,'headers':{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store'},'body':js}
    r=_prev18(event,context)
    try:
        if isinstance(r,dict) and isinstance(r.get('body'),str) and not p.startswith('/api/'):
            b=r['body'].replace('Clienteeeee','Cliente').replace('pending_payment','Pagamento pendente')
            if '</head>' in b and 'gaia-fix18.js?v=20261217v6' not in b:
                b=b.replace('</head>','</head>',1)
            r=dict(r);r['body']=b
            h=dict(r.get('headers') or {});h.pop('content-length',None);h.pop('Content-Length',None);r['headers']=h
    except Exception:
        pass
    return r
lambda_handler=_f18
handler=_f18
_prev18c=globals().get('lambda_handler')
def _f18c(event,context):
    r=_prev18c(event,context)
    try:
        import re
        b=r.get('body') if isinstance(r,dict) else None
        if isinstance(b,str) and '>PT</button>' in b and 'hreflang=' in b:
            b2=re.sub(r'<nav[^>]*position:fixed[^>]*>.*?</nav>','',b,flags=re.S)
            if b2==b: b2=re.sub(r'<div[^>]*position:fixed[^>]*>(?:(?!</div>).)*hreflang=.*?</div>','',b,flags=re.S)
            r=dict(r);r['body']=b2
    except Exception: pass
    return r
lambda_handler=_f18c
handler=_f18c
_prev18d=globals().get('lambda_handler')
def _f18d(event,context):
    r=_prev18d(event,context)
    try:
        import re
        p=(event.get('rawPath') or event.get('path') or '/') if isinstance(event,dict) else '/'
        b=r.get('body') if isinstance(r,dict) else None
        if isinstance(b,str) and p in ('/planos','/contratar') and 'gaia-lang-selector' in b:
            r=dict(r);r['body']=re.sub(r'<div[^>]*gaia-lang-selector[^>]*>(?:(?!</div>).)*</div>','',b,flags=re.S)
    except Exception: pass
    return r
lambda_handler=_f18d
handler=_f18d
_prev18e=globals().get('lambda_handler')
def _f18e(event,context):
    r=_prev18e(event,context)
    try:
        p=(event.get('rawPath') or event.get('path') or '/') if isinstance(event,dict) else '/'
        b=r.get('body') if isinstance(r,dict) else None
        if isinstance(b,str) and p in ('/planos','/contratar') and '</head>' in b:
            css=''
            r=dict(r);r['body']=b.replace('</head>',css+'</head>',1)
    except Exception: pass
    return r
lambda_handler=_f18e
handler=_f18e
# fix19 wrapper: decode base64 css/js, inject fix19
import base64 as _b64
_orig_handler=globals().get('handler') or globals().get('lambda_handler')
def handler(event,context):
 r=_orig_handler(event,context)
 try:
  if isinstance(r,dict):
   p=(event.get('rawPath') or event.get('path') or '')
   if p.endswith('gaia-fix19.js?v=20261217v6') or p.endswith('gaia-fix18.js?v=20261217v6'):
    import os
    return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'public, max-age=31536000'},'body':open(os.path.join(os.path.dirname(__file__),'fix19.js'),encoding='utf-8').read(),'isBase64Encoded':False}
   b=r.get('body'); hdrs=r.get('headers') or {}
   ct=''
   for k,v in hdrs.items():
    if k.lower()=='content-type': ct=str(v).lower()
   if isinstance(b,str) and len(b)>120 and ('text/css' in ct or 'javascript' in ct or p.endswith('.css') or p.endswith('.js')):
    try:
     dec=_b64.b64decode(b,validate=True).decode('utf-8')
     if dec.strip()[:2] in ('/*','//','(f','fu','va','co','le','@i','@m',':r','bo','ht','*','.') or '{' in dec[:200]:
      r['body']=dec; r['isBase64Encoded']=False; b=dec
    except Exception: pass
   if isinstance(b,str) and '</body>' in b and 'gaia-fix19.js?v=20261217v6' not in b and p not in ('/','/index.html',''):
    r['body']=b.replace('</body>','<script src="/gaia-lang-pref.js?v=20261217v6" defer></script></body>',1)
    r['isBase64Encoded']=False
 except Exception: pass
 return r

lambda_handler=handler

# fix21 20261217: home mobile completa (sem mobile-lite por UA), query segura, esfera/chips/opacidade
_fix21_prev = globals().get('handler') or globals().get('lambda_handler')
_FIX21 = '''<style id="gaia-fix21">@media (max-width:1024px){#webgl-container{transform:translateY(-13vh)}.story-copy.is-dimmed{opacity:.94!important;filter:none!important}.node-micro-tag{max-width:46vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.node-detail-card{max-width:calc(100vw - 16px)}}</style>'''
def handler(event, context):
    try:
        p = (event.get('rawPath') or event.get('path') or '') if isinstance(event, dict) else ''
        method = (((event.get('requestContext') or {}).get('http') or {}).get('method') or event.get('httpMethod') or 'GET') if isinstance(event, dict) else 'GET'
        home = p in ('/', '/index.html', '/pandora-one', '')
        if home and method == 'GET':
            qs = event.get('rawQueryString') or ''
            if 'lite=1' not in qs:
                event = dict(event); event['rawQueryString'] = ''
                if isinstance(event.get('queryStringParameters'), dict): event['queryStringParameters'] = {}
                hdrs = dict(event.get('headers') or {})
                for k in list(hdrs):
                    if k.lower() == 'user-agent': hdrs[k] = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
                event['headers'] = hdrs
                rc = dict(event.get('requestContext') or {}); http = dict(rc.get('http') or {})
                if http: http['userAgent'] = hdrs.get('user-agent') or 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120'; rc['http'] = http; event['requestContext'] = rc
    except Exception:
        pass
    r = _fix21_prev(event, context)
    try:
        if home and isinstance(r, dict) and isinstance(r.get('body'), str) and '</body>' in r['body'] and 'gaia-fix21' not in r['body']:
            r = dict(r); r['body'] = r['body'].replace('</body>', _FIX21 + '</body>', 1); r['isBase64Encoded'] = False
    except Exception:
        pass
    return r
lambda_handler = handler

# etapaH 20261217: aliases /planos.html->/planos /cliente->/cliente.html
_alias_prev=globals().get('handler') or globals().get('lambda_handler')
def handler(event,context):
    try:
        p=(event.get('rawPath') or event.get('path') or '') if isinstance(event,dict) else ''
        m={'/cliente':'/cliente.html'}.get(p)
        if p=='/planos.html': return {'statusCode':302,'headers':{'Location':'/planos','Cache-Control':'no-store'},'body':''}
        if m:
            event=dict(event); event['rawPath']=m; event['path']=m
            rc=dict(event.get('requestContext') or {}); http=dict(rc.get('http') or {})
            if http: http['path']=m; rc['http']=http; event['requestContext']=rc
            if event.get('routeKey'): event['routeKey']='GET '+m
    except Exception: pass
    return _alias_prev(event,context)
lambda_handler=handler

# 20261217fix2: lang persistence injection, PT/EN payment labels, asset bump, no-store JS/HTML
_prev_handler_fix2=handler
def handler(event,context=None):
    resp=_prev_handler_fix2(event,context)
    try:
        if not isinstance(resp,dict): return resp
        headers=dict(resp.get("headers") or {})
        ct=""
        for k,v in headers.items():
            if k.lower()=="content-type": ct=str(v).lower()
        path=str(event.get("rawPath") or event.get("path") or "")
        qs=str(event.get("rawQueryString") or "")
        if not qs and isinstance(event.get("queryStringParameters"),dict):
            qs="&".join(str(k)+"="+str(v) for k,v in event["queryStringParameters"].items())
        body=resp.get("body") or ""
        is_b64=bool(resp.get("isBase64Encoded"))
        raw=base64.b64decode(body) if is_b64 and isinstance(body,str) else (body.encode() if isinstance(body,str) else body)
        is_html="text/html" in ct
        is_js="javascript" in ct or path.endswith(".js")
        if is_html:
            raw=re.sub(rb'((?:src|href)=["\'])(?!https?:|//)([^"\']+\.(?:js|css))(?:\?[^"\']*)?(["\'])',rb'\1\2?v=20261217fix2\3',raw)
            if b"gaia-lang-pref.js?v=20261217v6" not in raw:
                tag=b'<script src="/gaia-lang-pref.js?v=20261217v6"></script>'
                raw=re.sub(rb'(<head[^>]*>)',rb'\1'+tag,raw,count=1) if b"<head" in raw else raw.replace(b"</body>",tag+b"</body>",1)
            if "lang=en" in qs:
                raw=raw.replace(b"via Mercado Pago. Choose",b"via Stripe. Choose")
            else:
                raw=raw.replace("via Stripe. Escolha".encode(),"via Mercado Pago. Escolha".encode()).replace("Assinar com Stripe".encode(),"Assinar com Mercado Pago".encode())
        elif is_js:
            raw=re.sub(rb'([\w./-]+\.(?:js|css))\?v=[\w.-]+',rb'\1?v=20261217fix2',raw)
        if is_html or is_js:
            for k in list(headers):
                if k.lower() in ("cache-control","content-length","etag"): del headers[k]
            headers["Cache-Control"]="no-store, no-cache, must-revalidate"
            resp["headers"]=headers
            resp["body"]=base64.b64encode(raw).decode() if is_b64 else raw.decode("utf-8","ignore")
    except Exception:
        pass
    return resp

# --- gaia-lote2-rotas-lang BEGIN (rotas limpas 302 + HEAD espelha GET) ---
_gaia_lote2_orig_handler = handler
_GAIA_LOTE2_REDIRECTS = {'/termos': '/termos.html', '/privacidade': '/privacidade.html', '/cadastro': '/cadastro.html', '/admin': '/admin.html', '/login': '/cliente.html'}
def handler(event, context=None):
    try:
        import copy as _copy
        _ev = event or {}
        _rc = _ev.get('requestContext') or {}
        _http = _rc.get('http') or {}
        _method = (_http.get('method') or _ev.get('httpMethod') or 'GET').upper()
        _path = _ev.get('rawPath') or _http.get('path') or _ev.get('path') or ''
        if _method in ('GET', 'HEAD') and _path in _GAIA_LOTE2_REDIRECTS:
            _q = _ev.get('rawQueryString') or ''
            if not _q and _ev.get('queryStringParameters'):
                from urllib.parse import urlencode as _ue
                _q = _ue(_ev['queryStringParameters'])
            if chr(13) in _q or chr(10) in _q:
                _q = ''
            _loc = _GAIA_LOTE2_REDIRECTS[_path] + (('?' + _q) if _q else '')
            return {'statusCode': 302, 'headers': {'location': _loc,
                    'cache-control': 'no-store'}, 'body': ''}
        if _method == 'HEAD':
            _ev2 = _copy.deepcopy(_ev)
            if (_ev2.get('requestContext') or {}).get('http'):
                _ev2['requestContext']['http']['method'] = 'GET'
            if 'httpMethod' in _ev2:
                _ev2['httpMethod'] = 'GET'
            if str(_ev2.get('routeKey', '')).startswith('HEAD '):
                _ev2['routeKey'] = 'GET ' + _ev2['routeKey'][5:]
            _resp = _gaia_lote2_orig_handler(_ev2, context)
            if isinstance(_resp, dict) and 'body' in _resp:
                _resp = dict(_resp)
                _resp['body'] = ''
            return _resp
    except Exception:
        pass  # qualquer duvida: handler original decide
    return _gaia_lote2_orig_handler(event, context)
# --- gaia-lote2-rotas-lang END ---

# gaia-v6 asset wrapper
_prev_handler_v6=handler
def handler(event,context):
 _p=(event.get('rawPath') or event.get('path') or '')
 if _p=='/gaia-lang-pref.js':
  return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store'},'body':__import__('base64').b64decode('LyogZ2FpYS1jYW5vbmljYWwtdjYgU1RBUlQgKi8KKGZ1bmN0aW9uKCl7dHJ5e2lmKHdpbmRvdy5fX2dhaWFWNilyZXR1cm47d2luZG93Ll9fZ2FpYVY2PTE7CnZhciBxPW5ldyBVUkxTZWFyY2hQYXJhbXMobG9jYXRpb24uc2VhcmNoKSxsYW5nPXEuZ2V0KCdsYW5nJyk7CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJyl7dHJ5e2xhbmc9bG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dhaWFfbGFuZycpfWNhdGNoKGUpe319CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJylsYW5nPSdwdCc7CmZ1bmN0aW9uIHN0b3JlKHYpe3RyeXtbJ2dhaWFfbGFuZycsJ2dhaWEtbGFuZycsJ2dhaWEtbGFuZy12MSddLmZvckVhY2goZnVuY3Rpb24oayl7bG9jYWxTdG9yYWdlLnNldEl0ZW0oayx2KX0pfWNhdGNoKGUpe30KIHRyeXtkb2N1bWVudC5jb29raWU9J2dhaWFfbGFuZz0nK3YrJztwYXRoPS87bWF4LWFnZT0zMTUzNjAwMDtTYW1lU2l0ZT1MYXgnfWNhdGNoKGUpe319CnN0b3JlKGxhbmcpO2RvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nPWxhbmc9PT0nZW4nPydlbic6J3B0LUJSJzsKdmFyIFBMQU5TPVsKWy9cYnN0YXJ0ZXJcYi9pLCczOSw5MCcsJzkuOTAnLCdmWnU3c040T2E4aU5iTk4yMkVnbkswTiddLApbL1xicHJvXGIvaSwnNzksOTAnLCcyOS45MCcsJzlCNmRSYjNLNjZhRjA1NTVlUWduSzBPJ10sClsvXGJzdHVkaW9cYi9pLCcxNDksOTAnLCc3OS45MCcsJzAwdzlBVjRPYWVIYjE5OWNIaWduSzBQJ10sClsvXGJpbmRpdmlkdWFsXGIvaSwnNDksOTAnLCc5LjkwJywnYkplNm9KYTh1OGlONnR0ZVBxZ25LMFUnXSwKWy9jb250YWRvcnxhY2NvdW50YW50L2ksJzk5LDkwJywnMTkuOTAnLCcyOEVjTjdiY3k5bVI2dHQyMkVnbkswViddLApbL2Fkdm9jYWNpYXxsYXdccypmaXJtL2ksJzE0OSw5MCcsJzI5LjkwJywnM2NJNWtGOTRxYnVaM2hoNmlVZ25LMFcnXSwKWy9lc2NyaXQoPzrDs3xvKXJpb3xcYm9mZmljZVxiL2ksJzI5OSw5MCcsJzU5LjkwJywnZFJtN3NONldpNTZCOEJCMzZJZ25LMFgnXSwKWy9lbXByZXNhcmlhbHxlbnRlcnByaXNlfGNvcnBvcmF0ZS9pLCc1OTksOTAnLCcxMTkuOTAnLCdkUm03c05iY3k3ZUpjUlJiRGVnbkswWSddXTsKdmFyIFNFUlZJQ0VTPVsKWy9sZWdlbmRhc3xzb2NpYWwgY2FwdGlvbnMvaSwnMTksOTAnLCc1LjkwJ10sWy9jYWxlbmRbw6FhXXJpb3xjb250ZW50IGNhbGVuZGFyL2ksJzM5LDkwJywnOS45MCddLApbL2F1ZGl0b3JpYS4qcGVyZmlsfHByb2ZpbGUgYXVkaXQvaSwnNDksOTAnLCcxNC45MCddLFsvcmVsYXRbw7NvXXJpby4qY2FtcGFuaGF8Y2FtcGFpZ24gcGVyZm9ybWFuY2UgcmVwb3J0L2ksJzI5LDkwJywnOC45MCddLApbL3NpdGUgcHJvZmlzc2lvbmFsfHByb2Zlc3Npb25hbCB3ZWJzaXRlL2ksJzk5NywwMCcsJzI5OS4wMCddLFsvbGFuZGluZy9pLCc0OTcsMDAnLCcxNDkuMDAnXSwKWy9sb2phfG9ubGluZSBzdG9yZXxlLT9jb21tZXJjZS9pLCcyLjQ5NywwMCcsJzc0OS4wMCddLFsvc2lzdGVtYSB3ZWJ8d2ViIHN5c3RlbS9pLCczLjUwMCwwMCcsJzk5OS4wMCddLApbL2UtP2Jvb2svaSwnMTk3LDAwJywnNTkuMDAnXSxbL3BkZi9pLCc5NywwMCcsJzI5LjAwJ10sWy9wbGFuaWxoYXxzcHJlYWRzaGVldC9pLCcxOTcsMDAnLCc1OS4wMCddLApbL2Rlc2lnbnxpZGVudGlkYWRlIHZpc3VhbHx2aXN1YWwgaWRlbnRpdHkvaSwnMTk3LDAwJywnNTkuMDAnXSxbL2F1dG9tYVvDp2NdW8OjYV1vIGRlIHByb2Nlc3Nvc3xwcm9jZXNzIGF1dG9tYXRpb24vaSwnNzk3LDAwJywnMjM5LjAwJ10sClsvcmVkYVvDp2NdW8OjYV1vIGNvbWVyY2lhbHxjb21tZXJjaWFsIGNvcHl3cml0aW5nL2ksJzE0NywwMCcsJzQ0LjAwJ10sWy9jb25maWd1cmFbw6djXVvDo2Fdby4qY2FtcGFuaGF8YXNzaXN0ZWQgY2FtcGFpZ258Y2FtcGFpZ24gc2V0dXAvaSwnOTksOTAnLCcyOS45MCddXTsKdmFyIERJQ1Q9WwpbIkludGVsaWfDqm5jaWEgQ29ycG9yYXRpdmEiLCJDb3Jwb3JhdGUgSW50ZWxsaWdlbmNlIl0sWyJJbnRlbGlnw6puY2lhIHRyaWJ1dMOhcmlhIGUgYXV0b21hw6fDo28gcGFyYSBvIHNldSBlc2NyaXTDs3JpbyIsIlRheCBpbnRlbGxpZ2VuY2UgYW5kIGF1dG9tYXRpb24gZm9yIHlvdXIgZmlybSJdLApbIkdBSUEgVEFYLCBQYW5kb3JhIGUgYWdlbnRlcyBkZSBJQSBlbSB1bWEgw7puaWNhIHBsYXRhZm9ybWEuIiwiR0FJQSBUQVgsIFBhbmRvcmEgYW5kIEFJIGFnZW50cyBpbiBhIHNpbmdsZSBwbGF0Zm9ybS4iXSwKWyJhZ2VudGVzIGRlIElBIGVtIHVtYSDDum5pY2EgcGxhdGFmb3JtYSIsIkFJIGFnZW50cyBvbiBhIHNpbmdsZSBwbGF0Zm9ybSJdLFsiQ3JpYXIgY29udGEgZ3LDoXRpcyIsIkNyZWF0ZSBmcmVlIGFjY291bnQiXSxbIkNyaWFyIENvbnRhIiwiQ3JlYXRlIEFjY291bnQiXSwKWyJWZXIgcGxhbm9zIiwiVmlldyBwbGFucyJdLFsiQ29tZcOnYXIgYWdvcmEiLCJHZXQgc3RhcnRlZCJdLFsiU2FpYmEgbWFpcyIsIkxlYXJuIG1vcmUiXSxbIkV4cGxvcmFyIGxpdnJlbWVudGUiLCJFeHBsb3JlIGZyZWVseSJdLApbIkludGVsaWfDqm5jaWEgY29ycG9yYXRpdmEgbW9sZGFkYSBlbSIsIkNvcnBvcmF0ZSBpbnRlbGxpZ2VuY2Ugc2hhcGVkIGJ5Il0sWyJwcmVjaXPDo28gZSBleGVjdcOnw6NvLiIsInByZWNpc2lvbiBhbmQgZXhlY3V0aW9uLiJdLApbIjAxIMK3IEVDT1NTSVNURU1BIEFVVMOUTk9NTyBFTSBFU0NBTEEgUkVBTCIsIjAxIMK3IEFVVE9OT01PVVMgRUNPU1lTVEVNIEFUIFJFQUwgU0NBTEUiXSxbIkFnZW50ZXMgT3BlcmFjaW9uYWlzIiwiT3BlcmF0aW9uYWwgQWdlbnRzIl0sClsiTW90b3JlcyBGaXNjYWlzIiwiVGF4IEVuZ2luZXMiXSxbIjEwIGNoYW1hZGFzIGdyw6F0aXMiLCIxMCBmcmVlIGNhbGxzIl0sWyJQbGFub3MgU3R1ZGlvIiwiU3R1ZGlvIFBsYW5zIl0sWyJCYWl4YXIgQXBwIiwiRG93bmxvYWQgQXBwIl0sClsiU29tIGF0aXZvIiwiU291bmQgb24iXSxbIlNvbSBtdWRvIiwiU291bmQgb2ZmIl0sWyJBdGl2YXIgc29tIiwiRW5hYmxlIHNvdW5kIl0sWyJEZXNhdGl2YXIgc29tIiwiRGlzYWJsZSBzb3VuZCJdLFsiU29tIiwiU291bmQiXSwKWyJBc3NpbmFyIEdBSUEgVEFYIiwiU3Vic2NyaWJlIHRvIEdBSUEgVEFYIl0sWyJBYnJpciBXb3Jrc3BhY2UgVHJpYnV0w6FyaW8iLCJPcGVuIFRheCBXb3Jrc3BhY2UiXSxbIlRlcm1vcyBkZSBVc28iLCJUZXJtcyBvZiBVc2UiXSwKWyJQb2zDrXRpY2EgZGUgUHJpdmFjaWRhZGUgKExHUEQpIiwiUHJpdmFjeSBQb2xpY3kgKExHUEQpIl0sWyJBdGl2YXIgcGxhbm8gZ3JhdHVpdG8iLCJBY3RpdmF0ZSBmcmVlIHBsYW4iXSxbIkVudHJhciIsIlNpZ24gaW4iXSwKWyJDYWRhc3RyYXIiLCJTaWduIHVwIl0sWyJDYWRhc3RybyIsIlNpZ24gdXAiXSxbIsOBcmVhIGRvIENsaWVudGUiLCJDbGllbnQgQXJlYSJdLFsiw4FyZWEgZG8gY2xpZW50ZSIsIkNsaWVudCBhcmVhIl0sClsiQXNzaW5hdHVyYXMiLCJTdWJzY3JpcHRpb25zIl0sWyJQbGFub3MiLCJQbGFucyJdLFsiQWdlbnRlcyIsIkFnZW50cyJdLFsiQXV0b21hw6fDo28iLCJBdXRvbWF0aW9uIl0sWyJBdWRpdG9yaWEiLCJBdWRpdCJdLApbIkludGVsaWfDqm5jaWEgdHJpYnV0w6FyaWEiLCJUYXggaW50ZWxsaWdlbmNlIl0sWyJQdWxhciIsIlNraXAiXSxbIkNvbnRpbnVhciIsIkNvbnRpbnVlIl0sWyJGYWxhciBubyBXaGF0c0FwcCIsIkNoYXQgb24gV2hhdHNBcHAiXSwKWyJDb25oZWNlciBhIEdBSUEgTkVNRVNJUyIsIkRpc2NvdmVyIEdBSUEgTkVNRVNJUyJdLFsiQ29uaGVjZXIgbyBHQUlBIFRBWCIsIkRpc2NvdmVyIEdBSUEgVEFYIl0sWyJBc3NpbmFyIiwiU3Vic2NyaWJlIl0sClsiU3VhIEdhaWEgaG9qZSIsIllvdXIgR2FpYSB0b2RheSJdLFsiTWV1cyBwZWRpZG9zIiwiTXkgb3JkZXJzIl0sWyJNZXVzIHByb2pldG9zIiwiTXkgcHJvamVjdHMiXSxbIkFETUlOSVNUUkFET1IiLCJBRE1JTklTVFJBVE9SIl0sClsicGFpbmVsIGFkbWluIHNlbSByZXV0aWxpemFyIG8gTWVyY2FkbyBQYWdvIGRhIEdhaWEgKGludGVncmHDp8O1ZXMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBvcsOnYW1lbnRvKSIsImFkbWluIHBhbmVsIHdpdGhvdXQgcmV1c2luZyBHYWlhJ3MgcGF5bWVudCBhY2NvdW50ICh5b3VyIG93biBleHRlcm5hbCBpbnRlZ3JhdGlvbnMsIHF1b3RlZCBzZXBhcmF0ZWx5KSJdLApbInBhaW5lbCBhZG1pbiBzZW0gcmV1dGlsaXphciBvIE1lcmNhZG8gUGFnbyBkYSBHYWlhIChpbnRlZ3JhdGlvbnMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBxdW90ZSkiLCJhZG1pbiBwYW5lbCB3aXRob3V0IHJldXNpbmcgR2FpYSdzIHBheW1lbnQgYWNjb3VudCAoeW91ciBvd24gZXh0ZXJuYWwgaW50ZWdyYXRpb25zLCBxdW90ZWQgc2VwYXJhdGVseSkiXSwKWyJhbnRlcyBkZSBjb25maXJtYXIgbm8gTWVyY2FkbyBQYWdvIiwiYmVmb3JlIGNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sWyJjb25maXJtaW5nIGluIE1lcmNhZG8gUGFnbyIsImNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sClsiZXN0b3F1ZSIsImludmVudG9yeSJdLFsid29ya2Zsb3cgZGUgb3JkZW5zIGUgdHJpbGhhIGRlIGF1ZGl0b3JpYSIsIm9yZGVyIHdvcmtmbG93IGFuZCBhdWRpdCB0cmFpbCJdLApbIk7Do28gYWNlc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50ZSIsIkRvZXMgbm90IGF1dG9tYXRpY2FsbHkgYWNjZXNzIHRoZSBjbGllbnQncyBleHRlcm5hbCBhY2NvdW50cyJdLApbImFjc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50IiwiYXV0b21hdGljYWxseSBhY2Nlc3MgdGhlIGNsaWVudCdzIGV4dGVybmFsIGFjY291bnRzIl0sClsiUGFjb3RlIEVkaXRvcmlhbCAmIFBsYW5pbGhhIERpbsOibWljYSIsIkVkaXRvcmlhbCBQYWNrYWdlICYgRHluYW1pYyBTcHJlYWRzaGVldCJdLApbImN1c3RvbWl6YcOnw6NvIHRlc3RhZGEgZW0gMiBicmllZmluZ3MgZGlzdGludG9zIGUgbWFuaWZlc3RvIiwiY3VzdG9taXphdGlvbiB0ZXN0ZWQgaW4gMiBkaXN0aW5jdCBicmllZmluZ3MgYW5kIG1hbmlmZXN0Il0sClsiY3VzdG9taXphdGlvbmwgdGVzdGFkYSBlbSAyIGJyaWVmaW5ncyBkaXN0aW50b3MgZSBtYW5pZmVzdG8iLCJjdXN0b21pemF0aW9uIHRlc3RlZCBpbiAyIGRpc3RpbmN0IGJyaWVmaW5ncyBhbmQgbWFuaWZlc3QiXSwKWyJyZXZpc8OjbyBhdXRvbcOhdGljYSBRVUFMSVRZIiwiYXV0b21hdGljIFFVQUxJVFkgcmV2aWV3Il0sWyJyZXZpc8OjbyBhdXRvbcOhdGljYSIsImF1dG9tYXRpYyByZXZpZXciXSwKWyJzdcOtdGUgZGUgdGVzdGVzIGFwcm92YWRhIGVtIHNhbmRib3giLCJ0ZXN0IHN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSxbInN1aXRlZXMgYXByb3ZhZGEgZW0gc2FuZGJveCIsInN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSwKWyJpbnRlZ3Jhw6fDtWVzIGV4dGVybmFzIHByw7NwcmlhcyIsInlvdXIgb3duIGV4dGVybmFsIGludGVncmF0aW9ucyJdLFsic29iIG9yw6dhbWVudG8iLCJxdW90ZWQgc2VwYXJhdGVseSJdLFsic29iIHF1b3RlIiwicXVvdGVkIHNlcGFyYXRlbHkiXV07CmZ1bmN0aW9uIGNhcmRGb3Iobm9kZSl7dmFyIGVsPW5vZGUmJm5vZGUucGFyZW50RWxlbWVudDsKIGZvcih2YXIgaT0wO2k8OCYmZWw7aSsrLGVsPWVsLnBhcmVudEVsZW1lbnQpewogIHZhciBoPWVsLnF1ZXJ5U2VsZWN0b3ImJmVsLnF1ZXJ5U2VsZWN0b3IoJ2gxLGgyLGgzLGg0LHN0cm9uZycpOwogIHZhciB0PWg/aC50ZXh0Q29udGVudC5yZXBsYWNlKC9ccysvZywnICcpLnRyaW0oKTonJzsKICBpZih0JiZ0Lmxlbmd0aDwxNDApe3ZhciBqOwogICBmb3Ioaj0wO2o8U0VSVklDRVMubGVuZ3RoO2orKylpZihTRVJWSUNFU1tqXVswXS50ZXN0KHQpKXJldHVybiBTRVJWSUNFU1tqXTsKICAgZm9yKGo9MDtqPFBMQU5TLmxlbmd0aDtqKyspaWYoUExBTlNbal1bMF0udGVzdCh0KSlyZXR1cm4gUExBTlNbal07fQogIGlmKGVsLnRleHRDb250ZW50JiZlbC50ZXh0Q29udGVudC5sZW5ndGg+MzAwMClicmVhazt9CiByZXR1cm4gbnVsbDt9CnZhciBQUklDRT0vKFJcJHxVU1wkfFVTRHxCUkwpXHMqXGR7MSwzfSg/OlsuLF1cZHszfSkqKD86Wy4sXVxkezJ9KT8vZzsKZnVuY3Rpb24gZml4VGV4dCgpe2lmKCFkb2N1bWVudC5ib2R5KXJldHVybjsKIHZhciB3PWRvY3VtZW50LmNyZWF0ZVRyZWVXYWxrZXIoZG9jdW1lbnQuYm9keSxOb2RlRmlsdGVyLlNIT1dfVEVYVCksbm9kZXM9W10sbjsKIHdoaWxlKG49dy5uZXh0Tm9kZSgpKXt2YXIgcD1uLnBhcmVudEVsZW1lbnQ7aWYoIXB8fC9TQ1JJUFR8U1RZTEV8VEVYVEFSRUEvLnRlc3QocC50YWdOYW1lKXx8cC5jbG9zZXN0KCcjZ2FpYS1zZWxldG9yLXVuaWNvJykpY29udGludWU7bm9kZXMucHVzaChuKTt9CiBub2Rlcy5mb3JFYWNoKGZ1bmN0aW9uKG4pe3ZhciB2PW4ubm9kZVZhbHVlLG89djsKICBpZihsYW5nPT09J2VuJyl7RElDVC5mb3JFYWNoKGZ1bmN0aW9uKGQpe3Y9di5zcGxpdChkWzBdKS5qb2luKGRbMV0pfSk7dj12LnJlcGxhY2UoL01lcmNhZG8gUGFnby9nLCdTdHJpcGUnKTt9CiAgZWxzZXtESUNULnNsaWNlKCkucmV2ZXJzZSgpLmZvckVhY2goZnVuY3Rpb24oZCl7dj12LnNwbGl0KGRbMV0pLmpvaW4oZFswXSl9KTt2PXYucmVwbGFjZSgvXGJTdHJpcGVcYi9nLCdNZXJjYWRvIFBhZ28nKTt9CiAgaWYoUFJJQ0UudGVzdCh2KSl7UFJJQ0UubGFzdEluZGV4PTA7dmFyIGM9Y2FyZEZvcihuKTsKICAgaWYoYyl2PXYucmVwbGFjZShQUklDRSxsYW5nPT09J2VuJz8oJ1VTJCAnK2NbMl0pOignUiQgJytjWzFdKSk7fQogIFBSSUNFLmxhc3RJbmRleD0wO2lmKHYhPT1vKW4ubm9kZVZhbHVlPXY7fSk7CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdhW2hyZWZdJykuZm9yRWFjaChmdW5jdGlvbihhKXt2YXIgaD1hLmdldEF0dHJpYnV0ZSgnaHJlZicpfHwnJzsKICBpZihsYW5nPT09J3B0JyYmL2J1eVwuc3RyaXBlXC5jb20vLnRlc3QoaCkpYS5zZXRBdHRyaWJ1dGUoJ2hyZWYnLCcvcGxhbm9zP2xhbmc9cHQnKTsKICBpZihsYW5nPT09J2VuJyYmL21lcmNhZG9wYWdvL2kudGVzdChoKSl7dmFyIGM9Y2FyZEZvcihhLmZpcnN0Q2hpbGR8fGEpOwogICBhLnNldEF0dHJpYnV0ZSgnaHJlZicsKGMmJmNbM10pPygnaHR0cHM6Ly9idXkuc3RyaXBlLmNvbS8nK2NbM10rJz9sb2NhbGU9ZW4nKTonL3BsYW5vcz9sYW5nPWVuJyk7fQogIGVsc2UgaWYoL15cLyhwbGFub3N8YXNzaW5hdHVyYXN8Y29udHJhdGFyfHRheHxjbGllbnRlfHBhbmRvcmEtb25lfGNhZGFzdHJvfGxvZ2lufGFkbWluKS8udGVzdChoKSYmIS9sYW5nPS8udGVzdChoKSkKICAgYS5zZXRBdHRyaWJ1dGUoJ2hyZWYnLGgrKGguaW5kZXhPZignPycpPj0wPycmJzonPycpKydsYW5nPScrbGFuZyk7fSk7CiBpZihkb2N1bWVudC50aXRsZSl7aWYobGFuZz09PSdlbicpRElDVC5mb3JFYWNoKGZ1bmN0aW9uKGQpe2RvY3VtZW50LnRpdGxlPWRvY3VtZW50LnRpdGxlLnNwbGl0KGRbMF0pLmpvaW4oZFsxXSl9KTsKICBlbHNlIERJQ1Quc2xpY2UoKS5yZXZlcnNlKCkuZm9yRWFjaChmdW5jdGlvbihkKXtkb2N1bWVudC50aXRsZT1kb2N1bWVudC50aXRsZS5zcGxpdChkWzFdKS5qb2luKGRbMF0pfSk7fQogZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnW2FyaWEtbGFiZWxdLFt0aXRsZV0sW3BsYWNlaG9sZGVyXScpLmZvckVhY2goZnVuY3Rpb24oZSl7CiAgWydhcmlhLWxhYmVsJywndGl0bGUnLCdwbGFjZWhvbGRlciddLmZvckVhY2goZnVuY3Rpb24oYSl7dmFyIHM9ZS5nZXRBdHRyaWJ1dGUoYSk7aWYoIXMpcmV0dXJuOwogICBpZihsYW5nPT09J2VuJylESUNULmZvckVhY2goZnVuY3Rpb24oZCl7cz1zLnNwbGl0KGRbMF0pLmpvaW4oZFsxXSl9KTsKICAgZWxzZSBESUNULnNsaWNlKCkucmV2ZXJzZSgpLmZvckVhY2goZnVuY3Rpb24oZCl7cz1zLnNwbGl0KGRbMV0pLmpvaW4oZFswXSl9KTsKICAgZS5zZXRBdHRyaWJ1dGUoYSxzKX0pO30pOwp9CmZ1bmN0aW9uIGdvKHYpe3N0b3JlKHYpO3ZhciB1PW5ldyBVUkwobG9jYXRpb24uaHJlZik7dS5zZWFyY2hQYXJhbXMuc2V0KCdsYW5nJyx2KTtsb2NhdGlvbi5hc3NpZ24odS50b1N0cmluZygpKTt9CmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJyxmdW5jdGlvbihldil7CiB2YXIgYj1ldi50YXJnZXQuY2xvc2VzdCYmZXYudGFyZ2V0LmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28gYnV0dG9uW2RhdGEtbF0nKTsKIGlmKGIpe2V2LnByZXZlbnREZWZhdWx0KCk7ZXYuc3RvcFByb3BhZ2F0aW9uKCk7ZXYuc3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uKCk7Z28oYi5nZXRBdHRyaWJ1dGUoJ2RhdGEtbCcpKTt9fSx0cnVlKTsKZnVuY3Rpb24gc2VsZWN0b3IoKXtpZighZG9jdW1lbnQuYm9keSlyZXR1cm47CiB2YXIgcz1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZ2FpYS1zZWxldG9yLXVuaWNvJyk7CiBpZighcyl7cz1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCdkaXYnKTtzLmlkPSdnYWlhLXNlbGV0b3ItdW5pY28nOwogIHMuaW5uZXJIVE1MPSc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgZGF0YS1sPSJwdCI+UFQ8L2J1dHRvbj48c3Bhbj58PC9zcGFuPjxidXR0b24gdHlwZT0iYnV0dG9uIiBkYXRhLWw9ImVuIj5FTjwvYnV0dG9uPic7CiAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChzKTt9CiB2YXIgcGF0aD1sb2NhdGlvbi5wYXRobmFtZSxob21lPShwYXRoPT09Jy8nfHxwYXRoPT09Jy9pbmRleC5odG1sJykscGFuPS9wYW5kb3JhLy50ZXN0KHBhdGgpOwogdmFyIHRvcD1ob21lPycxMTJweCc6KHBhbj8nNjhweCc6JzEycHgnKTsKIHMuc3R5bGUuY3NzVGV4dD0ncG9zaXRpb246Zml4ZWQhaW1wb3J0YW50O3RvcDonK3RvcCsnIWltcG9ydGFudDtyaWdodDoxMnB4IWltcG9ydGFudDt6LWluZGV4OjIxNDc0ODMwMDAhaW1wb3J0YW50O2Rpc3BsYXk6ZmxleCFpbXBvcnRhbnQ7dmlzaWJpbGl0eTp2aXNpYmxlIWltcG9ydGFudDtvcGFjaXR5OjEhaW1wb3J0YW50O3BvaW50ZXItZXZlbnRzOmF1dG8haW1wb3J0YW50O2FsaWduLWl0ZW1zOmNlbnRlcjtmbGV4LXdyYXA6bm93cmFwIWltcG9ydGFudDt3aGl0ZS1zcGFjZTpub3dyYXAhaW1wb3J0YW50O21pbi13aWR0aDoxMDRweCFpbXBvcnRhbnQ7d2lkdGg6YXV0byFpbXBvcnRhbnQ7bWF4LXdpZHRoOm5vbmUhaW1wb3J0YW50O2dhcDoycHg7YmFja2dyb3VuZDpyZ2JhKDEwLDE0LDI0LC45Nik7Y29sb3I6I2ZmZjtib3JkZXI6MXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsLjQpO2JvcmRlci1yYWRpdXM6OTk5cHg7cGFkZGluZzozcHggNnB4O2ZvbnQ6NjAwIDEzcHggc3lzdGVtLXVpJzsKIHMucmVtb3ZlQXR0cmlidXRlKCdhcmlhLWhpZGRlbicpOwogcy5xdWVyeVNlbGVjdG9yQWxsKCdidXR0b24nKS5mb3JFYWNoKGZ1bmN0aW9uKGIpe3ZhciBvbj1iLmdldEF0dHJpYnV0ZSgnZGF0YS1sJyk9PT1sYW5nOwogIGIuc3R5bGUuY3NzVGV4dD0nYm9yZGVyOjA7Ym9yZGVyLXJhZGl1czo5OTlweDttaW4td2lkdGg6MzhweCFpbXBvcnRhbnQ7bWluLWhlaWdodDoyOHB4O3doaXRlLXNwYWNlOm5vd3JhcCFpbXBvcnRhbnQ7ZmxleDpub25lIWltcG9ydGFudDtjdXJzb3I6cG9pbnRlcjtwb2ludGVyLWV2ZW50czphdXRvIWltcG9ydGFudDtkaXNwbGF5OmlubGluZS1ibG9jayFpbXBvcnRhbnQ7dmlzaWJpbGl0eTp2aXNpYmxlIWltcG9ydGFudDtvcGFjaXR5OjEhaW1wb3J0YW50OycrKG9uPydiYWNrZ3JvdW5kOiNmZmY7Y29sb3I6IzExMSc6J2JhY2tncm91bmQ6dHJhbnNwYXJlbnQ7Y29sb3I6I2ZmZicpO30pOwogZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnZGl2LG5hdixzcGFuJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBpZihlPT09c3x8cy5jb250YWlucyhlKSlyZXR1cm47CiAgdmFyIHQ9KGUudGV4dENvbnRlbnR8fCcnKS5yZXBsYWNlKC9ccysvZywnICcpLnRyaW0oKTsKICBpZih0Lmxlbmd0aDw9MTQmJi9eKFBUfEVOfFBUXHMqW3xcL11ccypFTnxFTlxzKlt8XC9dXHMqUFR8TGFuZ3VhZ2V8SWRpb21hKSQvLnRlc3QodCkmJmUucXVlcnlTZWxlY3RvckFsbCgnYnV0dG9uLGEnKS5sZW5ndGg8PTIpCiAgIGUuc3R5bGUuc2V0UHJvcGVydHkoJ2Rpc3BsYXknLCdub25lJywnaW1wb3J0YW50Jyk7fSk7Cn0KZnVuY3Rpb24gbHVtKGMpe3ZhciBtPShjfHwnJykubWF0Y2goL1tcZC5dKy9nKTtpZighbXx8bS5sZW5ndGg8MylyZXR1cm4gbnVsbDsKIGlmKG0ubGVuZ3RoPjMmJittWzNdPT09MClyZXR1cm4gbnVsbDtyZXR1cm4gKCttWzBdKjI5OSsgK21bMV0qNTg3KyArbVsyXSoxMTQpLzEwMDB9CmZ1bmN0aW9uIGJnTHVtKGUpe3ZhciBuPWU7d2hpbGUobiYmbiE9PWRvY3VtZW50LmRvY3VtZW50RWxlbWVudCl7dmFyIGw9bHVtKGdldENvbXB1dGVkU3R5bGUobikuYmFja2dyb3VuZENvbG9yKTtpZihsIT09bnVsbClyZXR1cm4gbDtuPW4ucGFyZW50RWxlbWVudH0KIHJldHVybiBkb2N1bWVudC5ib2R5P2x1bShnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LmJvZHkpLmJhY2tncm91bmRDb2xvcik6bnVsbH0KZnVuY3Rpb24gY29udHJhc3QoKXtkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdoMSxoMixoMyxoNCwuY2FyZCBoMyxzZWN0aW9uIGgyLHNlY3Rpb24gaDMnKS5mb3JFYWNoKGZ1bmN0aW9uKGUpewogIGlmKGUuY2xvc2VzdCgnI2dhaWEtc2VsZXRvci11bmljbycpfHwhKGUudGV4dENvbnRlbnR8fCcnKS50cmltKCkpcmV0dXJuOwogIHZhciBmZz1sdW0oZ2V0Q29tcHV0ZWRTdHlsZShlKS5jb2xvciksYmc9YmdMdW0oZSk7CiAgaWYoZmc9PT1udWxsfHxiZz09PW51bGwpcmV0dXJuOwogIGlmKE1hdGguYWJzKGZnLWJnKTwxMTApZS5zdHlsZS5zZXRQcm9wZXJ0eSgnY29sb3InLGJnPjE1MD8nIzEwMTgyOCc6JyNmOGZhZmMnLCdpbXBvcnRhbnQnKTt9KTsKIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2FbaHJlZio9IndhLm1lIl0sYVtocmVmKj0id2hhdHNhcHAiXScpLmZvckVhY2goZnVuY3Rpb24oZSl7ZS5zdHlsZS5zZXRQcm9wZXJ0eSgnY29sb3InLCcjZmZmZmZmJywnaW1wb3J0YW50Jyl9KTt9CmZ1bmN0aW9uIGNsaWVudGUoKXtpZighL2NsaWVudGUvLnRlc3QobG9jYXRpb24ucGF0aG5hbWUpKXJldHVybjsKIHZhciBzdD1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZ2FpYS12Ni1jbGllbnRlJyk7CiBpZighc3Qpe3N0PWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7c3QuaWQ9J2dhaWEtdjYtY2xpZW50ZSc7ZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzdCk7fQogc3QudGV4dENvbnRlbnQ9JyNnYWlhLXNlbGV0b3ItdW5pY297d2hpdGUtc3BhY2U6bm93cmFwIWltcG9ydGFudDttaW4td2lkdGg6MTA0cHghaW1wb3J0YW50O2ZsZXgtd3JhcDpub3dyYXAhaW1wb3J0YW50fS5ncmlke2Rpc3BsYXk6ZmxleCFpbXBvcnRhbnQ7ZmxleC1kaXJlY3Rpb246Y29sdW1uIWltcG9ydGFudDtnYXA6MTZweCFpbXBvcnRhbnR9Lm54LXBhbmVse3dpZHRoOjEwMCUhaW1wb3J0YW50O2JveC1zaXppbmc6Ym9yZGVyLWJveCFpbXBvcnRhbnR9Lm54LXN1bW1hcnksLm54LXN1bW1hcnkgKntjb2xvcjojZjRmN2ZmIWltcG9ydGFudH0ubngtc3VtbWFyeSBhe2NvbG9yOiM5ZmQwZmYhaW1wb3J0YW50fWJ1dHRvbixhe3BvaW50ZXItZXZlbnRzOmF1dG8haW1wb3J0YW50fSc7fQp2YXIgYnVzeT1mYWxzZTsKZnVuY3Rpb24gcnVuKCl7aWYoYnVzeXx8IWRvY3VtZW50LmJvZHkpcmV0dXJuO2J1c3k9dHJ1ZTt0cnl7c2VsZWN0b3IoKTtjbGllbnRlKCk7Zml4VGV4dCgpO2NvbnRyYXN0KCk7fWNhdGNoKGUpe31idXN5PWZhbHNlO30KcnVuKCk7ZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignRE9NQ29udGVudExvYWRlZCcscnVuKTsKc2V0SW50ZXJ2YWwocnVuLDgwMCk7CnRyeXtuZXcgTXV0YXRpb25PYnNlcnZlcihmdW5jdGlvbigpe3NldFRpbWVvdXQocnVuLDYwKX0pLm9ic2VydmUoZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LHtjaGlsZExpc3Q6dHJ1ZSxzdWJ0cmVlOnRydWV9KTt9Y2F0Y2goZSl7fQp9Y2F0Y2goZSl7fX0pKCk7Ci8qIGdhaWEtY2Fub25pY2FsLXY2IEVORCAqLwo=').decode(),'isBase64Encoded':False}
 return _prev_handler_v6(event,context)
lambda_handler=handler

# gaia-v7 wrapper
_prev_handler_v7=handler
def handler(event,context):
 _p=(event.get('rawPath') or event.get('path') or '')
 if _p=='/gaia-lang-pref.js':
  return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store, no-cache, must-revalidate'},'body':__import__('base64').b64decode('LyogZ2FpYS1jYW5vbmljYWwtdjcgU1RBUlQgKi8KKGZ1bmN0aW9uKCl7dHJ5e2lmKHdpbmRvdy5fX2dhaWFWNylyZXR1cm47d2luZG93Ll9fZ2FpYVY3PTE7CnZhciBxPW5ldyBVUkxTZWFyY2hQYXJhbXMobG9jYXRpb24uc2VhcmNoKSxsYW5nPXEuZ2V0KCdsYW5nJyk7CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJyl7dHJ5e2xhbmc9bG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dhaWFfbGFuZycpfWNhdGNoKGUpe319CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJylsYW5nPSdwdCc7CmZ1bmN0aW9uIHN0b3JlKHYpe3RyeXtbJ2dhaWFfbGFuZycsJ2dhaWEtbGFuZycsJ2dhaWEtbGFuZy12MSddLmZvckVhY2goZnVuY3Rpb24oayl7bG9jYWxTdG9yYWdlLnNldEl0ZW0oayx2KX0pfWNhdGNoKGUpe30KIHRyeXtkb2N1bWVudC5jb29raWU9J2dhaWFfbGFuZz0nK3YrJztwYXRoPS87bWF4LWFnZT0zMTUzNjAwMDtTYW1lU2l0ZT1MYXgnfWNhdGNoKGUpe319CnN0b3JlKGxhbmcpO2RvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nPWxhbmc9PT0nZW4nPydlbic6J3B0LUJSJzsKdmFyIFBMQU5TPVsKWy9cYnN0YXJ0ZXJcYi9pLCczOSw5MCcsJzkuOTAnLCdmWnU3c040T2E4aU5iTk4yMkVnbkswTiddLApbL1xicHJvXGIvaSwnNzksOTAnLCcyOS45MCcsJzlCNmRSYjNLNjZhRjA1NTVlUWduSzBPJ10sClsvXGJzdHVkaW9cYi9pLCcxNDksOTAnLCc3OS45MCcsJzAwdzlBVjRPYWVIYjE5OWNIaWduSzBQJ10sClsvXGJpbmRpdmlkdWFsXGIvaSwnNDksOTAnLCc5LjkwJywnYkplNm9KYTh1OGlONnR0ZVBxZ25LMFUnXSwKWy9jb250YWRvcnxhY2NvdW50YW50L2ksJzk5LDkwJywnMTkuOTAnLCcyOEVjTjdiY3k5bVI2dHQyMkVnbkswViddLApbL2Fkdm9jYWNpYXxsYXdccypmaXJtL2ksJzE0OSw5MCcsJzI5LjkwJywnM2NJNWtGOTRxYnVaM2hoNmlVZ25LMFcnXSwKWy9lc2NyaXQoPzrDs3xvKXJpb3xcYm9mZmljZVxiL2ksJzI5OSw5MCcsJzU5LjkwJywnZFJtN3NONldpNTZCOEJCMzZJZ25LMFgnXSwKWy9lbXByZXNhcmlhbHxlbnRlcnByaXNlfGNvcnBvcmF0ZS9pLCc1OTksOTAnLCcxMTkuOTAnLCdkUm03c05iY3k3ZUpjUlJiRGVnbkswWSddXTsKdmFyIFNFUlZJQ0VTPVsKWy9sZWdlbmRhc3xzb2NpYWwgY2FwdGlvbnMvaSwnMTksOTAnLCc1LjkwJ10sWy9jYWxlbmRbw6FhXXJpb3xjb250ZW50IGNhbGVuZGFyL2ksJzM5LDkwJywnOS45MCddLApbL2F1ZGl0b3JpYS4qcGVyZmlsfHByb2ZpbGUgYXVkaXQvaSwnNDksOTAnLCcxNC45MCddLFsvcmVsYXRbw7NvXXJpby4qY2FtcGFuaGF8Y2FtcGFpZ24gcGVyZm9ybWFuY2UgcmVwb3J0L2ksJzI5LDkwJywnOC45MCddLApbL3NpdGUgcHJvZmlzc2lvbmFsfHByb2Zlc3Npb25hbCB3ZWJzaXRlL2ksJzk5NywwMCcsJzI5OS4wMCddLFsvbGFuZGluZy9pLCc0OTcsMDAnLCcxNDkuMDAnXSwKWy9sb2phfG9ubGluZSBzdG9yZXxlLT9jb21tZXJjZS9pLCcyLjQ5NywwMCcsJzc0OS4wMCddLFsvc2lzdGVtYSB3ZWJ8d2ViIHN5c3RlbS9pLCczLjUwMCwwMCcsJzk5OS4wMCddLApbL2UtP2Jvb2svaSwnMTk3LDAwJywnNTkuMDAnXSxbL3BkZi9pLCc5NywwMCcsJzI5LjAwJ10sWy9wbGFuaWxoYXxzcHJlYWRzaGVldC9pLCcxOTcsMDAnLCc1OS4wMCddLApbL2Rlc2lnbnxpZGVudGlkYWRlIHZpc3VhbHx2aXN1YWwgaWRlbnRpdHkvaSwnMTk3LDAwJywnNTkuMDAnXSxbL2F1dG9tYVvDp2NdW8OjYV1vIGRlIHByb2Nlc3Nvc3xwcm9jZXNzIGF1dG9tYXRpb24vaSwnNzk3LDAwJywnMjM5LjAwJ10sClsvcmVkYVvDp2NdW8OjYV1vIGNvbWVyY2lhbHxjb21tZXJjaWFsIGNvcHl3cml0aW5nL2ksJzE0NywwMCcsJzQ0LjAwJ10sWy9jb25maWd1cmFbw6djXVvDo2Fdby4qY2FtcGFuaGF8YXNzaXN0ZWQgY2FtcGFpZ258Y2FtcGFpZ24gc2V0dXAvaSwnOTksOTAnLCcyOS45MCddXTsKdmFyIERJQ1Q9WwpbIkludGVsaWfDqm5jaWEgQ29ycG9yYXRpdmEiLCJDb3Jwb3JhdGUgSW50ZWxsaWdlbmNlIl0sWyJJbnRlbGlnw6puY2lhIHRyaWJ1dMOhcmlhIGUgYXV0b21hw6fDo28gcGFyYSBvIHNldSBlc2NyaXTDs3JpbyIsIlRheCBpbnRlbGxpZ2VuY2UgYW5kIGF1dG9tYXRpb24gZm9yIHlvdXIgZmlybSJdLApbIkdBSUEgVEFYLCBQYW5kb3JhIGUgYWdlbnRlcyBkZSBJQSBlbSB1bWEgw7puaWNhIHBsYXRhZm9ybWEuIiwiR0FJQSBUQVgsIFBhbmRvcmEgYW5kIEFJIGFnZW50cyBpbiBhIHNpbmdsZSBwbGF0Zm9ybS4iXSwKWyJhZ2VudGVzIGRlIElBIGVtIHVtYSDDum5pY2EgcGxhdGFmb3JtYSIsIkFJIGFnZW50cyBvbiBhIHNpbmdsZSBwbGF0Zm9ybSJdLFsiQ3JpYXIgY29udGEgZ3LDoXRpcyIsIkNyZWF0ZSBmcmVlIGFjY291bnQiXSxbIkNyaWFyIENvbnRhIiwiQ3JlYXRlIEFjY291bnQiXSwKWyJWZXIgcGxhbm9zIiwiVmlldyBwbGFucyJdLFsiQ29tZcOnYXIgYWdvcmEiLCJHZXQgc3RhcnRlZCJdLFsiU2FpYmEgbWFpcyIsIkxlYXJuIG1vcmUiXSxbIkV4cGxvcmFyIGxpdnJlbWVudGUiLCJFeHBsb3JlIGZyZWVseSJdLApbIkludGVsaWfDqm5jaWEgY29ycG9yYXRpdmEgbW9sZGFkYSBlbSIsIkNvcnBvcmF0ZSBpbnRlbGxpZ2VuY2Ugc2hhcGVkIGJ5Il0sWyJwcmVjaXPDo28gZSBleGVjdcOnw6NvLiIsInByZWNpc2lvbiBhbmQgZXhlY3V0aW9uLiJdLApbIjAxIMK3IEVDT1NTSVNURU1BIEFVVMOUTk9NTyBFTSBFU0NBTEEgUkVBTCIsIjAxIMK3IEFVVE9OT01PVVMgRUNPU1lTVEVNIEFUIFJFQUwgU0NBTEUiXSxbIkFnZW50ZXMgT3BlcmFjaW9uYWlzIiwiT3BlcmF0aW9uYWwgQWdlbnRzIl0sClsiTW90b3JlcyBGaXNjYWlzIiwiVGF4IEVuZ2luZXMiXSxbIjEwIGNoYW1hZGFzIGdyw6F0aXMiLCIxMCBmcmVlIGNhbGxzIl0sWyJQbGFub3MgU3R1ZGlvIiwiU3R1ZGlvIFBsYW5zIl0sWyJCYWl4YXIgQXBwIiwiRG93bmxvYWQgQXBwIl0sClsiU29tIGF0aXZvIiwiU291bmQgb24iXSxbIlNvbSBtdWRvIiwiU291bmQgb2ZmIl0sWyJBdGl2YXIgc29tIiwiRW5hYmxlIHNvdW5kIl0sWyJEZXNhdGl2YXIgc29tIiwiRGlzYWJsZSBzb3VuZCJdLFsiU29tIiwiU291bmQiXSwKWyJBc3NpbmFyIEdBSUEgVEFYIiwiU3Vic2NyaWJlIHRvIEdBSUEgVEFYIl0sWyJBYnJpciBXb3Jrc3BhY2UgVHJpYnV0w6FyaW8iLCJPcGVuIFRheCBXb3Jrc3BhY2UiXSxbIlRlcm1vcyBkZSBVc28iLCJUZXJtcyBvZiBVc2UiXSwKWyJQb2zDrXRpY2EgZGUgUHJpdmFjaWRhZGUgKExHUEQpIiwiUHJpdmFjeSBQb2xpY3kgKExHUEQpIl0sWyJBdGl2YXIgcGxhbm8gZ3JhdHVpdG8iLCJBY3RpdmF0ZSBmcmVlIHBsYW4iXSxbIkVudHJhciIsIlNpZ24gaW4iXSwKWyJDYWRhc3RyYXIiLCJTaWduIHVwIl0sWyJDYWRhc3RybyIsIlNpZ24gdXAiXSxbIsOBcmVhIGRvIENsaWVudGUiLCJDbGllbnQgQXJlYSJdLFsiw4FyZWEgZG8gY2xpZW50ZSIsIkNsaWVudCBhcmVhIl0sClsiQXNzaW5hdHVyYXMiLCJTdWJzY3JpcHRpb25zIl0sWyJQbGFub3MiLCJQbGFucyJdLFsiQWdlbnRlcyIsIkFnZW50cyJdLFsiQXV0b21hw6fDo28iLCJBdXRvbWF0aW9uIl0sWyJBdWRpdG9yaWEiLCJBdWRpdCJdLApbIkludGVsaWfDqm5jaWEgdHJpYnV0w6FyaWEiLCJUYXggaW50ZWxsaWdlbmNlIl0sWyJQdWxhciIsIlNraXAiXSxbIkNvbnRpbnVhciIsIkNvbnRpbnVlIl0sWyJGYWxhciBubyBXaGF0c0FwcCIsIkNoYXQgb24gV2hhdHNBcHAiXSwKWyJDb25oZWNlciBhIEdBSUEgTkVNRVNJUyIsIkRpc2NvdmVyIEdBSUEgTkVNRVNJUyJdLFsiQ29uaGVjZXIgbyBHQUlBIFRBWCIsIkRpc2NvdmVyIEdBSUEgVEFYIl0sWyJBc3NpbmFyIiwiU3Vic2NyaWJlIl0sClsiU3VhIEdhaWEgaG9qZSIsIllvdXIgR2FpYSB0b2RheSJdLFsiTWV1cyBwZWRpZG9zIiwiTXkgb3JkZXJzIl0sWyJNZXVzIHByb2pldG9zIiwiTXkgcHJvamVjdHMiXSxbIkFETUlOSVNUUkFET1IiLCJBRE1JTklTVFJBVE9SIl0sClsicGFpbmVsIGFkbWluIHNlbSByZXV0aWxpemFyIG8gTWVyY2FkbyBQYWdvIGRhIEdhaWEgKGludGVncmHDp8O1ZXMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBvcsOnYW1lbnRvKSIsImFkbWluIHBhbmVsIHdpdGhvdXQgcmV1c2luZyBHYWlhJ3MgcGF5bWVudCBhY2NvdW50ICh5b3VyIG93biBleHRlcm5hbCBpbnRlZ3JhdGlvbnMsIHF1b3RlZCBzZXBhcmF0ZWx5KSJdLApbInBhaW5lbCBhZG1pbiBzZW0gcmV1dGlsaXphciBvIE1lcmNhZG8gUGFnbyBkYSBHYWlhIChpbnRlZ3JhdGlvbnMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBxdW90ZSkiLCJhZG1pbiBwYW5lbCB3aXRob3V0IHJldXNpbmcgR2FpYSdzIHBheW1lbnQgYWNjb3VudCAoeW91ciBvd24gZXh0ZXJuYWwgaW50ZWdyYXRpb25zLCBxdW90ZWQgc2VwYXJhdGVseSkiXSwKWyJhbnRlcyBkZSBjb25maXJtYXIgbm8gTWVyY2FkbyBQYWdvIiwiYmVmb3JlIGNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sWyJjb25maXJtaW5nIGluIE1lcmNhZG8gUGFnbyIsImNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sClsiZXN0b3F1ZSIsImludmVudG9yeSJdLFsid29ya2Zsb3cgZGUgb3JkZW5zIGUgdHJpbGhhIGRlIGF1ZGl0b3JpYSIsIm9yZGVyIHdvcmtmbG93IGFuZCBhdWRpdCB0cmFpbCJdLApbIk7Do28gYWNlc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50ZSIsIkRvZXMgbm90IGF1dG9tYXRpY2FsbHkgYWNjZXNzIHRoZSBjbGllbnQncyBleHRlcm5hbCBhY2NvdW50cyJdLApbImFjc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50IiwiYXV0b21hdGljYWxseSBhY2Nlc3MgdGhlIGNsaWVudCdzIGV4dGVybmFsIGFjY291bnRzIl0sClsiUGFjb3RlIEVkaXRvcmlhbCAmIFBsYW5pbGhhIERpbsOibWljYSIsIkVkaXRvcmlhbCBQYWNrYWdlICYgRHluYW1pYyBTcHJlYWRzaGVldCJdLApbImN1c3RvbWl6YcOnw6NvIHRlc3RhZGEgZW0gMiBicmllZmluZ3MgZGlzdGludG9zIGUgbWFuaWZlc3RvIiwiY3VzdG9taXphdGlvbiB0ZXN0ZWQgaW4gMiBkaXN0aW5jdCBicmllZmluZ3MgYW5kIG1hbmlmZXN0Il0sClsiY3VzdG9taXphdGlvbmwgdGVzdGFkYSBlbSAyIGJyaWVmaW5ncyBkaXN0aW50b3MgZSBtYW5pZmVzdG8iLCJjdXN0b21pemF0aW9uIHRlc3RlZCBpbiAyIGRpc3RpbmN0IGJyaWVmaW5ncyBhbmQgbWFuaWZlc3QiXSwKWyJyZXZpc8OjbyBhdXRvbcOhdGljYSBRVUFMSVRZIiwiYXV0b21hdGljIFFVQUxJVFkgcmV2aWV3Il0sWyJyZXZpc8OjbyBhdXRvbcOhdGljYSIsImF1dG9tYXRpYyByZXZpZXciXSwKWyJzdcOtdGUgZGUgdGVzdGVzIGFwcm92YWRhIGVtIHNhbmRib3giLCJ0ZXN0IHN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSxbInN1aXRlZXMgYXByb3ZhZGEgZW0gc2FuZGJveCIsInN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSwKWyJpbnRlZ3Jhw6fDtWVzIGV4dGVybmFzIHByw7NwcmlhcyIsInlvdXIgb3duIGV4dGVybmFsIGludGVncmF0aW9ucyJdLFsic29iIG9yw6dhbWVudG8iLCJxdW90ZWQgc2VwYXJhdGVseSJdLFsic29iIHF1b3RlIiwicXVvdGVkIHNlcGFyYXRlbHkiXSxbIkVzY29saGEgc3VhIGZyZW50ZSBHYWlhIiwiQ2hvb3NlIHlvdXIgR2FpYSBmcm9udCJdLFsiQWx0ZXJuZSBlbnRyZSBOZW1lc2lzL1N0dWRpbyBlIFRheC4gUHJlw6dvcyBlIGNoZWNrb3V0IHPDo28gb3MgasOhIHB1YmxpY2Fkb3MuIiwiU3dpdGNoIGJldHdlZW4gTmVtZXNpcy9TdHVkaW8gYW5kIFRheC4gUHJpY2VzIGFuZCBjaGVja291dCBhcmUgdGhlIHB1Ymxpc2hlZCBvbmVzLiJdLApbIkVudHJlZ2FzIGhvbW9sb2dhZGFzIiwiQXBwcm92ZWQgZGVsaXZlcmllcyJdLFsiUG9ydGFsIDI0LzcsIFBUIGUgRU4sIHNlbSBmaWRlbGlkYWRlLiIsIjI0LzcgcG9ydGFsLCBQVCBhbmQgRU4sIG5vIGxvY2staW4uIl0sClsiTGltaXRlcyBmaXNjYWlzIiwiVGF4IGxpbWl0cyJdLFsiTW90b3IgTUlUIGRhIFJlY2VpdGEsIG7Do28gaG9tb2xvZ2FkbywgcmV2aXPDo28gcHJvZmlzc2lvbmFsIGV4aWdpZGEuIiwiTUlUIGVuZ2luZSBmcm9tIFJlY2VpdGEsIG5vdCBjZXJ0aWZpZWQsIHByb2Zlc3Npb25hbCByZXZpZXcgcmVxdWlyZWQuIl0sClsiUmFzdHJlYWJpbGlkYWRlIiwiVHJhY2VhYmlsaXR5Il0sWyJQZXJndW50YXMgZnJlcXVlbnRlcyIsIkZyZXF1ZW50bHkgYXNrZWQgcXVlc3Rpb25zIl0sWyJDb21vIGZ1bmNpb25hIGEgYXNzaW5hdHVyYT8iLCJIb3cgZG9lcyB0aGUgc3Vic2NyaXB0aW9uIHdvcms/Il0sClsiUGFndWUgcGVsbyBmbHV4byBleGlzdGVudGUgKE1lcmNhZG8gUGFnbykgZSBhY29tcGFuaGUgbmEgw4FyZWEgZG8gQ2xpZW50ZS4iLCJQYXkgdGhyb3VnaCB0aGUgZXhpc3RpbmcgZmxvdyAoU3RyaXBlKSBhbmQgdHJhY2sgaXQgaW4gdGhlIENsaWVudCBBcmVhLiJdLApbIlZpc2l0YW50ZSB0ZXN0YT8iLCJDYW4gdmlzaXRvcnMgdHJ5IGl0PyJdLFsiQ2FuY2VsYXI/IiwiQ2FuY2VsPyJdLFsiU2VtIGZpZGVsaWRhZGUuIFBlbGEgw4FyZWEgZG8gQ2xpZW50ZSBvdSBzdXBvcnRlLiIsIk5vIGxvY2staW4uIFRocm91Z2ggdGhlIENsaWVudCBBcmVhIG9yIHN1cHBvcnQuIl0sClsiVGF4IGhvbW9sb2dhZG8/IiwiSXMgVGF4IGNlcnRpZmllZD8iXSxbIk7Do28sIGV4aWdlIHJldmlzw6NvIHByb2Zpc3Npb25hbC4iLCJObywgaXQgcmVxdWlyZXMgcHJvZmVzc2lvbmFsIHJldmlldy4iXSwKWyJDYXJyZWdhbmRvIGRhZG9zIHJlYWlzIGRhIHNlc3PDo2/igKYiLCJMb2FkaW5nIHJlYWwgc2Vzc2lvbiBkYXRh4oCmIl0sWyJFbnRyZSBwYXJhIHZlciBwbGFubyBlIHVzbyByZWFpcy4iLCJTaWduIGluIHRvIHNlZSB5b3VyIHJlYWwgcGxhbiBhbmQgdXNhZ2UuIl0sClsiUGxhbm9zIC8gdXBncmFkZSIsIlBsYW5zIC8gdXBncmFkZSJdLFsiU3Vwb3J0ZSIsIlN1cHBvcnQiXSxbIkVudmlhciBhcnF1aXZvcyIsIlVwbG9hZCBmaWxlcyJdLFsiU2ltdWxhZG9yIGRlIGNlbsOhcmlvcyBlIGN1c3RvcyIsIlNjZW5hcmlvIGFuZCBjb3N0IHNpbXVsYXRvciJdLApbIlJlY2VpdGEgbWVuc2FsIiwiTW9udGhseSByZXZlbnVlIl0sWyJDdXN0b3MgZml4b3MiLCJGaXhlZCBjb3N0cyJdLFsiVmFyacOhdmVpcyAlIiwiVmFyaWFibGUgJSJdLFsiSW52ZXN0aW1lbnRvIiwiSW52ZXN0bWVudCJdLFsiU2ltdWxhciIsIlNpbXVsYXRlIl0sClsiSW7DrWNpbyIsIkhvbWUiXSxbIk1vZG8gRXNjdXJvIiwiRGFyayBtb2RlIl0sWyJNb2RvIENsYXJvIiwiTGlnaHQgbW9kZSJdLFsiSW1wcmltaXIiLCJQcmludCJdLFsiQWJyaXIgbWVudSIsIk9wZW4gbWVudSJdLFsiRmVjaGFyIG1lbnUiLCJDbG9zZSBtZW51Il0sClsiVG9kb3Mgb3MgZGlyZWl0b3MgcmVzZXJ2YWRvcyIsIkFsbCByaWdodHMgcmVzZXJ2ZWQiXSxbIlByaXZhY2lkYWRlIGUgTEdQRCIsIlByaXZhY3kgYW5kIExHUEQiXSxbIlByaXZhY3kgZSBMR1BEIiwiUHJpdmFjeSBhbmQgTEdQRCJdLApbIlBvcnRhbCBkbyBjbGllbnRlIiwiQ2xpZW50IHBvcnRhbCJdLFsiUG9ydGFsIGRvIGNsaWVudCIsIkNsaWVudCBwb3J0YWwiXSxbIsOBcmVhIGRvIENsaWVudCIsIkNsaWVudCBBcmVhIl0sWyJTZXNzw6NvIHByb3RlZ2lkYSIsIlByb3RlY3RlZCBzZXNzaW9uIl0sClsiVklTSVRBTlRFIiwiVklTSVRPUiJdLFsiUmVjdXBlcmFyIHNlbmhhIiwiUmVjb3ZlciBwYXNzd29yZCJdLFsiRXNxdWVjaSBtaW5oYSBzZW5oYSIsIkZvcmdvdCBteSBwYXNzd29yZCJdLFsiU2FpciIsIlNpZ24gb3V0Il0sWyJWb2x0YXIiLCJCYWNrIl0sClsiVmVyIFBsYW5vcyBPZmljaWFpcyIsIlNlZSBPZmZpY2lhbCBQbGFucyJdLFsiQXNzaW5hciBhZ29yYSIsIlN1YnNjcmliZSBub3ciXSxbIlNpbXVsYWRvciIsIlNpbXVsYXRvciJdLFsiRm9udGVzIGUgbGltaXRlcyIsIlNvdXJjZXMgYW5kIGxpbWl0cyJdLApbImRvc3Npw6pyIiwiZG9zc2llciJdLFsiY29zdG1lciIsImN1c3RvbWVyIl0sWyJlIGEgTEdQRCIsImFuZCB0aGUgTEdQRCJdLFsiYXV0b23DoXRpY2FsbHkiLCJhdXRvbWF0aWNhbGx5Il0sClsiUGFnYW1lbnRvcyBwZWxvIE1lcmNhZG8gUGFnbyIsIlBheW1lbnRzIHZpYSBTdHJpcGUiXSxbIlBheW1lbnRzIHZpYSBNZXJjYWRvIFBhZ28iLCJQYXltZW50cyB2aWEgU3RyaXBlIl0sClsiQ29icmFuw6dhIHJlY29ycmVudGUgc2VndXJhIHZpYSBNZXJjYWRvIFBhZ28iLCJTZWN1cmUgcmVjdXJyaW5nIGJpbGxpbmcgdmlhIFN0cmlwZSJdLApbIlRlc3RhciBUQVggYWdvcmEiLCJUcnkgVEFYIG5vdyJdLFsiRXhwbG9yYXIgUGFuZG9yYSBPbmUiLCJFeHBsb3JlIFBhbmRvcmEgT25lIl0sWyJUZXN0YXIgYWdvcmEiLCJUcnkgbm93Il0sClsiSW50ZWxpZ8OqbmNpYSBDb3Jwb3JhdGl2YSAzRCIsIjNEIENvcnBvcmF0ZSBJbnRlbGxpZ2VuY2UiXSxbIi9tw6pzIiwiL21vbnRoIl0sWyJwb3IgbcOqcyIsInBlciBtb250aCJdLFsibcOqcyIsIm1vbnRoIl0sClsiZ3LDoXRpcyIsImZyZWUiXSxbIkdyw6F0aXMiLCJGcmVlIl0sWyJjaGFtYWRhcyIsImNhbGxzIl0sWyJ1c3XDoXJpb3MiLCJ1c2VycyJdLFsiVXN1w6FyaW9zIiwiVXNlcnMiXSxbIlJlY3VwZXJhciBhY2Vzc28iLCJSZWNvdmVyIGFjY2VzcyJdLApbIlBsYW5vIGF0dWFsIiwiQ3VycmVudCBwbGFuIl0sWyJFeHBvcnRhciBtZXVzIGRhZG9zIiwiRXhwb3J0IG15IGRhdGEiXSxbIkV4Y2x1aXIgbWluaGEgY29udGEiLCJEZWxldGUgbXkgYWNjb3VudCJdLApbIk5vbWUgY29tcGxldG8iLCJGdWxsIG5hbWUiXSxbIkNvbmZpcm1hciBzZW5oYSIsIkNvbmZpcm0gcGFzc3dvcmQiXSxbIkrDoSB0ZW0gY29udGE/IiwiQWxyZWFkeSBoYXZlIGFuIGFjY291bnQ/Il0sClsiQWNlaXRvIG9zIFRlcm1vcyBkZSBVc28gZSBhIFBvbMOtdGljYSBkZSBQcml2YWNpZGFkZSAoTEdQRCkiLCJJIGFjY2VwdCB0aGUgVGVybXMgb2YgVXNlIGFuZCB0aGUgUHJpdmFjeSBQb2xpY3kgKExHUEQpIl0sClsiV29ya3NwYWNlIFRyaWJ1dMOhcmlvIiwiVGF4IFdvcmtzcGFjZSJdLFsiQ29tZWNlIGdyw6F0aXMiLCJTdGFydCBmcmVlIl0sWyJGYWxlIGNvbm9zY28iLCJDb250YWN0IHVzIl0sWyJTYWliYSBjb21vIGZ1bmNpb25hIiwiU2VlIGhvdyBpdCB3b3JrcyJdLApbIkF1dG9tYcOnw6NvIGludGVsaWdlbnRlIiwiSW50ZWxsaWdlbnQgYXV0b21hdGlvbiJdLFsiTWFya2V0aW5nIiwiTWFya2V0aW5nIl0sWyJWZW5kYXMiLCJTYWxlcyJdLFsiQXRlbmRpbWVudG8iLCJDdXN0b21lciBzZXJ2aWNlIl0sClsiUmVsYXTDs3Jpb3MiLCJSZXBvcnRzIl0sWyJDYW1wYW5oYXMiLCJDYW1wYWlnbnMiXSxbIkNvbnRlw7pkbyIsIkNvbnRlbnQiXSxbIkRlc2lnbiIsIkRlc2lnbiJdLFsiU2l0ZXMiLCJXZWJzaXRlcyJdLApbInNlbSBmaWRlbGlkYWRlIiwibm8gbG9jay1pbiJdLFsiU2VtIGZpZGVsaWRhZGUiLCJObyBsb2NrLWluIl0sWyJjYW5jZWxlIHF1YW5kbyBxdWlzZXIiLCJjYW5jZWwgYW55dGltZSJdLApbIk8gcXVlIHZvY8OqIHJlY2ViZSIsIldoYXQgeW91IGdldCJdLFsiUmVjdXJzb3MiLCJGZWF0dXJlcyJdLFsiQmVuZWbDrWNpb3MiLCJCZW5lZml0cyJdLFsiQ29tbyBmdW5jaW9uYSIsIkhvdyBpdCB3b3JrcyJdLApbIkRlcG9pbWVudG9zIiwiVGVzdGltb25pYWxzIl0sWyJQcmXDp29zIiwiUHJpY2VzIl0sWyJQcmXDp28iLCJQcmljZSJdLFsiU2VydmnDp29zIGF2dWxzb3MiLCJPbmUtb2ZmIHNlcnZpY2VzIl0sWyJTZXJ2acOnb3MiLCJTZXJ2aWNlcyJdLApbIlBlZGlkb3MiLCJPcmRlcnMiXSxbIlByb2pldG9zIiwiUHJvamVjdHMiXSxbIkNvbmZpZ3VyYcOnw7VlcyIsIlNldHRpbmdzIl0sWyJQZXJmaWwiLCJQcm9maWxlIl0sWyJDb250YSIsIkFjY291bnQiXSwKWyJMaW1pdGUiLCJMaW1pdCJdLFsiVXNvIGRvIGRpYSIsIkRhaWx5IHVzYWdlIl0sWyJVc28iLCJVc2FnZSJdLFsiUGxhbm8iLCJQbGFuIl0sWyJwbGFub3MiLCJwbGFucyJdLApbIkNsYXJvIiwiTGlnaHQiXSxbIkVzY3VybyIsIkRhcmsiXSxbIlRlbWEiLCJUaGVtZSJdLFsiSWRpb21hIiwiTGFuZ3VhZ2UiXSwKWyJJTlRFTElHw4pOQ0lBIERJR0lUQUwiLCJESUdJVEFMIElOVEVMTElHRU5DRSJdLFsiVHJhbnNmb3JtZSBpZGVpYXMgZW0iLCJUdXJuIGlkZWFzIGludG8iXSxbInJlc3VsdGFkb3MgZGlnaXRhaXMuIiwiZGlnaXRhbCByZXN1bHRzLiJdLApbIkF1dG9tYcOnw6NvLCBtYXJrZXRpbmcsIGRlc2Vudm9sdmltZW50byBlIHNvbHXDp8O1ZXMgcHJvZmlzc2lvbmFpcyBlbSB1bWEgw7puaWNhIHBsYXRhZm9ybWEuIiwiQXV0b21hdGlvbiwgbWFya2V0aW5nLCBkZXZlbG9wbWVudCBhbmQgcHJvZmVzc2lvbmFsIHNvbHV0aW9ucyBvbiBhIHNpbmdsZSBwbGF0Zm9ybS4iXSwKWyJBc3NpbmF0dXJhcyBtZW5zYWlzIiwiTW9udGhseSBzdWJzY3JpcHRpb25zIl0sWyJDb25oZcOnYSBvcyBwbGFub3MgZGEgR0FJQSBORU1JU0lTLiIsIkRpc2NvdmVyIHRoZSBHQUlBIE5FTUlTSVMgcGxhbnMuIl0sClsiUGxhbm8gcmVjb3JyZW50ZSDigKIgTGltaXRlcyBtZW5zYWlzIGRlZmluaWRvcyIsIlJlY3VycmluZyBwbGFuIOKAoiBEZWZpbmVkIG1vbnRobHkgbGltaXRzIl0sClsiSWRlYWwgcGFyYSBpbmljaWFyIG5hIHBsYXRhZm9ybWEgc2VtIGN1c3RvIG1lbnNhbC4iLCJJZGVhbCB0byBzdGFydCBvbiB0aGUgcGxhdGZvcm0gd2l0aCBubyBtb250aGx5IGNvc3QuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMSBtYXJjYSBlIGF0w6kgNTAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciAxIGJyYW5kIGFuZCB1cCB0byA1MCBjYWxscy9kYXkuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMiBtYXJjYXMgZSBhdMOpIDE1MCBjaGFtYWRhcy9kaWEuIiwiRGFpbHkgY2FwYWNpdHkgZm9yIDIgYnJhbmRzIGFuZCB1cCB0byAxNTAgY2FsbHMvZGF5LiJdLApbIkNhcGFjaWRhZGUgZGnDoXJpYSBwYXJhIDUgbWFyY2FzIGUgYXTDqSA0MDAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciA1IGJyYW5kcyBhbmQgdXAgdG8gNDAwIGNhbGxzL2RheS4iXSwKWyJQTEFOTyBFTSBERVNUQVFVRSIsIkZFQVRVUkVEIFBMQU4iXSxbIm1hcmNhKHMpIiwiYnJhbmQocykiXSxbImNhbmFsKGlzKSIsImNoYW5uZWwocykiXSxbImNoYW1hZGFzL2RpYSIsImNhbGxzL2RheSJdLApbInRhcmVmYXMiLCJ0YXNrcyJdLFsibWFyY2FzIiwiYnJhbmRzIl0sWyJjYW5haXMiLCJjaGFubmVscyJdXTsKZnVuY3Rpb24gY2FyZEZvcihub2RlKXt2YXIgZWw9bm9kZSYmbm9kZS5wYXJlbnRFbGVtZW50OwogZm9yKHZhciBpPTA7aTw4JiZlbDtpKyssZWw9ZWwucGFyZW50RWxlbWVudCl7CiAgdmFyIGg9ZWwucXVlcnlTZWxlY3RvciYmZWwucXVlcnlTZWxlY3RvcignaDEsaDIsaDMsaDQsc3Ryb25nJyk7CiAgdmFyIHQ9aD9oLnRleHRDb250ZW50LnJlcGxhY2UoL1xzKy9nLCcgJykudHJpbSgpOicnOwogIGlmKHQmJnQubGVuZ3RoPDE0MCl7dmFyIGo7CiAgIGZvcihqPTA7ajxTRVJWSUNFUy5sZW5ndGg7aisrKWlmKFNFUlZJQ0VTW2pdWzBdLnRlc3QodCkpcmV0dXJuIFNFUlZJQ0VTW2pdOwogICBmb3Ioaj0wO2o8UExBTlMubGVuZ3RoO2orKylpZihQTEFOU1tqXVswXS50ZXN0KHQpKXJldHVybiBQTEFOU1tqXTt9CiAgaWYoZWwudGV4dENvbnRlbnQmJmVsLnRleHRDb250ZW50Lmxlbmd0aD4zMDAwKWJyZWFrO30KIHJldHVybiBudWxsO30KRElDVC5zb3J0KGZ1bmN0aW9uKGEsYil7cmV0dXJuIGJbMF0ubGVuZ3RoLWFbMF0ubGVuZ3RofSk7CnZhciBPUklHPW5ldyBXZWFrTWFwKCk7CnZhciBQUklDRT0vKFJcJHxVU1wkfFVTRHxCUkwpXHMqXGR7MSwzfSg/OlsuLF1cZHszfSkqKD86Wy4sXVxkezJ9KT8vZzsKZnVuY3Rpb24gZml4VGV4dCgpe2lmKCFkb2N1bWVudC5ib2R5KXJldHVybjsKIHZhciB3PWRvY3VtZW50LmNyZWF0ZVRyZWVXYWxrZXIoZG9jdW1lbnQuYm9keSxOb2RlRmlsdGVyLlNIT1dfVEVYVCksbm9kZXM9W10sbjsKIHdoaWxlKG49dy5uZXh0Tm9kZSgpKXt2YXIgcD1uLnBhcmVudEVsZW1lbnQ7aWYoIXB8fC9TQ1JJUFR8U1RZTEV8VEVYVEFSRUEvLnRlc3QocC50YWdOYW1lKXx8cC5jbG9zZXN0KCcjZ2FpYS1zZWxldG9yLXVuaWNvJykpY29udGludWU7bm9kZXMucHVzaChuKTt9CiBub2Rlcy5mb3JFYWNoKGZ1bmN0aW9uKG4pe2lmKCFPUklHLmhhcyhuKSlPUklHLnNldChuLG4ubm9kZVZhbHVlKTt2YXIgdj1PUklHLmdldChuKSxvPW4ubm9kZVZhbHVlOwogIGlmKGxhbmc9PT0nZW4nKXtESUNULmZvckVhY2goZnVuY3Rpb24oZCl7dj12LnNwbGl0KGRbMF0pLmpvaW4oZFsxXSl9KTt2PXYucmVwbGFjZSgvTWVyY2FkbyBQYWdvL2csJ1N0cmlwZScpO30KICBlbHNle0RJQ1Quc2xpY2UoKS5yZXZlcnNlKCkuZm9yRWFjaChmdW5jdGlvbihkKXt2PXYuc3BsaXQoZFsxXSkuam9pbihkWzBdKX0pO3Y9di5yZXBsYWNlKC9cYlN0cmlwZVxiL2csJ01lcmNhZG8gUGFnbycpO30KICBpZihQUklDRS50ZXN0KHYpKXtQUklDRS5sYXN0SW5kZXg9MDt2YXIgYz1jYXJkRm9yKG4pOwogICBpZihjKXY9di5yZXBsYWNlKFBSSUNFLGxhbmc9PT0nZW4nPygnVVMkICcrY1syXSk6KCdSJCAnK2NbMV0pKTt9CiAgUFJJQ0UubGFzdEluZGV4PTA7aWYodiE9PW8pbi5ub2RlVmFsdWU9djt9KTsKIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2FbaHJlZl0nKS5mb3JFYWNoKGZ1bmN0aW9uKGEpe3ZhciBoPWEuZ2V0QXR0cmlidXRlKCdocmVmJyl8fCcnOwogIGlmKGxhbmc9PT0ncHQnJiYvYnV5XC5zdHJpcGVcLmNvbS8udGVzdChoKSlhLnNldEF0dHJpYnV0ZSgnaHJlZicsJy9wbGFub3M/bGFuZz1wdCcpOwogIGlmKGxhbmc9PT0nZW4nJiYvbWVyY2Fkb3BhZ28vaS50ZXN0KGgpKXt2YXIgYz1jYXJkRm9yKGEuZmlyc3RDaGlsZHx8YSk7CiAgIGEuc2V0QXR0cmlidXRlKCdocmVmJywoYyYmY1szXSk/KCdodHRwczovL2J1eS5zdHJpcGUuY29tLycrY1szXSsnP2xvY2FsZT1lbicpOicvcGxhbm9zP2xhbmc9ZW4nKTt9CiAgZWxzZSBpZigvXlwvKHBsYW5vc3xhc3NpbmF0dXJhc3xjb250cmF0YXJ8dGF4fGNsaWVudGV8cGFuZG9yYS1vbmV8Y2FkYXN0cm98bG9naW58YWRtaW4pLy50ZXN0KGgpJiYhL2xhbmc9Ly50ZXN0KGgpKQogICBhLnNldEF0dHJpYnV0ZSgnaHJlZicsaCsoaC5pbmRleE9mKCc/Jyk+PTA/JyYnOic/JykrJ2xhbmc9JytsYW5nKTt9KTsKIGlmKGRvY3VtZW50LnRpdGxlKXtpZihsYW5nPT09J2VuJylESUNULmZvckVhY2goZnVuY3Rpb24oZCl7ZG9jdW1lbnQudGl0bGU9ZG9jdW1lbnQudGl0bGUuc3BsaXQoZFswXSkuam9pbihkWzFdKX0pOwogIGVsc2UgRElDVC5zbGljZSgpLnJldmVyc2UoKS5mb3JFYWNoKGZ1bmN0aW9uKGQpe2RvY3VtZW50LnRpdGxlPWRvY3VtZW50LnRpdGxlLnNwbGl0KGRbMV0pLmpvaW4oZFswXSl9KTt9CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdbYXJpYS1sYWJlbF0sW3RpdGxlXSxbcGxhY2Vob2xkZXJdJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBbJ2FyaWEtbGFiZWwnLCd0aXRsZScsJ3BsYWNlaG9sZGVyJ10uZm9yRWFjaChmdW5jdGlvbihhKXt2YXIgcz1lLmdldEF0dHJpYnV0ZShhKTtpZighcylyZXR1cm47CiAgIGlmKGxhbmc9PT0nZW4nKURJQ1QuZm9yRWFjaChmdW5jdGlvbihkKXtzPXMuc3BsaXQoZFswXSkuam9pbihkWzFdKX0pOwogICBlbHNlIERJQ1Quc2xpY2UoKS5yZXZlcnNlKCkuZm9yRWFjaChmdW5jdGlvbihkKXtzPXMuc3BsaXQoZFsxXSkuam9pbihkWzBdKX0pOwogICBlLnNldEF0dHJpYnV0ZShhLHMpfSk7fSk7Cn0KZnVuY3Rpb24gZ28odil7c3RvcmUodik7dmFyIHU9bmV3IFVSTChsb2NhdGlvbi5ocmVmKTt1LnNlYXJjaFBhcmFtcy5zZXQoJ2xhbmcnLHYpO2xvY2F0aW9uLmFzc2lnbih1LnRvU3RyaW5nKCkpO30KZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLGZ1bmN0aW9uKGV2KXsKIHZhciBiPWV2LnRhcmdldC5jbG9zZXN0JiZldi50YXJnZXQuY2xvc2VzdCgnI2dhaWEtc2VsZXRvci11bmljbyBidXR0b25bZGF0YS1sXScpOwogaWYoIWImJmV2LnRhcmdldC5jbG9zZXN0KXt2YXIgcj1ldi50YXJnZXQuY2xvc2VzdCgnYnV0dG9uLGEsW3JvbGU9YnV0dG9uXScpOwogIGlmKHImJiFyLmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28nKSl7dmFyIHQ9KHIudGV4dENvbnRlbnR8fCcnKS50cmltKCkudG9VcHBlckNhc2UoKTsKICAgdmFyIGRsPXIuZ2V0QXR0cmlidXRlJiYgKHIuZ2V0QXR0cmlidXRlKCdkYXRhLWxhbmcnKXx8ci5nZXRBdHRyaWJ1dGUoJ2RhdGEtbCcpKTsKICAgaWYoZGw9PT0ncHQnfHxkbD09PSdlbicpYj17Z2V0QXR0cmlidXRlOmZ1bmN0aW9uKCl7cmV0dXJuIGRsfX07CiAgIGVsc2UgaWYodD09PSdQVCd8fHQ9PT0nRU4nKWI9e2dldEF0dHJpYnV0ZTpmdW5jdGlvbigpe3JldHVybiB0LnRvTG93ZXJDYXNlKCl9fTt9fQogaWYoYil7ZXYucHJldmVudERlZmF1bHQoKTtldi5zdG9wUHJvcGFnYXRpb24oKTtldi5zdG9wSW1tZWRpYXRlUHJvcGFnYXRpb24oKTtnbyhiLmdldEF0dHJpYnV0ZSgnZGF0YS1sJykpO319LHRydWUpOwpmdW5jdGlvbiBzZWxlY3Rvcigpe2lmKCFkb2N1bWVudC5ib2R5KXJldHVybjsKIHZhciBzPWRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnYWlhLXNlbGV0b3ItdW5pY28nKTsKIGlmKCFzKXtzPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO3MuaWQ9J2dhaWEtc2VsZXRvci11bmljbyc7CiAgcy5pbm5lckhUTUw9JzxidXR0b24gdHlwZT0iYnV0dG9uIiBkYXRhLWw9InB0Ij5QVDwvYnV0dG9uPjxzcGFuPnw8L3NwYW4+PGJ1dHRvbiB0eXBlPSJidXR0b24iIGRhdGEtbD0iZW4iPkVOPC9idXR0b24+JzsKICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKHMpO30KIHZhciBwYXRoPWxvY2F0aW9uLnBhdGhuYW1lLGhvbWU9KHBhdGg9PT0nLyd8fHBhdGg9PT0nL2luZGV4Lmh0bWwnKSxwYW49L3BhbmRvcmEvLnRlc3QocGF0aCk7CiB2YXIgdG9wPWhvbWU/JzExMnB4JzoocGFuPyc2OHB4JzonMTJweCcpOwogcy5zdHlsZS5jc3NUZXh0PSdwb3NpdGlvbjpmaXhlZCFpbXBvcnRhbnQ7dG9wOicrdG9wKychaW1wb3J0YW50O3JpZ2h0OjEycHghaW1wb3J0YW50O3otaW5kZXg6MjE0NzQ4MzAwMCFpbXBvcnRhbnQ7ZGlzcGxheTpmbGV4IWltcG9ydGFudDt2aXNpYmlsaXR5OnZpc2libGUhaW1wb3J0YW50O29wYWNpdHk6MSFpbXBvcnRhbnQ7cG9pbnRlci1ldmVudHM6YXV0byFpbXBvcnRhbnQ7YWxpZ24taXRlbXM6Y2VudGVyO2ZsZXgtd3JhcDpub3dyYXAhaW1wb3J0YW50O3doaXRlLXNwYWNlOm5vd3JhcCFpbXBvcnRhbnQ7bWluLXdpZHRoOjEwNHB4IWltcG9ydGFudDt3aWR0aDphdXRvIWltcG9ydGFudDttYXgtd2lkdGg6bm9uZSFpbXBvcnRhbnQ7Z2FwOjJweDtiYWNrZ3JvdW5kOnJnYmEoMTAsMTQsMjQsLjk2KTtjb2xvcjojZmZmO2JvcmRlcjoxcHggc29saWQgcmdiYSgyNTUsMjU1LDI1NSwuNCk7Ym9yZGVyLXJhZGl1czo5OTlweDtwYWRkaW5nOjNweCA2cHg7Zm9udDo2MDAgMTNweCBzeXN0ZW0tdWknOwogcy5yZW1vdmVBdHRyaWJ1dGUoJ2FyaWEtaGlkZGVuJyk7aWYoZG9jdW1lbnQuYm9keS5sYXN0Q2hpbGQhPT1zKWRvY3VtZW50LmJvZHkuYXBwZW5kQ2hpbGQocyk7CiBzLnF1ZXJ5U2VsZWN0b3JBbGwoJ2J1dHRvbicpLmZvckVhY2goZnVuY3Rpb24oYil7dmFyIG9uPWIuZ2V0QXR0cmlidXRlKCdkYXRhLWwnKT09PWxhbmc7CiAgYi5zdHlsZS5jc3NUZXh0PSdib3JkZXI6MDtib3JkZXItcmFkaXVzOjk5OXB4O21pbi13aWR0aDozOHB4IWltcG9ydGFudDttaW4taGVpZ2h0OjI4cHg7d2hpdGUtc3BhY2U6bm93cmFwIWltcG9ydGFudDtmbGV4Om5vbmUhaW1wb3J0YW50O2N1cnNvcjpwb2ludGVyO3BvaW50ZXItZXZlbnRzOmF1dG8haW1wb3J0YW50O2Rpc3BsYXk6aW5saW5lLWJsb2NrIWltcG9ydGFudDt2aXNpYmlsaXR5OnZpc2libGUhaW1wb3J0YW50O29wYWNpdHk6MSFpbXBvcnRhbnQ7Jysob24/J2JhY2tncm91bmQ6I2ZmZjtjb2xvcjojMTExJzonYmFja2dyb3VuZDp0cmFuc3BhcmVudDtjb2xvcjojZmZmJyk7fSk7CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCcuZ3gtbGFuZy1idG4sYnV0dG9uW2RhdGEtbGFuZ10sYVtkYXRhLWxhbmddJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBpZighZS5jbG9zZXN0KCcjZ2FpYS1zZWxldG9yLXVuaWNvJykpZS5zdHlsZS5zZXRQcm9wZXJ0eSgnZGlzcGxheScsJ25vbmUnLCdpbXBvcnRhbnQnKTt9KTsKIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2RpdixuYXYsc3BhbicpLmZvckVhY2goZnVuY3Rpb24oZSl7CiAgaWYoZT09PXN8fHMuY29udGFpbnMoZSkpcmV0dXJuOwogIHZhciB0PShlLnRleHRDb250ZW50fHwnJykucmVwbGFjZSgvXHMrL2csJyAnKS50cmltKCk7CiAgaWYodC5sZW5ndGg8PTE0JiYvXihQVHxFTnxQVFxzKlt8XC9dXHMqRU58RU5ccypbfFwvXVxzKlBUfExhbmd1YWdlfElkaW9tYSkkLy50ZXN0KHQpJiZlLnF1ZXJ5U2VsZWN0b3JBbGwoJ2J1dHRvbixhJykubGVuZ3RoPD0yKQogICBlLnN0eWxlLnNldFByb3BlcnR5KCdkaXNwbGF5Jywnbm9uZScsJ2ltcG9ydGFudCcpO30pOwp9CmZ1bmN0aW9uIGx1bShjKXt2YXIgbT0oY3x8JycpLm1hdGNoKC9bXGQuXSsvZyk7aWYoIW18fG0ubGVuZ3RoPDMpcmV0dXJuIG51bGw7CiBpZihtLmxlbmd0aD4zJiYrbVszXT09PTApcmV0dXJuIG51bGw7cmV0dXJuICgrbVswXSoyOTkrICttWzFdKjU4NysgK21bMl0qMTE0KS8xMDAwfQpmdW5jdGlvbiBiZ0x1bShlKXt2YXIgbj1lO3doaWxlKG4mJm4hPT1kb2N1bWVudC5kb2N1bWVudEVsZW1lbnQpe3ZhciBsPWx1bShnZXRDb21wdXRlZFN0eWxlKG4pLmJhY2tncm91bmRDb2xvcik7aWYobCE9PW51bGwpcmV0dXJuIGw7bj1uLnBhcmVudEVsZW1lbnR9CiByZXR1cm4gZG9jdW1lbnQuYm9keT9sdW0oZ2V0Q29tcHV0ZWRTdHlsZShkb2N1bWVudC5ib2R5KS5iYWNrZ3JvdW5kQ29sb3IpOm51bGx9CmZ1bmN0aW9uIGNvbnRyYXN0KCl7ZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnaDEsaDIsaDMsaDQsLmNhcmQgaDMsLmNhcmQgaDIsLnBsYW4tbmFtZSwucGxhbi10aXRsZSwucHJpY2UtbmFtZSxzZWN0aW9uIGgyLHNlY3Rpb24gaDMsW2NsYXNzKj1wbGFuXSBoMyxbY2xhc3MqPWNhcmRdIGgzJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBpZihlLmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28nKXx8IShlLnRleHRDb250ZW50fHwnJykudHJpbSgpKXJldHVybjsKICB2YXIgZmc9bHVtKGdldENvbXB1dGVkU3R5bGUoZSkuY29sb3IpLGJnPWJnTHVtKGUpOwogIGlmKGZnPT09bnVsbHx8Ymc9PT1udWxsKXJldHVybjsKICBpZihNYXRoLmFicyhmZy1iZyk8MTUwKWUuc3R5bGUuc2V0UHJvcGVydHkoJ2NvbG9yJyxiZz4xNTA/JyMxMDE4MjgnOicjZjhmYWZjJywnaW1wb3J0YW50Jyk7fSk7CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdhW2hyZWYqPSJ3YS5tZSJdLGFbaHJlZio9IndoYXRzYXBwIl0nKS5mb3JFYWNoKGZ1bmN0aW9uKGUpe2Uuc3R5bGUuc2V0UHJvcGVydHkoJ2NvbG9yJywnI2ZmZmZmZicsJ2ltcG9ydGFudCcpfSk7fQpmdW5jdGlvbiBjbGllbnRlKCl7aWYoIS9jbGllbnRlLy50ZXN0KGxvY2F0aW9uLnBhdGhuYW1lKSlyZXR1cm47CiB2YXIgc3Q9ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtdjctY2xpZW50ZScpOwogaWYoIXN0KXtzdD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzdHlsZScpO3N0LmlkPSdnYWlhLXY3LWNsaWVudGUnO2RvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoc3QpO30KIHN0LnRleHRDb250ZW50PScjZ2FpYS1zZWxldG9yLXVuaWNve3doaXRlLXNwYWNlOm5vd3JhcCFpbXBvcnRhbnQ7bWluLXdpZHRoOjEwNHB4IWltcG9ydGFudDtmbGV4LXdyYXA6bm93cmFwIWltcG9ydGFudH0uZ3JpZHtkaXNwbGF5OmZsZXghaW1wb3J0YW50O2ZsZXgtZGlyZWN0aW9uOmNvbHVtbiFpbXBvcnRhbnQ7Z2FwOjE2cHghaW1wb3J0YW50fS5ueC1wYW5lbHt3aWR0aDoxMDAlIWltcG9ydGFudDtib3gtc2l6aW5nOmJvcmRlci1ib3ghaW1wb3J0YW50fS5ueC1zdW1tYXJ5LC5ueC1zdW1tYXJ5ICp7Y29sb3I6I2Y0ZjdmZiFpbXBvcnRhbnR9Lm54LXN1bW1hcnkgYXtjb2xvcjojOWZkMGZmIWltcG9ydGFudH1idXR0b24sYXtwb2ludGVyLWV2ZW50czphdXRvIWltcG9ydGFudH0nO30KdmFyIGJ1c3k9ZmFsc2U7CmZ1bmN0aW9uIHJ1bigpe2lmKGJ1c3l8fCFkb2N1bWVudC5ib2R5KXJldHVybjtidXN5PXRydWU7dHJ5e3NlbGVjdG9yKCk7Y2xpZW50ZSgpO2ZpeFRleHQoKTtjb250cmFzdCgpO31jYXRjaChlKXt9YnVzeT1mYWxzZTt9CnJ1bigpO2RvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLHJ1bik7CnNldEludGVydmFsKHJ1biw1MDApOwp0cnl7bmV3IE11dGF0aW9uT2JzZXJ2ZXIoZnVuY3Rpb24oKXtzZXRUaW1lb3V0KHJ1biw2MCl9KS5vYnNlcnZlKGRvY3VtZW50LmRvY3VtZW50RWxlbWVudCx7Y2hpbGRMaXN0OnRydWUsc3VidHJlZTp0cnVlfSk7fWNhdGNoKGUpe30KfWNhdGNoKGUpe319KSgpOwovKiBnYWlhLWNhbm9uaWNhbC12NyBFTkQgKi8K').decode(),'isBase64Encoded':False}
 _r=_prev_handler_v7(event,context)
 try:
  if _p in ('/assinaturas','/planos','/contratar','/tax','/pandora-one','/cliente','/') and isinstance(_r,dict):
   _h=_r.setdefault('headers',{}); _h['cache-control']='no-store, no-cache, must-revalidate'
   _b=_r.get('body')
   if isinstance(_b,str) and '<head' in _b and '20261217v7' not in _b:
    _b=_b.replace('/gaia-lang-pref.js?v=20261217v6','/gaia-lang-pref.js?v=20261217v7')
    _b=_b.replace('/gaia-lang-pref.js?v=20261217fix2','/gaia-lang-pref.js?v=20261217v7')
    _i=_b.find('>',_b.find('<head'))+1
    _b=_b[:_i]+'<script src="/gaia-lang-pref.js?v=20261217v7"></script>'+_b[_i:]
    _r['body']=_b
    _h.pop('content-length',None); _h.pop('Content-Length',None)
 except Exception:
  pass
 return _r
lambda_handler=handler

# gaia-v7b wrapper
_prev_handler_v7b=handler
def handler(event,context):
 _p=(event.get('rawPath') or event.get('path') or '')
 _r=_prev_handler_v7b(event,context)
 try:
  if isinstance(_r,dict) and (_p.startswith('/assinaturas') or _p.startswith('/planos') or _p.endswith('.html') or _p in ('/','/cliente','/tax','/pandora-one','/contratar','/cadastro','/login','/admin','/termos','/privacidade')):
   _h=_r.setdefault('headers',{}); _h['cache-control']='no-store, no-cache, must-revalidate'; _h.pop('Cache-Control',None)
   _b=_r.get('body')
   if isinstance(_b,str) and '<head' in _b and '20261217v7' not in _b:
    _i=_b.find('>',_b.find('<head'))+1
    _r['body']=_b[:_i]+'<script src="/gaia-lang-pref.js?v=20261217v7"></script>'+_b[_i:]
    _h.pop('content-length',None); _h.pop('Content-Length',None)
 except Exception:
  pass
 return _r
lambda_handler=handler

# gaia-v8 wrapper
_prev_handler_v8=handler
def handler(event,context):
 _p=(event.get('rawPath') or event.get('path') or '')
 if _p=='/gaia-lang-pref.js':
  return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store, no-cache, must-revalidate'},'body':__import__('base64').b64decode('LyogZ2FpYS1jYW5vbmljYWwtdjggU1RBUlQgKi8KKGZ1bmN0aW9uKCl7dHJ5e2lmKHdpbmRvdy5fX2dhaWFWOClyZXR1cm47d2luZG93Ll9fZ2FpYVY4PTE7CnZhciBxPW5ldyBVUkxTZWFyY2hQYXJhbXMobG9jYXRpb24uc2VhcmNoKSxsYW5nPXEuZ2V0KCdsYW5nJyk7CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJyl7dHJ5e2xhbmc9bG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dhaWFfbGFuZycpfWNhdGNoKGUpe319CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJylsYW5nPSdwdCc7CmZ1bmN0aW9uIHN0b3JlKHYpe3RyeXtbJ2dhaWFfbGFuZycsJ2dhaWEtbGFuZycsJ2dhaWEtbGFuZy12MSddLmZvckVhY2goZnVuY3Rpb24oayl7bG9jYWxTdG9yYWdlLnNldEl0ZW0oayx2KX0pfWNhdGNoKGUpe30KIHRyeXtkb2N1bWVudC5jb29raWU9J2dhaWFfbGFuZz0nK3YrJztwYXRoPS87bWF4LWFnZT0zMTUzNjAwMDtTYW1lU2l0ZT1MYXgnfWNhdGNoKGUpe319CnN0b3JlKGxhbmcpO2RvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nPWxhbmc9PT0nZW4nPydlbic6J3B0LUJSJzsKdmFyIFBMQU5TPVsKWy9cYnN0YXJ0ZXJcYi9pLCczOSw5MCcsJzkuOTAnLCdmWnU3c040T2E4aU5iTk4yMkVnbkswTiddLApbL1xicHJvXGIvaSwnNzksOTAnLCcyOS45MCcsJzlCNmRSYjNLNjZhRjA1NTVlUWduSzBPJ10sClsvXGJzdHVkaW9cYi9pLCcxNDksOTAnLCc3OS45MCcsJzAwdzlBVjRPYWVIYjE5OWNIaWduSzBQJ10sClsvXGJpbmRpdmlkdWFsXGIvaSwnNDksOTAnLCc5LjkwJywnYkplNm9KYTh1OGlONnR0ZVBxZ25LMFUnXSwKWy9jb250YWRvcnxhY2NvdW50YW50L2ksJzk5LDkwJywnMTkuOTAnLCcyOEVjTjdiY3k5bVI2dHQyMkVnbkswViddLApbL2Fkdm9jYWNpYXxsYXdccypmaXJtL2ksJzE0OSw5MCcsJzI5LjkwJywnM2NJNWtGOTRxYnVaM2hoNmlVZ25LMFcnXSwKWy9lc2NyaXQoPzrDs3xvKXJpb3xcYm9mZmljZVxiL2ksJzI5OSw5MCcsJzU5LjkwJywnZFJtN3NONldpNTZCOEJCMzZJZ25LMFgnXSwKWy9lbXByZXNhcmlhbHxlbnRlcnByaXNlfGNvcnBvcmF0ZS9pLCc1OTksOTAnLCcxMTkuOTAnLCdkUm03c05iY3k3ZUpjUlJiRGVnbkswWSddXTsKdmFyIFNFUlZJQ0VTPVsKWy9sZWdlbmRhc3xzb2NpYWwgY2FwdGlvbnMvaSwnMTksOTAnLCc1LjkwJ10sWy9jYWxlbmRbw6FhXXJpb3xjb250ZW50IGNhbGVuZGFyL2ksJzM5LDkwJywnOS45MCddLApbL2F1ZGl0b3JpYS4qcGVyZmlsfHByb2ZpbGUgYXVkaXQvaSwnNDksOTAnLCcxNC45MCddLFsvcmVsYXRbw7NvXXJpby4qY2FtcGFuaGF8Y2FtcGFpZ24gcGVyZm9ybWFuY2UgcmVwb3J0L2ksJzI5LDkwJywnOC45MCddLApbL3NpdGUgcHJvZmlzc2lvbmFsfHByb2Zlc3Npb25hbCB3ZWJzaXRlL2ksJzk5NywwMCcsJzI5OS4wMCddLFsvbGFuZGluZy9pLCc0OTcsMDAnLCcxNDkuMDAnXSwKWy9sb2phfG9ubGluZSBzdG9yZXxlLT9jb21tZXJjZS9pLCcyLjQ5NywwMCcsJzc0OS4wMCddLFsvc2lzdGVtYSB3ZWJ8d2ViIHN5c3RlbS9pLCczLjUwMCwwMCcsJzk5OS4wMCddLApbL2UtP2Jvb2svaSwnMTk3LDAwJywnNTkuMDAnXSxbL3BkZi9pLCc5NywwMCcsJzI5LjAwJ10sWy9wbGFuaWxoYXxzcHJlYWRzaGVldC9pLCcxOTcsMDAnLCc1OS4wMCddLApbL2Rlc2lnbnxpZGVudGlkYWRlIHZpc3VhbHx2aXN1YWwgaWRlbnRpdHkvaSwnMTk3LDAwJywnNTkuMDAnXSxbL2F1dG9tYVvDp2NdW8OjYV1vIGRlIHByb2Nlc3Nvc3xwcm9jZXNzIGF1dG9tYXRpb24vaSwnNzk3LDAwJywnMjM5LjAwJ10sClsvcmVkYVvDp2NdW8OjYV1vIGNvbWVyY2lhbHxjb21tZXJjaWFsIGNvcHl3cml0aW5nL2ksJzE0NywwMCcsJzQ0LjAwJ10sWy9jb25maWd1cmFbw6djXVvDo2Fdby4qY2FtcGFuaGF8YXNzaXN0ZWQgY2FtcGFpZ258Y2FtcGFpZ24gc2V0dXAvaSwnOTksOTAnLCcyOS45MCddXTsKdmFyIERJQ1Q9WwpbIkludGVsaWfDqm5jaWEgQ29ycG9yYXRpdmEiLCJDb3Jwb3JhdGUgSW50ZWxsaWdlbmNlIl0sWyJJbnRlbGlnw6puY2lhIHRyaWJ1dMOhcmlhIGUgYXV0b21hw6fDo28gcGFyYSBvIHNldSBlc2NyaXTDs3JpbyIsIlRheCBpbnRlbGxpZ2VuY2UgYW5kIGF1dG9tYXRpb24gZm9yIHlvdXIgZmlybSJdLApbIkdBSUEgVEFYLCBQYW5kb3JhIGUgYWdlbnRlcyBkZSBJQSBlbSB1bWEgw7puaWNhIHBsYXRhZm9ybWEuIiwiR0FJQSBUQVgsIFBhbmRvcmEgYW5kIEFJIGFnZW50cyBpbiBhIHNpbmdsZSBwbGF0Zm9ybS4iXSwKWyJhZ2VudGVzIGRlIElBIGVtIHVtYSDDum5pY2EgcGxhdGFmb3JtYSIsIkFJIGFnZW50cyBvbiBhIHNpbmdsZSBwbGF0Zm9ybSJdLFsiQ3JpYXIgY29udGEgZ3LDoXRpcyIsIkNyZWF0ZSBmcmVlIGFjY291bnQiXSxbIkNyaWFyIENvbnRhIiwiQ3JlYXRlIEFjY291bnQiXSwKWyJWZXIgcGxhbm9zIiwiVmlldyBwbGFucyJdLFsiQ29tZcOnYXIgYWdvcmEiLCJHZXQgc3RhcnRlZCJdLFsiU2FpYmEgbWFpcyIsIkxlYXJuIG1vcmUiXSxbIkV4cGxvcmFyIGxpdnJlbWVudGUiLCJFeHBsb3JlIGZyZWVseSJdLApbIkludGVsaWfDqm5jaWEgY29ycG9yYXRpdmEgbW9sZGFkYSBlbSIsIkNvcnBvcmF0ZSBpbnRlbGxpZ2VuY2Ugc2hhcGVkIGJ5Il0sWyJwcmVjaXPDo28gZSBleGVjdcOnw6NvLiIsInByZWNpc2lvbiBhbmQgZXhlY3V0aW9uLiJdLApbIjAxIMK3IEVDT1NTSVNURU1BIEFVVMOUTk9NTyBFTSBFU0NBTEEgUkVBTCIsIjAxIMK3IEFVVE9OT01PVVMgRUNPU1lTVEVNIEFUIFJFQUwgU0NBTEUiXSxbIkFnZW50ZXMgT3BlcmFjaW9uYWlzIiwiT3BlcmF0aW9uYWwgQWdlbnRzIl0sClsiTW90b3JlcyBGaXNjYWlzIiwiVGF4IEVuZ2luZXMiXSxbIjEwIGNoYW1hZGFzIGdyw6F0aXMiLCIxMCBmcmVlIGNhbGxzIl0sWyJQbGFub3MgU3R1ZGlvIiwiU3R1ZGlvIFBsYW5zIl0sWyJCYWl4YXIgQXBwIiwiRG93bmxvYWQgQXBwIl0sClsiU29tIGF0aXZvIiwiU291bmQgb24iXSxbIlNvbSBtdWRvIiwiU291bmQgb2ZmIl0sWyJBdGl2YXIgc29tIiwiRW5hYmxlIHNvdW5kIl0sWyJEZXNhdGl2YXIgc29tIiwiRGlzYWJsZSBzb3VuZCJdLFsiU29tIiwiU291bmQiXSwKWyJBc3NpbmFyIEdBSUEgVEFYIiwiU3Vic2NyaWJlIHRvIEdBSUEgVEFYIl0sWyJBYnJpciBXb3Jrc3BhY2UgVHJpYnV0w6FyaW8iLCJPcGVuIFRheCBXb3Jrc3BhY2UiXSxbIlRlcm1vcyBkZSBVc28iLCJUZXJtcyBvZiBVc2UiXSwKWyJQb2zDrXRpY2EgZGUgUHJpdmFjaWRhZGUgKExHUEQpIiwiUHJpdmFjeSBQb2xpY3kgKExHUEQpIl0sWyJBdGl2YXIgcGxhbm8gZ3JhdHVpdG8iLCJBY3RpdmF0ZSBmcmVlIHBsYW4iXSxbIkVudHJhciIsIlNpZ24gaW4iXSwKWyJDYWRhc3RyYXIiLCJTaWduIHVwIl0sWyJDYWRhc3RybyIsIlNpZ24gdXAiXSxbIsOBcmVhIGRvIENsaWVudGUiLCJDbGllbnQgQXJlYSJdLFsiw4FyZWEgZG8gY2xpZW50ZSIsIkNsaWVudCBhcmVhIl0sClsiQXNzaW5hdHVyYXMiLCJTdWJzY3JpcHRpb25zIl0sWyJQbGFub3MiLCJQbGFucyJdLFsiQWdlbnRlcyIsIkFnZW50cyJdLFsiQXV0b21hw6fDo28iLCJBdXRvbWF0aW9uIl0sWyJBdWRpdG9yaWEiLCJBdWRpdCJdLApbIkludGVsaWfDqm5jaWEgdHJpYnV0w6FyaWEiLCJUYXggaW50ZWxsaWdlbmNlIl0sWyJQdWxhciIsIlNraXAiXSxbIkNvbnRpbnVhciIsIkNvbnRpbnVlIl0sWyJGYWxhciBubyBXaGF0c0FwcCIsIkNoYXQgb24gV2hhdHNBcHAiXSwKWyJDb25oZWNlciBhIEdBSUEgTkVNRVNJUyIsIkRpc2NvdmVyIEdBSUEgTkVNRVNJUyJdLFsiQ29uaGVjZXIgbyBHQUlBIFRBWCIsIkRpc2NvdmVyIEdBSUEgVEFYIl0sWyJBc3NpbmFyIiwiU3Vic2NyaWJlIl0sClsiU3VhIEdhaWEgaG9qZSIsIllvdXIgR2FpYSB0b2RheSJdLFsiTWV1cyBwZWRpZG9zIiwiTXkgb3JkZXJzIl0sWyJNZXVzIHByb2pldG9zIiwiTXkgcHJvamVjdHMiXSxbIkFETUlOSVNUUkFET1IiLCJBRE1JTklTVFJBVE9SIl0sClsicGFpbmVsIGFkbWluIHNlbSByZXV0aWxpemFyIG8gTWVyY2FkbyBQYWdvIGRhIEdhaWEgKGludGVncmHDp8O1ZXMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBvcsOnYW1lbnRvKSIsImFkbWluIHBhbmVsIHdpdGhvdXQgcmV1c2luZyBHYWlhJ3MgcGF5bWVudCBhY2NvdW50ICh5b3VyIG93biBleHRlcm5hbCBpbnRlZ3JhdGlvbnMsIHF1b3RlZCBzZXBhcmF0ZWx5KSJdLApbInBhaW5lbCBhZG1pbiBzZW0gcmV1dGlsaXphciBvIE1lcmNhZG8gUGFnbyBkYSBHYWlhIChpbnRlZ3JhdGlvbnMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBxdW90ZSkiLCJhZG1pbiBwYW5lbCB3aXRob3V0IHJldXNpbmcgR2FpYSdzIHBheW1lbnQgYWNjb3VudCAoeW91ciBvd24gZXh0ZXJuYWwgaW50ZWdyYXRpb25zLCBxdW90ZWQgc2VwYXJhdGVseSkiXSwKWyJhbnRlcyBkZSBjb25maXJtYXIgbm8gTWVyY2FkbyBQYWdvIiwiYmVmb3JlIGNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sWyJjb25maXJtaW5nIGluIE1lcmNhZG8gUGFnbyIsImNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sClsiZXN0b3F1ZSIsImludmVudG9yeSJdLFsid29ya2Zsb3cgZGUgb3JkZW5zIGUgdHJpbGhhIGRlIGF1ZGl0b3JpYSIsIm9yZGVyIHdvcmtmbG93IGFuZCBhdWRpdCB0cmFpbCJdLApbIk7Do28gYWNlc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50ZSIsIkRvZXMgbm90IGF1dG9tYXRpY2FsbHkgYWNjZXNzIHRoZSBjbGllbnQncyBleHRlcm5hbCBhY2NvdW50cyJdLApbImFjc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50IiwiYXV0b21hdGljYWxseSBhY2Nlc3MgdGhlIGNsaWVudCdzIGV4dGVybmFsIGFjY291bnRzIl0sClsiUGFjb3RlIEVkaXRvcmlhbCAmIFBsYW5pbGhhIERpbsOibWljYSIsIkVkaXRvcmlhbCBQYWNrYWdlICYgRHluYW1pYyBTcHJlYWRzaGVldCJdLApbImN1c3RvbWl6YcOnw6NvIHRlc3RhZGEgZW0gMiBicmllZmluZ3MgZGlzdGludG9zIGUgbWFuaWZlc3RvIiwiY3VzdG9taXphdGlvbiB0ZXN0ZWQgaW4gMiBkaXN0aW5jdCBicmllZmluZ3MgYW5kIG1hbmlmZXN0Il0sClsiY3VzdG9taXphdGlvbmwgdGVzdGFkYSBlbSAyIGJyaWVmaW5ncyBkaXN0aW50b3MgZSBtYW5pZmVzdG8iLCJjdXN0b21pemF0aW9uIHRlc3RlZCBpbiAyIGRpc3RpbmN0IGJyaWVmaW5ncyBhbmQgbWFuaWZlc3QiXSwKWyJyZXZpc8OjbyBhdXRvbcOhdGljYSBRVUFMSVRZIiwiYXV0b21hdGljIFFVQUxJVFkgcmV2aWV3Il0sWyJyZXZpc8OjbyBhdXRvbcOhdGljYSIsImF1dG9tYXRpYyByZXZpZXciXSwKWyJzdcOtdGUgZGUgdGVzdGVzIGFwcm92YWRhIGVtIHNhbmRib3giLCJ0ZXN0IHN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSxbInN1aXRlZXMgYXByb3ZhZGEgZW0gc2FuZGJveCIsInN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSwKWyJpbnRlZ3Jhw6fDtWVzIGV4dGVybmFzIHByw7NwcmlhcyIsInlvdXIgb3duIGV4dGVybmFsIGludGVncmF0aW9ucyJdLFsic29iIG9yw6dhbWVudG8iLCJxdW90ZWQgc2VwYXJhdGVseSJdLFsic29iIHF1b3RlIiwicXVvdGVkIHNlcGFyYXRlbHkiXSxbIkVzY29saGEgc3VhIGZyZW50ZSBHYWlhIiwiQ2hvb3NlIHlvdXIgR2FpYSBmcm9udCJdLFsiQWx0ZXJuZSBlbnRyZSBOZW1lc2lzL1N0dWRpbyBlIFRheC4gUHJlw6dvcyBlIGNoZWNrb3V0IHPDo28gb3MgasOhIHB1YmxpY2Fkb3MuIiwiU3dpdGNoIGJldHdlZW4gTmVtZXNpcy9TdHVkaW8gYW5kIFRheC4gUHJpY2VzIGFuZCBjaGVja291dCBhcmUgdGhlIHB1Ymxpc2hlZCBvbmVzLiJdLApbIkVudHJlZ2FzIGhvbW9sb2dhZGFzIiwiQXBwcm92ZWQgZGVsaXZlcmllcyJdLFsiUG9ydGFsIDI0LzcsIFBUIGUgRU4sIHNlbSBmaWRlbGlkYWRlLiIsIjI0LzcgcG9ydGFsLCBQVCBhbmQgRU4sIG5vIGxvY2staW4uIl0sClsiTGltaXRlcyBmaXNjYWlzIiwiVGF4IGxpbWl0cyJdLFsiTW90b3IgTUlUIGRhIFJlY2VpdGEsIG7Do28gaG9tb2xvZ2FkbywgcmV2aXPDo28gcHJvZmlzc2lvbmFsIGV4aWdpZGEuIiwiTUlUIGVuZ2luZSBmcm9tIFJlY2VpdGEsIG5vdCBjZXJ0aWZpZWQsIHByb2Zlc3Npb25hbCByZXZpZXcgcmVxdWlyZWQuIl0sClsiUmFzdHJlYWJpbGlkYWRlIiwiVHJhY2VhYmlsaXR5Il0sWyJQZXJndW50YXMgZnJlcXVlbnRlcyIsIkZyZXF1ZW50bHkgYXNrZWQgcXVlc3Rpb25zIl0sWyJDb21vIGZ1bmNpb25hIGEgYXNzaW5hdHVyYT8iLCJIb3cgZG9lcyB0aGUgc3Vic2NyaXB0aW9uIHdvcms/Il0sClsiUGFndWUgcGVsbyBmbHV4byBleGlzdGVudGUgKE1lcmNhZG8gUGFnbykgZSBhY29tcGFuaGUgbmEgw4FyZWEgZG8gQ2xpZW50ZS4iLCJQYXkgdGhyb3VnaCB0aGUgZXhpc3RpbmcgZmxvdyAoU3RyaXBlKSBhbmQgdHJhY2sgaXQgaW4gdGhlIENsaWVudCBBcmVhLiJdLApbIlZpc2l0YW50ZSB0ZXN0YT8iLCJDYW4gdmlzaXRvcnMgdHJ5IGl0PyJdLFsiQ2FuY2VsYXI/IiwiQ2FuY2VsPyJdLFsiU2VtIGZpZGVsaWRhZGUuIFBlbGEgw4FyZWEgZG8gQ2xpZW50ZSBvdSBzdXBvcnRlLiIsIk5vIGxvY2staW4uIFRocm91Z2ggdGhlIENsaWVudCBBcmVhIG9yIHN1cHBvcnQuIl0sClsiVGF4IGhvbW9sb2dhZG8/IiwiSXMgVGF4IGNlcnRpZmllZD8iXSxbIk7Do28sIGV4aWdlIHJldmlzw6NvIHByb2Zpc3Npb25hbC4iLCJObywgaXQgcmVxdWlyZXMgcHJvZmVzc2lvbmFsIHJldmlldy4iXSwKWyJDYXJyZWdhbmRvIGRhZG9zIHJlYWlzIGRhIHNlc3PDo2/igKYiLCJMb2FkaW5nIHJlYWwgc2Vzc2lvbiBkYXRh4oCmIl0sWyJFbnRyZSBwYXJhIHZlciBwbGFubyBlIHVzbyByZWFpcy4iLCJTaWduIGluIHRvIHNlZSB5b3VyIHJlYWwgcGxhbiBhbmQgdXNhZ2UuIl0sClsiUGxhbm9zIC8gdXBncmFkZSIsIlBsYW5zIC8gdXBncmFkZSJdLFsiU3Vwb3J0ZSIsIlN1cHBvcnQiXSxbIkVudmlhciBhcnF1aXZvcyIsIlVwbG9hZCBmaWxlcyJdLFsiU2ltdWxhZG9yIGRlIGNlbsOhcmlvcyBlIGN1c3RvcyIsIlNjZW5hcmlvIGFuZCBjb3N0IHNpbXVsYXRvciJdLApbIlJlY2VpdGEgbWVuc2FsIiwiTW9udGhseSByZXZlbnVlIl0sWyJDdXN0b3MgZml4b3MiLCJGaXhlZCBjb3N0cyJdLFsiVmFyacOhdmVpcyAlIiwiVmFyaWFibGUgJSJdLFsiSW52ZXN0aW1lbnRvIiwiSW52ZXN0bWVudCJdLFsiU2ltdWxhciIsIlNpbXVsYXRlIl0sClsiSW7DrWNpbyIsIkhvbWUiXSxbIk1vZG8gRXNjdXJvIiwiRGFyayBtb2RlIl0sWyJNb2RvIENsYXJvIiwiTGlnaHQgbW9kZSJdLFsiSW1wcmltaXIiLCJQcmludCJdLFsiQWJyaXIgbWVudSIsIk9wZW4gbWVudSJdLFsiRmVjaGFyIG1lbnUiLCJDbG9zZSBtZW51Il0sClsiVG9kb3Mgb3MgZGlyZWl0b3MgcmVzZXJ2YWRvcyIsIkFsbCByaWdodHMgcmVzZXJ2ZWQiXSxbIlByaXZhY2lkYWRlIGUgTEdQRCIsIlByaXZhY3kgYW5kIExHUEQiXSxbIlByaXZhY3kgZSBMR1BEIiwiUHJpdmFjeSBhbmQgTEdQRCJdLApbIlBvcnRhbCBkbyBjbGllbnRlIiwiQ2xpZW50IHBvcnRhbCJdLFsiUG9ydGFsIGRvIGNsaWVudCIsIkNsaWVudCBwb3J0YWwiXSxbIsOBcmVhIGRvIENsaWVudCIsIkNsaWVudCBBcmVhIl0sWyJTZXNzw6NvIHByb3RlZ2lkYSIsIlByb3RlY3RlZCBzZXNzaW9uIl0sClsiVklTSVRBTlRFIiwiVklTSVRPUiJdLFsiUmVjdXBlcmFyIHNlbmhhIiwiUmVjb3ZlciBwYXNzd29yZCJdLFsiRXNxdWVjaSBtaW5oYSBzZW5oYSIsIkZvcmdvdCBteSBwYXNzd29yZCJdLFsiU2FpciIsIlNpZ24gb3V0Il0sWyJWb2x0YXIiLCJCYWNrIl0sClsiVmVyIFBsYW5vcyBPZmljaWFpcyIsIlNlZSBPZmZpY2lhbCBQbGFucyJdLFsiQXNzaW5hciBhZ29yYSIsIlN1YnNjcmliZSBub3ciXSxbIlNpbXVsYWRvciIsIlNpbXVsYXRvciJdLFsiRm9udGVzIGUgbGltaXRlcyIsIlNvdXJjZXMgYW5kIGxpbWl0cyJdLApbImRvc3Npw6pyIiwiZG9zc2llciJdLFsiY29zdG1lciIsImN1c3RvbWVyIl0sWyJlIGEgTEdQRCIsImFuZCB0aGUgTEdQRCJdLFsiYXV0b23DoXRpY2FsbHkiLCJhdXRvbWF0aWNhbGx5Il0sClsiUGFnYW1lbnRvcyBwZWxvIE1lcmNhZG8gUGFnbyIsIlBheW1lbnRzIHZpYSBTdHJpcGUiXSxbIlBheW1lbnRzIHZpYSBNZXJjYWRvIFBhZ28iLCJQYXltZW50cyB2aWEgU3RyaXBlIl0sClsiQ29icmFuw6dhIHJlY29ycmVudGUgc2VndXJhIHZpYSBNZXJjYWRvIFBhZ28iLCJTZWN1cmUgcmVjdXJyaW5nIGJpbGxpbmcgdmlhIFN0cmlwZSJdLApbIlRlc3RhciBUQVggYWdvcmEiLCJUcnkgVEFYIG5vdyJdLFsiRXhwbG9yYXIgUGFuZG9yYSBPbmUiLCJFeHBsb3JlIFBhbmRvcmEgT25lIl0sWyJUZXN0YXIgYWdvcmEiLCJUcnkgbm93Il0sClsiSW50ZWxpZ8OqbmNpYSBDb3Jwb3JhdGl2YSAzRCIsIjNEIENvcnBvcmF0ZSBJbnRlbGxpZ2VuY2UiXSxbIi9tw6pzIiwiL21vbnRoIl0sWyJwb3IgbcOqcyIsInBlciBtb250aCJdLFsibcOqcyIsIm1vbnRoIl0sClsiZ3LDoXRpcyIsImZyZWUiXSxbIkdyw6F0aXMiLCJGcmVlIl0sWyJjaGFtYWRhcyIsImNhbGxzIl0sWyJ1c3XDoXJpb3MiLCJ1c2VycyJdLFsiVXN1w6FyaW9zIiwiVXNlcnMiXSxbIlJlY3VwZXJhciBhY2Vzc28iLCJSZWNvdmVyIGFjY2VzcyJdLApbIlBsYW5vIGF0dWFsIiwiQ3VycmVudCBwbGFuIl0sWyJFeHBvcnRhciBtZXVzIGRhZG9zIiwiRXhwb3J0IG15IGRhdGEiXSxbIkV4Y2x1aXIgbWluaGEgY29udGEiLCJEZWxldGUgbXkgYWNjb3VudCJdLApbIk5vbWUgY29tcGxldG8iLCJGdWxsIG5hbWUiXSxbIkNvbmZpcm1hciBzZW5oYSIsIkNvbmZpcm0gcGFzc3dvcmQiXSxbIkrDoSB0ZW0gY29udGE/IiwiQWxyZWFkeSBoYXZlIGFuIGFjY291bnQ/Il0sClsiQWNlaXRvIG9zIFRlcm1vcyBkZSBVc28gZSBhIFBvbMOtdGljYSBkZSBQcml2YWNpZGFkZSAoTEdQRCkiLCJJIGFjY2VwdCB0aGUgVGVybXMgb2YgVXNlIGFuZCB0aGUgUHJpdmFjeSBQb2xpY3kgKExHUEQpIl0sClsiV29ya3NwYWNlIFRyaWJ1dMOhcmlvIiwiVGF4IFdvcmtzcGFjZSJdLFsiQ29tZWNlIGdyw6F0aXMiLCJTdGFydCBmcmVlIl0sWyJGYWxlIGNvbm9zY28iLCJDb250YWN0IHVzIl0sWyJTYWliYSBjb21vIGZ1bmNpb25hIiwiU2VlIGhvdyBpdCB3b3JrcyJdLApbIkF1dG9tYcOnw6NvIGludGVsaWdlbnRlIiwiSW50ZWxsaWdlbnQgYXV0b21hdGlvbiJdLFsiTWFya2V0aW5nIiwiTWFya2V0aW5nIl0sWyJWZW5kYXMiLCJTYWxlcyJdLFsiQXRlbmRpbWVudG8iLCJDdXN0b21lciBzZXJ2aWNlIl0sClsiUmVsYXTDs3Jpb3MiLCJSZXBvcnRzIl0sWyJDYW1wYW5oYXMiLCJDYW1wYWlnbnMiXSxbIkNvbnRlw7pkbyIsIkNvbnRlbnQiXSxbIkRlc2lnbiIsIkRlc2lnbiJdLFsiU2l0ZXMiLCJXZWJzaXRlcyJdLApbInNlbSBmaWRlbGlkYWRlIiwibm8gbG9jay1pbiJdLFsiU2VtIGZpZGVsaWRhZGUiLCJObyBsb2NrLWluIl0sWyJjYW5jZWxlIHF1YW5kbyBxdWlzZXIiLCJjYW5jZWwgYW55dGltZSJdLApbIk8gcXVlIHZvY8OqIHJlY2ViZSIsIldoYXQgeW91IGdldCJdLFsiUmVjdXJzb3MiLCJGZWF0dXJlcyJdLFsiQmVuZWbDrWNpb3MiLCJCZW5lZml0cyJdLFsiQ29tbyBmdW5jaW9uYSIsIkhvdyBpdCB3b3JrcyJdLApbIkRlcG9pbWVudG9zIiwiVGVzdGltb25pYWxzIl0sWyJQcmXDp29zIiwiUHJpY2VzIl0sWyJQcmXDp28iLCJQcmljZSJdLFsiU2VydmnDp29zIGF2dWxzb3MiLCJPbmUtb2ZmIHNlcnZpY2VzIl0sWyJTZXJ2acOnb3MiLCJTZXJ2aWNlcyJdLApbIlBlZGlkb3MiLCJPcmRlcnMiXSxbIlByb2pldG9zIiwiUHJvamVjdHMiXSxbIkNvbmZpZ3VyYcOnw7VlcyIsIlNldHRpbmdzIl0sWyJQZXJmaWwiLCJQcm9maWxlIl0sWyJDb250YSIsIkFjY291bnQiXSwKWyJMaW1pdGUiLCJMaW1pdCJdLFsiVXNvIGRvIGRpYSIsIkRhaWx5IHVzYWdlIl0sWyJVc28iLCJVc2FnZSJdLFsiUGxhbm8iLCJQbGFuIl0sWyJwbGFub3MiLCJwbGFucyJdLApbIkNsYXJvIiwiTGlnaHQiXSxbIkVzY3VybyIsIkRhcmsiXSxbIlRlbWEiLCJUaGVtZSJdLFsiSWRpb21hIiwiTGFuZ3VhZ2UiXSwKWyJJTlRFTElHw4pOQ0lBIERJR0lUQUwiLCJESUdJVEFMIElOVEVMTElHRU5DRSJdLFsiVHJhbnNmb3JtZSBpZGVpYXMgZW0iLCJUdXJuIGlkZWFzIGludG8iXSxbInJlc3VsdGFkb3MgZGlnaXRhaXMuIiwiZGlnaXRhbCByZXN1bHRzLiJdLApbIkF1dG9tYcOnw6NvLCBtYXJrZXRpbmcsIGRlc2Vudm9sdmltZW50byBlIHNvbHXDp8O1ZXMgcHJvZmlzc2lvbmFpcyBlbSB1bWEgw7puaWNhIHBsYXRhZm9ybWEuIiwiQXV0b21hdGlvbiwgbWFya2V0aW5nLCBkZXZlbG9wbWVudCBhbmQgcHJvZmVzc2lvbmFsIHNvbHV0aW9ucyBvbiBhIHNpbmdsZSBwbGF0Zm9ybS4iXSwKWyJBc3NpbmF0dXJhcyBtZW5zYWlzIiwiTW9udGhseSBzdWJzY3JpcHRpb25zIl0sWyJDb25oZcOnYSBvcyBwbGFub3MgZGEgR0FJQSBORU1JU0lTLiIsIkRpc2NvdmVyIHRoZSBHQUlBIE5FTUlTSVMgcGxhbnMuIl0sClsiUGxhbm8gcmVjb3JyZW50ZSDigKIgTGltaXRlcyBtZW5zYWlzIGRlZmluaWRvcyIsIlJlY3VycmluZyBwbGFuIOKAoiBEZWZpbmVkIG1vbnRobHkgbGltaXRzIl0sClsiSWRlYWwgcGFyYSBpbmljaWFyIG5hIHBsYXRhZm9ybWEgc2VtIGN1c3RvIG1lbnNhbC4iLCJJZGVhbCB0byBzdGFydCBvbiB0aGUgcGxhdGZvcm0gd2l0aCBubyBtb250aGx5IGNvc3QuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMSBtYXJjYSBlIGF0w6kgNTAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciAxIGJyYW5kIGFuZCB1cCB0byA1MCBjYWxscy9kYXkuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMiBtYXJjYXMgZSBhdMOpIDE1MCBjaGFtYWRhcy9kaWEuIiwiRGFpbHkgY2FwYWNpdHkgZm9yIDIgYnJhbmRzIGFuZCB1cCB0byAxNTAgY2FsbHMvZGF5LiJdLApbIkNhcGFjaWRhZGUgZGnDoXJpYSBwYXJhIDUgbWFyY2FzIGUgYXTDqSA0MDAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciA1IGJyYW5kcyBhbmQgdXAgdG8gNDAwIGNhbGxzL2RheS4iXSwKWyJQTEFOTyBFTSBERVNUQVFVRSIsIkZFQVRVUkVEIFBMQU4iXSxbIm1hcmNhKHMpIiwiYnJhbmQocykiXSxbImNhbmFsKGlzKSIsImNoYW5uZWwocykiXSxbImNoYW1hZGFzL2RpYSIsImNhbGxzL2RheSJdLApbInRhcmVmYXMiLCJ0YXNrcyJdLFsibWFyY2FzIiwiYnJhbmRzIl0sWyJjYW5haXMiLCJjaGFubmVscyJdLApbIlNldSBhbWJpZW50ZSBkZSB0cmFiYWxobyIsIllvdXIgd29ya3NwYWNlIl0sWyJBY29tcGFuaGUgc2V1cyBwcm9qZXRvcyBlbSB0ZW1wbyByZWFsLCBlbnZpZSBicmllZmluZ3MgZXN0cnV0dXJhZG9zLCBiYWl4ZSBlbnRyZWdhcyBaSVAgdmVyaWZpY2FkYXMgZSBjb250ZSBjb20gc3Vwb3J0ZSBjb250w61udW8uIiwiVHJhY2sgeW91ciBwcm9qZWN0cyBpbiByZWFsIHRpbWUsIHNlbmQgc3RydWN0dXJlZCBicmllZmluZ3MsIGRvd25sb2FkIHZlcmlmaWVkIFpJUCBkZWxpdmVyaWVzIGFuZCBnZXQgY29udGludW91cyBzdXBwb3J0LiJdLApbIlBhaW5lbCBjb250w61udW8gZW0gbcO6bHRpcGxhcyBhYmFzIiwiQ29udGludW91cyBtdWx0aS10YWIgZGFzaGJvYXJkIl0sWyJCcmllZmluZ3MgdmVyc2lvbmFkb3MgZSBwYWNvdGVzIFpJUCBhdWRpdGFkb3MiLCJWZXJzaW9uZWQgYnJpZWZpbmdzIGFuZCBhdWRpdGVkIFpJUCBwYWNrYWdlcyJdLApbIldvcmtzcGFjZSBkZWRpY2FkbyBlIHN1cG9ydGUgaW50ZWxpZ2VudGUgMjQvNyIsIkRlZGljYXRlZCB3b3Jrc3BhY2UgYW5kIGludGVsbGlnZW50IDI0Lzcgc3VwcG9ydCJdLFsiQmVtLXZpbmRvIMOgIEdBSUEiLCJXZWxjb21lIHRvIEdBSUEiXSwKWyJFbnRyZSBjb20gbyBlLW1haWwgZGEgc3VhIGNvbnRhIHZlcmlmaWNhZGEuIiwiU2lnbiBpbiB3aXRoIHlvdXIgdmVyaWZpZWQgYWNjb3VudCBlbWFpbC4iXSxbIlNlbmhhIiwiUGFzc3dvcmQiXSxbIkVudHJhciBuYSBtaW5oYSBjb250YSIsIlNpZ24gaW4gdG8gbXkgYWNjb3VudCJdLApbIkNvbmZpcm1hciBlLW1haWwiLCJDb25maXJtIGVtYWlsIl0sWyJDYXTDoWxvZ28gZSBjb250cmF0YcOnw6NvIiwiQ2F0YWxvZyBhbmQgaGlyaW5nIl0sWyJSZXN1bW8gZGEgc3VhIGNvbnRhIiwiWW91ciBhY2NvdW50IHN1bW1hcnkiXSwKWyJDaGFtYWRvcyBhYmVydG9zIiwiT3BlbiB0aWNrZXRzIl0sWyJBdHVhbGl6YXIgZGFkb3MiLCJVcGRhdGUgZGV0YWlscyJdLFsiQ29udHJhdGFyIG5vdm8gc2VydmnDp28iLCJIaXJlIGEgbmV3IHNlcnZpY2UiXSwKWyJBYnJpciBHQUlBIFRBWCAoVHJpYnV0w6FyaW8pIiwiT3BlbiBHQUlBIFRBWCAoVGF4KSJdLFsiQWJyaXIgUGFuZG9yYSBPbmUiLCJPcGVuIFBhbmRvcmEgT25lIl0sClsiR0FJQSBUQVgg4oCUIEludGVsaWfDqm5jaWEgVHJpYnV0w6FyaWEgKENCUyDCtyBJQlMgwrcgSVMpIiwiR0FJQSBUQVgg4oCUIFRheCBJbnRlbGxpZ2VuY2UgKENCUyDCtyBJQlMgwrcgSVMpIl0sClsiQ2FsY3VsYWRvcmEgZG8gUmVnaW1lIFJlZ3VsYXIgZGEgUmVmb3JtYSBUcmlidXTDoXJpYSwgYXVkaXRvcmlhIGVtIGxvdGUgZGUgWE1MIE5GLWUgbW9kZWxvIDU1LCByZXZpc8OjbyBodW1hbmEgcmFzdHJlw6F2ZWwsIGdlc3TDo28gbXVsdGktQ05QSiBlIGRvc3Npw6pzIFBERi4iLCJUYXggUmVmb3JtIFJlZ3VsYXIgUmVnaW1lIGNhbGN1bGF0b3IsIGJhdGNoIE5GLWUgWE1MIG1vZGVsIDU1IGF1ZGl0aW5nLCB0cmFjZWFibGUgaHVtYW4gcmV2aWV3LCBtdWx0aS1DTlBKIG1hbmFnZW1lbnQgYW5kIFBERiBkb3NzaWVycy4iXSwKWyJBY2Vzc2FyIFdvcmtzcGFjZSBUcmlidXTDoXJpbyIsIkFjY2VzcyBUYXggV29ya3NwYWNlIl0sWyJWZXIgUGxhbm9zIEdBSUEgVEFYIiwiU2VlIEdBSUEgVEFYIFBsYW5zIl0sClsiQmFzZWFkbyBubyBtb3RvciBvcGVuLXNvdXJjZSBkYSBSZWNlaXRhIEZlZGVyYWwgKExpY2Vuw6dhIE1JVCksIG7Do28gaG9tb2xvZ2FkbyBwZWxhIFJGQi4iLCJCYXNlZCBvbiBSZWNlaXRhIEZlZGVyYWwncyBvcGVuLXNvdXJjZSBlbmdpbmUgKE1JVCBMaWNlbnNlKSwgbm90IGNlcnRpZmllZCBieSBSRkIuIl0sClsiQ29uc29sZSBkZSBDaGF0IElBIGVtIFRlbXBvIFJlYWwiLCJSZWFsLVRpbWUgQUkgQ2hhdCBDb25zb2xlIl0sWyJDaGF0IGxpYmVyYWRvIGF1dG9tYXRpY2FtZW50ZSBhcMOzcyBvIGNhZGFzdHJvIHBhcmEgdGlyYXIgZMO6dmlkYXMsIHNpbXVsYXIgY2Vuw6FyaW9zIGUgcGxhbmVqYXIgc2V1IHByb2pldG8uIiwiQ2hhdCBpcyBhdXRvbWF0aWNhbGx5IHVubG9ja2VkIGFmdGVyIHNpZ24tdXAgdG8gYXNrIHF1ZXN0aW9ucywgc2ltdWxhdGUgc2NlbmFyaW9zIGFuZCBwbGFuIHlvdXIgcHJvamVjdC4iXSwKWyJDaGF0IExpYmVyYWRvIOKAoiBFbnRyZWdhIGFww7NzIFBhZ2FtZW50byIsIkNoYXQgVW5sb2NrZWQg4oCiIERlbGl2ZXJ5IGFmdGVyIFBheW1lbnQiXSxbIkdVQVJESUFOIMK3IENoYXQgY29uc3VsdGl2byBlbSB0ZW1wbyByZWFsIiwiR1VBUkRJQU4gwrcgUmVhbC10aW1lIGFkdmlzb3J5IGNoYXQiXSwKWyJTdWEgbWVuc2FnZW0gcGFyYSBhIElBIiwiWW91ciBtZXNzYWdlIHRvIHRoZSBBSSJdLFsiQ29udmVyc2FyIGNvbSBBZ2VudGUgSUEiLCJDaGF0IHdpdGggQUkgQWdlbnQiXSxbIkxpbXBhciBjb252ZXJzYSIsIkNsZWFyIGNvbnZlcnNhdGlvbiJdLApbIkFzc2luYXR1cmEgJiBXb3Jrc3BhY2UgT3BlcmFjaW9uYWwiLCJTdWJzY3JpcHRpb24gJiBPcGVyYXRpb25hbCBXb3Jrc3BhY2UiXSxbIkNhcnJlZ2FuZG8gZGFkb3MgZGEgYXNzaW5hdHVyYS4uLiIsIkxvYWRpbmcgc3Vic2NyaXB0aW9uIGRhdGEuLi4iXSwKWyJNYXJjYXMiLCJCcmFuZHMiXSxbIkNhbmFpcyIsIkNoYW5uZWxzIl0sWyJUYXJlZmFzIG5vIGNpY2xvIiwiVGFza3MgaW4gY3ljbGUiXSxbIlJlY3Vyc28gbm8gd29ya3NwYWNlIiwiV29ya3NwYWNlIHJlc291cmNlIl0sClsiTm9tZSAvIGlkZW50aWZpY2Fkb3IiLCJOYW1lIC8gaWRlbnRpZmllciJdLFsiQ3JpYXIgbm8gd29ya3NwYWNlIiwiQ3JlYXRlIGluIHdvcmtzcGFjZSJdLFsiTWluaGFzIGVudHJlZ2FzIiwiTXkgZGVsaXZlcmllcyJdLApbIkRvd25sb2FkcyBwcml2YWRvcyB2YWxpZGFkb3MgcG9yIHNlc3PDo28sIHRpdHVsYXJpZGFkZSwgZ3JhbnQgYXRpdm8gZSBpbnRlZ3JpZGFkZSBTSEEtMjU2LiIsIlByaXZhdGUgZG93bmxvYWRzIHZhbGlkYXRlZCBieSBzZXNzaW9uLCBvd25lcnNoaXAsIGFjdGl2ZSBncmFudCBhbmQgU0hBLTI1NiBpbnRlZ3JpdHkuIl0sClsiQ29uc3VsdGFyIGFycXVpdm9zIGRpc3BvbsOtdmVpcyIsIkNoZWNrIGF2YWlsYWJsZSBmaWxlcyJdLFsiTWV1cyBwZWRpZG9zIGUgYnJpZWZpbmdzIiwiTXkgb3JkZXJzIGFuZCBicmllZmluZ3MiXSwKWyJBY29tcGFuaGUgY2FkYSBldGFwYTogcGFnYW1lbnRvLCBicmllZmluZyB2ZXJzaW9uYWRvLCBwcm9kdcOnw6NvLCByZXZpc8OjbyBlZGl0b3JpYWwgZSBlbnRyZWdhIGZpbmFsLiIsIlRyYWNrIGV2ZXJ5IHN0ZXA6IHBheW1lbnQsIHZlcnNpb25lZCBicmllZmluZywgcHJvZHVjdGlvbiwgZWRpdG9yaWFsIHJldmlldyBhbmQgZmluYWwgZGVsaXZlcnkuIl0sClsiQXR1YWxpemFyIHBlZGlkb3MiLCJSZWZyZXNoIG9yZGVycyJdLFsiRW52aWFyIG91IGF0dWFsaXphciBicmllZmluZyIsIlNlbmQgb3IgdXBkYXRlIGJyaWVmaW5nIl0sWyJQZWRpZG8gZWxlZ8OtdmVsIiwiRWxpZ2libGUgb3JkZXIiXSwKWyJNYXJjYSAvIFTDrXR1bG8gZG8gcHJvamV0byIsIkJyYW5kIC8gUHJvamVjdCB0aXRsZSJdLFsiUMO6YmxpY28tYWx2byBlIGNvbnRleHRvIiwiVGFyZ2V0IGF1ZGllbmNlIGFuZCBjb250ZXh0Il0sClsiT2JqZXRpdm8gZSByZXF1aXNpdG9zIGRldGFsaGFkb3MiLCJHb2FsIGFuZCBkZXRhaWxlZCByZXF1aXJlbWVudHMiXSxbIkl0ZW5zIHJlYWlzIGRvIHByb2pldG8iLCJSZWFsIHByb2plY3QgaXRlbXMiXSwKWyJBbmV4byBkZSByZWZlcsOqbmNpYSBvcGNpb25hbCIsIk9wdGlvbmFsIHJlZmVyZW5jZSBhdHRhY2htZW50Il0sWyJFbnZpYXIgYnJpZWZpbmcgcGFyYSBwcm9kdcOnw6NvIiwiU2VuZCBicmllZmluZyB0byBwcm9kdWN0aW9uIl0sClsiVmluY3VsYXIgcGVkaWRvIGluaWNpYWRvIGFudGVzIGRvIGxvZ2luIiwiTGluayBhbiBvcmRlciBzdGFydGVkIGJlZm9yZSBzaWduLWluIl0sWyJSZWZlcsOqbmNpYSBkbyBwZWRpZG8iLCJPcmRlciByZWZlcmVuY2UiXSwKWyJUb2tlbiBkZSBjb21wcm92YcOnw6NvIGRvIHBlZGlkbyIsIk9yZGVyIHByb29mIHRva2VuIl0sWyJDb21wcm92YXIgdGl0dWxhcmlkYWRlIGUgdmluY3VsYXIiLCJQcm92ZSBvd25lcnNoaXAgYW5kIGxpbmsiXSwKWyJNZXVzIHByb2pldG9zIGUgY2hhbWFkb3MiLCJNeSBwcm9qZWN0cyBhbmQgdGlja2V0cyJdLFsiQ29uc3VsdGFyIHByb2pldG9zIiwiQ2hlY2sgcHJvamVjdHMiXSxbIlByb2pldG8iLCJQcm9qZWN0Il0sClsiQXNzdW50byIsIlN1YmplY3QiXSxbIkRlc2NyacOnw6NvIiwiRGVzY3JpcHRpb24iXSxbIkFicmlyIGNoYW1hZG8iLCJPcGVuIHRpY2tldCJdLFsiU2FpciBkYSBjb250YSIsIlNpZ24gb3V0IG9mIGFjY291bnQiXSwKWyJFeHBvcnRlIG9zIGRhZG9zIGRhIHN1YSBjb250YSBvdSBleGNsdWEgc3VhIGNvbnRhIGRlZmluaXRpdmFtZW50ZS4gUmVnaXN0cm9zIGRlIHBhZ2FtZW50byBlIGF1ZGl0b3JpYSBzw6NvIHJldGlkb3MgcG9yIG9icmlnYcOnw6NvIGxlZ2FsLiIsIkV4cG9ydCB5b3VyIGFjY291bnQgZGF0YSBvciBwZXJtYW5lbnRseSBkZWxldGUgeW91ciBhY2NvdW50LiBQYXltZW50IGFuZCBhdWRpdCByZWNvcmRzIGFyZSByZXRhaW5lZCBhcyBsZWdhbGx5IHJlcXVpcmVkLiJdLApbIkV4cG9ydGFyIG1ldXMgZGFkb3MgKEpTT04pIiwiRXhwb3J0IG15IGRhdGEgKEpTT04pIl0sWyJFeGNsdWlyIG1pbmhhIGNvbnRhIGRlZmluaXRpdmFtZW50ZSIsIlBlcm1hbmVudGx5IGRlbGV0ZSBteSBhY2NvdW50Il0sClsiQ8OpcmVicm8gZGlnaXRhbCBkYSBzdWEgZW1wcmVzYSIsIllvdXIgY29tcGFueSdzIGRpZ2l0YWwgYnJhaW4iXSxbIkFjZXNzbyBBZG1pbmlzdHJhdGl2byIsIkFkbWluIEFjY2VzcyJdLFsiRmFsZSBjb20gYSBHQUlBIiwiVGFsayB0byBHQUlBIl0sClsiU2VydmnDp29zIERpZ2l0YWlzIiwiRGlnaXRhbCBTZXJ2aWNlcyJdLFsiQXV0b21hw6fDo28gZSBJQSIsIkF1dG9tYXRpb24gYW5kIEFJIl0sWyJEZXNlbnZvbHZpbWVudG8iLCJEZXZlbG9wbWVudCJdLApbIk1hcmtldGluZyBlIENvbnRlw7pkbyIsIk1hcmtldGluZyBhbmQgQ29udGVudCJdLFsiQWdlbnRlcyAyNC83IiwiMjQvNyBBZ2VudHMiXSxbIkFzc2luYXR1cmFzIGUgU2VydmnDp29zIiwiU3Vic2NyaXB0aW9ucyBhbmQgU2VydmljZXMiXSwKWyJQbGFub3MgbWVuc2FpcyIsIk1vbnRobHkgcGxhbnMiXSxbIlZlciBwbGFub3MgZSBzZXJ2acOnb3MiLCJTZWUgcGxhbnMgYW5kIHNlcnZpY2VzIl0sWyJBY2Vzc28gcsOhcGlkbyIsIlF1aWNrIGFjY2VzcyJdLApbIlByaXZhY2lkYWRlIChMR1BEKSIsIlByaXZhY3kgKExHUEQpIl0sWyJDb252ZXJzYcOnw6NvIHBvciB2b3oiLCJWb2ljZSBjb252ZXJzYXRpb24iXSxbIkdlcmHDp8OjbyBkZSBpbWFnZW5zIiwiSW1hZ2UgZ2VuZXJhdGlvbiJdLApbIkNPTlZFUlNBUyIsIkNPTlZFUlNBVElPTlMiXSxbIk5vdmEgY29udmVyc2EiLCJOZXcgY29udmVyc2F0aW9uIl0sWyJBRE1JTklTVFJBw4fDg08gTUVTVFJFIiwiTUFTVEVSIEFETUlOSVNUUkFUSU9OIl0sClsiU2VndXJhbsOnYSBlIGF1ZGl0b3JpYSIsIlNlY3VyaXR5IGFuZCBhdWRpdCJdLFsiRUNPU1NJU1RFTUEgR0FJQSIsIkdBSUEgRUNPU1lTVEVNIl0sWyJQbGFub3MgU3R1ZGlvICYgQXNzaW5hdHVyYXMiLCJTdHVkaW8gUGxhbnMgJiBTdWJzY3JpcHRpb25zIl0sClsiRXhwZXJpw6puY2lhIDNEIiwiM0QgRXhwZXJpZW5jZSJdLFsiUHJvY2Vzc2FtZW50byBsb2NhbCIsIkxvY2FsIHByb2Nlc3NpbmciXSxbIlZlcmlmaWNhbmRvIGFjZXNzby4uLiIsIkNoZWNraW5nIGFjY2Vzcy4uLiJdLApbIkludGVsaWfDqm5jaWEgYXJ0aWZpY2lhbCIsIkFydGlmaWNpYWwgaW50ZWxsaWdlbmNlIl0sWyJTZXNzw6NvIHByb3RlZ2lkYSIsIlByb3RlY3RlZCBzZXNzaW9uIl0sWyJDb25lY3RhbmRvIiwiQ29ubmVjdGluZyJdLApbIkNvbW8gcG9zc28gYWp1ZGFyPyIsIkhvdyBjYW4gSSBoZWxwPyJdLFsiQ29udmVyc2UgbmF0dXJhbG1lbnRlLCBnZXJlIGPDs2RpZ28gZW0gc2FuZGJveCBzZWd1cm8gY29tIERldmVsb3BlciBDb3JlIGUgcGxhbmVqZSBhcnF1aXRldHVyYXMgY29tIEFudGlncmF2aXR5LiIsIkNoYXQgbmF0dXJhbGx5LCBnZW5lcmF0ZSBjb2RlIGluIGEgc2VjdXJlIHNhbmRib3ggd2l0aCBEZXZlbG9wZXIgQ29yZSBhbmQgcGxhbiBhcmNoaXRlY3R1cmVzIHdpdGggQW50aWdyYXZpdHkuIl0sClsiT3JnYW5pemFyIHVtYSBpZGVpYSIsIk9yZ2FuaXplIGFuIGlkZWEiXSxbIlRyYW5zZm9ybWUgdW1hIGlkZWlhIGVtIHByw7N4aW1vcyBwYXNzb3MuIiwiVHVybiBhbiBpZGVhIGludG8gbmV4dCBzdGVwcy4iXSwKWyJFbnRlbmRlciBhbGdvIGNvbXBsZXhvIiwiVW5kZXJzdGFuZCBzb21ldGhpbmcgY29tcGxleCJdLFsiRXhwbGljYcOnw7VlcyBjbGFyYXMgZSBleGVtcGxvcyDDunRlaXMuIiwiQ2xlYXIgZXhwbGFuYXRpb25zIGFuZCB1c2VmdWwgZXhhbXBsZXMuIl0sClsiUHJvamV0b3MgJiBDw7NkaWdvIiwiUHJvamVjdHMgJiBDb2RlIl0sWyJVc2UgRGV2ZWxvcGVyIENvcmUgb3UgQW50aWdyYXZpdHkgbm8gc2V1IHdvcmtzcGFjZS4iLCJVc2UgRGV2ZWxvcGVyIENvcmUgb3IgQW50aWdyYXZpdHkgaW4geW91ciB3b3Jrc3BhY2UuIl0sClsiRXhlY3XDp8OjbyBlbSBUZW1wbyBSZWFsIChTdHJlYW1pbmcgKyBUZXJtaW5hbCArIFZpc8OjbykiLCJSZWFsLVRpbWUgRXhlY3V0aW9uIChTdHJlYW1pbmcgKyBUZXJtaW5hbCArIFZpc2lvbikiXSwKWyJQcm9udG8gbm8gc2FuZGJveCIsIlJlYWR5IGluIHRoZSBzYW5kYm94Il0sWyJJbmljaWFyIFVidW50dSBTYW5kYm94IiwiU3RhcnQgVWJ1bnR1IFNhbmRib3giXSxbIkVuY2VycmFyIiwiU3RvcCJdLApbIkNhcHR1cmFyIFRlbGEiLCJDYXB0dXJlIFNjcmVlbiJdLFsiQWJyaXIgVGVybWluYWwiLCJPcGVuIFRlcm1pbmFsIl0sWyJBYnJpciBDaHJvbWUiLCJPcGVuIENocm9tZSJdLFsiRGVza3RvcCBwYXJhZG8iLCJEZXNrdG9wIHN0b3BwZWQiXSwKWyJFbnZpYXIgVGV4dG8iLCJTZW5kIFRleHQiXSxbIlZhbGlkYW5kbyBzdWEgc2Vzc8Ojby4uLiIsIlZhbGlkYXRpbmcgeW91ciBzZXNzaW9uLi4uIl0sWyJTZW0gcHJvamV0byBzZWxlY2lvbmFkbyIsIk5vIHByb2plY3Qgc2VsZWN0ZWQiXSwKWyJWb3oiLCJWb2ljZSJdLFsiVGVybW9zIGRlIFVzbyAmIFBvbMOtdGljYSBkZSBQcml2YWNpZGFkZSAoTEdQRC9DREMpIiwiVGVybXMgb2YgVXNlICYgUHJpdmFjeSBQb2xpY3kgKExHUEQvQ0RDKSJdLApbIlRvcXVlIG5vIG9yYmUgcGFyYSBmYWxhciIsIlRhcCB0aGUgb3JiIHRvIHNwZWFrIl0sWyIxMCBncsOhdGlzIiwiMTAgZnJlZSJdLFsiVGVzdGFyIiwiVGVzdCJdLFsiUHJvbW92ZXIiLCJQcm9tb3RlIl0sWyJQYXJhciBFeGVjdcOnw6NvIiwiU3RvcCBFeGVjdXRpb24iXSwKWyJBZ2VudGUgSUEiLCJBSSBBZ2VudCJdLFsiQXRlbmRpbWVudG8gZW0gVGVtcG8gUmVhbCIsIlJlYWwtVGltZSBTdXBwb3J0Il0sWyJRdWFsaWZpY2HDp8OjbyAmIEVzY29wbyIsIlF1YWxpZmljYXRpb24gJiBTY29wZSJdLApbIlBsYW5vcyAmIFByb3Bvc3RhIENvbWVyY2lhbCIsIlBsYW5zICYgQ29tbWVyY2lhbCBQcm9wb3NhbCJdLFsiUmV2aXPDo28gJiBRQSIsIlJldmlldyAmIFFBIl0sWyJFZGl0b3JpYWwgJiBEZXNpZ24iLCJFZGl0b3JpYWwgJiBEZXNpZ24iXSwKWyJBcnF1aXRldHVyYSAmIEPDs2RpZ28iLCJBcmNoaXRlY3R1cmUgJiBDb2RlIl0sWyJJbnRlbGlnw6puY2lhIFRyaWJ1dMOhcmlhIChDQlMvSUJTL0lTIGUgTkYtZSkiLCJUYXggSW50ZWxsaWdlbmNlIChDQlMvSUJTL0lTIGFuZCBORi1lKSJdLApbIk9sw6EhIFN1YSBjb250YSBqw6EgZXN0w6EgbGliZXJhZGEgcGFyYSBjb252ZXJzYXIgZW0gdGVtcG8gcmVhbCBjb20gbm9zc29zIGFnZW50ZXMgSUEiLCJIZWxsbyEgWW91ciBhY2NvdW50IGlzIGFscmVhZHkgdW5sb2NrZWQgdG8gY2hhdCBpbiByZWFsIHRpbWUgd2l0aCBvdXIgQUkgYWdlbnRzIl0sClsiQSBleGVjdcOnw6NvIGUgZW50cmVnYSBkZSBwcm9qZXRvcyBvdSBhdWRpdG9yaWFzIGZpc2NhaXMgY29tZcOnYW0gYXNzaW0gcXVlIG8gcGFnYW1lbnRvIGZvciBjb25maXJtYWRvLiIsIlByb2plY3QgZXhlY3V0aW9uIGFuZCBkZWxpdmVyeSBvciB0YXggYXVkaXRzIGJlZ2luIGFzIHNvb24gYXMgcGF5bWVudCBpcyBjb25maXJtZWQuIl0sClsiUmVncmEgdHJhbnNwYXJlbnRlOiBhIGNvbnZlcnNhIGNvbnN1bHRpdmEgY29tIGEgSUEgw6kgbGl2cmUgYXDDs3MgbyBjYWRhc3RybzsgZW50cmVnYXMgdMOpY25pY2FzLCBkb3dubG9hZHMgWklQLCBjcsOpZGl0b3MgZGUgd29ya3NwYWNlIGUgYXVkaXRvcmlhcyBYTUwvUERGIHPDo28gbGliZXJhZG9zIGFww7NzIGNvbmZpcm1hw6fDo28gZG8gcGFnYW1lbnRvLiIsIlRyYW5zcGFyZW50IHJ1bGU6IGFkdmlzb3J5IEFJIGNoYXQgaXMgZnJlZSBhZnRlciBzaWduLXVwOyB0ZWNobmljYWwgZGVsaXZlcmllcywgWklQIGRvd25sb2Fkcywgd29ya3NwYWNlIGNyZWRpdHMgYW5kIFhNTC9QREYgYXVkaXRzIGFyZSB1bmxvY2tlZCBhZnRlciBwYXltZW50IGNvbmZpcm1hdGlvbi4iXSwKWyJEZXZlbG9wZXIgQ29yZSAmIEFudGlncmF2aXR5IGVtIG1vZG8gdXN1w6FyaW8gbsOjbyBhbHRlcmFtIHNlcnZpZG9yZXMuIiwiRGV2ZWxvcGVyIENvcmUgJiBBbnRpZ3Jhdml0eSBpbiB1c2VyIG1vZGUgZG8gbm90IGNoYW5nZSBzZXJ2ZXJzLiJdLApbIlN0dWRpbzogNDAwL2RpYSDCtyBHQUlBIFRBWCBwYWdvOiAzMDAvZGlhIHJvYnVzdG9zLiIsIlN0dWRpbzogNDAwL2RheSDCtyBQYWlkIEdBSUEgVEFYOiAzMDAvZGF5IHJvYnVzdC4iXSwKWyJwYWdhbWVudG8gw7puaWNvIiwib25lLXRpbWUgcGF5bWVudCJdLFsiQXNzaW5lIGNvbSBTdHJpcGUiLCJTdWJzY3JpYmUgd2l0aCBTdHJpcGUiXSxbIkFzc2luYXIgY29tIFN0cmlwZSIsIlN1YnNjcmliZSB3aXRoIFN0cmlwZSJdLApbIkFzc2luZSBwZWxvIE1lcmNhZG8gUGFnbyIsIlN1YnNjcmliZSB2aWEgTWVyY2FkbyBQYWdvIl0sWyJDb250cmF0YcOnw6NvIGluZGl2aWR1YWwiLCJJbmRpdmlkdWFsIGhpcmluZyJdLApbIkVzY29wbyBlIHByYXpvIGEgY29uZmlybWFyIiwiU2NvcGUgYW5kIGRlYWRsaW5lIHRvIGNvbmZpcm0iXSxbIkVudHJlZ2EgZWRpdG9yaWFsIGFzc2lzdGlkYSIsIkFzc2lzdGVkIGVkaXRvcmlhbCBkZWxpdmVyeSJdLApbIkJyaWVmaW5nIGFww7NzIGNvbmZpcm1hw6fDo28iLCJCcmllZmluZyBhZnRlciBjb25maXJtYXRpb24iXSxbIlNvbHXDp8O1ZXMgaW5kaXZpZHVhaXMsIHNlbSBtZW5zYWxpZGFkZS4iLCJJbmRpdmlkdWFsIHNvbHV0aW9ucywgbm8gbW9udGhseSBmZWUuIl0sClsiQ29tcGFyZSBvcyBwbGFub3MgbWVuc2FpcyBkYSBHQUlBIE5FTUlTSVMuIiwiQ29tcGFyZSBHQUlBIE5FTUlTSVMgbW9udGhseSBwbGFucy4iXSxbIkxpbWl0ZXMgbWVuc2FpcyBjbGFyb3MiLCJDbGVhciBtb250aGx5IGxpbWl0cyJdLApbIklkZWFsIHBhcmEgY29tZcOnYXIgY29tIGN1c3RvIG1lbnNhbCB6ZXJvLiIsIklkZWFsIHRvIGdldCBzdGFydGVkIHdpdGggemVybyBtb250aGx5IGNvc3QuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMSBtYXJjYSBlIGF0w6kgNTAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciAxIGJyYW5kIGFuZCB1cCB0byA1MCBjYWxscy9kYXkuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMiBtYXJjYXMgZSBhdMOpIDE1MCBjaGFtYWRhcy9kaWEuIiwiRGFpbHkgY2FwYWNpdHkgZm9yIDIgYnJhbmRzIGFuZCB1cCB0byAxNTAgY2FsbHMvZGF5LiJdLApbIkNhcGFjaWRhZGUgZGnDoXJpYSBwYXJhIDUgbWFyY2FzIGUgYXTDqSA0MDAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciA1IGJyYW5kcyBhbmQgdXAgdG8gNDAwIGNhbGxzL2RheS4iXSwKXTsKZnVuY3Rpb24gY2FyZEZvcihub2RlKXt2YXIgZWw9bm9kZSYmbm9kZS5wYXJlbnRFbGVtZW50OwogZm9yKHZhciBpPTA7aTw4JiZlbDtpKyssZWw9ZWwucGFyZW50RWxlbWVudCl7CiAgdmFyIGg9ZWwucXVlcnlTZWxlY3RvciYmZWwucXVlcnlTZWxlY3RvcignaDEsaDIsaDMsaDQsc3Ryb25nJyk7CiAgdmFyIHQ9aD9oLnRleHRDb250ZW50LnJlcGxhY2UoL1xzKy9nLCcgJykudHJpbSgpOicnOwogIGlmKHQmJnQubGVuZ3RoPDkwKXt2YXIgajsKICAgZm9yKGo9MDtqPFNFUlZJQ0VTLmxlbmd0aDtqKyspaWYoU0VSVklDRVNbal1bMF0udGVzdCh0KSlyZXR1cm4gU0VSVklDRVNbal07CiAgIGZvcihqPTA7ajxQTEFOUy5sZW5ndGg7aisrKWlmKFBMQU5TW2pdWzBdLnRlc3QodCkpcmV0dXJuIFBMQU5TW2pdO30KICBpZihlbC50ZXh0Q29udGVudCYmZWwudGV4dENvbnRlbnQubGVuZ3RoPjMwMDApYnJlYWs7fQogcmV0dXJuIG51bGw7fQpESUNULnNvcnQoZnVuY3Rpb24oYSxiKXtyZXR1cm4gYlswXS5sZW5ndGgtYVswXS5sZW5ndGh9KTsKdmFyIE9SSUc9bmV3IFdlYWtNYXAoKTsKdmFyIFBSSUNFPS8oUlwkfFVTXCR8VVNEfEJSTClccypcZHsxLDN9KD86Wy4sXVxkezN9KSooPzpbLixdXGR7Mn0pPy9nOwpmdW5jdGlvbiBmaXhUZXh0KCl7aWYoIWRvY3VtZW50LmJvZHkpcmV0dXJuOwogdmFyIHc9ZG9jdW1lbnQuY3JlYXRlVHJlZVdhbGtlcihkb2N1bWVudC5ib2R5LE5vZGVGaWx0ZXIuU0hPV19URVhUKSxub2Rlcz1bXSxuOwogd2hpbGUobj13Lm5leHROb2RlKCkpe3ZhciBwPW4ucGFyZW50RWxlbWVudDtpZighcHx8L1NDUklQVHxTVFlMRXxURVhUQVJFQS8udGVzdChwLnRhZ05hbWUpfHxwLmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28nKSljb250aW51ZTtub2Rlcy5wdXNoKG4pO30KIG5vZGVzLmZvckVhY2goZnVuY3Rpb24obil7aWYoIU9SSUcuaGFzKG4pKU9SSUcuc2V0KG4sbi5ub2RlVmFsdWUpO3ZhciB2PU9SSUcuZ2V0KG4pLG89bi5ub2RlVmFsdWU7CiAgaWYobGFuZz09PSdlbicpe0RJQ1QuZm9yRWFjaChmdW5jdGlvbihkKXt2PXYuc3BsaXQoZFswXSkuam9pbihkWzFdKX0pO3Y9di5yZXBsYWNlKC9NZXJjYWRvIFBhZ28vZywnU3RyaXBlJyk7fQogIGVsc2V7RElDVC5zbGljZSgpLnJldmVyc2UoKS5mb3JFYWNoKGZ1bmN0aW9uKGQpe3Y9di5zcGxpdChkWzFdKS5qb2luKGRbMF0pfSk7dj12LnJlcGxhY2UoL1xiU3RyaXBlXGIvZywnTWVyY2FkbyBQYWdvJyk7fQogIGlmKFBSSUNFLnRlc3Qodikpe1BSSUNFLmxhc3RJbmRleD0wO3ZhciBjPWNhcmRGb3Iobik7CiAgIGlmKGMpdj12LnJlcGxhY2UoUFJJQ0UsbGFuZz09PSdlbic/KCdVUyQgJytjWzJdKTooJ1IkICcrY1sxXSkpOwogICBlbHNlIGlmKGxhbmc9PT0nZW4nKXY9di5yZXBsYWNlKC9VU1wkXHMqN1wuOTkvZywnVVMkIDkuOTAnKS5yZXBsYWNlKC9VU1wkXHMqMTVcLjk5L2csJ1VTJCAyOS45MCcpLnJlcGxhY2UoL1VTXCRccyoyOVwuOTkvZywnVVMkIDc5LjkwJykucmVwbGFjZSgvVVNcJFxzKjNcLjk5L2csJ1VTJCA1LjkwJyk7fQogIFBSSUNFLmxhc3RJbmRleD0wO2lmKHYhPT1vKW4ubm9kZVZhbHVlPXY7fSk7CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdhW2hyZWZdJykuZm9yRWFjaChmdW5jdGlvbihhKXt2YXIgaD1hLmdldEF0dHJpYnV0ZSgnaHJlZicpfHwnJzsKICBpZihsYW5nPT09J3B0JyYmL2J1eVwuc3RyaXBlXC5jb20vLnRlc3QoaCkpYS5zZXRBdHRyaWJ1dGUoJ2hyZWYnLCcvcGxhbm9zP2xhbmc9cHQnKTsKICBpZihsYW5nPT09J2VuJyYmL21lcmNhZG9wYWdvL2kudGVzdChoKSl7dmFyIGM9Y2FyZEZvcihhLmZpcnN0Q2hpbGR8fGEpOwogICBhLnNldEF0dHJpYnV0ZSgnaHJlZicsKGMmJmNbM10pPygnaHR0cHM6Ly9idXkuc3RyaXBlLmNvbS8nK2NbM10rJz9sb2NhbGU9ZW4nKTonL3BsYW5vcz9sYW5nPWVuJyk7fQogIGVsc2UgaWYoL15cLyhwbGFub3N8YXNzaW5hdHVyYXN8Y29udHJhdGFyfHRheHxjbGllbnRlfHBhbmRvcmEtb25lfGNhZGFzdHJvfGxvZ2lufGFkbWluKS8udGVzdChoKSYmIS9sYW5nPS8udGVzdChoKSkKICAgYS5zZXRBdHRyaWJ1dGUoJ2hyZWYnLGgrKGguaW5kZXhPZignPycpPj0wPycmJzonPycpKydsYW5nPScrbGFuZyk7fSk7CiBpZihkb2N1bWVudC50aXRsZSl7aWYobGFuZz09PSdlbicpRElDVC5mb3JFYWNoKGZ1bmN0aW9uKGQpe2RvY3VtZW50LnRpdGxlPWRvY3VtZW50LnRpdGxlLnNwbGl0KGRbMF0pLmpvaW4oZFsxXSl9KTsKICBlbHNlIERJQ1Quc2xpY2UoKS5yZXZlcnNlKCkuZm9yRWFjaChmdW5jdGlvbihkKXtkb2N1bWVudC50aXRsZT1kb2N1bWVudC50aXRsZS5zcGxpdChkWzFdKS5qb2luKGRbMF0pfSk7fQogZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnW2FyaWEtbGFiZWxdLFt0aXRsZV0sW3BsYWNlaG9sZGVyXScpLmZvckVhY2goZnVuY3Rpb24oZSl7CiAgWydhcmlhLWxhYmVsJywndGl0bGUnLCdwbGFjZWhvbGRlciddLmZvckVhY2goZnVuY3Rpb24oYSl7dmFyIHM9ZS5nZXRBdHRyaWJ1dGUoYSk7aWYoIXMpcmV0dXJuOwogICBpZihsYW5nPT09J2VuJylESUNULmZvckVhY2goZnVuY3Rpb24oZCl7cz1zLnNwbGl0KGRbMF0pLmpvaW4oZFsxXSl9KTsKICAgZWxzZSBESUNULnNsaWNlKCkucmV2ZXJzZSgpLmZvckVhY2goZnVuY3Rpb24oZCl7cz1zLnNwbGl0KGRbMV0pLmpvaW4oZFswXSl9KTsKICAgZS5zZXRBdHRyaWJ1dGUoYSxzKX0pO30pOwp9CmZ1bmN0aW9uIGdvKHYpe3N0b3JlKHYpO3ZhciB1PW5ldyBVUkwobG9jYXRpb24uaHJlZik7dS5zZWFyY2hQYXJhbXMuc2V0KCdsYW5nJyx2KTtsb2NhdGlvbi5hc3NpZ24odS50b1N0cmluZygpKTt9CmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJyxmdW5jdGlvbihldil7CiB2YXIgYj1ldi50YXJnZXQuY2xvc2VzdCYmZXYudGFyZ2V0LmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28gYnV0dG9uW2RhdGEtbF0nKTsKIGlmKCFiJiZldi50YXJnZXQuY2xvc2VzdCl7dmFyIHI9ZXYudGFyZ2V0LmNsb3Nlc3QoJ2J1dHRvbixhLFtyb2xlPWJ1dHRvbl0nKTsKICBpZihyJiYhci5jbG9zZXN0KCcjZ2FpYS1zZWxldG9yLXVuaWNvJykpe3ZhciB0PShyLnRleHRDb250ZW50fHwnJykudHJpbSgpLnRvVXBwZXJDYXNlKCk7CiAgIHZhciBkbD1yLmdldEF0dHJpYnV0ZSYmIChyLmdldEF0dHJpYnV0ZSgnZGF0YS1sYW5nJyl8fHIuZ2V0QXR0cmlidXRlKCdkYXRhLWwnKSk7CiAgIGlmKGRsPT09J3B0J3x8ZGw9PT0nZW4nKWI9e2dldEF0dHJpYnV0ZTpmdW5jdGlvbigpe3JldHVybiBkbH19OwogICBlbHNlIGlmKHQ9PT0nUFQnfHx0PT09J0VOJyliPXtnZXRBdHRyaWJ1dGU6ZnVuY3Rpb24oKXtyZXR1cm4gdC50b0xvd2VyQ2FzZSgpfX07fX0KIGlmKGIpe2V2LnByZXZlbnREZWZhdWx0KCk7ZXYuc3RvcFByb3BhZ2F0aW9uKCk7ZXYuc3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uKCk7Z28oYi5nZXRBdHRyaWJ1dGUoJ2RhdGEtbCcpKTt9fSx0cnVlKTsKZnVuY3Rpb24gc2VsZWN0b3IoKXtpZighZG9jdW1lbnQuYm9keSlyZXR1cm47CiB2YXIgcz1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZ2FpYS1zZWxldG9yLXVuaWNvJyk7CiBpZighcyl7cz1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCdkaXYnKTtzLmlkPSdnYWlhLXNlbGV0b3ItdW5pY28nOwogIHMuaW5uZXJIVE1MPSc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgZGF0YS1sPSJwdCI+UFQ8L2J1dHRvbj48c3Bhbj58PC9zcGFuPjxidXR0b24gdHlwZT0iYnV0dG9uIiBkYXRhLWw9ImVuIj5FTjwvYnV0dG9uPic7CiAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChzKTt9CiB2YXIgcGF0aD1sb2NhdGlvbi5wYXRobmFtZSxob21lPShwYXRoPT09Jy8nfHxwYXRoPT09Jy9pbmRleC5odG1sJykscGFuPS9wYW5kb3JhLy50ZXN0KHBhdGgpOwogdmFyIHRvcD1ob21lPycxMTJweCc6KHBhbj8nNzZweCc6JzEycHgnKTsKIHMuc3R5bGUuY3NzVGV4dD0ncG9zaXRpb246Zml4ZWQhaW1wb3J0YW50O3RvcDonK3RvcCsnIWltcG9ydGFudDtyaWdodDoxMnB4IWltcG9ydGFudDt6LWluZGV4OjIxNDc0ODMwMDAhaW1wb3J0YW50O2Rpc3BsYXk6ZmxleCFpbXBvcnRhbnQ7dmlzaWJpbGl0eTp2aXNpYmxlIWltcG9ydGFudDtvcGFjaXR5OjEhaW1wb3J0YW50O3BvaW50ZXItZXZlbnRzOmF1dG8haW1wb3J0YW50O2FsaWduLWl0ZW1zOmNlbnRlcjtmbGV4LXdyYXA6bm93cmFwIWltcG9ydGFudDt3aGl0ZS1zcGFjZTpub3dyYXAhaW1wb3J0YW50O21pbi13aWR0aDoxMDRweCFpbXBvcnRhbnQ7d2lkdGg6YXV0byFpbXBvcnRhbnQ7bWF4LXdpZHRoOm5vbmUhaW1wb3J0YW50O2dhcDoycHg7YmFja2dyb3VuZDpyZ2JhKDEwLDE0LDI0LC45Nik7Y29sb3I6I2ZmZjtib3JkZXI6MXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsLjQpO2JvcmRlci1yYWRpdXM6OTk5cHg7cGFkZGluZzozcHggNnB4O2ZvbnQ6NjAwIDEzcHggc3lzdGVtLXVpJzsKIHMucmVtb3ZlQXR0cmlidXRlKCdhcmlhLWhpZGRlbicpO2lmKGRvY3VtZW50LmJvZHkubGFzdENoaWxkIT09cylkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKHMpOwogcy5xdWVyeVNlbGVjdG9yQWxsKCdidXR0b24nKS5mb3JFYWNoKGZ1bmN0aW9uKGIpe3ZhciBvbj1iLmdldEF0dHJpYnV0ZSgnZGF0YS1sJyk9PT1sYW5nOwogIGIuc3R5bGUuY3NzVGV4dD0nYm9yZGVyOjA7Ym9yZGVyLXJhZGl1czo5OTlweDttaW4td2lkdGg6MzhweCFpbXBvcnRhbnQ7bWluLWhlaWdodDoyOHB4O3doaXRlLXNwYWNlOm5vd3JhcCFpbXBvcnRhbnQ7ZmxleDpub25lIWltcG9ydGFudDtjdXJzb3I6cG9pbnRlcjtwb2ludGVyLWV2ZW50czphdXRvIWltcG9ydGFudDtkaXNwbGF5OmlubGluZS1ibG9jayFpbXBvcnRhbnQ7dmlzaWJpbGl0eTp2aXNpYmxlIWltcG9ydGFudDtvcGFjaXR5OjEhaW1wb3J0YW50OycrKG9uPydiYWNrZ3JvdW5kOiNmZmY7Y29sb3I6IzExMSc6J2JhY2tncm91bmQ6dHJhbnNwYXJlbnQ7Y29sb3I6I2ZmZicpO30pOwogZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnLmd4LWxhbmctZ3JvdXAsLmd4LWxhbmctYnRuLGJ1dHRvbltkYXRhLWxhbmddLGFbZGF0YS1sYW5nXScpLmZvckVhY2goZnVuY3Rpb24oZSl7CiAgaWYoIWUuY2xvc2VzdCgnI2dhaWEtc2VsZXRvci11bmljbycpJiZlLnBhcmVudE5vZGUpZS5wYXJlbnROb2RlLnJlbW92ZUNoaWxkKGUpO30pOwogZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnZGl2LG5hdixzcGFuJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBpZihlPT09c3x8cy5jb250YWlucyhlKSlyZXR1cm47CiAgdmFyIHQ9KGUudGV4dENvbnRlbnR8fCcnKS5yZXBsYWNlKC9ccysvZywnICcpLnRyaW0oKTsKICBpZih0Lmxlbmd0aDw9MTQmJi9eKFBUfEVOfFBUXHMqW3xcL11ccypFTnxFTlxzKlt8XC9dXHMqUFR8TGFuZ3VhZ2V8SWRpb21hKSQvLnRlc3QodCkmJmUucXVlcnlTZWxlY3RvckFsbCgnYnV0dG9uLGEnKS5sZW5ndGg8PTIpCiAgIGlmKGUucGFyZW50Tm9kZSllLnBhcmVudE5vZGUucmVtb3ZlQ2hpbGQoZSk7fSk7Cn0KZnVuY3Rpb24gbHVtKGMpe3ZhciBtPShjfHwnJykubWF0Y2goL1tcZC5dKy9nKTtpZighbXx8bS5sZW5ndGg8MylyZXR1cm4gbnVsbDsKIGlmKG0ubGVuZ3RoPjMmJittWzNdPT09MClyZXR1cm4gbnVsbDtyZXR1cm4gKCttWzBdKjI5OSsgK21bMV0qNTg3KyArbVsyXSoxMTQpLzEwMDB9CmZ1bmN0aW9uIGJnTHVtKGUpe3ZhciBuPWU7d2hpbGUobiYmbiE9PWRvY3VtZW50LmRvY3VtZW50RWxlbWVudCl7dmFyIGw9bHVtKGdldENvbXB1dGVkU3R5bGUobikuYmFja2dyb3VuZENvbG9yKTtpZihsIT09bnVsbClyZXR1cm4gbDtuPW4ucGFyZW50RWxlbWVudH0KIHJldHVybiBkb2N1bWVudC5ib2R5P2x1bShnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LmJvZHkpLmJhY2tncm91bmRDb2xvcik6bnVsbH0KZnVuY3Rpb24gY29udHJhc3QoKXtkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdoMSxoMixoMyxoNCwuY2FyZCBoMywuY2FyZCBoMiwuY2FyZCBoNCwucGxhbi1uYW1lLC5wbGFuLXRpdGxlLC5wcmljZS1uYW1lLC5wcmljZSwucGxhbi1wcmljZSxbY2xhc3MqPXByaWNlXSxbY2xhc3MqPXBsYW5dIGgzLFtjbGFzcyo9cGxhbl0gaDQsW2NsYXNzKj1jYXJkXSBoMyxbY2xhc3MqPWNhcmRdIGg0LHNlY3Rpb24gaDIsc2VjdGlvbiBoMyxhcnRpY2xlIGgzJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBpZihlLmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28nKXx8IShlLnRleHRDb250ZW50fHwnJykudHJpbSgpKXJldHVybjsKICB2YXIgZmc9bHVtKGdldENvbXB1dGVkU3R5bGUoZSkuY29sb3IpLGJnPWJnTHVtKGUpOwogIGlmKGZnPT09bnVsbHx8Ymc9PT1udWxsKXJldHVybjsKICBpZihNYXRoLmFicyhmZy1iZyk8MTcwKWUuc3R5bGUuc2V0UHJvcGVydHkoJ2NvbG9yJyxiZz4xNTA/JyMxMDE4MjgnOicjZjhmYWZjJywnaW1wb3J0YW50Jyk7fSk7CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdhW2hyZWYqPSJ3YS5tZSJdLGFbaHJlZio9IndoYXRzYXBwIl0nKS5mb3JFYWNoKGZ1bmN0aW9uKGUpe2Uuc3R5bGUuc2V0UHJvcGVydHkoJ2NvbG9yJywnI2ZmZmZmZicsJ2ltcG9ydGFudCcpfSk7fQpmdW5jdGlvbiBjbGllbnRlKCl7aWYoIS9jbGllbnRlLy50ZXN0KGxvY2F0aW9uLnBhdGhuYW1lKSlyZXR1cm47CiB2YXIgc3Q9ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtdjgtY2xpZW50ZScpOwogaWYoIXN0KXtzdD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzdHlsZScpO3N0LmlkPSdnYWlhLXY4LWNsaWVudGUnO2RvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoc3QpO30KIHN0LnRleHRDb250ZW50PScjZ2FpYS1zZWxldG9yLXVuaWNve3doaXRlLXNwYWNlOm5vd3JhcCFpbXBvcnRhbnQ7bWluLXdpZHRoOjEwNHB4IWltcG9ydGFudDtmbGV4LXdyYXA6bm93cmFwIWltcG9ydGFudH0uZ3JpZHtkaXNwbGF5OmZsZXghaW1wb3J0YW50O2ZsZXgtZGlyZWN0aW9uOmNvbHVtbiFpbXBvcnRhbnQ7Z2FwOjE2cHghaW1wb3J0YW50fS5ueC1wYW5lbHt3aWR0aDoxMDAlIWltcG9ydGFudDtib3gtc2l6aW5nOmJvcmRlci1ib3ghaW1wb3J0YW50fS5ueC1zdW1tYXJ5LC5ueC1zdW1tYXJ5ICp7Y29sb3I6I2Y0ZjdmZiFpbXBvcnRhbnR9Lm54LXN1bW1hcnkgYXtjb2xvcjojOWZkMGZmIWltcG9ydGFudH1idXR0b24sYXtwb2ludGVyLWV2ZW50czphdXRvIWltcG9ydGFudH0nO30KdmFyIGJ1c3k9ZmFsc2U7CmZ1bmN0aW9uIHJ1bigpe2lmKGJ1c3l8fCFkb2N1bWVudC5ib2R5KXJldHVybjtidXN5PXRydWU7dHJ5e3NlbGVjdG9yKCk7Y2xpZW50ZSgpO2ZpeFRleHQoKTtjb250cmFzdCgpO31jYXRjaChlKXt9YnVzeT1mYWxzZTt9CnJ1bigpO2RvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLHJ1bik7CnNldEludGVydmFsKHJ1biwyNTApOwp0cnl7bmV3IE11dGF0aW9uT2JzZXJ2ZXIoZnVuY3Rpb24oKXtzZXRUaW1lb3V0KHJ1biw2MCl9KS5vYnNlcnZlKGRvY3VtZW50LmRvY3VtZW50RWxlbWVudCx7Y2hpbGRMaXN0OnRydWUsc3VidHJlZTp0cnVlfSk7fWNhdGNoKGUpe30KfWNhdGNoKGUpe319KSgpOwovKiBnYWlhLWNhbm9uaWNhbC12OCBFTkQgKi8K').decode(),'isBase64Encoded':False}
 _r=_prev_handler_v8(event,context)
 try:
  if isinstance(_r,dict) and (_p.startswith('/assinaturas') or _p.startswith('/planos') or _p.startswith('/contratar') or _p.startswith('/tax') or _p.endswith('.html') or _p in ('/','/cliente','/pandora-one','/cadastro','/login','/admin','/termos','/privacidade')):
   _h=_r.setdefault('headers',{}); _h['cache-control']='no-store, no-cache, must-revalidate'; _h.pop('Cache-Control',None)
   _b=_r.get('body')
   if isinstance(_b,str) and '<head' in _b:
    _b=_b.replace('20261217v7','20261217v8').replace('20261217v6','20261217v8').replace('20261217fix2','20261217v8')
    if '20261217v8' not in _b:
     _i=_b.find('>',_b.find('<head'))+1
     _b=_b[:_i]+'<script src="/gaia-lang-pref.js?v=20261217v8"></script>'+_b[_i:]
    _r['body']=_b; _h.pop('content-length',None); _h.pop('Content-Length',None)
 except Exception:
  pass
 return _r
lambda_handler=handler

# gaia-v9 wrapper
_prev_handler_v9=handler
def handler(event,context):
 _p=(event.get('rawPath') or event.get('path') or '')
 if _p=='/gaia-lang-pref.js':
  return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store, no-cache, must-revalidate'},'body':__import__('base64').b64decode('LyogZ2FpYS1jYW5vbmljYWwtdjkgU1RBUlQgKi8KKGZ1bmN0aW9uKCl7dHJ5e2lmKHdpbmRvdy5fX2dhaWFWOSlyZXR1cm47d2luZG93Ll9fZ2FpYVY5PTE7CnZhciBxPW5ldyBVUkxTZWFyY2hQYXJhbXMobG9jYXRpb24uc2VhcmNoKSxsYW5nPXEuZ2V0KCdsYW5nJyk7CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJyl7dHJ5e2xhbmc9bG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dhaWFfbGFuZycpfWNhdGNoKGUpe319CmlmKGxhbmchPT0ncHQnJiZsYW5nIT09J2VuJylsYW5nPSdwdCc7CmZ1bmN0aW9uIHN0b3JlKHYpe3RyeXtbJ2dhaWFfbGFuZycsJ2dhaWEtbGFuZycsJ2dhaWEtbGFuZy12MSddLmZvckVhY2goZnVuY3Rpb24oayl7bG9jYWxTdG9yYWdlLnNldEl0ZW0oayx2KX0pfWNhdGNoKGUpe30KIHRyeXtkb2N1bWVudC5jb29raWU9J2dhaWFfbGFuZz0nK3YrJztwYXRoPS87bWF4LWFnZT0zMTUzNjAwMDtTYW1lU2l0ZT1MYXgnfWNhdGNoKGUpe319CnN0b3JlKGxhbmcpO2RvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nPWxhbmc9PT0nZW4nPydlbic6J3B0LUJSJzsKdmFyIFBMQU5TPVsKWy9cYnN0YXJ0ZXJcYi9pLCczOSw5MCcsJzkuOTAnLCdmWnU3c040T2E4aU5iTk4yMkVnbkswTiddLApbL1xicHJvXGIvaSwnNzksOTAnLCcyOS45MCcsJzlCNmRSYjNLNjZhRjA1NTVlUWduSzBPJ10sClsvXGJzdHVkaW9cYi9pLCcxNDksOTAnLCc3OS45MCcsJzAwdzlBVjRPYWVIYjE5OWNIaWduSzBQJ10sClsvXGJpbmRpdmlkdWFsXGIvaSwnNDksOTAnLCc5LjkwJywnYkplNm9KYTh1OGlONnR0ZVBxZ25LMFUnXSwKWy9jb250YWRvcnxhY2NvdW50YW50L2ksJzk5LDkwJywnMTkuOTAnLCcyOEVjTjdiY3k5bVI2dHQyMkVnbkswViddLApbL2Fkdm9jYWNpYXxsYXdccypmaXJtL2ksJzE0OSw5MCcsJzI5LjkwJywnM2NJNWtGOTRxYnVaM2hoNmlVZ25LMFcnXSwKWy9lc2NyaXQoPzrDs3xvKXJpb3xcYm9mZmljZVxiL2ksJzI5OSw5MCcsJzU5LjkwJywnZFJtN3NONldpNTZCOEJCMzZJZ25LMFgnXSwKWy9lbXByZXNhcmlhbHxlbnRlcnByaXNlfGNvcnBvcmF0ZS9pLCc1OTksOTAnLCcxMTkuOTAnLCdkUm03c05iY3k3ZUpjUlJiRGVnbkswWSddXTsKdmFyIFNFUlZJQ0VTPVsKWy9sZWdlbmRhc3xzb2NpYWwgY2FwdGlvbnMvaSwnMTksOTAnLCc1LjkwJ10sWy9jYWxlbmRbw6FhXXJpb3xjb250ZW50IGNhbGVuZGFyL2ksJzM5LDkwJywnOS45MCddLApbL2F1ZGl0b3JpYS4qcGVyZmlsfHByb2ZpbGUgYXVkaXQvaSwnNDksOTAnLCcxNC45MCddLFsvcmVsYXRbw7NvXXJpby4qY2FtcGFuaGF8Y2FtcGFpZ24gcGVyZm9ybWFuY2UgcmVwb3J0L2ksJzI5LDkwJywnOC45MCddLApbL3NpdGUgcHJvZmlzc2lvbmFsfHByb2Zlc3Npb25hbCB3ZWJzaXRlL2ksJzk5NywwMCcsJzI5OS4wMCddLFsvbGFuZGluZy9pLCc0OTcsMDAnLCcxNDkuMDAnXSwKWy9sb2phfG9ubGluZSBzdG9yZXxlLT9jb21tZXJjZS9pLCcyLjQ5NywwMCcsJzc0OS4wMCddLFsvc2lzdGVtYSB3ZWJ8d2ViIHN5c3RlbS9pLCczLjUwMCwwMCcsJzk5OS4wMCddLApbL2UtP2Jvb2svaSwnMTk3LDAwJywnNTkuMDAnXSxbL3BkZi9pLCc5NywwMCcsJzI5LjAwJ10sWy9wbGFuaWxoYXxzcHJlYWRzaGVldC9pLCcxOTcsMDAnLCc1OS4wMCddLApbL2Rlc2lnbnxpZGVudGlkYWRlIHZpc3VhbHx2aXN1YWwgaWRlbnRpdHkvaSwnMTk3LDAwJywnNTkuMDAnXSxbL2F1dG9tYVvDp2NdW8OjYV1vIGRlIHByb2Nlc3Nvc3xwcm9jZXNzIGF1dG9tYXRpb24vaSwnNzk3LDAwJywnMjM5LjAwJ10sClsvcmVkYVvDp2NdW8OjYV1vIGNvbWVyY2lhbHxjb21tZXJjaWFsIGNvcHl3cml0aW5nL2ksJzE0NywwMCcsJzQ0LjAwJ10sWy9jb25maWd1cmFbw6djXVvDo2Fdby4qY2FtcGFuaGF8YXNzaXN0ZWQgY2FtcGFpZ258Y2FtcGFpZ24gc2V0dXAvaSwnOTksOTAnLCcyOS45MCddXTsKdmFyIERJQ1Q9WwpbIkludGVsaWfDqm5jaWEgQ29ycG9yYXRpdmEiLCJDb3Jwb3JhdGUgSW50ZWxsaWdlbmNlIl0sWyJJbnRlbGlnw6puY2lhIHRyaWJ1dMOhcmlhIGUgYXV0b21hw6fDo28gcGFyYSBvIHNldSBlc2NyaXTDs3JpbyIsIlRheCBpbnRlbGxpZ2VuY2UgYW5kIGF1dG9tYXRpb24gZm9yIHlvdXIgZmlybSJdLApbIkdBSUEgVEFYLCBQYW5kb3JhIGUgYWdlbnRlcyBkZSBJQSBlbSB1bWEgw7puaWNhIHBsYXRhZm9ybWEuIiwiR0FJQSBUQVgsIFBhbmRvcmEgYW5kIEFJIGFnZW50cyBpbiBhIHNpbmdsZSBwbGF0Zm9ybS4iXSwKWyJhZ2VudGVzIGRlIElBIGVtIHVtYSDDum5pY2EgcGxhdGFmb3JtYSIsIkFJIGFnZW50cyBvbiBhIHNpbmdsZSBwbGF0Zm9ybSJdLFsiQ3JpYXIgY29udGEgZ3LDoXRpcyIsIkNyZWF0ZSBmcmVlIGFjY291bnQiXSxbIkNyaWFyIENvbnRhIiwiQ3JlYXRlIEFjY291bnQiXSwKWyJWZXIgcGxhbm9zIiwiVmlldyBwbGFucyJdLFsiQ29tZcOnYXIgYWdvcmEiLCJHZXQgc3RhcnRlZCJdLFsiU2FpYmEgbWFpcyIsIkxlYXJuIG1vcmUiXSxbIkV4cGxvcmFyIGxpdnJlbWVudGUiLCJFeHBsb3JlIGZyZWVseSJdLApbIkludGVsaWfDqm5jaWEgY29ycG9yYXRpdmEgbW9sZGFkYSBlbSIsIkNvcnBvcmF0ZSBpbnRlbGxpZ2VuY2Ugc2hhcGVkIGJ5Il0sWyJwcmVjaXPDo28gZSBleGVjdcOnw6NvLiIsInByZWNpc2lvbiBhbmQgZXhlY3V0aW9uLiJdLApbIjAxIMK3IEVDT1NTSVNURU1BIEFVVMOUTk9NTyBFTSBFU0NBTEEgUkVBTCIsIjAxIMK3IEFVVE9OT01PVVMgRUNPU1lTVEVNIEFUIFJFQUwgU0NBTEUiXSxbIkFnZW50ZXMgT3BlcmFjaW9uYWlzIiwiT3BlcmF0aW9uYWwgQWdlbnRzIl0sClsiTW90b3JlcyBGaXNjYWlzIiwiVGF4IEVuZ2luZXMiXSxbIjEwIGNoYW1hZGFzIGdyw6F0aXMiLCIxMCBmcmVlIGNhbGxzIl0sWyJQbGFub3MgU3R1ZGlvIiwiU3R1ZGlvIFBsYW5zIl0sWyJCYWl4YXIgQXBwIiwiRG93bmxvYWQgQXBwIl0sClsiU29tIGF0aXZvIiwiU291bmQgb24iXSxbIlNvbSBtdWRvIiwiU291bmQgb2ZmIl0sWyJBdGl2YXIgc29tIiwiRW5hYmxlIHNvdW5kIl0sWyJEZXNhdGl2YXIgc29tIiwiRGlzYWJsZSBzb3VuZCJdLFsiU29tIiwiU291bmQiXSwKWyJBc3NpbmFyIEdBSUEgVEFYIiwiU3Vic2NyaWJlIHRvIEdBSUEgVEFYIl0sWyJBYnJpciBXb3Jrc3BhY2UgVHJpYnV0w6FyaW8iLCJPcGVuIFRheCBXb3Jrc3BhY2UiXSxbIlRlcm1vcyBkZSBVc28iLCJUZXJtcyBvZiBVc2UiXSwKWyJQb2zDrXRpY2EgZGUgUHJpdmFjaWRhZGUgKExHUEQpIiwiUHJpdmFjeSBQb2xpY3kgKExHUEQpIl0sWyJBdGl2YXIgcGxhbm8gZ3JhdHVpdG8iLCJBY3RpdmF0ZSBmcmVlIHBsYW4iXSxbIkVudHJhciIsIlNpZ24gaW4iXSwKWyJDYWRhc3RyYXIiLCJTaWduIHVwIl0sWyJDYWRhc3RybyIsIlNpZ24gdXAiXSxbIsOBcmVhIGRvIENsaWVudGUiLCJDbGllbnQgQXJlYSJdLFsiw4FyZWEgZG8gY2xpZW50ZSIsIkNsaWVudCBhcmVhIl0sClsiQXNzaW5hdHVyYXMiLCJTdWJzY3JpcHRpb25zIl0sWyJQbGFub3MiLCJQbGFucyJdLFsiQWdlbnRlcyIsIkFnZW50cyJdLFsiQXV0b21hw6fDo28iLCJBdXRvbWF0aW9uIl0sWyJBdWRpdG9yaWEiLCJBdWRpdCJdLApbIkludGVsaWfDqm5jaWEgdHJpYnV0w6FyaWEiLCJUYXggaW50ZWxsaWdlbmNlIl0sWyJQdWxhciIsIlNraXAiXSxbIkNvbnRpbnVhciIsIkNvbnRpbnVlIl0sWyJGYWxhciBubyBXaGF0c0FwcCIsIkNoYXQgb24gV2hhdHNBcHAiXSwKWyJDb25oZWNlciBhIEdBSUEgTkVNRVNJUyIsIkRpc2NvdmVyIEdBSUEgTkVNRVNJUyJdLFsiQ29uaGVjZXIgbyBHQUlBIFRBWCIsIkRpc2NvdmVyIEdBSUEgVEFYIl0sWyJBc3NpbmFyIiwiU3Vic2NyaWJlIl0sClsiU3VhIEdhaWEgaG9qZSIsIllvdXIgR2FpYSB0b2RheSJdLFsiTWV1cyBwZWRpZG9zIiwiTXkgb3JkZXJzIl0sWyJNZXVzIHByb2pldG9zIiwiTXkgcHJvamVjdHMiXSxbIkFETUlOSVNUUkFET1IiLCJBRE1JTklTVFJBVE9SIl0sClsicGFpbmVsIGFkbWluIHNlbSByZXV0aWxpemFyIG8gTWVyY2FkbyBQYWdvIGRhIEdhaWEgKGludGVncmHDp8O1ZXMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBvcsOnYW1lbnRvKSIsImFkbWluIHBhbmVsIHdpdGhvdXQgcmV1c2luZyBHYWlhJ3MgcGF5bWVudCBhY2NvdW50ICh5b3VyIG93biBleHRlcm5hbCBpbnRlZ3JhdGlvbnMsIHF1b3RlZCBzZXBhcmF0ZWx5KSJdLApbInBhaW5lbCBhZG1pbiBzZW0gcmV1dGlsaXphciBvIE1lcmNhZG8gUGFnbyBkYSBHYWlhIChpbnRlZ3JhdGlvbnMgZXh0ZXJuYXMgcHLDs3ByaWFzIHNvYiBxdW90ZSkiLCJhZG1pbiBwYW5lbCB3aXRob3V0IHJldXNpbmcgR2FpYSdzIHBheW1lbnQgYWNjb3VudCAoeW91ciBvd24gZXh0ZXJuYWwgaW50ZWdyYXRpb25zLCBxdW90ZWQgc2VwYXJhdGVseSkiXSwKWyJhbnRlcyBkZSBjb25maXJtYXIgbm8gTWVyY2FkbyBQYWdvIiwiYmVmb3JlIGNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sWyJjb25maXJtaW5nIGluIE1lcmNhZG8gUGFnbyIsImNvbmZpcm1pbmcgaW4gU3RyaXBlIl0sClsiZXN0b3F1ZSIsImludmVudG9yeSJdLFsid29ya2Zsb3cgZGUgb3JkZW5zIGUgdHJpbGhhIGRlIGF1ZGl0b3JpYSIsIm9yZGVyIHdvcmtmbG93IGFuZCBhdWRpdCB0cmFpbCJdLApbIk7Do28gYWNlc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50ZSIsIkRvZXMgbm90IGF1dG9tYXRpY2FsbHkgYWNjZXNzIHRoZSBjbGllbnQncyBleHRlcm5hbCBhY2NvdW50cyJdLApbImFjc3NhIGF1dG9tYXRpY2FtZW50ZSBjb250YXMgZXh0ZXJuYXMgZG8gY2xpZW50IiwiYXV0b21hdGljYWxseSBhY2Nlc3MgdGhlIGNsaWVudCdzIGV4dGVybmFsIGFjY291bnRzIl0sClsiUGFjb3RlIEVkaXRvcmlhbCAmIFBsYW5pbGhhIERpbsOibWljYSIsIkVkaXRvcmlhbCBQYWNrYWdlICYgRHluYW1pYyBTcHJlYWRzaGVldCJdLApbImN1c3RvbWl6YcOnw6NvIHRlc3RhZGEgZW0gMiBicmllZmluZ3MgZGlzdGludG9zIGUgbWFuaWZlc3RvIiwiY3VzdG9taXphdGlvbiB0ZXN0ZWQgaW4gMiBkaXN0aW5jdCBicmllZmluZ3MgYW5kIG1hbmlmZXN0Il0sClsiY3VzdG9taXphdGlvbmwgdGVzdGFkYSBlbSAyIGJyaWVmaW5ncyBkaXN0aW50b3MgZSBtYW5pZmVzdG8iLCJjdXN0b21pemF0aW9uIHRlc3RlZCBpbiAyIGRpc3RpbmN0IGJyaWVmaW5ncyBhbmQgbWFuaWZlc3QiXSwKWyJyZXZpc8OjbyBhdXRvbcOhdGljYSBRVUFMSVRZIiwiYXV0b21hdGljIFFVQUxJVFkgcmV2aWV3Il0sWyJyZXZpc8OjbyBhdXRvbcOhdGljYSIsImF1dG9tYXRpYyByZXZpZXciXSwKWyJzdcOtdGUgZGUgdGVzdGVzIGFwcm92YWRhIGVtIHNhbmRib3giLCJ0ZXN0IHN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSxbInN1aXRlZXMgYXByb3ZhZGEgZW0gc2FuZGJveCIsInN1aXRlIGFwcHJvdmVkIGluIHNhbmRib3giXSwKWyJpbnRlZ3Jhw6fDtWVzIGV4dGVybmFzIHByw7NwcmlhcyIsInlvdXIgb3duIGV4dGVybmFsIGludGVncmF0aW9ucyJdLFsic29iIG9yw6dhbWVudG8iLCJxdW90ZWQgc2VwYXJhdGVseSJdLFsic29iIHF1b3RlIiwicXVvdGVkIHNlcGFyYXRlbHkiXSxbIkVzY29saGEgc3VhIGZyZW50ZSBHYWlhIiwiQ2hvb3NlIHlvdXIgR2FpYSBmcm9udCJdLFsiQWx0ZXJuZSBlbnRyZSBOZW1lc2lzL1N0dWRpbyBlIFRheC4gUHJlw6dvcyBlIGNoZWNrb3V0IHPDo28gb3MgasOhIHB1YmxpY2Fkb3MuIiwiU3dpdGNoIGJldHdlZW4gTmVtZXNpcy9TdHVkaW8gYW5kIFRheC4gUHJpY2VzIGFuZCBjaGVja291dCBhcmUgdGhlIHB1Ymxpc2hlZCBvbmVzLiJdLApbIkVudHJlZ2FzIGhvbW9sb2dhZGFzIiwiQXBwcm92ZWQgZGVsaXZlcmllcyJdLFsiUG9ydGFsIDI0LzcsIFBUIGUgRU4sIHNlbSBmaWRlbGlkYWRlLiIsIjI0LzcgcG9ydGFsLCBQVCBhbmQgRU4sIG5vIGxvY2staW4uIl0sClsiTGltaXRlcyBmaXNjYWlzIiwiVGF4IGxpbWl0cyJdLFsiTW90b3IgTUlUIGRhIFJlY2VpdGEsIG7Do28gaG9tb2xvZ2FkbywgcmV2aXPDo28gcHJvZmlzc2lvbmFsIGV4aWdpZGEuIiwiTUlUIGVuZ2luZSBmcm9tIFJlY2VpdGEsIG5vdCBjZXJ0aWZpZWQsIHByb2Zlc3Npb25hbCByZXZpZXcgcmVxdWlyZWQuIl0sClsiUmFzdHJlYWJpbGlkYWRlIiwiVHJhY2VhYmlsaXR5Il0sWyJQZXJndW50YXMgZnJlcXVlbnRlcyIsIkZyZXF1ZW50bHkgYXNrZWQgcXVlc3Rpb25zIl0sWyJDb21vIGZ1bmNpb25hIGEgYXNzaW5hdHVyYT8iLCJIb3cgZG9lcyB0aGUgc3Vic2NyaXB0aW9uIHdvcms/Il0sClsiUGFndWUgcGVsbyBmbHV4byBleGlzdGVudGUgKE1lcmNhZG8gUGFnbykgZSBhY29tcGFuaGUgbmEgw4FyZWEgZG8gQ2xpZW50ZS4iLCJQYXkgdGhyb3VnaCB0aGUgZXhpc3RpbmcgZmxvdyAoU3RyaXBlKSBhbmQgdHJhY2sgaXQgaW4gdGhlIENsaWVudCBBcmVhLiJdLApbIlZpc2l0YW50ZSB0ZXN0YT8iLCJDYW4gdmlzaXRvcnMgdHJ5IGl0PyJdLFsiQ2FuY2VsYXI/IiwiQ2FuY2VsPyJdLFsiU2VtIGZpZGVsaWRhZGUuIFBlbGEgw4FyZWEgZG8gQ2xpZW50ZSBvdSBzdXBvcnRlLiIsIk5vIGxvY2staW4uIFRocm91Z2ggdGhlIENsaWVudCBBcmVhIG9yIHN1cHBvcnQuIl0sClsiVGF4IGhvbW9sb2dhZG8/IiwiSXMgVGF4IGNlcnRpZmllZD8iXSxbIk7Do28sIGV4aWdlIHJldmlzw6NvIHByb2Zpc3Npb25hbC4iLCJObywgaXQgcmVxdWlyZXMgcHJvZmVzc2lvbmFsIHJldmlldy4iXSwKWyJDYXJyZWdhbmRvIGRhZG9zIHJlYWlzIGRhIHNlc3PDo2/igKYiLCJMb2FkaW5nIHJlYWwgc2Vzc2lvbiBkYXRh4oCmIl0sWyJFbnRyZSBwYXJhIHZlciBwbGFubyBlIHVzbyByZWFpcy4iLCJTaWduIGluIHRvIHNlZSB5b3VyIHJlYWwgcGxhbiBhbmQgdXNhZ2UuIl0sClsiUGxhbm9zIC8gdXBncmFkZSIsIlBsYW5zIC8gdXBncmFkZSJdLFsiU3Vwb3J0ZSIsIlN1cHBvcnQiXSxbIkVudmlhciBhcnF1aXZvcyIsIlVwbG9hZCBmaWxlcyJdLFsiU2ltdWxhZG9yIGRlIGNlbsOhcmlvcyBlIGN1c3RvcyIsIlNjZW5hcmlvIGFuZCBjb3N0IHNpbXVsYXRvciJdLApbIlJlY2VpdGEgbWVuc2FsIiwiTW9udGhseSByZXZlbnVlIl0sWyJDdXN0b3MgZml4b3MiLCJGaXhlZCBjb3N0cyJdLFsiVmFyacOhdmVpcyAlIiwiVmFyaWFibGUgJSJdLFsiSW52ZXN0aW1lbnRvIiwiSW52ZXN0bWVudCJdLFsiU2ltdWxhciIsIlNpbXVsYXRlIl0sClsiSW7DrWNpbyIsIkhvbWUiXSxbIk1vZG8gRXNjdXJvIiwiRGFyayBtb2RlIl0sWyJNb2RvIENsYXJvIiwiTGlnaHQgbW9kZSJdLFsiSW1wcmltaXIiLCJQcmludCJdLFsiQWJyaXIgbWVudSIsIk9wZW4gbWVudSJdLFsiRmVjaGFyIG1lbnUiLCJDbG9zZSBtZW51Il0sClsiVG9kb3Mgb3MgZGlyZWl0b3MgcmVzZXJ2YWRvcyIsIkFsbCByaWdodHMgcmVzZXJ2ZWQiXSxbIlByaXZhY2lkYWRlIGUgTEdQRCIsIlByaXZhY3kgYW5kIExHUEQiXSxbIlByaXZhY3kgZSBMR1BEIiwiUHJpdmFjeSBhbmQgTEdQRCJdLApbIlBvcnRhbCBkbyBjbGllbnRlIiwiQ2xpZW50IHBvcnRhbCJdLFsiUG9ydGFsIGRvIGNsaWVudCIsIkNsaWVudCBwb3J0YWwiXSxbIsOBcmVhIGRvIENsaWVudCIsIkNsaWVudCBBcmVhIl0sWyJTZXNzw6NvIHByb3RlZ2lkYSIsIlByb3RlY3RlZCBzZXNzaW9uIl0sClsiVklTSVRBTlRFIiwiVklTSVRPUiJdLFsiUmVjdXBlcmFyIHNlbmhhIiwiUmVjb3ZlciBwYXNzd29yZCJdLFsiRXNxdWVjaSBtaW5oYSBzZW5oYSIsIkZvcmdvdCBteSBwYXNzd29yZCJdLFsiU2FpciIsIlNpZ24gb3V0Il0sWyJWb2x0YXIiLCJCYWNrIl0sClsiVmVyIFBsYW5vcyBPZmljaWFpcyIsIlNlZSBPZmZpY2lhbCBQbGFucyJdLFsiQXNzaW5hciBhZ29yYSIsIlN1YnNjcmliZSBub3ciXSxbIlNpbXVsYWRvciIsIlNpbXVsYXRvciJdLFsiRm9udGVzIGUgbGltaXRlcyIsIlNvdXJjZXMgYW5kIGxpbWl0cyJdLApbImRvc3Npw6pyIiwiZG9zc2llciJdLFsiY29zdG1lciIsImN1c3RvbWVyIl0sWyJlIGEgTEdQRCIsImFuZCB0aGUgTEdQRCJdLFsiYXV0b23DoXRpY2FsbHkiLCJhdXRvbWF0aWNhbGx5Il0sClsiUGFnYW1lbnRvcyBwZWxvIE1lcmNhZG8gUGFnbyIsIlBheW1lbnRzIHZpYSBTdHJpcGUiXSxbIlBheW1lbnRzIHZpYSBNZXJjYWRvIFBhZ28iLCJQYXltZW50cyB2aWEgU3RyaXBlIl0sClsiQ29icmFuw6dhIHJlY29ycmVudGUgc2VndXJhIHZpYSBNZXJjYWRvIFBhZ28iLCJTZWN1cmUgcmVjdXJyaW5nIGJpbGxpbmcgdmlhIFN0cmlwZSJdLApbIlRlc3RhciBUQVggYWdvcmEiLCJUcnkgVEFYIG5vdyJdLFsiRXhwbG9yYXIgUGFuZG9yYSBPbmUiLCJFeHBsb3JlIFBhbmRvcmEgT25lIl0sWyJUZXN0YXIgYWdvcmEiLCJUcnkgbm93Il0sClsiSW50ZWxpZ8OqbmNpYSBDb3Jwb3JhdGl2YSAzRCIsIjNEIENvcnBvcmF0ZSBJbnRlbGxpZ2VuY2UiXSxbIi9tw6pzIiwiL21vbnRoIl0sWyJwb3IgbcOqcyIsInBlciBtb250aCJdLFsibcOqcyIsIm1vbnRoIl0sClsiZ3LDoXRpcyIsImZyZWUiXSxbIkdyw6F0aXMiLCJGcmVlIl0sWyJjaGFtYWRhcyIsImNhbGxzIl0sWyJ1c3XDoXJpb3MiLCJ1c2VycyJdLFsiVXN1w6FyaW9zIiwiVXNlcnMiXSxbIlJlY3VwZXJhciBhY2Vzc28iLCJSZWNvdmVyIGFjY2VzcyJdLApbIlBsYW5vIGF0dWFsIiwiQ3VycmVudCBwbGFuIl0sWyJFeHBvcnRhciBtZXVzIGRhZG9zIiwiRXhwb3J0IG15IGRhdGEiXSxbIkV4Y2x1aXIgbWluaGEgY29udGEiLCJEZWxldGUgbXkgYWNjb3VudCJdLApbIk5vbWUgY29tcGxldG8iLCJGdWxsIG5hbWUiXSxbIkNvbmZpcm1hciBzZW5oYSIsIkNvbmZpcm0gcGFzc3dvcmQiXSxbIkrDoSB0ZW0gY29udGE/IiwiQWxyZWFkeSBoYXZlIGFuIGFjY291bnQ/Il0sClsiQWNlaXRvIG9zIFRlcm1vcyBkZSBVc28gZSBhIFBvbMOtdGljYSBkZSBQcml2YWNpZGFkZSAoTEdQRCkiLCJJIGFjY2VwdCB0aGUgVGVybXMgb2YgVXNlIGFuZCB0aGUgUHJpdmFjeSBQb2xpY3kgKExHUEQpIl0sClsiV29ya3NwYWNlIFRyaWJ1dMOhcmlvIiwiVGF4IFdvcmtzcGFjZSJdLFsiQ29tZWNlIGdyw6F0aXMiLCJTdGFydCBmcmVlIl0sWyJGYWxlIGNvbm9zY28iLCJDb250YWN0IHVzIl0sWyJTYWliYSBjb21vIGZ1bmNpb25hIiwiU2VlIGhvdyBpdCB3b3JrcyJdLApbIkF1dG9tYcOnw6NvIGludGVsaWdlbnRlIiwiSW50ZWxsaWdlbnQgYXV0b21hdGlvbiJdLFsiTWFya2V0aW5nIiwiTWFya2V0aW5nIl0sWyJWZW5kYXMiLCJTYWxlcyJdLFsiQXRlbmRpbWVudG8iLCJDdXN0b21lciBzZXJ2aWNlIl0sClsiUmVsYXTDs3Jpb3MiLCJSZXBvcnRzIl0sWyJDYW1wYW5oYXMiLCJDYW1wYWlnbnMiXSxbIkNvbnRlw7pkbyIsIkNvbnRlbnQiXSxbIkRlc2lnbiIsIkRlc2lnbiJdLFsiU2l0ZXMiLCJXZWJzaXRlcyJdLApbInNlbSBmaWRlbGlkYWRlIiwibm8gbG9jay1pbiJdLFsiU2VtIGZpZGVsaWRhZGUiLCJObyBsb2NrLWluIl0sWyJjYW5jZWxlIHF1YW5kbyBxdWlzZXIiLCJjYW5jZWwgYW55dGltZSJdLApbIk8gcXVlIHZvY8OqIHJlY2ViZSIsIldoYXQgeW91IGdldCJdLFsiUmVjdXJzb3MiLCJGZWF0dXJlcyJdLFsiQmVuZWbDrWNpb3MiLCJCZW5lZml0cyJdLFsiQ29tbyBmdW5jaW9uYSIsIkhvdyBpdCB3b3JrcyJdLApbIkRlcG9pbWVudG9zIiwiVGVzdGltb25pYWxzIl0sWyJQcmXDp29zIiwiUHJpY2VzIl0sWyJQcmXDp28iLCJQcmljZSJdLFsiU2VydmnDp29zIGF2dWxzb3MiLCJPbmUtb2ZmIHNlcnZpY2VzIl0sWyJTZXJ2acOnb3MiLCJTZXJ2aWNlcyJdLApbIlBlZGlkb3MiLCJPcmRlcnMiXSxbIlByb2pldG9zIiwiUHJvamVjdHMiXSxbIkNvbmZpZ3VyYcOnw7VlcyIsIlNldHRpbmdzIl0sWyJQZXJmaWwiLCJQcm9maWxlIl0sWyJDb250YSIsIkFjY291bnQiXSwKWyJMaW1pdGUiLCJMaW1pdCJdLFsiVXNvIGRvIGRpYSIsIkRhaWx5IHVzYWdlIl0sWyJVc28iLCJVc2FnZSJdLFsiUGxhbm8iLCJQbGFuIl0sWyJwbGFub3MiLCJwbGFucyJdLApbIkNsYXJvIiwiTGlnaHQiXSxbIkVzY3VybyIsIkRhcmsiXSxbIlRlbWEiLCJUaGVtZSJdLFsiSWRpb21hIiwiTGFuZ3VhZ2UiXSwKWyJJTlRFTElHw4pOQ0lBIERJR0lUQUwiLCJESUdJVEFMIElOVEVMTElHRU5DRSJdLFsiVHJhbnNmb3JtZSBpZGVpYXMgZW0iLCJUdXJuIGlkZWFzIGludG8iXSxbInJlc3VsdGFkb3MgZGlnaXRhaXMuIiwiZGlnaXRhbCByZXN1bHRzLiJdLApbIkF1dG9tYcOnw6NvLCBtYXJrZXRpbmcsIGRlc2Vudm9sdmltZW50byBlIHNvbHXDp8O1ZXMgcHJvZmlzc2lvbmFpcyBlbSB1bWEgw7puaWNhIHBsYXRhZm9ybWEuIiwiQXV0b21hdGlvbiwgbWFya2V0aW5nLCBkZXZlbG9wbWVudCBhbmQgcHJvZmVzc2lvbmFsIHNvbHV0aW9ucyBvbiBhIHNpbmdsZSBwbGF0Zm9ybS4iXSwKWyJBc3NpbmF0dXJhcyBtZW5zYWlzIiwiTW9udGhseSBzdWJzY3JpcHRpb25zIl0sWyJDb25oZcOnYSBvcyBwbGFub3MgZGEgR0FJQSBORU1JU0lTLiIsIkRpc2NvdmVyIHRoZSBHQUlBIE5FTUlTSVMgcGxhbnMuIl0sClsiUGxhbm8gcmVjb3JyZW50ZSDigKIgTGltaXRlcyBtZW5zYWlzIGRlZmluaWRvcyIsIlJlY3VycmluZyBwbGFuIOKAoiBEZWZpbmVkIG1vbnRobHkgbGltaXRzIl0sClsiSWRlYWwgcGFyYSBpbmljaWFyIG5hIHBsYXRhZm9ybWEgc2VtIGN1c3RvIG1lbnNhbC4iLCJJZGVhbCB0byBzdGFydCBvbiB0aGUgcGxhdGZvcm0gd2l0aCBubyBtb250aGx5IGNvc3QuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMSBtYXJjYSBlIGF0w6kgNTAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciAxIGJyYW5kIGFuZCB1cCB0byA1MCBjYWxscy9kYXkuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMiBtYXJjYXMgZSBhdMOpIDE1MCBjaGFtYWRhcy9kaWEuIiwiRGFpbHkgY2FwYWNpdHkgZm9yIDIgYnJhbmRzIGFuZCB1cCB0byAxNTAgY2FsbHMvZGF5LiJdLApbIkNhcGFjaWRhZGUgZGnDoXJpYSBwYXJhIDUgbWFyY2FzIGUgYXTDqSA0MDAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciA1IGJyYW5kcyBhbmQgdXAgdG8gNDAwIGNhbGxzL2RheS4iXSwKWyJQTEFOTyBFTSBERVNUQVFVRSIsIkZFQVRVUkVEIFBMQU4iXSxbIm1hcmNhKHMpIiwiYnJhbmQocykiXSxbImNhbmFsKGlzKSIsImNoYW5uZWwocykiXSxbImNoYW1hZGFzL2RpYSIsImNhbGxzL2RheSJdLApbInRhcmVmYXMiLCJ0YXNrcyJdLFsibWFyY2FzIiwiYnJhbmRzIl0sWyJjYW5haXMiLCJjaGFubmVscyJdLApbIlNldSBhbWJpZW50ZSBkZSB0cmFiYWxobyIsIllvdXIgd29ya3NwYWNlIl0sWyJBY29tcGFuaGUgc2V1cyBwcm9qZXRvcyBlbSB0ZW1wbyByZWFsLCBlbnZpZSBicmllZmluZ3MgZXN0cnV0dXJhZG9zLCBiYWl4ZSBlbnRyZWdhcyBaSVAgdmVyaWZpY2FkYXMgZSBjb250ZSBjb20gc3Vwb3J0ZSBjb250w61udW8uIiwiVHJhY2sgeW91ciBwcm9qZWN0cyBpbiByZWFsIHRpbWUsIHNlbmQgc3RydWN0dXJlZCBicmllZmluZ3MsIGRvd25sb2FkIHZlcmlmaWVkIFpJUCBkZWxpdmVyaWVzIGFuZCBnZXQgY29udGludW91cyBzdXBwb3J0LiJdLApbIlBhaW5lbCBjb250w61udW8gZW0gbcO6bHRpcGxhcyBhYmFzIiwiQ29udGludW91cyBtdWx0aS10YWIgZGFzaGJvYXJkIl0sWyJCcmllZmluZ3MgdmVyc2lvbmFkb3MgZSBwYWNvdGVzIFpJUCBhdWRpdGFkb3MiLCJWZXJzaW9uZWQgYnJpZWZpbmdzIGFuZCBhdWRpdGVkIFpJUCBwYWNrYWdlcyJdLApbIldvcmtzcGFjZSBkZWRpY2FkbyBlIHN1cG9ydGUgaW50ZWxpZ2VudGUgMjQvNyIsIkRlZGljYXRlZCB3b3Jrc3BhY2UgYW5kIGludGVsbGlnZW50IDI0Lzcgc3VwcG9ydCJdLFsiQmVtLXZpbmRvIMOgIEdBSUEiLCJXZWxjb21lIHRvIEdBSUEiXSwKWyJFbnRyZSBjb20gbyBlLW1haWwgZGEgc3VhIGNvbnRhIHZlcmlmaWNhZGEuIiwiU2lnbiBpbiB3aXRoIHlvdXIgdmVyaWZpZWQgYWNjb3VudCBlbWFpbC4iXSxbIlNlbmhhIiwiUGFzc3dvcmQiXSxbIkVudHJhciBuYSBtaW5oYSBjb250YSIsIlNpZ24gaW4gdG8gbXkgYWNjb3VudCJdLApbIkNvbmZpcm1hciBlLW1haWwiLCJDb25maXJtIGVtYWlsIl0sWyJDYXTDoWxvZ28gZSBjb250cmF0YcOnw6NvIiwiQ2F0YWxvZyBhbmQgaGlyaW5nIl0sWyJSZXN1bW8gZGEgc3VhIGNvbnRhIiwiWW91ciBhY2NvdW50IHN1bW1hcnkiXSwKWyJDaGFtYWRvcyBhYmVydG9zIiwiT3BlbiB0aWNrZXRzIl0sWyJBdHVhbGl6YXIgZGFkb3MiLCJVcGRhdGUgZGV0YWlscyJdLFsiQ29udHJhdGFyIG5vdm8gc2VydmnDp28iLCJIaXJlIGEgbmV3IHNlcnZpY2UiXSwKWyJBYnJpciBHQUlBIFRBWCAoVHJpYnV0w6FyaW8pIiwiT3BlbiBHQUlBIFRBWCAoVGF4KSJdLFsiQWJyaXIgUGFuZG9yYSBPbmUiLCJPcGVuIFBhbmRvcmEgT25lIl0sClsiR0FJQSBUQVgg4oCUIEludGVsaWfDqm5jaWEgVHJpYnV0w6FyaWEgKENCUyDCtyBJQlMgwrcgSVMpIiwiR0FJQSBUQVgg4oCUIFRheCBJbnRlbGxpZ2VuY2UgKENCUyDCtyBJQlMgwrcgSVMpIl0sClsiQ2FsY3VsYWRvcmEgZG8gUmVnaW1lIFJlZ3VsYXIgZGEgUmVmb3JtYSBUcmlidXTDoXJpYSwgYXVkaXRvcmlhIGVtIGxvdGUgZGUgWE1MIE5GLWUgbW9kZWxvIDU1LCByZXZpc8OjbyBodW1hbmEgcmFzdHJlw6F2ZWwsIGdlc3TDo28gbXVsdGktQ05QSiBlIGRvc3Npw6pzIFBERi4iLCJUYXggUmVmb3JtIFJlZ3VsYXIgUmVnaW1lIGNhbGN1bGF0b3IsIGJhdGNoIE5GLWUgWE1MIG1vZGVsIDU1IGF1ZGl0aW5nLCB0cmFjZWFibGUgaHVtYW4gcmV2aWV3LCBtdWx0aS1DTlBKIG1hbmFnZW1lbnQgYW5kIFBERiBkb3NzaWVycy4iXSwKWyJBY2Vzc2FyIFdvcmtzcGFjZSBUcmlidXTDoXJpbyIsIkFjY2VzcyBUYXggV29ya3NwYWNlIl0sWyJWZXIgUGxhbm9zIEdBSUEgVEFYIiwiU2VlIEdBSUEgVEFYIFBsYW5zIl0sClsiQmFzZWFkbyBubyBtb3RvciBvcGVuLXNvdXJjZSBkYSBSZWNlaXRhIEZlZGVyYWwgKExpY2Vuw6dhIE1JVCksIG7Do28gaG9tb2xvZ2FkbyBwZWxhIFJGQi4iLCJCYXNlZCBvbiBSZWNlaXRhIEZlZGVyYWwncyBvcGVuLXNvdXJjZSBlbmdpbmUgKE1JVCBMaWNlbnNlKSwgbm90IGNlcnRpZmllZCBieSBSRkIuIl0sClsiQ29uc29sZSBkZSBDaGF0IElBIGVtIFRlbXBvIFJlYWwiLCJSZWFsLVRpbWUgQUkgQ2hhdCBDb25zb2xlIl0sWyJDaGF0IGxpYmVyYWRvIGF1dG9tYXRpY2FtZW50ZSBhcMOzcyBvIGNhZGFzdHJvIHBhcmEgdGlyYXIgZMO6dmlkYXMsIHNpbXVsYXIgY2Vuw6FyaW9zIGUgcGxhbmVqYXIgc2V1IHByb2pldG8uIiwiQ2hhdCBpcyBhdXRvbWF0aWNhbGx5IHVubG9ja2VkIGFmdGVyIHNpZ24tdXAgdG8gYXNrIHF1ZXN0aW9ucywgc2ltdWxhdGUgc2NlbmFyaW9zIGFuZCBwbGFuIHlvdXIgcHJvamVjdC4iXSwKWyJDaGF0IExpYmVyYWRvIOKAoiBFbnRyZWdhIGFww7NzIFBhZ2FtZW50byIsIkNoYXQgVW5sb2NrZWQg4oCiIERlbGl2ZXJ5IGFmdGVyIFBheW1lbnQiXSxbIkdVQVJESUFOIMK3IENoYXQgY29uc3VsdGl2byBlbSB0ZW1wbyByZWFsIiwiR1VBUkRJQU4gwrcgUmVhbC10aW1lIGFkdmlzb3J5IGNoYXQiXSwKWyJTdWEgbWVuc2FnZW0gcGFyYSBhIElBIiwiWW91ciBtZXNzYWdlIHRvIHRoZSBBSSJdLFsiQ29udmVyc2FyIGNvbSBBZ2VudGUgSUEiLCJDaGF0IHdpdGggQUkgQWdlbnQiXSxbIkxpbXBhciBjb252ZXJzYSIsIkNsZWFyIGNvbnZlcnNhdGlvbiJdLApbIkFzc2luYXR1cmEgJiBXb3Jrc3BhY2UgT3BlcmFjaW9uYWwiLCJTdWJzY3JpcHRpb24gJiBPcGVyYXRpb25hbCBXb3Jrc3BhY2UiXSxbIkNhcnJlZ2FuZG8gZGFkb3MgZGEgYXNzaW5hdHVyYS4uLiIsIkxvYWRpbmcgc3Vic2NyaXB0aW9uIGRhdGEuLi4iXSwKWyJNYXJjYXMiLCJCcmFuZHMiXSxbIkNhbmFpcyIsIkNoYW5uZWxzIl0sWyJUYXJlZmFzIG5vIGNpY2xvIiwiVGFza3MgaW4gY3ljbGUiXSxbIlJlY3Vyc28gbm8gd29ya3NwYWNlIiwiV29ya3NwYWNlIHJlc291cmNlIl0sClsiTm9tZSAvIGlkZW50aWZpY2Fkb3IiLCJOYW1lIC8gaWRlbnRpZmllciJdLFsiQ3JpYXIgbm8gd29ya3NwYWNlIiwiQ3JlYXRlIGluIHdvcmtzcGFjZSJdLFsiTWluaGFzIGVudHJlZ2FzIiwiTXkgZGVsaXZlcmllcyJdLApbIkRvd25sb2FkcyBwcml2YWRvcyB2YWxpZGFkb3MgcG9yIHNlc3PDo28sIHRpdHVsYXJpZGFkZSwgZ3JhbnQgYXRpdm8gZSBpbnRlZ3JpZGFkZSBTSEEtMjU2LiIsIlByaXZhdGUgZG93bmxvYWRzIHZhbGlkYXRlZCBieSBzZXNzaW9uLCBvd25lcnNoaXAsIGFjdGl2ZSBncmFudCBhbmQgU0hBLTI1NiBpbnRlZ3JpdHkuIl0sClsiQ29uc3VsdGFyIGFycXVpdm9zIGRpc3BvbsOtdmVpcyIsIkNoZWNrIGF2YWlsYWJsZSBmaWxlcyJdLFsiTWV1cyBwZWRpZG9zIGUgYnJpZWZpbmdzIiwiTXkgb3JkZXJzIGFuZCBicmllZmluZ3MiXSwKWyJBY29tcGFuaGUgY2FkYSBldGFwYTogcGFnYW1lbnRvLCBicmllZmluZyB2ZXJzaW9uYWRvLCBwcm9kdcOnw6NvLCByZXZpc8OjbyBlZGl0b3JpYWwgZSBlbnRyZWdhIGZpbmFsLiIsIlRyYWNrIGV2ZXJ5IHN0ZXA6IHBheW1lbnQsIHZlcnNpb25lZCBicmllZmluZywgcHJvZHVjdGlvbiwgZWRpdG9yaWFsIHJldmlldyBhbmQgZmluYWwgZGVsaXZlcnkuIl0sClsiQXR1YWxpemFyIHBlZGlkb3MiLCJSZWZyZXNoIG9yZGVycyJdLFsiRW52aWFyIG91IGF0dWFsaXphciBicmllZmluZyIsIlNlbmQgb3IgdXBkYXRlIGJyaWVmaW5nIl0sWyJQZWRpZG8gZWxlZ8OtdmVsIiwiRWxpZ2libGUgb3JkZXIiXSwKWyJNYXJjYSAvIFTDrXR1bG8gZG8gcHJvamV0byIsIkJyYW5kIC8gUHJvamVjdCB0aXRsZSJdLFsiUMO6YmxpY28tYWx2byBlIGNvbnRleHRvIiwiVGFyZ2V0IGF1ZGllbmNlIGFuZCBjb250ZXh0Il0sClsiT2JqZXRpdm8gZSByZXF1aXNpdG9zIGRldGFsaGFkb3MiLCJHb2FsIGFuZCBkZXRhaWxlZCByZXF1aXJlbWVudHMiXSxbIkl0ZW5zIHJlYWlzIGRvIHByb2pldG8iLCJSZWFsIHByb2plY3QgaXRlbXMiXSwKWyJBbmV4byBkZSByZWZlcsOqbmNpYSBvcGNpb25hbCIsIk9wdGlvbmFsIHJlZmVyZW5jZSBhdHRhY2htZW50Il0sWyJFbnZpYXIgYnJpZWZpbmcgcGFyYSBwcm9kdcOnw6NvIiwiU2VuZCBicmllZmluZyB0byBwcm9kdWN0aW9uIl0sClsiVmluY3VsYXIgcGVkaWRvIGluaWNpYWRvIGFudGVzIGRvIGxvZ2luIiwiTGluayBhbiBvcmRlciBzdGFydGVkIGJlZm9yZSBzaWduLWluIl0sWyJSZWZlcsOqbmNpYSBkbyBwZWRpZG8iLCJPcmRlciByZWZlcmVuY2UiXSwKWyJUb2tlbiBkZSBjb21wcm92YcOnw6NvIGRvIHBlZGlkbyIsIk9yZGVyIHByb29mIHRva2VuIl0sWyJDb21wcm92YXIgdGl0dWxhcmlkYWRlIGUgdmluY3VsYXIiLCJQcm92ZSBvd25lcnNoaXAgYW5kIGxpbmsiXSwKWyJNZXVzIHByb2pldG9zIGUgY2hhbWFkb3MiLCJNeSBwcm9qZWN0cyBhbmQgdGlja2V0cyJdLFsiQ29uc3VsdGFyIHByb2pldG9zIiwiQ2hlY2sgcHJvamVjdHMiXSxbIlByb2pldG8iLCJQcm9qZWN0Il0sClsiQXNzdW50byIsIlN1YmplY3QiXSxbIkRlc2NyacOnw6NvIiwiRGVzY3JpcHRpb24iXSxbIkFicmlyIGNoYW1hZG8iLCJPcGVuIHRpY2tldCJdLFsiU2FpciBkYSBjb250YSIsIlNpZ24gb3V0IG9mIGFjY291bnQiXSwKWyJFeHBvcnRlIG9zIGRhZG9zIGRhIHN1YSBjb250YSBvdSBleGNsdWEgc3VhIGNvbnRhIGRlZmluaXRpdmFtZW50ZS4gUmVnaXN0cm9zIGRlIHBhZ2FtZW50byBlIGF1ZGl0b3JpYSBzw6NvIHJldGlkb3MgcG9yIG9icmlnYcOnw6NvIGxlZ2FsLiIsIkV4cG9ydCB5b3VyIGFjY291bnQgZGF0YSBvciBwZXJtYW5lbnRseSBkZWxldGUgeW91ciBhY2NvdW50LiBQYXltZW50IGFuZCBhdWRpdCByZWNvcmRzIGFyZSByZXRhaW5lZCBhcyBsZWdhbGx5IHJlcXVpcmVkLiJdLApbIkV4cG9ydGFyIG1ldXMgZGFkb3MgKEpTT04pIiwiRXhwb3J0IG15IGRhdGEgKEpTT04pIl0sWyJFeGNsdWlyIG1pbmhhIGNvbnRhIGRlZmluaXRpdmFtZW50ZSIsIlBlcm1hbmVudGx5IGRlbGV0ZSBteSBhY2NvdW50Il0sClsiQ8OpcmVicm8gZGlnaXRhbCBkYSBzdWEgZW1wcmVzYSIsIllvdXIgY29tcGFueSdzIGRpZ2l0YWwgYnJhaW4iXSxbIkFjZXNzbyBBZG1pbmlzdHJhdGl2byIsIkFkbWluIEFjY2VzcyJdLFsiRmFsZSBjb20gYSBHQUlBIiwiVGFsayB0byBHQUlBIl0sClsiU2VydmnDp29zIERpZ2l0YWlzIiwiRGlnaXRhbCBTZXJ2aWNlcyJdLFsiQXV0b21hw6fDo28gZSBJQSIsIkF1dG9tYXRpb24gYW5kIEFJIl0sWyJEZXNlbnZvbHZpbWVudG8iLCJEZXZlbG9wbWVudCJdLApbIk1hcmtldGluZyBlIENvbnRlw7pkbyIsIk1hcmtldGluZyBhbmQgQ29udGVudCJdLFsiQWdlbnRlcyAyNC83IiwiMjQvNyBBZ2VudHMiXSxbIkFzc2luYXR1cmFzIGUgU2VydmnDp29zIiwiU3Vic2NyaXB0aW9ucyBhbmQgU2VydmljZXMiXSwKWyJQbGFub3MgbWVuc2FpcyIsIk1vbnRobHkgcGxhbnMiXSxbIlZlciBwbGFub3MgZSBzZXJ2acOnb3MiLCJTZWUgcGxhbnMgYW5kIHNlcnZpY2VzIl0sWyJBY2Vzc28gcsOhcGlkbyIsIlF1aWNrIGFjY2VzcyJdLApbIlByaXZhY2lkYWRlIChMR1BEKSIsIlByaXZhY3kgKExHUEQpIl0sWyJDb252ZXJzYcOnw6NvIHBvciB2b3oiLCJWb2ljZSBjb252ZXJzYXRpb24iXSxbIkdlcmHDp8OjbyBkZSBpbWFnZW5zIiwiSW1hZ2UgZ2VuZXJhdGlvbiJdLApbIkNPTlZFUlNBUyIsIkNPTlZFUlNBVElPTlMiXSxbIk5vdmEgY29udmVyc2EiLCJOZXcgY29udmVyc2F0aW9uIl0sWyJBRE1JTklTVFJBw4fDg08gTUVTVFJFIiwiTUFTVEVSIEFETUlOSVNUUkFUSU9OIl0sClsiU2VndXJhbsOnYSBlIGF1ZGl0b3JpYSIsIlNlY3VyaXR5IGFuZCBhdWRpdCJdLFsiRUNPU1NJU1RFTUEgR0FJQSIsIkdBSUEgRUNPU1lTVEVNIl0sWyJQbGFub3MgU3R1ZGlvICYgQXNzaW5hdHVyYXMiLCJTdHVkaW8gUGxhbnMgJiBTdWJzY3JpcHRpb25zIl0sClsiRXhwZXJpw6puY2lhIDNEIiwiM0QgRXhwZXJpZW5jZSJdLFsiUHJvY2Vzc2FtZW50byBsb2NhbCIsIkxvY2FsIHByb2Nlc3NpbmciXSxbIlZlcmlmaWNhbmRvIGFjZXNzby4uLiIsIkNoZWNraW5nIGFjY2Vzcy4uLiJdLApbIkludGVsaWfDqm5jaWEgYXJ0aWZpY2lhbCIsIkFydGlmaWNpYWwgaW50ZWxsaWdlbmNlIl0sWyJTZXNzw6NvIHByb3RlZ2lkYSIsIlByb3RlY3RlZCBzZXNzaW9uIl0sWyJDb25lY3RhbmRvIiwiQ29ubmVjdGluZyJdLApbIkNvbW8gcG9zc28gYWp1ZGFyPyIsIkhvdyBjYW4gSSBoZWxwPyJdLFsiQ29udmVyc2UgbmF0dXJhbG1lbnRlLCBnZXJlIGPDs2RpZ28gZW0gc2FuZGJveCBzZWd1cm8gY29tIERldmVsb3BlciBDb3JlIGUgcGxhbmVqZSBhcnF1aXRldHVyYXMgY29tIEFudGlncmF2aXR5LiIsIkNoYXQgbmF0dXJhbGx5LCBnZW5lcmF0ZSBjb2RlIGluIGEgc2VjdXJlIHNhbmRib3ggd2l0aCBEZXZlbG9wZXIgQ29yZSBhbmQgcGxhbiBhcmNoaXRlY3R1cmVzIHdpdGggQW50aWdyYXZpdHkuIl0sClsiT3JnYW5pemFyIHVtYSBpZGVpYSIsIk9yZ2FuaXplIGFuIGlkZWEiXSxbIlRyYW5zZm9ybWUgdW1hIGlkZWlhIGVtIHByw7N4aW1vcyBwYXNzb3MuIiwiVHVybiBhbiBpZGVhIGludG8gbmV4dCBzdGVwcy4iXSwKWyJFbnRlbmRlciBhbGdvIGNvbXBsZXhvIiwiVW5kZXJzdGFuZCBzb21ldGhpbmcgY29tcGxleCJdLFsiRXhwbGljYcOnw7VlcyBjbGFyYXMgZSBleGVtcGxvcyDDunRlaXMuIiwiQ2xlYXIgZXhwbGFuYXRpb25zIGFuZCB1c2VmdWwgZXhhbXBsZXMuIl0sClsiUHJvamV0b3MgJiBDw7NkaWdvIiwiUHJvamVjdHMgJiBDb2RlIl0sWyJVc2UgRGV2ZWxvcGVyIENvcmUgb3UgQW50aWdyYXZpdHkgbm8gc2V1IHdvcmtzcGFjZS4iLCJVc2UgRGV2ZWxvcGVyIENvcmUgb3IgQW50aWdyYXZpdHkgaW4geW91ciB3b3Jrc3BhY2UuIl0sClsiRXhlY3XDp8OjbyBlbSBUZW1wbyBSZWFsIChTdHJlYW1pbmcgKyBUZXJtaW5hbCArIFZpc8OjbykiLCJSZWFsLVRpbWUgRXhlY3V0aW9uIChTdHJlYW1pbmcgKyBUZXJtaW5hbCArIFZpc2lvbikiXSwKWyJQcm9udG8gbm8gc2FuZGJveCIsIlJlYWR5IGluIHRoZSBzYW5kYm94Il0sWyJJbmljaWFyIFVidW50dSBTYW5kYm94IiwiU3RhcnQgVWJ1bnR1IFNhbmRib3giXSxbIkVuY2VycmFyIiwiU3RvcCJdLApbIkNhcHR1cmFyIFRlbGEiLCJDYXB0dXJlIFNjcmVlbiJdLFsiQWJyaXIgVGVybWluYWwiLCJPcGVuIFRlcm1pbmFsIl0sWyJBYnJpciBDaHJvbWUiLCJPcGVuIENocm9tZSJdLFsiRGVza3RvcCBwYXJhZG8iLCJEZXNrdG9wIHN0b3BwZWQiXSwKWyJFbnZpYXIgVGV4dG8iLCJTZW5kIFRleHQiXSxbIlZhbGlkYW5kbyBzdWEgc2Vzc8Ojby4uLiIsIlZhbGlkYXRpbmcgeW91ciBzZXNzaW9uLi4uIl0sWyJTZW0gcHJvamV0byBzZWxlY2lvbmFkbyIsIk5vIHByb2plY3Qgc2VsZWN0ZWQiXSwKWyJWb3oiLCJWb2ljZSJdLFsiVGVybW9zIGRlIFVzbyAmIFBvbMOtdGljYSBkZSBQcml2YWNpZGFkZSAoTEdQRC9DREMpIiwiVGVybXMgb2YgVXNlICYgUHJpdmFjeSBQb2xpY3kgKExHUEQvQ0RDKSJdLApbIlRvcXVlIG5vIG9yYmUgcGFyYSBmYWxhciIsIlRhcCB0aGUgb3JiIHRvIHNwZWFrIl0sWyIxMCBncsOhdGlzIiwiMTAgZnJlZSJdLFsiVGVzdGFyIiwiVGVzdCJdLFsiUHJvbW92ZXIiLCJQcm9tb3RlIl0sWyJQYXJhciBFeGVjdcOnw6NvIiwiU3RvcCBFeGVjdXRpb24iXSwKWyJBZ2VudGUgSUEiLCJBSSBBZ2VudCJdLFsiQXRlbmRpbWVudG8gZW0gVGVtcG8gUmVhbCIsIlJlYWwtVGltZSBTdXBwb3J0Il0sWyJRdWFsaWZpY2HDp8OjbyAmIEVzY29wbyIsIlF1YWxpZmljYXRpb24gJiBTY29wZSJdLApbIlBsYW5vcyAmIFByb3Bvc3RhIENvbWVyY2lhbCIsIlBsYW5zICYgQ29tbWVyY2lhbCBQcm9wb3NhbCJdLFsiUmV2aXPDo28gJiBRQSIsIlJldmlldyAmIFFBIl0sWyJFZGl0b3JpYWwgJiBEZXNpZ24iLCJFZGl0b3JpYWwgJiBEZXNpZ24iXSwKWyJBcnF1aXRldHVyYSAmIEPDs2RpZ28iLCJBcmNoaXRlY3R1cmUgJiBDb2RlIl0sWyJJbnRlbGlnw6puY2lhIFRyaWJ1dMOhcmlhIChDQlMvSUJTL0lTIGUgTkYtZSkiLCJUYXggSW50ZWxsaWdlbmNlIChDQlMvSUJTL0lTIGFuZCBORi1lKSJdLApbIk9sw6EhIFN1YSBjb250YSBqw6EgZXN0w6EgbGliZXJhZGEgcGFyYSBjb252ZXJzYXIgZW0gdGVtcG8gcmVhbCBjb20gbm9zc29zIGFnZW50ZXMgSUEiLCJIZWxsbyEgWW91ciBhY2NvdW50IGlzIGFscmVhZHkgdW5sb2NrZWQgdG8gY2hhdCBpbiByZWFsIHRpbWUgd2l0aCBvdXIgQUkgYWdlbnRzIl0sClsiQSBleGVjdcOnw6NvIGUgZW50cmVnYSBkZSBwcm9qZXRvcyBvdSBhdWRpdG9yaWFzIGZpc2NhaXMgY29tZcOnYW0gYXNzaW0gcXVlIG8gcGFnYW1lbnRvIGZvciBjb25maXJtYWRvLiIsIlByb2plY3QgZXhlY3V0aW9uIGFuZCBkZWxpdmVyeSBvciB0YXggYXVkaXRzIGJlZ2luIGFzIHNvb24gYXMgcGF5bWVudCBpcyBjb25maXJtZWQuIl0sClsiUmVncmEgdHJhbnNwYXJlbnRlOiBhIGNvbnZlcnNhIGNvbnN1bHRpdmEgY29tIGEgSUEgw6kgbGl2cmUgYXDDs3MgbyBjYWRhc3RybzsgZW50cmVnYXMgdMOpY25pY2FzLCBkb3dubG9hZHMgWklQLCBjcsOpZGl0b3MgZGUgd29ya3NwYWNlIGUgYXVkaXRvcmlhcyBYTUwvUERGIHPDo28gbGliZXJhZG9zIGFww7NzIGNvbmZpcm1hw6fDo28gZG8gcGFnYW1lbnRvLiIsIlRyYW5zcGFyZW50IHJ1bGU6IGFkdmlzb3J5IEFJIGNoYXQgaXMgZnJlZSBhZnRlciBzaWduLXVwOyB0ZWNobmljYWwgZGVsaXZlcmllcywgWklQIGRvd25sb2Fkcywgd29ya3NwYWNlIGNyZWRpdHMgYW5kIFhNTC9QREYgYXVkaXRzIGFyZSB1bmxvY2tlZCBhZnRlciBwYXltZW50IGNvbmZpcm1hdGlvbi4iXSwKWyJEZXZlbG9wZXIgQ29yZSAmIEFudGlncmF2aXR5IGVtIG1vZG8gdXN1w6FyaW8gbsOjbyBhbHRlcmFtIHNlcnZpZG9yZXMuIiwiRGV2ZWxvcGVyIENvcmUgJiBBbnRpZ3Jhdml0eSBpbiB1c2VyIG1vZGUgZG8gbm90IGNoYW5nZSBzZXJ2ZXJzLiJdLApbIlN0dWRpbzogNDAwL2RpYSDCtyBHQUlBIFRBWCBwYWdvOiAzMDAvZGlhIHJvYnVzdG9zLiIsIlN0dWRpbzogNDAwL2RheSDCtyBQYWlkIEdBSUEgVEFYOiAzMDAvZGF5IHJvYnVzdC4iXSwKWyJwYWdhbWVudG8gw7puaWNvIiwib25lLXRpbWUgcGF5bWVudCJdLFsiQXNzaW5lIGNvbSBTdHJpcGUiLCJTdWJzY3JpYmUgd2l0aCBTdHJpcGUiXSxbIkFzc2luYXIgY29tIFN0cmlwZSIsIlN1YnNjcmliZSB3aXRoIFN0cmlwZSJdLApbIkFzc2luZSBwZWxvIE1lcmNhZG8gUGFnbyIsIlN1YnNjcmliZSB2aWEgTWVyY2FkbyBQYWdvIl0sWyJDb250cmF0YcOnw6NvIGluZGl2aWR1YWwiLCJJbmRpdmlkdWFsIGhpcmluZyJdLApbIkVzY29wbyBlIHByYXpvIGEgY29uZmlybWFyIiwiU2NvcGUgYW5kIGRlYWRsaW5lIHRvIGNvbmZpcm0iXSxbIkVudHJlZ2EgZWRpdG9yaWFsIGFzc2lzdGlkYSIsIkFzc2lzdGVkIGVkaXRvcmlhbCBkZWxpdmVyeSJdLApbIkJyaWVmaW5nIGFww7NzIGNvbmZpcm1hw6fDo28iLCJCcmllZmluZyBhZnRlciBjb25maXJtYXRpb24iXSxbIlNvbHXDp8O1ZXMgaW5kaXZpZHVhaXMsIHNlbSBtZW5zYWxpZGFkZS4iLCJJbmRpdmlkdWFsIHNvbHV0aW9ucywgbm8gbW9udGhseSBmZWUuIl0sClsiQ29tcGFyZSBvcyBwbGFub3MgbWVuc2FpcyBkYSBHQUlBIE5FTUlTSVMuIiwiQ29tcGFyZSBHQUlBIE5FTUlTSVMgbW9udGhseSBwbGFucy4iXSxbIkxpbWl0ZXMgbWVuc2FpcyBjbGFyb3MiLCJDbGVhciBtb250aGx5IGxpbWl0cyJdLApbIklkZWFsIHBhcmEgY29tZcOnYXIgY29tIGN1c3RvIG1lbnNhbCB6ZXJvLiIsIklkZWFsIHRvIGdldCBzdGFydGVkIHdpdGggemVybyBtb250aGx5IGNvc3QuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMSBtYXJjYSBlIGF0w6kgNTAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciAxIGJyYW5kIGFuZCB1cCB0byA1MCBjYWxscy9kYXkuIl0sClsiQ2FwYWNpZGFkZSBkacOhcmlhIHBhcmEgMiBtYXJjYXMgZSBhdMOpIDE1MCBjaGFtYWRhcy9kaWEuIiwiRGFpbHkgY2FwYWNpdHkgZm9yIDIgYnJhbmRzIGFuZCB1cCB0byAxNTAgY2FsbHMvZGF5LiJdLApbIkNhcGFjaWRhZGUgZGnDoXJpYSBwYXJhIDUgbWFyY2FzIGUgYXTDqSA0MDAgY2hhbWFkYXMvZGlhLiIsIkRhaWx5IGNhcGFjaXR5IGZvciA1IGJyYW5kcyBhbmQgdXAgdG8gNDAwIGNhbGxzL2RheS4iXSwKWyJNZXUgcGxhbm8iLCJNeSBwbGFuIl0sWyJQbGFub3MgZSBwcmXDp29zIiwiUGxhbnMgYW5kIHByaWNpbmciXSxbIlZlciBwbGFub3MgZSBwcmXDp29zIiwiU2VlIHBsYW5zIGFuZCBwcmljaW5nIl0sWyJQYWluZWwgZG8gQ2xpZW50ZSIsIkNsaWVudCBEYXNoYm9hcmQiXSxbIlNvbHXDp8O1ZXMgcG9yIMOhcmVhIiwiU29sdXRpb25zIGJ5IGFyZWEiXSxbIlBlcmd1bnRhcyBmcmVxdWVudGVzIiwiRnJlcXVlbnRseSBhc2tlZCBxdWVzdGlvbnMiXSxbIlNlcnZpw6dvcyBhdnVsc29zIiwiT25lLW9mZiBzZXJ2aWNlcyJdLFsiTmVuaHVtIHByb2pldG8gYWluZGEuIiwiTm8gcHJvamVjdHMgeWV0LiJdLFsiTmVuaHVtIHByb2pldG8gYWluZGEiLCJObyBwcm9qZWN0cyB5ZXQiXSxbIkV4cG9ydGUgb3MgZGFkb3MgZGEgc3VhIGNvbnRhIGVtIEpTT04iLCJFeHBvcnQgeW91ciBhY2NvdW50IGRhdGEgYXMgSlNPTiJdLFsicmVnaXN0cmFkbyIsInJlZ2lzdGVyZWQiXSxbIk1lc3RyZSBJbGltaXRhZG8iLCJVbmxpbWl0ZWQgTWFzdGVyIl0sWyJEaWdpdGUgc3VhIG1lbnNhZ2VtIiwiVHlwZSB5b3VyIG1lc3NhZ2UiXSxbIkhpc3TDs3JpY28iLCJIaXN0b3J5Il0sWyJNb2RvIENsYXJvIiwiTGlnaHQgTW9kZSJdLFsiTW9kbyBFc2N1cm8iLCJEYXJrIE1vZGUiXSxbIkZhbGFyIGNvbSBhIEdhaWEiLCJUYWxrIHRvIEdhaWEiXSxbIkNvbmZpZ3VyYcOnw7VlcyIsIlNldHRpbmdzIl0sWyJOb3RpZmljYcOnw7VlcyIsIk5vdGlmaWNhdGlvbnMiXSxbIlBlcmZpbCIsIlByb2ZpbGUiXSxbIkluw61jaW8iLCJIb21lIl0sWyJWb2x0YXIiLCJCYWNrIl0sWyJTYWx2YXIiLCJTYXZlIl0sWyJDYW5jZWxhciIsIkNhbmNlbCJdLFsiQ29uZmlybWFyIiwiQ29uZmlybSJdLFsiQ2FycmVnYW5kbyIsIkxvYWRpbmciXSxbIlBsYW5vbyIsIlBsYW4iXSxbIkNvbnRhIiwiQWNjb3VudCJdLFsiU2FpciIsIlNpZ24gb3V0Il0sCl07CmZ1bmN0aW9uIGNhcmRGb3Iobm9kZSl7dmFyIGVsPW5vZGUmJm5vZGUucGFyZW50RWxlbWVudDsKIGZvcih2YXIgaT0wO2k8OCYmZWw7aSsrLGVsPWVsLnBhcmVudEVsZW1lbnQpewogIHZhciBocz1lbC5xdWVyeVNlbGVjdG9yQWxsP2VsLnF1ZXJ5U2VsZWN0b3JBbGwoJ2gxLGgyLGgzLGg0LHN0cm9uZycpOltdOwogIGZvcih2YXIgaGk9MDtoaTxocy5sZW5ndGg7aGkrKyl7dmFyIHQ9aHNbaGldLnRleHRDb250ZW50LnJlcGxhY2UoL1xzKy9nLCcgJykudHJpbSgpOwogICBpZih0JiZ0Lmxlbmd0aDw5MCl7dmFyIGo7CiAgICBmb3Ioaj0wO2o8U0VSVklDRVMubGVuZ3RoO2orKylpZihTRVJWSUNFU1tqXVswXS50ZXN0KHQpKXJldHVybiBTRVJWSUNFU1tqXTsKICAgIGZvcihqPTA7ajxQTEFOUy5sZW5ndGg7aisrKWlmKFBMQU5TW2pdWzBdLnRlc3QodCkpcmV0dXJuIFBMQU5TW2pdO319CiAgaWYoZWwudGV4dENvbnRlbnQmJmVsLnRleHRDb250ZW50Lmxlbmd0aD4zMDAwKWJyZWFrO30KIHJldHVybiBudWxsO30KRElDVC5zb3J0KGZ1bmN0aW9uKGEsYil7cmV0dXJuIGJbMF0ubGVuZ3RoLWFbMF0ubGVuZ3RofSk7CmZ1bmN0aW9uIGVzYyh4KXtyZXR1cm4geC5yZXBsYWNlKC9bLiorP14ke30oKXxbXF1cXF0vZywnXFwkJicpfQpmdW5jdGlvbiB0cih2LGVuKXt2YXIgbGlzdD1lbj9ESUNUOkRJQ1Quc2xpY2UoKS5yZXZlcnNlKCk7bGlzdC5mb3JFYWNoKGZ1bmN0aW9uKGQpe3ZhciBhPWVuP2RbMF06ZFsxXSxiPWVuP2RbMV06ZFswXTt0cnl7dj12LnJlcGxhY2UobmV3IFJlZ0V4cCgnKD88IVtBLVphLXrDgC3DvzAtOV0pJytlc2MoYSkrJyg/IVtBLVphLXrDgC3DvzAtOV0pJywnZycpLGIpfWNhdGNoKGUpe3Y9di5zcGxpdChhKS5qb2luKGIpfX0pO3JldHVybiB2fQp2YXIgT1JJRz1uZXcgV2Vha01hcCgpOwp2YXIgUFJJQ0U9LyhSXCR8VVNcJHxVU0R8QlJMKVxzKlxkezEsM30oPzpbLixdXGR7M30pKig/OlsuLF1cZHsyfSk/L2c7CmZ1bmN0aW9uIGZpeFRleHQoKXtpZighZG9jdW1lbnQuYm9keSlyZXR1cm47CiB2YXIgdz1kb2N1bWVudC5jcmVhdGVUcmVlV2Fsa2VyKGRvY3VtZW50LmJvZHksTm9kZUZpbHRlci5TSE9XX1RFWFQpLG5vZGVzPVtdLG47CiB3aGlsZShuPXcubmV4dE5vZGUoKSl7dmFyIHA9bi5wYXJlbnRFbGVtZW50O2lmKCFwfHwvU0NSSVBUfFNUWUxFfFRFWFRBUkVBLy50ZXN0KHAudGFnTmFtZSl8fHAuY2xvc2VzdCgnI2dhaWEtc2VsZXRvci11bmljbycpKWNvbnRpbnVlO25vZGVzLnB1c2gobik7fQogbm9kZXMuZm9yRWFjaChmdW5jdGlvbihuKXtpZighT1JJRy5oYXMobikpT1JJRy5zZXQobixuLm5vZGVWYWx1ZSk7dmFyIHY9T1JJRy5nZXQobiksbz1uLm5vZGVWYWx1ZTsKICBpZihsYW5nPT09J2VuJyl7dj10cih2LHRydWUpLnJlcGxhY2UoL1BsYW5vbysvZywnUGxhbicpO3Y9di5yZXBsYWNlKC9NZXJjYWRvIFBhZ28vZywnU3RyaXBlJyk7fQogIGVsc2V7dj10cih2LGZhbHNlKS5yZXBsYWNlKC9QbGFub28rL2csJ1BsYW5vJyk7dj12LnJlcGxhY2UoL1xiU3RyaXBlXGIvZywnTWVyY2FkbyBQYWdvJyk7fQogIGlmKFBSSUNFLnRlc3Qodikpe1BSSUNFLmxhc3RJbmRleD0wO3ZhciBjPWNhcmRGb3Iobik7CiAgIGlmKGMpdj12LnJlcGxhY2UoUFJJQ0UsbGFuZz09PSdlbic/KCdVUyQgJytjWzJdKTooJ1IkICcrY1sxXSkpOwogICBlbHNlIGlmKGxhbmc9PT0nZW4nKXY9di5yZXBsYWNlKC9VU1wkXHMqN1wuOTkvZywnVVMkIDkuOTAnKS5yZXBsYWNlKC9VU1wkXHMqMTVcLjk5L2csJ1VTJCAyOS45MCcpLnJlcGxhY2UoL1VTXCRccyoyOVwuOTkvZywnVVMkIDc5LjkwJykucmVwbGFjZSgvVVNcJFxzKjNcLjk5L2csJ1VTJCA1LjkwJykucmVwbGFjZSgvVVNcJFxzKjEyXC45MC9nLCdVUyQgMTQuOTAnKS5yZXBsYWNlKC9VU1wkXHMqN1wuOTAvZywnVVMkIDguOTAnKS5yZXBsYWNlKC9VU1wkXHMqNjk5KD86XC4wMCk/L2csJ1VTJCA3NDkuMDAnKTt9CiAgUFJJQ0UubGFzdEluZGV4PTA7aWYodiE9PW8pbi5ub2RlVmFsdWU9djt9KTsKIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2FbaHJlZl0nKS5mb3JFYWNoKGZ1bmN0aW9uKGEpe3ZhciBoPWEuZ2V0QXR0cmlidXRlKCdocmVmJyl8fCcnOwogIGlmKGxhbmc9PT0ncHQnJiYvYnV5XC5zdHJpcGVcLmNvbS8udGVzdChoKSlhLnNldEF0dHJpYnV0ZSgnaHJlZicsJy9wbGFub3M/bGFuZz1wdCcpOwogIGlmKGxhbmc9PT0nZW4nJiYvbWVyY2Fkb3BhZ28vaS50ZXN0KGgpKXt2YXIgYz1jYXJkRm9yKGEuZmlyc3RDaGlsZHx8YSk7CiAgIGEuc2V0QXR0cmlidXRlKCdocmVmJywoYyYmY1szXSk/KCdodHRwczovL2J1eS5zdHJpcGUuY29tLycrY1szXSsnP2xvY2FsZT1lbicpOicvcGxhbm9zP2xhbmc9ZW4nKTt9CiAgZWxzZSBpZigvXlwvKHBsYW5vc3xhc3NpbmF0dXJhc3xjb250cmF0YXJ8dGF4fGNsaWVudGV8cGFuZG9yYS1vbmV8Y2FkYXN0cm98bG9naW58YWRtaW4pLy50ZXN0KGgpJiYhL2xhbmc9Ly50ZXN0KGgpKQogICBhLnNldEF0dHJpYnV0ZSgnaHJlZicsaCsoaC5pbmRleE9mKCc/Jyk+PTA/JyYnOic/JykrJ2xhbmc9JytsYW5nKTt9KTsKIGlmKGRvY3VtZW50LnRpdGxlKXtpZihsYW5nPT09J2VuJylESUNULmZvckVhY2goZnVuY3Rpb24oZCl7ZG9jdW1lbnQudGl0bGU9ZG9jdW1lbnQudGl0bGUuc3BsaXQoZFswXSkuam9pbihkWzFdKX0pOwogIGVsc2UgRElDVC5zbGljZSgpLnJldmVyc2UoKS5mb3JFYWNoKGZ1bmN0aW9uKGQpe2RvY3VtZW50LnRpdGxlPWRvY3VtZW50LnRpdGxlLnNwbGl0KGRbMV0pLmpvaW4oZFswXSl9KTt9CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdbYXJpYS1sYWJlbF0sW3RpdGxlXSxbcGxhY2Vob2xkZXJdJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBbJ2FyaWEtbGFiZWwnLCd0aXRsZScsJ3BsYWNlaG9sZGVyJ10uZm9yRWFjaChmdW5jdGlvbihhKXt2YXIgcz1lLmdldEF0dHJpYnV0ZShhKTtpZighcylyZXR1cm47CiAgIGlmKGxhbmc9PT0nZW4nKURJQ1QuZm9yRWFjaChmdW5jdGlvbihkKXtzPXMuc3BsaXQoZFswXSkuam9pbihkWzFdKX0pOwogICBlbHNlIERJQ1Quc2xpY2UoKS5yZXZlcnNlKCkuZm9yRWFjaChmdW5jdGlvbihkKXtzPXMuc3BsaXQoZFsxXSkuam9pbihkWzBdKX0pOwogICBlLnNldEF0dHJpYnV0ZShhLHMpfSk7fSk7Cn0KZnVuY3Rpb24gZ28odil7c3RvcmUodik7dmFyIHU9bmV3IFVSTChsb2NhdGlvbi5ocmVmKTt1LnNlYXJjaFBhcmFtcy5zZXQoJ2xhbmcnLHYpO2xvY2F0aW9uLmFzc2lnbih1LnRvU3RyaW5nKCkpO30KZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLGZ1bmN0aW9uKGV2KXsKIHZhciBiPWV2LnRhcmdldC5jbG9zZXN0JiZldi50YXJnZXQuY2xvc2VzdCgnI2dhaWEtc2VsZXRvci11bmljbyBidXR0b25bZGF0YS1sXScpOwogaWYoIWImJmV2LnRhcmdldC5jbG9zZXN0KXt2YXIgcj1ldi50YXJnZXQuY2xvc2VzdCgnYnV0dG9uLGEsW3JvbGU9YnV0dG9uXScpOwogIGlmKHImJiFyLmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28nKSl7dmFyIHQ9KHIudGV4dENvbnRlbnR8fCcnKS50cmltKCkudG9VcHBlckNhc2UoKTsKICAgdmFyIGRsPXIuZ2V0QXR0cmlidXRlJiYgKHIuZ2V0QXR0cmlidXRlKCdkYXRhLWxhbmcnKXx8ci5nZXRBdHRyaWJ1dGUoJ2RhdGEtbCcpKTsKICAgaWYoZGw9PT0ncHQnfHxkbD09PSdlbicpYj17Z2V0QXR0cmlidXRlOmZ1bmN0aW9uKCl7cmV0dXJuIGRsfX07CiAgIGVsc2UgaWYodD09PSdQVCd8fHQ9PT0nRU4nKWI9e2dldEF0dHJpYnV0ZTpmdW5jdGlvbigpe3JldHVybiB0LnRvTG93ZXJDYXNlKCl9fTt9fQogaWYoYil7ZXYucHJldmVudERlZmF1bHQoKTtldi5zdG9wUHJvcGFnYXRpb24oKTtldi5zdG9wSW1tZWRpYXRlUHJvcGFnYXRpb24oKTtnbyhiLmdldEF0dHJpYnV0ZSgnZGF0YS1sJykpO319LHRydWUpOwpmdW5jdGlvbiBzZWxlY3Rvcigpe2lmKCFkb2N1bWVudC5ib2R5KXJldHVybjsKIHZhciBzPWRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnYWlhLXNlbGV0b3ItdW5pY28nKTsKIGlmKCFzKXtzPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO3MuaWQ9J2dhaWEtc2VsZXRvci11bmljbyc7ZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChzKTt9CiBpZighcy5xdWVyeVNlbGVjdG9yKCdidXR0b25bZGF0YS1sXScpKXMuaW5uZXJIVE1MPSc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgZGF0YS1sPSJwdCI+UFQ8L2J1dHRvbj48c3Bhbj58PC9zcGFuPjxidXR0b24gdHlwZT0iYnV0dG9uIiBkYXRhLWw9ImVuIj5FTjwvYnV0dG9uPic7CiB2YXIgcGF0aD1sb2NhdGlvbi5wYXRobmFtZSxob21lPShwYXRoPT09Jy8nfHxwYXRoPT09Jy9pbmRleC5odG1sJykscGFuPS9wYW5kb3JhLy50ZXN0KHBhdGgpOwogdmFyIHRvcD1ob21lPycxMTJweCc6KHBhbj8nNzZweCc6JzEycHgnKTsKIHMuc3R5bGUuY3NzVGV4dD0ncG9zaXRpb246Zml4ZWQhaW1wb3J0YW50O3RvcDonK3RvcCsnIWltcG9ydGFudDtyaWdodDoxMnB4IWltcG9ydGFudDt6LWluZGV4OjIxNDc0ODMwMDAhaW1wb3J0YW50O2Rpc3BsYXk6ZmxleCFpbXBvcnRhbnQ7dmlzaWJpbGl0eTp2aXNpYmxlIWltcG9ydGFudDtvcGFjaXR5OjEhaW1wb3J0YW50O3BvaW50ZXItZXZlbnRzOmF1dG8haW1wb3J0YW50O2FsaWduLWl0ZW1zOmNlbnRlcjtmbGV4LXdyYXA6bm93cmFwIWltcG9ydGFudDt3aGl0ZS1zcGFjZTpub3dyYXAhaW1wb3J0YW50O21pbi13aWR0aDoxMDRweCFpbXBvcnRhbnQ7d2lkdGg6YXV0byFpbXBvcnRhbnQ7bWF4LXdpZHRoOm5vbmUhaW1wb3J0YW50O2dhcDoycHg7YmFja2dyb3VuZDpyZ2JhKDEwLDE0LDI0LC45Nik7Y29sb3I6I2ZmZjtib3JkZXI6MXB4IHNvbGlkIHJnYmEoMjU1LDI1NSwyNTUsLjQpO2JvcmRlci1yYWRpdXM6OTk5cHg7cGFkZGluZzozcHggNnB4O2ZvbnQ6NjAwIDEzcHggc3lzdGVtLXVpJzsKIHMucmVtb3ZlQXR0cmlidXRlKCdhcmlhLWhpZGRlbicpO2lmKGRvY3VtZW50LmJvZHkubGFzdENoaWxkIT09cylkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKHMpOwogcy5xdWVyeVNlbGVjdG9yQWxsKCdidXR0b24nKS5mb3JFYWNoKGZ1bmN0aW9uKGIpe3ZhciBvbj1iLmdldEF0dHJpYnV0ZSgnZGF0YS1sJyk9PT1sYW5nOwogIGIuc3R5bGUuY3NzVGV4dD0nYm9yZGVyOjA7Ym9yZGVyLXJhZGl1czo5OTlweDttaW4td2lkdGg6MzhweCFpbXBvcnRhbnQ7bWluLWhlaWdodDoyOHB4O3doaXRlLXNwYWNlOm5vd3JhcCFpbXBvcnRhbnQ7ZmxleDpub25lIWltcG9ydGFudDtjdXJzb3I6cG9pbnRlcjtwb2ludGVyLWV2ZW50czphdXRvIWltcG9ydGFudDtkaXNwbGF5OmlubGluZS1ibG9jayFpbXBvcnRhbnQ7dmlzaWJpbGl0eTp2aXNpYmxlIWltcG9ydGFudDtvcGFjaXR5OjEhaW1wb3J0YW50OycrKG9uPydiYWNrZ3JvdW5kOiNmZmY7Y29sb3I6IzExMSc6J2JhY2tncm91bmQ6dHJhbnNwYXJlbnQ7Y29sb3I6I2ZmZicpO30pOwogZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnLmd4LWxhbmctZ3JvdXAsLmd4LWxhbmctYnRuLGJ1dHRvbltkYXRhLWxhbmddLGFbZGF0YS1sYW5nXScpLmZvckVhY2goZnVuY3Rpb24oZSl7CiAgaWYoIWUuY2xvc2VzdCgnI2dhaWEtc2VsZXRvci11bmljbycpJiZlLnBhcmVudE5vZGUpZS5wYXJlbnROb2RlLnJlbW92ZUNoaWxkKGUpO30pOwogZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnZGl2LG5hdixzcGFuJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBpZihlPT09c3x8cy5jb250YWlucyhlKSlyZXR1cm47CiAgdmFyIHQ9KGUudGV4dENvbnRlbnR8fCcnKS5yZXBsYWNlKC9ccysvZywnICcpLnRyaW0oKTsKICBpZih0Lmxlbmd0aDw9MTQmJi9eKFBUfEVOfFBUXHMqW3xcL11ccypFTnxFTlxzKlt8XC9dXHMqUFR8TGFuZ3VhZ2V8SWRpb21hKSQvLnRlc3QodCkmJmUucXVlcnlTZWxlY3RvckFsbCgnYnV0dG9uLGEnKS5sZW5ndGg8PTIpCiAgIGlmKGUucGFyZW50Tm9kZSllLnBhcmVudE5vZGUucmVtb3ZlQ2hpbGQoZSk7fSk7Cn0KZnVuY3Rpb24gbHVtKGMpe3ZhciBtPShjfHwnJykubWF0Y2goL1tcZC5dKy9nKTtpZighbXx8bS5sZW5ndGg8MylyZXR1cm4gbnVsbDsKIGlmKG0ubGVuZ3RoPjMmJittWzNdPT09MClyZXR1cm4gbnVsbDtyZXR1cm4gKCttWzBdKjI5OSsgK21bMV0qNTg3KyArbVsyXSoxMTQpLzEwMDB9CmZ1bmN0aW9uIGJnTHVtKGUpe3ZhciBuPWU7d2hpbGUobiYmbiE9PWRvY3VtZW50LmRvY3VtZW50RWxlbWVudCl7dmFyIGw9bHVtKGdldENvbXB1dGVkU3R5bGUobikuYmFja2dyb3VuZENvbG9yKTtpZihsIT09bnVsbClyZXR1cm4gbDtuPW4ucGFyZW50RWxlbWVudH0KIHJldHVybiBkb2N1bWVudC5ib2R5P2x1bShnZXRDb21wdXRlZFN0eWxlKGRvY3VtZW50LmJvZHkpLmJhY2tncm91bmRDb2xvcik6bnVsbH0KZnVuY3Rpb24gY29udHJhc3QoKXtkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdoMSxoMixoMyxoNCwuY2FyZCBoMywuY2FyZCBoMiwuY2FyZCBoNCwucGxhbi1uYW1lLC5wbGFuLXRpdGxlLC5wcmljZS1uYW1lLC5wcmljZSwucGxhbi1wcmljZSxbY2xhc3MqPXByaWNlXSxbY2xhc3MqPXBsYW5dIGgzLFtjbGFzcyo9cGxhbl0gaDQsW2NsYXNzKj1jYXJkXSBoMyxbY2xhc3MqPWNhcmRdIGg0LHNlY3Rpb24gaDIsc2VjdGlvbiBoMyxhcnRpY2xlIGgzJykuZm9yRWFjaChmdW5jdGlvbihlKXsKICBpZihlLmNsb3Nlc3QoJyNnYWlhLXNlbGV0b3ItdW5pY28nKXx8IShlLnRleHRDb250ZW50fHwnJykudHJpbSgpKXJldHVybjsKICB2YXIgZmc9bHVtKGdldENvbXB1dGVkU3R5bGUoZSkuY29sb3IpLGJnPWJnTHVtKGUpOwogIGlmKGZnPT09bnVsbHx8Ymc9PT1udWxsKXJldHVybjsKICBpZihNYXRoLmFicyhmZy1iZyk8MTcwKWUuc3R5bGUuc2V0UHJvcGVydHkoJ2NvbG9yJyxiZz4xNTA/JyMxMDE4MjgnOicjZjhmYWZjJywnaW1wb3J0YW50Jyk7fSk7CiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdhW2hyZWYqPSJ3YS5tZSJdLGFbaHJlZio9IndoYXRzYXBwIl0nKS5mb3JFYWNoKGZ1bmN0aW9uKGUpe2Uuc3R5bGUuc2V0UHJvcGVydHkoJ2NvbG9yJywnI2ZmZmZmZicsJ2ltcG9ydGFudCcpfSk7fQpmdW5jdGlvbiBjbGllbnRlKCl7aWYoIS9jbGllbnRlLy50ZXN0KGxvY2F0aW9uLnBhdGhuYW1lKSlyZXR1cm47CiB2YXIgc3Q9ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtdjktY2xpZW50ZScpOwogaWYoIXN0KXtzdD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzdHlsZScpO3N0LmlkPSdnYWlhLXY5LWNsaWVudGUnO2RvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoc3QpO30KIHN0LnRleHRDb250ZW50PScjZ2FpYS1zZWxldG9yLXVuaWNve3doaXRlLXNwYWNlOm5vd3JhcCFpbXBvcnRhbnQ7bWluLXdpZHRoOjEwNHB4IWltcG9ydGFudDtmbGV4LXdyYXA6bm93cmFwIWltcG9ydGFudH0uZ3JpZHtkaXNwbGF5OmZsZXghaW1wb3J0YW50O2ZsZXgtZGlyZWN0aW9uOmNvbHVtbiFpbXBvcnRhbnQ7Z2FwOjE2cHghaW1wb3J0YW50fS5ueC1wYW5lbHt3aWR0aDoxMDAlIWltcG9ydGFudDtib3gtc2l6aW5nOmJvcmRlci1ib3ghaW1wb3J0YW50fS5ueC1zdW1tYXJ5LC5ueC1zdW1tYXJ5ICp7Y29sb3I6I2Y0ZjdmZiFpbXBvcnRhbnR9Lm54LXN1bW1hcnkgYXtjb2xvcjojOWZkMGZmIWltcG9ydGFudH1idXR0b24sYXtwb2ludGVyLWV2ZW50czphdXRvIWltcG9ydGFudH0nO30KdmFyIGJ1c3k9ZmFsc2U7CmZ1bmN0aW9uIHJ1bigpe2lmKGJ1c3l8fCFkb2N1bWVudC5ib2R5KXJldHVybjtidXN5PXRydWU7dHJ5e3NlbGVjdG9yKCk7Y2xpZW50ZSgpO2ZpeFRleHQoKTtjb250cmFzdCgpO31jYXRjaChlKXt9YnVzeT1mYWxzZTt9CnJ1bigpO2RvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLHJ1bik7CnNldEludGVydmFsKHJ1biwyNTApOwp0cnl7bmV3IE11dGF0aW9uT2JzZXJ2ZXIoZnVuY3Rpb24oKXtzZXRUaW1lb3V0KHJ1biw2MCl9KS5vYnNlcnZlKGRvY3VtZW50LmRvY3VtZW50RWxlbWVudCx7Y2hpbGRMaXN0OnRydWUsc3VidHJlZTp0cnVlfSk7fWNhdGNoKGUpe30KfWNhdGNoKGUpe319KSgpOwovKiBnYWlhLWNhbm9uaWNhbC12OSBFTkQgKi8K').decode(),'isBase64Encoded':False}
 _r=_prev_handler_v9(event,context)
 try:
  if isinstance(_r,dict) and (_p.startswith('/assinaturas') or _p.startswith('/planos') or _p.startswith('/contratar') or _p.startswith('/tax') or _p.endswith('.html') or _p in ('/','/cliente','/pandora-one','/cadastro','/login','/admin','/termos','/privacidade')):
   _h=_r.setdefault('headers',{}); _h['cache-control']='no-store, no-cache, must-revalidate'; _h.pop('Cache-Control',None)
   _b=_r.get('body')
   if isinstance(_b,str) and '<head' in _b:
    _b=_b.replace('20261217v8','20261217v9').replace('20261217v6','20261217v9').replace('20261217fix2','20261217v9')
    if '20261217v9' not in _b:
     _i=_b.find('>',_b.find('<head'))+1
     _b=_b[:_i]+'<script src="/gaia-lang-pref.js?v=20261217v9"></script>'+_b[_i:]
    if 'gaia-seletor-unico' not in _b and '<body' in _b:
     _j=_b.find('>',_b.find('<body'))+1
     _b=_b[:_j]+'<div id="gaia-seletor-unico" style="position:fixed;top:12px;right:12px;z-index:2147483000;display:flex;gap:2px;background:rgba(10,14,24,.96);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:6px 10px;font:600 13px system-ui;white-space:nowrap;min-width:104px;justify-content:center"><a href="?lang=pt" style="color:#fff;text-decoration:none;padding:2px 10px">PT</a><span>|</span><a href="?lang=en" style="color:#fff;text-decoration:none;padding:2px 10px">EN</a></div>'+_b[_j:]
    _r['body']=_b; _h.pop('content-length',None); _h.pop('Content-Length',None)
 except Exception:
  pass
 return _r
lambda_handler=handler

# gaia-v10 wrapper
import base64 as _b64v10, gzip as _gz10, re as _re10
_RT10=_gz10.decompress(_b64v10.b64decode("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")).decode()
_prev_handler_v10=handler
def _tx10(b):
    for old in ("20261217v9","20261217v8","20261217v6","20261217fix2"):
        b=b.replace(old,"20261217v10")
    b=_re10.sub(r'<script[^>]+gaia-experience\.js[^>]*>\s*</script>','',b,flags=_re10.I)
    b=_re10.sub(r'<nav id="gaia-lang-static".*?</nav>','',b,flags=_re10.I|_re10.S)
    seen=[0]
    def _dd(m):
        seen[0]+=1
        return m.group(0) if seen[0]==1 else ''
    b=_re10.sub(r'<script[^>]+gaia-lang-pref\.js[^>]*>\s*</script>',_dd,b,flags=_re10.I)
    if '20261217v10' not in b and '<head' in b:
        i=b.find('>',b.find('<head'))+1
        b=b[:i]+'<script src="/gaia-lang-pref.js?v=20261217v10"></script>'+b[i:]
    return b
def handler(event,context):
    _p=(event.get('rawPath') or event.get('path') or '')
    if _p=='/gaia-lang-pref.js':
        return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store, no-cache, must-revalidate'},'body':_RT10}
    _r=_prev_handler_v10(event,context)
    try:
        _b=_r.get('body')
        if isinstance(_b,str) and ('<head' in _b or '<html' in _b):
            _r=dict(_r); _r['body']=_tx10(_b)
            _h=dict(_r.get('headers') or {})
            _h['cache-control']='no-store, no-cache, must-revalidate'
            _h.pop('content-length',None); _h.pop('Content-Length',None)
            _r['headers']=_h
    except Exception:
        pass
    return _r

# gaia-v10b wrapper
import base64 as _b64v10b, gzip as _gz10b, re as _re10b
_RT10b=_gz10b.decompress(_b64v10b.b64decode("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")).decode()
_prev_handler_v10b=handler
def _tx10b(b):
    for old in ("20261217v9","20261217v8","20261217v6","20261217fix2"):
        b=b.replace(old,"20261217v10b")
    b=_re10b.sub(r'<script[^>]+gaia-experience\.js[^>]*>\s*</script>','',b,flags=_re10b.I)
    b=_re10b.sub(r'<nav id="gaia-lang-static".*?</nav>','',b,flags=_re10b.I|_re10b.S)
    seen=[0]
    def _dd(m):
        seen[0]+=1
        return m.group(0) if seen[0]==1 else ''
    b=_re10b.sub(r'<script[^>]+gaia-lang-pref\.js[^>]*>\s*</script>',_dd,b,flags=_re10b.I)
    if '20261217v10b' not in b and '<head' in b:
        i=b.find('>',b.find('<head'))+1
        b=b[:i]+'<script src="/gaia-lang-pref.js?v=20261217v10b"></script>'+b[i:]
    return b
def handler(event,context):
    _p=(event.get('rawPath') or event.get('path') or '')
    if _p=='/gaia-lang-pref.js':
        return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store, no-cache, must-revalidate'},'body':_RT10b}
    _r=_prev_handler_v10b(event,context)
    try:
        _b=_r.get('body')
        if isinstance(_b,str) and ('<head' in _b or '<html' in _b):
            _r=dict(_r); _r['body']=_tx10b(_b)
            _h=dict(_r.get('headers') or {})
            _h['cache-control']='no-store, no-cache, must-revalidate'
            _h.pop('content-length',None); _h.pop('Content-Length',None)
            _r['headers']=_h
    except Exception:
        pass
    return _r

# gaia-v10c wrapper
import base64 as _b64v10c, gzip as _gz10c, re as _re10c
_RT10c=_gz10c.decompress(_b64v10c.b64decode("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")).decode()
_prev_handler_v10c=handler
def _tx10c(b):
    for old in ("20261217v10b","20261217v10","20261217v9","20261217v8","20261217v6","20261217fix2"):
        b=b.replace(old,"20261217v10c")
    b=_re10c.sub(r'<script[^>]+gaia-experience\.js[^>]*>\s*</script>','',b,flags=_re10c.I)
    b=_re10c.sub(r'<nav id="gaia-lang-static".*?</nav>','',b,flags=_re10c.I|_re10c.S)
    seen=[0]
    def _dd(m):
        seen[0]+=1
        return m.group(0) if seen[0]==1 else ''
    b=_re10c.sub(r'<script[^>]+gaia-lang-pref\.js[^>]*>\s*</script>',_dd,b,flags=_re10c.I)
    if '20261217v10c' not in b and '<head' in b:
        i=b.find('>',b.find('<head'))+1
        b=b[:i]+'<script src="/gaia-lang-pref.js?v=20261217v10c"></script>'+b[i:]
    return b
def handler(event,context):
    _p=(event.get('rawPath') or event.get('path') or '')
    if _p=='/gaia-lang-pref.js':
        return {'statusCode':200,'headers':{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store, no-cache, must-revalidate'},'body':_RT10c}
    _r=_prev_handler_v10c(event,context)
    try:
        _b=_r.get('body')
        if isinstance(_b,str) and ('<head' in _b or '<html' in _b):
            _r=dict(_r); _r['body']=_tx10c(_b)
            _h=dict(_r.get('headers') or {})
            _h['cache-control']='no-store, no-cache, must-revalidate'
            _h.pop('content-length',None); _h.pop('Content-Length',None)
            _r['headers']=_h
    except Exception:
        pass
    return _r

# gaia-v11 wrapper
import base64 as _b64v11, gzip as _gz11
_GAIA_V11_OVERLAY = _gz11.decompress(_b64v11.b64decode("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")).decode()
_GAIA_V11_PREV = handler
def handler(event, context):
    resp = _GAIA_V11_PREV(event, context)
    try:
        path = (event.get('rawPath') or event.get('path') or '') if isinstance(event, dict) else ''
        if isinstance(resp, dict) and resp.get('body') is not None and not resp.get('isBase64Encoded'):
            body = resp['body']
            if isinstance(body, bytes):
                body = body.decode('utf-8', 'ignore')
            if path.endswith('/gaia-lang-pref.js'):
                if 'gaia-canonical-v11' not in body:
                    body = body.rstrip() + '\n' + _GAIA_V11_OVERLAY
            elif '<head' in body[:3000].lower():
                for old in ('20261217v10c','20261217v10b','20261217v10'):
                    body = body.replace(old, '20261217v11')
                if '20261217v11' not in body:
                    i = body.lower().find('<head')
                    j = body.find('>', i) + 1
                    body = body[:j] + '<script src="/gaia-lang-pref.js?v=20261217v11"></script>' + body[j:]
            resp = dict(resp); resp['body'] = body
            h = {k: v for k, v in dict(resp.get('headers') or {}).items() if k.lower() != 'content-length'}
            h['cache-control'] = 'no-store, no-cache, must-revalidate'
            resp['headers'] = h
    except Exception:
        pass
    return resp

# gaia-v12 wrapper
import base64 as _b64v11, gzip as _gz11
_GAIA_V12_OVERLAY = _gz11.decompress(_b64v11.b64decode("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")).decode()
_GAIA_V12_PREV = handler
def handler(event, context):
    resp = _GAIA_V12_PREV(event, context)
    try:
        path = (event.get('rawPath') or event.get('path') or '') if isinstance(event, dict) else ''
        if isinstance(resp, dict) and resp.get('body') is not None and not resp.get('isBase64Encoded'):
            body = resp['body']
            if isinstance(body, bytes):
                body = body.decode('utf-8', 'ignore')
            if path.endswith('/gaia-lang-pref.js'):
                import re as _re12
                body = _re12.sub(r'/\* gaia-canonical-v11 START \*/.*?/\* gaia-canonical-v11 END \*/', '', body, flags=_re12.S)
                if 'gaia-canonical-v12' not in body:
                    body = body.rstrip() + '\n' + _GAIA_V12_OVERLAY
            elif '<head' in body[:3000].lower():
                for old in ('20261217v11','20261217v10c','20261217v10b','20261217v10'):
                    body = body.replace(old, '20261217v12')
                if '20261217v12' not in body:
                    i = body.lower().find('<head')
                    j = body.find('>', i) + 1
                    body = body[:j] + '<script src="/gaia-lang-pref.js?v=20261217v12"></script>' + body[j:]
            resp = dict(resp); resp['body'] = body
            h = {k: v for k, v in dict(resp.get('headers') or {}).items() if k.lower() != 'content-length'}
            h['cache-control'] = 'no-store, no-cache, must-revalidate'
            resp['headers'] = h
    except Exception:
        pass
    return resp

# gaia-v13 wrapper
import base64 as _b64v11, gzip as _gz11
_GAIA_V13_OVERLAY = _gz11.decompress(_b64v11.b64decode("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")).decode()
_GAIA_V13_PREV = handler
def handler(event, context):
    resp = _GAIA_V13_PREV(event, context)
    try:
        path = (event.get('rawPath') or event.get('path') or '') if isinstance(event, dict) else ''
        if isinstance(resp, dict) and resp.get('body') is not None and not resp.get('isBase64Encoded'):
            body = resp['body']
            if isinstance(body, bytes):
                body = body.decode('utf-8', 'ignore')
            if path.endswith('/gaia-lang-pref.js'):
                import re as _re12
                body = _re12.sub(r'/\* gaia-canonical-v11 START \*/.*?/\* gaia-canonical-v11 END \*/', '', body, flags=_re12.S)
                if 'gaia-canonical-v13' not in body:
                    body = body.rstrip() + '\n' + _GAIA_V13_OVERLAY
            elif '<head' in body[:3000].lower():
                for old in ('20261217v12','20261217v11','20261217v10c','20261217v10b','20261217v10'):
                    body = body.replace(old, '20261217v13')
                if '20261217v13' not in body:
                    i = body.lower().find('<head')
                    j = body.find('>', i) + 1
                    body = body[:j] + '<script src="/gaia-lang-pref.js?v=20261217v13"></script>' + body[j:]
            resp = dict(resp); resp['body'] = body
            h = {k: v for k, v in dict(resp.get('headers') or {}).items() if k.lower() != 'content-length'}
            h['cache-control'] = 'no-store, no-cache, must-revalidate'
            resp['headers'] = h
    except Exception:
        pass
    return resp

# gaia-fila-v1 wrapper dashboards+backend-seguro+mobile+voz
import base64 as _b64f, gzip as _gzf, json as _jsonf
_GAIA_FILA_OVERLAY=_gzf.decompress(_b64f.b64decode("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")).decode()
_GAIA_FILA_PREV=handler
def handler(event,context):
    ev=event if isinstance(event,dict) else {}
    path=ev.get('rawPath') or ev.get('path') or ''
    method=((ev.get('requestContext') or {}).get('http') or {}).get('method') or ev.get('httpMethod') or 'GET'
    if path.endswith('/manifest.json'):
        return {'statusCode':200,'headers':{'content-type':'application/manifest+json','cache-control':'no-cache'},'body':_jsonf.dumps({'name':'GAIA NEMISIS','short_name':'Gaia','start_url':'/?lang=pt','display':'standalone','background_color':'#000000','theme_color':'#000000','icons':[{'src':'/favicon.ico','sizes':'any','type':'image/x-icon'}]})}
    if method=='HEAD':
        import copy as _copyf; ev2=_copyf.deepcopy(ev)
        try: ev2['requestContext']['http']['method']='GET'
        except Exception: pass
        ev2['httpMethod']='GET'; resp=_GAIA_FILA_PREV(ev2,context)
        if isinstance(resp,dict):
            resp=dict(resp); resp['body']=''
            h={k:v for k,v in dict(resp.get('headers') or {}).items() if k.lower()!='content-length'}
            h.update({'cache-control':'no-store, no-cache, must-revalidate','x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000','permissions-policy':'camera=(), microphone=(self), geolocation=(), usb=(), serial=(), bluetooth=()','referrer-policy':'strict-origin-when-cross-origin'})
            resp['headers']=h
        return resp
    resp=_GAIA_FILA_PREV(event,context)
    try:
        if isinstance(resp,dict) and resp.get('body') is not None and not resp.get('isBase64Encoded'):
            body=resp['body'].decode('utf-8','ignore') if isinstance(resp['body'],bytes) else resp['body']
            status=resp.get('statusCode') or 200
            if status==404 and not path.startswith('/api'):
                en='lang=en' in str(ev.get('rawQueryString') or '')
                body=('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Page not found — GAIA NEMISIS</title></head><body><h1>Page not found</h1><p><a href="/?lang=en">Home</a> · <a href="/planos?lang=en">Plans</a></p></body></html>' if en else '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Página não encontrada — GAIA NEMISIS</title></head><body><h1>Página não encontrada</h1><p><a href="/?lang=pt">Início</a> · <a href="/planos?lang=pt">Planos</a></p></body></html>')
                resp=dict(resp); resp['body']=body
                h={k:v for k,v in dict(resp.get('headers') or {}).items() if k.lower() not in ('content-length','content-type')}
                h['content-type']='text/html; charset=utf-8'
            else:
                if path.endswith('/gaia-lang-pref.js'):
                    if 'gaia-fila-v1' not in body: body=body.rstrip()+'\n'+_GAIA_FILA_OVERLAY
                elif '<head' in body[:3000].lower():
                    body=body.replace('20261217v12','20261217fila1')
                    if '20261217fila1' not in body:
                        i=body.lower().find('<head'); j=body.find('>',i)+1
                        body=body[:j]+'<script src="/gaia-lang-pref.js?v=20261217fila1"></script>'+body[j:]
                resp=dict(resp); resp['body']=body
                h={k:v for k,v in dict(resp.get('headers') or {}).items() if k.lower()!='content-length'}
            h.update({'cache-control':'no-store, no-cache, must-revalidate','x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000','permissions-policy':'camera=(), microphone=(self), geolocation=(), usb=(), serial=(), bluetooth=()','referrer-policy':'strict-origin-when-cross-origin','content-security-policy-report-only':"default-src 'self' https: data: blob:; script-src 'self' https: 'unsafe-inline' 'unsafe-eval'; style-src 'self' https: 'unsafe-inline'; img-src 'self' https: data: blob:; connect-src 'self' https: wss:; frame-src https:; media-src 'self' https: blob:"})
            resp['headers']=h
    except Exception:
        pass
    return resp

# gaia-restantes-v1 wrapper (manifest.json + $default 404)
_GAIA_REST_PREV = handler
def handler(event, context):
    try:
        ev = event or {}
        path = ev.get('rawPath') or ((ev.get('requestContext') or {}).get('http') or {}).get('path') or ''
        method = (((ev.get('requestContext') or {}).get('http') or {}).get('method') or ev.get('httpMethod') or 'GET').upper()
        if path.endswith('/manifest.json') and method in ('GET', 'HEAD'):
            import json as _json_r
            body = '{\n  "name": "GAIA NEMISIS — Automação IA, TAX & Pandora One",\n  "short_name": "GAIA NEMISIS",\n  "description": "Plataforma corporativa GAIA-NEMISIS, GAIA TAX (CBS/IBS/IS) e Pandora One.",\n  "start_url": "/",\n  "scope": "/",\n  "display": "standalone",\n  "orientation": "any",\n  "background_color": "#050507",\n  "theme_color": "#050507",\n  "icons": [\n    {\n      "src": "/pandora-one/icon-192.png?v=gaia-g-20261214",\n      "sizes": "192x192",\n      "type": "image/png",\n      "purpose": "any"\n    },\n    {\n      "src": "/pandora-one/icon-512.png?v=gaia-g-20261214",\n      "sizes": "512x512",\n      "type": "image/png",\n      "purpose": "any"\n    },\n    {\n      "src": "/pandora-one/icon-maskable-512.png?v=gaia-g-20261214",\n      "sizes": "512x512",\n      "type": "image/png",\n      "purpose": "maskable"\n    }\n  ]\n}\n'
            return {'statusCode': 200, 'headers': {'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000', 'referrer-policy': 'strict-origin-when-cross-origin'}, 'body': '' if method == 'HEAD' else body}
        if method == 'HEAD' and path == '/':
            import copy as _copy_r
            ev2 = _copy_r.deepcopy(ev)
            ev2['routeKey'] = 'GET /'; ev2['httpMethod'] = 'GET'
            try: ev2['requestContext']['http']['method'] = 'GET'
            except Exception: pass
            resp = _GAIA_REST_PREV(ev2, context)
            if isinstance(resp, dict):
                resp = dict(resp); resp['body'] = ''
                resp['headers'] = {k: v for k, v in dict(resp.get('headers') or {}).items() if k.lower() != 'content-length'}
            return resp
        if ev.get('routeKey') == '$default':
            if path.startswith(('/api/', '/auth/', '/webhooks/', '/webhook/')):
                return {'statusCode': 404, 'headers': {'content-type': 'application/json', 'x-content-type-options': 'nosniff'}, 'body': '' if method == 'HEAD' else '{"message":"Not Found"}'}
            qs = str(ev.get('rawQueryString') or '')
            hdrs = {str(k).lower(): str(v) for k, v in (ev.get('headers') or {}).items()}
            en = 'lang=en' in qs or ('lang=' not in qs and hdrs.get('accept-language', '').lower().startswith('en'))
            if en:
                body = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found — GAIA NEMISIS</title></head><body><h1>Page not found</h1><p>The page you requested does not exist.</p><p><a href="/?lang=en">Home</a> · <a href="/planos?lang=en">Plans</a></p></body></html>'
            else:
                body = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Página não encontrada — GAIA NEMISIS</title></head><body><h1>Página não encontrada</h1><p>A página solicitada não existe.</p><p><a href="/?lang=pt">Início</a> · <a href="/planos?lang=pt">Planos</a></p></body></html>'
            return {'statusCode': 404, 'headers': {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}, 'body': '' if method == 'HEAD' else body}
    except Exception:
        pass
    return _GAIA_REST_PREV(event, context)

# gaia-alias-v2 wrapper (aliases 302 preservando query/lang/plan; sem cobranca)
_GAIA_ALIAS_PREV = handler
_GAIA_ALIAS_MAP = {
    '/assinaturas.html': '/assinaturas',
    '/planos/': '/planos',
    '/tax/planos': '/planos',
    '/checkout': '/assinaturas',
}
def handler(event, context):
    try:
        ev = event or {}
        path = ev.get('rawPath') or ((ev.get('requestContext') or {}).get('http') or {}).get('path') or ''
        method = (((ev.get('requestContext') or {}).get('http') or {}).get('method') or ev.get('httpMethod') or 'GET').upper()
        if method in ('GET', 'HEAD') and path in _GAIA_ALIAS_MAP:
            qs = str(ev.get('rawQueryString') or '').replace('\r', '').replace('\n', '')
            loc = _GAIA_ALIAS_MAP[path] + (('?' + qs) if qs else '')
            body = '<!doctype html><html><head><meta charset="utf-8"><title>Redirect</title></head><body><a href="' + loc.replace('"', '%22') + '">Continue</a></body></html>'
            return {'statusCode': 302, 'headers': {'location': loc, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}, 'body': '' if method == 'HEAD' else body}
    except Exception:
        pass
    return _GAIA_ALIAS_PREV(event, context)

# gaia-residuos-v1 wrapper (residuos texto EN/PT ja registrados; sem preco novo)
_GAIA_RES_PREV = handler
_GAIA_RES_MAP = [
    ('Studio (R$ 149.90/mo)', 'Studio (US$ 79.90/mo)'),
    ('Visitors e planos Free, Starter e Pro incluem', 'Visitantes e planos Free, Starter e Pro incluem'),
    ('Assinantes Studio (US$ 79.90/mês)', 'Assinantes Studio (R$ 149,90/mês)'),
    ('analysis de anexos/código', 'análise de anexos/código'),
    ('Os services avulsos são deliverys pontuais completas', 'Os serviços avulsos são entregas pontuais completas'),
    ('captação de clients automaticamente e envia o report completo', 'captação de clientes automaticamente e envia o relatório completo'),
    ('Relatórios e deliverys organizadas no portal', 'Relatórios e entregas organizadas no portal'),
    ('Todas as pages, briefings, support e deliverys estão disponíveis', 'Todas as páginas, briefings, suporte e entregas estão disponíveis'),
]
def handler(event, context):
    resp = _GAIA_RES_PREV(event, context)
    try:
        if isinstance(resp, dict) and isinstance(resp.get('body'), str) and not resp.get('isBase64Encoded'):
            body = resp['body']
            for a, b in _GAIA_RES_MAP:
                if a in body:
                    body = body.replace(a, b)
            resp = dict(resp); resp['body'] = body
    except Exception:
        pass
    return resp

# gaia-residuos-v2 wrapper (residuos texto EN/PT ja registrados; sem preco novo)
_GAIA_RES2_PREV = handler
_GAIA_RES2_MAP = [
    ('Studio (R$ 149.90/mo)', 'Studio (US$ 79.90/mo)'),
    ('Visitors e planos Free, Starter e Pro incluem', 'Visitantes e planos Free, Starter e Pro incluem'),
    ('Assinantes Studio (US$ 79.90/mês)', 'Assinantes Studio (R$ 149,90/mês)'),
    ('analysis de anexos/código', 'análise de anexos/código'),
    ('Os services avulsos são deliverys pontuais completas', 'Os serviços avulsos são entregas pontuais completas'),
    ('captação de clients automaticamente e envia o report completo', 'captação de clientes automaticamente e envia o relatório completo'),
    ('Relatórios e deliverys organizadas no portal', 'Relatórios e entregas organizadas no portal'),
    ('Todas as pages, briefings, support e deliverys estão disponíveis', 'Todas as páginas, briefings, suporte e entregas estão disponíveis'),
    ('Os serviços avulsos são deliverys pontuais completas', 'Os serviços avulsos são entregas pontuais completas'),
    ('suporte e deliverys estão disponíveis', 'suporte e entregas estão disponíveis'),
]
def handler(event, context):
    resp = _GAIA_RES2_PREV(event, context)
    try:
        if isinstance(resp, dict) and isinstance(resp.get('body'), str) and not resp.get('isBase64Encoded'):
            body = resp['body']
            for a, b in _GAIA_RES2_MAP:
                if a in body:
                    body = body.replace(a, b)
            resp = dict(resp); resp['body'] = body
    except Exception:
        pass
    return resp

# gaia-github-lote-v1 wrapper (residuos texto EN/PT ja registrados; sem preco novo)
_GAIA_GHL_PREV = handler
_GAIA_GHL_PT = [
    ('Subscribe with Stripe', 'Assinar com Mercado Pago'),
    ('Pay with Stripe', 'Pagar com Mercado Pago'),
    ('gaia-stripe-cta', 'gaia-mp-cta'),
    ('Linear/Stripe Fintech', 'Fintech'),
]
_GAIA_GHL_EN = [
    ('Financeiro &amp; Mercado Pago (Somente Leitura)', 'Finance &amp; Payments (Read Only)'),
    ('Financeiro & Mercado Pago (Somente Leitura)', 'Finance & Payments (Read Only)'),
    ('PRODUÇÃO LIVE', 'LIVE PRODUCTION'),
    ('Mercado Pago', 'Stripe'),
]
def handler(event, context):
    resp = _GAIA_GHL_PREV(event, context)
    try:
        if isinstance(resp, dict) and isinstance(resp.get('body'), str) and not resp.get('isBase64Encoded'):
            body = resp['body']
            _q = ''
            try:
                _q = str(event.get('rawQueryString') or '') + str((event.get('queryStringParameters') or {}).get('lang') or '')
            except Exception:
                pass
            _map = _GAIA_GHL_EN if 'lang=en' in _q or _q.endswith('en') else _GAIA_GHL_PT
            for a, b in _map:
                if a in body:
                    body = body.replace(a, b)
            resp = dict(resp); resp['body'] = body
    except Exception:
        pass
    return resp

# gaia-v14 wrapper
import base64 as _b64v14
_GAIA_V14_JS=_b64v14.b64decode('LyogZ2FpYS12MTQgU1RBUlQgKi8KKGZ1bmN0aW9uKCl7dHJ5e2lmKHdpbmRvdy5fX2dhaWFWMTQpcmV0dXJuO3dpbmRvdy5fX2dhaWFWMTQ9MTsKdmFyIHE9bmV3IFVSTFNlYXJjaFBhcmFtcyhsb2NhdGlvbi5zZWFyY2gpLGxhbmc9cS5nZXQoJ2xhbmcnKTsKaWYobGFuZyE9PSdwdCcmJmxhbmchPT0nZW4nKXt0cnl7bGFuZz1sb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnZ2FpYV9sYW5nJyl9Y2F0Y2goZSl7fX0KaWYobGFuZyE9PSdlbicpbGFuZz0ncHQnO2RvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nPWxhbmc9PT0nZW4nPydlbic6J3B0LUJSJzsKdmFyIGNzcz1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzdHlsZScpO2Nzcy5pZD0nZ2FpYS12MTQtY3NzJztjc3MudGV4dENvbnRlbnQ9J1tjbGFzcyo9bGFuZ10sW2NsYXNzKj1MYW5nXSxbaWQqPWxhbmdde21heC13aWR0aDpjYWxjKDEwMHZ3IC0gMjRweCkhaW1wb3J0YW50O2JveC1zaXppbmc6Ym9yZGVyLWJveCFpbXBvcnRhbnR9Ym9keXtvdmVyZmxvdy14OmhpZGRlbiFpbXBvcnRhbnR9aW1nLHZpZGVvLGNhbnZhc3ttYXgtd2lkdGg6MTAwJX1AbWVkaWEobWF4LXdpZHRoOjc2OHB4KXt0YWJsZXtkaXNwbGF5OmJsb2NrO292ZXJmbG93LXg6YXV0b31idXR0b24sYXttaW4taGVpZ2h0OjQ0cHh9fUBtZWRpYShwcmVmZXJzLXJlZHVjZWQtbW90aW9uOnJlZHVjZSl7KnthbmltYXRpb24tZHVyYXRpb246LjAxbXMhaW1wb3J0YW50O3RyYW5zaXRpb24tZHVyYXRpb246LjAxbXMhaW1wb3J0YW50fX0nOwpkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKGNzcyk7CnZhciBEPVtbImNvc3RtZXIiLCJjdXN0b21lciJdLFsiZSBhIExHUEQiLCJhbmQgdGhlIExHUEQiXSxbImF1dG9tw6F0aWNhbGx5IiwiYXV0b21hdGljYWxseSJdLFsiw4FyZWEgZG8gQ2xpZW50IiwiQ2xpZW50IEFyZWEiXSxbIlBvcnRhbCBkbyBjbGllbnQiLCJDbGllbnQgcG9ydGFsIl0sWyJTdWEgR2FpYSBob2plIiwiWW91ciBHYWlhIHRvZGF5Il0sWyJNb2RvIEVzY3VybyIsIkRhcmsgbW9kZSJdLFsiTW9kbyBDbGFybyIsIkxpZ2h0IG1vZGUiXSxbIkJhaXhhciBBcHAiLCJEb3dubG9hZCBBcHAiXSxbIlRvZG9zIG9zIGRpcmVpdG9zIHJlc2VydmFkb3MiLCJBbGwgcmlnaHRzIHJlc2VydmVkIl0sWyJUZXJtb3MgZGUgVXNvIiwiVGVybXMgb2YgVXNlIl0sWyJQb2zDrXRpY2EgZGUgUHJpdmFjaWRhZGUiLCJQcml2YWN5IFBvbGljeSJdLFsiUmVjdXBlcmFyIHNlbmhhIiwiUmVjb3ZlciBwYXNzd29yZCJdLFsiQ3JpYXIgY29udGEiLCJDcmVhdGUgYWNjb3VudCJdLFsiRW50cmFyIiwiU2lnbiBpbiJdLFsiSW7DrWNpbyIsIkhvbWUiXSxbIkNvbnRhdG8iLCJDb250YWN0Il0sWyJTdXBvcnRlIiwiU3VwcG9ydCJdLFsiUGxhbm9zIiwiUGxhbnMiXSxbIkFzc2luYXIgYWdvcmEiLCJTdWJzY3JpYmUgbm93Il0sWyJTYWliYSBtYWlzIiwiTGVhcm4gbW9yZSJdLFsiRmFsYXIgbm8gV2hhdHNBcHAiLCJDaGF0IG9uIFdoYXRzQXBwIl0sWyJWb2x0YXIgYW8gaW7DrWNpbyIsIkJhY2sgdG8gaG9tZSJdLFsiw5psdGltYSBhdHVhbGl6YcOnw6NvIiwiTGFzdCB1cGRhdGVkIl0sWyJJbXByaW1pciIsIlByaW50Il0sWyJHcsOhdGlzIiwiRnJlZSJdLFsiU2VydmnDp29zIiwiU2VydmljZXMiXSxbIlByb2R1dG9zIiwiUHJvZHVjdHMiXSxbIkVtcHJlc2EiLCJDb21wYW55Il0sWyLDgXJlYSBkbyBDbGllbnRlIiwiQ2xpZW50IEFyZWEiXSxbIkNvbmZpZ3VyYcOnw7VlcyIsIlNldHRpbmdzIl0sWyJTYWlyIiwiU2lnbiBvdXQiXSxbIkNhcnJlZ2FuZG8iLCJMb2FkaW5nIl0sWyJVc3XDoXJpb3MiLCJVc2VycyJdLFsiVklTSVRBTlRFIiwiVklTSVRPUiJdXTsKZnVuY3Rpb24gZml4VGV4dCh0KXt0PXQucmVwbGFjZSgvUGxhbm9vK3MvZyxsYW5nPT09J2VuJz8nUGxhbnMnOidQbGFub3MnKS5yZXBsYWNlKC9DbGllbnRlZSsvZyxsYW5nPT09J2VuJz8nQ2xpZW50JzonQ2xpZW50ZScpLnJlcGxhY2UoL0xpbWl0ZWUrcy9nLGxhbmc9PT0nZW4nPydMaW1pdHMnOidMaW1pdGVzJykucmVwbGFjZSgvVGVzdGFyYXIvZyxsYW5nPT09J2VuJz8nVHJ5JzonVGVzdGFyJyk7CmlmKGxhbmc9PT0nZW4nKXtmb3IodmFyIGk9MDtpPEQubGVuZ3RoO2krKyl7aWYodC5pbmRleE9mKERbaV1bMF0pPi0xKXQ9dC5zcGxpdChEW2ldWzBdKS5qb2luKERbaV1bMV0pO310PXQucmVwbGFjZSgvTWVyY2FkbyBQYWdvL2csJ1N0cmlwZScpO30KZWxzZXt0PXQucmVwbGFjZSgvU3Vic2NyaWJlIHdpdGggU3RyaXBlL2csJ0Fzc2luYXIgY29tIE1lcmNhZG8gUGFnbycpO31yZXR1cm4gdDt9CmZ1bmN0aW9uIHdhbGsobil7aWYobi5ub2RlVHlwZT09PTMpe3ZhciB2PWZpeFRleHQobi5ub2RlVmFsdWUpO2lmKHYhPT1uLm5vZGVWYWx1ZSluLm5vZGVWYWx1ZT12O3JldHVybjt9CmlmKG4ubm9kZVR5cGUhPT0xKXJldHVybjt2YXIgdGFnPW4udGFnTmFtZTtpZih0YWc9PT0nU0NSSVBUJ3x8dGFnPT09J1NUWUxFJ3x8dGFnPT09J1RFWFRBUkVBJylyZXR1cm47CmZvcih2YXIgaT0wO2k8bi5jaGlsZE5vZGVzLmxlbmd0aDtpKyspd2FsayhuLmNoaWxkTm9kZXNbaV0pO30KZnVuY3Rpb24gbGlua3MoKXtkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdhW2hyZWZdJykuZm9yRWFjaChmdW5jdGlvbihhKXt0cnl7dmFyIHU9bmV3IFVSTChhLmdldEF0dHJpYnV0ZSgnaHJlZicpLGxvY2F0aW9uLmhyZWYpOwppZih1Lm9yaWdpbj09PWxvY2F0aW9uLm9yaWdpbiYmIXUuc2VhcmNoUGFyYW1zLmdldCgnbGFuZycpKXt1LnNlYXJjaFBhcmFtcy5zZXQoJ2xhbmcnLGxhbmcpO2Euc2V0QXR0cmlidXRlKCdocmVmJyx1LnBhdGhuYW1lK3Uuc2VhcmNoK3UuaGFzaCk7fX1jYXRjaChlKXt9fSk7fQpmdW5jdGlvbiBydW4oKXt0cnl7d2Fsayhkb2N1bWVudC5ib2R5KTtsaW5rcygpO2lmKGRvY3VtZW50LnRpdGxlKWRvY3VtZW50LnRpdGxlPWZpeFRleHQoZG9jdW1lbnQudGl0bGUpO31jYXRjaChlKXt9fQppZihkb2N1bWVudC5yZWFkeVN0YXRlPT09J2xvYWRpbmcnKWRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLHJ1bik7ZWxzZSBydW4oKTsKc2V0VGltZW91dChydW4sODAwKTtzZXRUaW1lb3V0KHJ1biwyNTAwKTsKfWNhdGNoKGUpe319KSgpOwovKiBnYWlhLXYxNCBFTkQgKi8K').decode()
_GAIA_V14_PREV=handler
def handler(event,context):
    resp=_GAIA_V14_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded') and 'gaia-v14' not in resp['body'] and '</body>' in resp['body']:
            resp=dict(resp);resp['body']=resp['body'].replace('</body>','<script>'+_GAIA_V14_JS+'</script></body>',1)
    except Exception:
        pass
    return resp

# gaia-v15 wrapper (residuos EN home/cliente/admin/planos-tax/servicos ja registrados; sem preco novo)
_GAIA_V15_PREV=handler
_GAIA_V15_EN=[('Painel técnico de governança 24/7, telemetria dos 13 agentes (autonomia individual e conjunta), DEVELOPER EVOLUTION CORE, homologação comercial, auto-reparo e auditoria. Restrito à conta autorizada.', '24/7 technical governance dashboard, 13-agent telemetry (individual and joint autonomy), DEVELOPER EVOLUTION CORE, commercial certification, self-repair and auditing. Restricted to the authorized account.'), ('Regra transparente: a conversa consultiva com a IA é livre após o cadastro; entregas técnicas, downloads ZIP, créditos de workspace e auditorias XML/PDF são liberados após confirmação do pagamento.', 'Transparent rule: advisory AI chat is free after signup; technical deliveries, ZIP downloads, workspace credits and XML/PDF audits unlock after payment confirmation.'), ('Calculadora do Regime Regular da Reforma Tributária, auditoria em lote de XML NF-e modelo 55, revisão humana rastreável, gestão multi-CNPJ e dossiês PDF.', 'Regular Regime Tax Reform calculator, batch NF-e model 55 XML auditing, traceable human review, multi-CNPJ management and PDF dossiers.'), ('I authorize GAIA NEMISIS to contact me at the email provided about this request (you can request cancelamento respondendo "parar" a qualquer momento).', 'I authorize GAIA NEMISIS to contact me at the email provided about this request (you can request cancellation by replying "stop" at any time).'), ('Exporte os dados da sua conta ou exclua sua conta definitivamente. Registros de pagamento e auditoria são retidos por obrigação legal.', 'Export your account data or permanently delete your account. Payment and audit records are retained as legally required.'), ('Acompanhe seus projetos em tempo real, envie briefings estruturados, baixe entregas ZIP verificadas e conte com suporte contínuo.', 'Track your projects in real time, send structured briefings, download verified ZIP deliveries and get continuous support.'), ('Backups & Drill Real de Restauração Isolada — Manifesto SHA-256 de Release & Rollback — Trilha de Auditoria Administrativa', 'Backups & Real Isolated Restore Drill — SHA-256 Release & Rollback Manifest — Administrative Audit Trail'), ('Confirmo expressamente o escopo modular técnico deste software conforme descrito no catálogo antes da produção.', 'I expressly confirm the technical modular scope of this software as described in the catalog before production.'), ('Chat liberado automaticamente após o cadastro para tirar dúvidas, simular cenários e planejar seu projeto.', 'Chat unlocked automatically after signup to answer questions, simulate scenarios and plan your project.'), ('A execução e entrega de projetos ou auditorias fiscais começam assim que o pagamento for confirmado.', 'Project execution and delivery or tax audits start as soon as payment is confirmed.'), ('Fila Operacional & Suporte do Portal — Dossiê Acionável PNCP (Triagem Humana — Sem Raspagem Privada)', 'Operational Queue & Portal Support — Actionable PNCP Dossier (Human Triage — No Private Scraping)'), ('Upload de até 25 XMLs por lote com detecção de divergências item a item e revisão humana auditável.', 'Upload up to 25 XML files per batch with item-by-item discrepancy detection and auditable human review.'), ('Acompanhe cada etapa: pagamento, briefing versionado, produção, revisão editorial e entrega final.', 'Track each stage: payment, versioned briefing, production, editorial review and final delivery.'), ('Simulação no motor Regime Regular com separação automática 2026 vs 2027+ e alíquotas nominais.', 'Regular Regime engine simulation with automatic 2026 vs 2027+ separation and nominal rates.'), ('Downloads privados validados por sessão, titularidade, grant ativo e integridade SHA-256.', 'Private downloads validated by session, ownership, active grant and SHA-256 integrity.'), ('Baseado no motor open-source da Receita Federal (Licença MIT), não homologado pela RFB.', 'Based on the Brazilian Federal Revenue open-source engine (MIT License), not certified by the RFB.'), ('Consulta normativa do motor RTC, recálculo v2 e relatórios executivos PDF com SHA-256.', 'RTC engine regulatory lookup, v2 recalculation and executive PDF reports with SHA-256.'), ('Olá! Sua conta já está liberada para conversar em tempo real com nossos agentes IA', 'Hello! Your account is already unlocked to chat in real time with our AI agents'), ('Matriz Viva dos 13 Agentes GAIA (6 IA + 7 Determinísticos • Individual & Conjunta)', 'Live Matrix of the 13 GAIA Agents (6 AI + 7 Deterministic • Individual & Joint)'), ('tested structural customization em 2 briefings distintos e manifesto SHA-256', 'tested structural customization across 2 distinct briefings and SHA-256 manifest'), ('Criar conta · Confirmar e-mail · Catálogo e contratação · GAIA TAX', 'Create account · Confirm email · Catalog and contracting · GAIA TAX'), ('Serviços Systemd, Timers & Checks do Watchdog — Componente / Check', 'Systemd Services, Timers & Watchdog Checks — Component / Check'), ('GAIA TAX — Inteligência Tributária para Contadores e Advocacia', 'GAIA TAX — Tax Intelligence for Accountants and Law Firms'), ('NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA (CBS • IBS • IS)', 'NATIONWIDE EXPANSION • TAX REFORM (CBS • IBS • IS)'), ('Does not acssa automaticamente contas externas do cliente.', 'Does not automatically access external client accounts.'), ('GAIA TAX, Pandora e agentes de IA em uma única plataforma.', 'GAIA TAX, Pandora and AI agents in a single platform.'), ('Inteligência tributária e automação para o seu escritório', 'Tax intelligence and automation for your office'), ('configurable flow de ordens e trilha de auditoria SQLite', 'configurable order flow and SQLite audit trail'), ('GAIA TAX — Inteligência Tributária (CBS · IBS · IS)', 'GAIA TAX — Tax Intelligence (CBS · IBS · IS)'), ('Somente Rascunho Auditado • Zero Disparo Externo', 'Audited Draft Only • Zero External Dispatch'), ('Homologação Comercial dos 10 Produtos — Código', 'Commercial Certification of the 10 Products — Code'), ('Corretor de Oportunidades Privadas & Sistema S', 'Private Opportunity Broker & Sistema S'), ('Briefings versionados e pacotes ZIP auditados', 'Versioned briefings and audited ZIP packages'), ('Workspace dedicado e suporte inteligente 24/7', 'Dedicated workspace and smart 24/7 support'), ('Entre com o e-mail da sua conta verificada.', 'Sign in with your verified account email.'), ('Inteligência Tributária (CBS/IBS/IS e NF-e)', 'Tax Intelligence (CBS/IBS/IS and NF-e)'), ('CRM, Leads Inbound & Comunicação Comercial', 'CRM, Inbound Leads & Commercial Communication'), ('Console Técnico de Execução de Agentes IA', 'AI Agent Technical Execution Console'), ('GUARDIAN · Chat consultivo em tempo real', 'GUARDIAN · Real-time advisory chat'), ('Vincular pedido iniciado antes do login', 'Link an order started before sign-in'), ('Verificação Estrutural, Formal & Testes', 'Structural, Formal Verification & Tests'), ('Chat Liberado • Entrega após Pagamento', 'Chat Unlocked • Delivery after Payment'), ('Ver Planos GAIA TAX (US$ 9.90–599,90)', 'View GAIA TAX Plans (US$ 9.90–119.90)'), ('Aguardando comando administrativo...', 'Awaiting administrative command...'), ('Assinatura & Workspace Operacional', 'Subscription & Operational Workspace'), ('Painel contínuo em múltiplas abas', 'Continuous multi-tab dashboard'), ('Carregando dados da assinatura...', 'Loading subscription data...'), ('Comprovar titularidade e vincular', 'Prove ownership and link'), ('Acesso Exclusivo de Administrador', 'Administrator-Only Access'), ('Console de Chat IA em Tempo Real', 'Real-Time AI Chat Console'), ('Objetivo e requisitos detalhados', 'Goal and detailed requirements'), ('Centro de Comando Administrativo', 'Administrative Command Center'), ('Autenticar no Centro de Comando', 'Authenticate to the Command Center'), ('audited reviewtomática QUALITY', 'audited automated QUALITY review'), ('test suite aprovada em sandbox', 'test suite approved in sandbox'), ('Consultar arquivos disponíveis', 'Check available files'), ('Token de comprovação do pedido', 'Order proof token'), ('Referência Auditável (SHA-256)', 'Auditable Reference (SHA-256)'), ('Enviar briefing para produção', 'Send briefing to production'), ('Acessar Workspace Tributário', 'Access Tax Workspace'), ('Enviar ou atualizar briefing', 'Send or update briefing'), ('Anexo de referência opcional', 'Optional reference attachment'), ('Backups, Release & Auditoria', 'Backups, Release & Auditing'), ('Inteligência Corporativa 3D', '3D Corporate Intelligence'), ('Abrir GAIA TAX (Tributário)', 'Open GAIA TAX (Tax)'), ('Planos & Proposta Comercial', 'Plans & Commercial Proposal'), ('Catálogo 10/10 & Financeiro', 'Catalog 10/10 & Finance'), ('Fundamentação & Dossiê PDF', 'Legal Basis & PDF Dossier'), ('Abrir Workspace Tributário', 'Open Tax Workspace'), ('Exportar meus dados (JSON)', 'Export my data (JSON)'), ('Atendimento em Tempo Real', 'Real-Time Support'), ('Marca / Título do projeto', 'Brand / Project title'), ('Estabilidade Contínua 24h', 'Continuous 24h Stability'), ('Relatórios de Homologação', 'Certification Reports'), ('Gestão Multi-CNPJ (RBAC)', 'Multi-CNPJ Management (RBAC)'), ('Seu ambiente de trabalho', 'Your workspace'), ('Meus pedidos e briefings', 'My orders and briefings'), ('Meus projetos e chamados', 'My projects and tickets'), ('Auto-Evolução Controlada', 'Controlled Self-Evolution'), ('Conversar com Agente IA', 'Chat with AI Agent'), ('Público-alvo e contexto', 'Target audience and context'), ('13 Agentes & Console IA', '13 Agents & AI Console'), ('Subscribe novo serviço', 'Subscribe to a new service'), ('Sua mensagem para a IA', 'Your message to the AI'), ('Itens reais do projeto', 'Real project items'), ('Prospecção, CRM & PNCP', 'Prospecting, CRM & PNCP'), ('Auto-Reparo Delimitado', 'Bounded Self-Healing'), ('Carregando contagem...', 'Loading count...'), ('Entrar na minha conta', 'Sign in to my account'), ('Qualificação & Escopo', 'Qualification & Scope'), ('Infraestrutura & 24/7', 'Infrastructure & 24/7'), ('Arquitetura & Código', 'Architecture & Code'), ('Recurso no workspace', 'Workspace resource'), ('Nome / identificador', 'Name / identifier'), ('Referência do pedido', 'Order reference'), ('E-mail administrador', 'Administrator email'), ('Esqueci minha senha', 'Forgot my password'), ('Resumo da sua conta', 'Your account summary'), ('Excluir minha conta', 'Delete my account'), ('Alertas de Operador', 'Operator Alerts'), ('9 Linguagens Ativas', '9 Active Languages'), ('Criar conta grátis', 'Create free account'), ('Criar no workspace', 'Create in workspace'), ('Consultar projetos', 'Check projects'), ('Detalhe / Latência', 'Detail / Latency'), ('Últimos 25 eventos', 'Last 25 events'), ('Portal do cliente', 'Client portal'), ('Abrir Pandora One', 'Open Pandora One'), ('Atualizar pedidos', 'Refresh orders'), ('Pedidos Elegíveis', 'Eligible Orders'), ('Todos os serviços', 'All services'), ('Bem-vindo à GAIA', 'Welcome to GAIA'), ('Chamados abertos', 'Open tickets'), ('Tarefas no ciclo', 'Cycle tasks'), ('Catálogo público', 'Public catalog'), ('Recuperar acesso', 'Recover access'), ('Atualizar dados', 'Update details'), ('Limpar conversa', 'Clear conversation'), ('Tarefa do ciclo', 'Cycle task'), ('Minhas entregas', 'My deliveries'), ('Pedido elegível', 'Eligible order'), ('Área do cliente', 'Client area'), ('Executar Agente', 'Run Agent'), ('Privacy e LGPD', 'Privacy and LGPD'), ('Resumo por SKU', 'Summary by SKU'), ('Abrir chamado', 'Open ticket'), ('Sair da conta', 'Sign out'), ('INBOUND ATIVO', 'INBOUND ACTIVE'), ('Revisão & QA', 'Review & QA'), ('Operação TAX', 'TAX Operations'), ('Serviços Fit', 'Fit Services'), ('Mercado Pago', 'Stripe'), ('Atendimento', 'Support'), ('Ver planos', 'View plans'), ('Ver Planos', 'View Plans'), ('CARREGANDO', 'LOADING'), ('Preços TAX', 'TAX Pricing'), ('Habilitado', 'Enabled'), ('Referência', 'Reference'), ('Verificado', 'Verified'), ('Agente IA', 'AI Agent'), ('Descrição', 'Description'), ('Atualizar', 'Refresh'), ('Qualidade', 'Quality'), ('Projetos', 'Projects'), ('Produção', 'Production'), ('Entidade', 'Entity'), ('Detalhes', 'Details'), ('Usuários', 'Users'), ('Cadastro', 'Signup'), ('Projeto', 'Project'), ('Assunto', 'Subject'), ('Serviço', 'Service'), ('Entrega', 'Delivery'), ('Marcas', 'Brands'), ('Canais', 'Channels'), ('Estado', 'State'), ('Senha', 'Password'), ('Marca', 'Brand'), ('Canal', 'Channel'), ('Órgão', 'Agency'), ('Prazo', 'Deadline'), ('Fonte', 'Source'), ('Plano', 'Plan'), ('Sair', 'Sign out'), ('Fase', 'Phase'), ('Ação', 'Action'), ('Tipo', 'Type'), ('Ação', 'Action'), ('Nome', 'Name')]
_GAIA_V15_PT=[('reviewtomática', 'revisão automática'), ('Does not acssa automaticamente contas externas do cliente.', 'Não acessa automaticamente contas externas do cliente.')]
_GAIA_V15_CSS='<style id="gaia-v15-css">html{background:#05070d}[class*=lang-switch],[class*=language-switch],[data-lang-switch]{flex-wrap:wrap!important;z-index:9999!important}body.tax h1,body.tax h2{color:inherit}</style>'
def handler(event,context):
    resp=_GAIA_V15_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            body=resp['body'];q=''
            try:q=str(event.get('rawQueryString') or '')
            except Exception:pass
            m=_GAIA_V15_EN if 'lang=en' in q else _GAIA_V15_PT
            for a,b in m:
                if a in body:body=body.replace(a,b)
            if 'gaia-v15-css' not in body and '</head>' in body:body=body.replace('</head>',_GAIA_V15_CSS+'</head>',1)
            resp=dict(resp);resp['body']=body
    except Exception:pass
    return resp

# gaia-v16 wrapper (residuos EN cliente/admin entidades ja registrados; sem preco novo)
_GAIA_V16_PREV=handler
_GAIA_V16_EN=[('Ex.: Analise o escopo técnico de um projeto de site institucional com formulário inbound para clínica odontológica...', 'E.g.: Analyze the technical scope of an institutional website project with an inbound form for a dental clinic...'), ('Matriz Viva dos 13 Agentes GAIA (6 IA + 7 Determinísticos', 'Live Matrix of the 13 GAIA Agents (6 AI + 7 Deterministic'), ('QA Funcional de Soluções &amp; Delivery Privada', 'Functional QA of Solutions &amp; Private Delivery'), ('Backups &amp; Drill Real de Restauração Isolada', 'Backups &amp; Real Isolated Restore Drill'), ('QA Funcional de Soluções &amp; Entrega Privada', 'Functional QA of Solutions &amp; Private Delivery'), ('QA Funcional de Soluções & Delivery Privada', 'Functional QA of Solutions & Private Delivery'), ('Backups & Drill Real de Restauração Isolada', 'Backups & Real Isolated Restore Drill'), ('Manifesto SHA-256 de Release &amp; Rollback', 'SHA-256 Release &amp; Rollback Manifest'), ('QA Funcional de Soluções & Entrega Privada', 'Functional QA of Solutions & Private Delivery'), ('Manifesto SHA-256 de Release & Rollback', 'SHA-256 Release & Rollback Manifest'), ('Assinatura &amp; Workspace Operacional', 'Subscription &amp; Operational Workspace'), ('Homologação Comercial dos 10 Produtos', 'Commercial Certification of the 10 Products'), ('Assinatura & Workspace Operacional', 'Subscription & Operational Workspace'), ('Prompt técnico / briefing de teste', 'Technical prompt / test briefing'), ('Trilha de Auditoria Administrativa', 'Administrative Audit Trail'), ('Backups, Release &amp; Auditoria', 'Backups, Release &amp; Auditing'), ('Catálogo 10/10 &amp; Financeiro', 'Catalog 10/10 &amp; Finance'), ('Plans &amp; Proposta Comercial', 'Plans &amp; Commercial Proposal'), ('Backups, Release & Auditoria', 'Backups, Release & Auditing'), ('13 Agentes &amp; Console IA', '13 Agents &amp; AI Console'), ('Catálogo 10/10 & Financeiro', 'Catalog 10/10 & Finance'), ('Plans & Proposta Comercial', 'Plans & Commercial Proposal'), ('Prospecção, CRM &amp; PNCP', 'Prospecting, CRM &amp; PNCP'), ('Qualificação &amp; Escopo', 'Qualification &amp; Scope'), ('Infraestrutura &amp; 24/7', 'Infrastructure &amp; 24/7'), ('Individual &amp; Conjunta', 'Individual &amp; Joint'), ('Buscar por e-mail ou nome', 'Search by email or name'), ('Arquitetura &amp; Código', 'Architecture &amp; Code'), ('13 Agentes & Console IA', '13 Agents & AI Console'), ('Catálogo e contratação', 'Catalog and contracting'), ('Prospecção, CRM & PNCP', 'Prospecting, CRM & PNCP'), ('Qualificação & Escopo', 'Qualification & Scope'), ('Infraestrutura & 24/7', 'Infrastructure & 24/7'), ('Individual & Conjunta', 'Individual & Joint'), ('Arquitetura & Código', 'Architecture & Code'), ('Componente / Check', 'Component / Check'), ('Pedidos Elegíveis', 'Eligible Orders'), ('Confirmar e-mail', 'Confirm email'), ('Revisão &amp; QA', 'Review &amp; QA'), ('customizationl', 'customization'), ('Revisão & QA', 'Review & QA'), ('test suitees', 'test suites'), ('Mercado Pago', 'Stripe'), ('Criar conta', 'Create account'), ('WhatsApp IA', 'WhatsApp AI'), ('13 agentes', '13 agents'), ('automatica', 'automated'), ('dossiêr', 'dossier')]
def handler(event,context):
    resp=_GAIA_V16_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            body=resp['body'];q=''
            try:q=str(event.get('rawQueryString') or '')
            except Exception:pass
            if 'lang=en' in q:
                for a,b in _GAIA_V16_EN:
                    if a in body:body=body.replace(a,b)
            resp=dict(resp);resp['body']=body
    except Exception:pass
    return resp

# gaia-v17 wrapper (fonte-unica expandida; sitemap/fontes idempotente/seletor viewport/links lang; sem preco novo)
import re as _re17
_GAIA_V17_PREV=handler
_GAIA_V17_CSS='<style id="gaia-v17-css">[class*=lang],[class*=language],[data-lang-switch]{max-width:calc(100vw - 24px)!important;right:12px!important;box-sizing:border-box!important}a[href*="wa.me"],a[href*="whatsapp"]{color:#25d366!important;opacity:1!important;visibility:visible!important}</style>'
def handler(event,context):
    resp=_GAIA_V17_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            body=resp['body'];path=str(event.get('rawPath') or '');q=str(event.get('rawQueryString') or '')
            lang='en' if 'lang=en' in q else 'pt'
            if 'sitemap' in path:
                body=body.replace('<url><loc>https://gaia.lamayoai.com/tax/planos</loc></url>','')
            body=_re17.sub(r'Clienteeee+', 'Client' if lang=='en' else 'Cliente', body)
            body=_re17.sub(r'Planooo+', 'Plans' if lang=='en' else 'Planos', body)
            body=_re17.sub(r'Limitees+', 'Limits' if lang=='en' else 'Limites', body)
            def _langlink(m):
                href=m.group(2)
                if 'lang=' in href or href.startswith(('#','mailto:','tel:')) or 'wa.me' in href or any(href.split('?')[0].lower().endswith(e) for e in ('.css','.js','.mjs','.png','.jpg','.jpeg','.webp','.gif','.svg','.ico','.woff','.woff2','.webmanifest','.json','.map','.xml','.txt')): return m.group(0)
                sep='&' if '?' in href else '?'
                return m.group(1)+href+sep+'lang='+lang+m.group(3)
            body=_re17.sub(r'(href=")(/(?:planos|assinaturas|contratar|cliente|login|cadastro|termos|privacidade|admin|pandora-one|tax)[^"#]*)(")', _langlink, body)
            if 'gaia-v17-css' not in body and '</head>' in body: body=body.replace('</head>',_GAIA_V17_CSS+'</head>',1)
            resp=dict(resp);resp['body']=body
    except Exception: pass
    return resp

# gaia-v18 wrapper (itens ja registrados: tax/app EN corpo PT+botao sem preco, contratar EN secao Tax PT,
# fontes-e-limites EN corpo PT+WhatsApp rodape+idempotencia Clienteeeee, termos/privacidade/cadastro
# links sem lang+residuos costmer/e a LGPD/automatedlly; preco canonico intacto, PT MP / EN Stripe)
import re as _re_v18
_GAIA_V18_PREV=handler
_GAIA_V18_EN=[
('O GAIA TAX utiliza a mesma conta verificada da Área do Cliente para isolar suas organizações, CNPJs, assinaturas no Stripe e XMLs NF-e 55 com segurança.','GAIA TAX uses the same verified Client Area account to isolate your organizations, CNPJs, Stripe subscriptions and NF-e 55 XML files securely.'),
('O GAIA TAX utiliza a mesma conta verificada da Área do Cliente para isolar suas organizações, CNPJs, assinaturas no Mercado Pago e XMLs NF-e 55 com segurança.','GAIA TAX uses the same verified Client Area account to isolate your organizations, CNPJs, Stripe subscriptions and NF-e 55 XML files securely.'),
('Declaro ter lido e aceito os Termos de Uso (v.2026-12-13) e a Política de Privacidade (LGPD) , ciente de que o GAIA TAX utiliza motor open-source MIT da Receita Federal, não é homologado pela RFB e exige revisão por profissional habilitado.','I declare I have read and accepted the Terms of Use (v.2026-12-13) and the Privacy Policy (LGPD), aware that GAIA TAX uses the Brazilian Federal Revenue MIT open-source engine, is not certified by the RFB and requires review by a qualified professional.'),
('Declaro ter lido e aceito os Termos de Uso (v.2026-12-13) e a Política de Privacidade (LGPD), ciente de que o GAIA TAX utiliza motor open-source MIT da Receita Federal, não é homologado pela RFB e exige revisão por profissional habilitado.','I declare I have read and accepted the Terms of Use (v.2026-12-13) and the Privacy Policy (LGPD), aware that GAIA TAX uses the Brazilian Federal Revenue MIT open-source engine, is not certified by the RFB and requires review by a qualified professional.'),
('Ao clicar em Assinar, o pedido é registrado com aceite de termos e você será direcionado ao checkout oficial do Stripe.','By clicking Subscribe, the order is registered with acceptance of the terms and you will be directed to the official Stripe checkout.'),
('Ao clicar em Assinar, o pedido é registrado com aceite de termos e você será direcionado ao checkout oficial do Mercado Pago.','By clicking Subscribe, the order is registered with acceptance of the terms and you will be directed to the official Stripe checkout.'),
('Separação de Resultados: Totais CALCULADO e CALCULO_SIMULADO são apresentados em quadros distintos e exigem revisão profissional.','Separation of Results: CALCULATED and SIMULATED_CALCULATION totals are shown in separate panels and require professional review.'),
('Gerencie os membros da organização conforme o limite de usuários do plano contratado (papéis: leitor, analista, revisor, financeiro, gestor).','Manage organization members within the contracted plan user limit (roles: reader, analyst, reviewer, finance, manager).'),
('Envie até 25 arquivos .xml (até 5 MB por lote HTTPS). O motor valida segurança XXE, calcula item a item e aponta diferenças em relação ao XML declarado.','Send up to 25 .xml files (up to 5 MB per HTTPS batch). The engine validates XXE security, calculates item by item and flags differences from the declared XML.'),
('Consultas executadas diretamente na base local offline da Receita Federal (Licença MIT).','Queries run directly on the local offline Brazilian Federal Revenue database (MIT License).'),
('Converse em tempo real com os agentes IA para tirar dúvidas, planejar escopo e escolher o plano ideal. Simulações fiscais, auditorias XML NF-e 55 e entregas técnicas são liberadas automatedmente após a confirmação do pagamento.','Chat in real time with the AI agents to answer questions, plan scope and choose the ideal plan. Tax simulations, NF-e 55 XML audits and technical deliveries unlock automatically after payment confirmation.'),
('Olá! O chat em tempo real já está liberado para você após o cadastro. Selecione um agente IA abaixo e envie sua dúvida sobre Reforma Tributária, GAIA TAX ou escopo de projeto.','Hello! Real-time chat is already unlocked for you after signup. Select an AI agent below and send your question about Tax Reform, GAIA TAX or project scope.'),
('Cálculo assistido e não-assistido de CBS/IBS no Simples Nacional em base local sincronizada com a Receita Federal.','Assisted and non-assisted CBS/IBS calculation for Simples Nacional on a local database synced with the Brazilian Federal Revenue.'),
('Envie ou cole o XML da NFS-e Padrão Nacional para gerar o PDF oficial offline via motor Go 1.27.1 em loopback privado.','Send or paste the National Standard NFS-e XML to generate the official PDF offline via the Go 1.27.1 engine on private loopback.'),
('Aviso Legal: Produto comercial independente desenvolvido por GAIA NEMISIS sobre motor open-source da Receita Federal (Licença MIT). Não homologado pela Receita Federal; resultados exigem revisão profissional habilitada.','Legal Notice: Independent commercial product developed by GAIA NEMISIS on the Brazilian Federal Revenue open-source engine (MIT License). Not certified by the Brazilian Federal Revenue; results require qualified professional review.'),
('Produto comercial independente desenvolvido por GAIA NEMISIS sobre motor open-source da Receita Federal (Licença MIT). Não homologado pela Receita Federal; resultados exigem revisão profissional habilitada.','Independent commercial product developed by GAIA NEMISIS on the Brazilian Federal Revenue open-source engine (MIT License). Not certified by the Brazilian Federal Revenue; results require qualified professional review.'),
('Escopo ativo: Regime Regular (CBS, IBS e IS + XML NF-e modelo 55), Simples Nacional (CBS/IBS) e Gerador DANFSe PDF (NFS-e) sobre motores oficiais open-source MIT da RFB.','Active scope: Regular Regime (CBS, IBS and IS + NF-e model 55 XML), Simples Nacional (CBS/IBS) and DANFSe PDF Generator (NFS-e) on official RFB MIT open-source engines.'),
('Motores ativos em isolamento loopback: Regime Regular (NF-e 55 + simulação CBS/IBS/IS), Simples Nacional (CBS/IBS) e Gerador DANFSe PDF (NFS-e).','Active engines in loopback isolation: Regular Regime (NF-e 55 + CBS/IBS/IS simulation), Simples Nacional (CBS/IBS) and DANFSe PDF Generator (NFS-e).'),
('CST e cClassTrib nunca são inventados ou inferidos quando ausentes no XML; itens sem classificação permanecem como entrada_invalida / pendente .','CST and cClassTrib are never invented or inferred when absent from the XML; unclassified items remain as entrada_invalida / pendente.'),
('Cálculos com CALCULO_SIMULADO ou X-Warning-Dados-Simulados exibem obrigatoriamente marca d\'água SIMULACAO / RESULTADO PARCIAL em relatórios PDF e telas.','Calculations with CALCULO_SIMULADO or X-Warning-Dados-Simulados must display a SIMULATION / PARTIAL RESULT watermark in PDF reports and screens.'),
('Todos os resultados exigem revisão por contador ou advogado tributarista habilitado antes de uso fiscal ou jurídico definitivo (não homologado pela RFB).','All results require review by a qualified accountant or tax lawyer before definitive fiscal or legal use (not certified by the RFB).'),
('Simulação no motor Regime Regular com separação automática 2026 vs 2027+ e alíquotas nominais.','Regular Regime engine simulation with automatic 2026 vs 2027+ separation and nominal rates.'),
('Upload de até 25 XMLs por lote com detecção de divergências item a item e revisão humana auditável.','Upload up to 25 XML files per batch with item-by-item discrepancy detection and auditable human review.'),
('Consulta normativa do motor RTC, recálculo v2 e relatórios executivos PDF com SHA-256.','RTC engine regulatory lookup, v2 recalculation and executive PDF reports with SHA-256.'),
('Plataforma SaaS dedicada à auditoria automática de notas fiscais XML NF-e 55, simulação CBS/IBS Estadual/IBS Municipal/IS, fundamentação legal e gestão multi-CNPJ com isolamento por escritório.','Dedicated SaaS platform for automatic NF-e 55 XML invoice auditing, State CBS/IBS/Municipal IBS/IS simulation, legal basis and multi-CNPJ management with office isolation.'),
('NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA (CBS • IBS • IS)','NATIONWIDE EXPANSION • TAX REFORM (CBS • IBS • IS)'),
('GAIA TAX — Inteligência Tributária para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms'),
('GAIA TAX · Inteligência Tributária','GAIA TAX · Tax Intelligence'),
('Entre na sua conta GAIA para assinar e acessar o Workspace','Sign in to your GAIA account to subscribe and access the Workspace'),
('I have read and agree to the Terms of Use (version 2026-12-01) e a Privacy Policy','I have read and agree to the Terms of Use (version 2026-12-01) and the Privacy Policy'),
('Sources Oficiais, Atribuição MIT e Limites de Escopo','Official Sources, MIT Attribution and Scope Limits'),
('Fontes Oficiais, Atribuição MIT e Limites de Escopo','Official Sources, MIT Attribution and Scope Limits'),
('Sources e Limites — GAIA TAX','Sources and Limits — GAIA TAX'),
('Fontes e Limites — GAIA TAX','Sources and Limits — GAIA TAX'),
('Motores Referenciados (Licenca MIT)','Referenced Engines (MIT License)'),
('Motores Referenciados (Licença MIT)','Referenced Engines (MIT License)'),
('(ativo em produção — TAX_SIMPLES=true)','(active in production — TAX_SIMPLES=true)'),
('(ativo em produção — TAX_DANFSE=true)','(active in production — TAX_DANFSE=true)'),
('(ativo em produção)','(active in production)'),
('SQLite verificada:','verified SQLite:'),
('Binário SHA-256:','Binary SHA-256:'),
('Limites Conhecidos','Known Limits'),
('Channels e Documentos:','Channels and Documents:'),
('Canais e Documentos:','Channels and Documents:'),
('Sources e Limites MIT','MIT Sources and Limits'),
('Fontes e Limites MIT','MIT Sources and Limits'),
('Sources &amp; Limites','Sources &amp; Limits'),
('Fontes &amp; Limites','Sources &amp; Limits'),
('Sources & Limites','Sources & Limits'),
('Fontes & Limites','Sources & Limits'),
('Assinar ou alterar plano oficial (Stripe)','Subscribe to or change the official plan (Stripe)'),
('Assinar ou alterar plano oficial (Mercado Pago)','Subscribe to or change the official plan (Stripe)'),
('E-mail do pagador no Stripe (para recibo e assinatura)','Payer email at Stripe (for receipt and subscription)'),
('E-mail do pagador no Mercado Pago (para recibo e assinatura)','Payer email at Stripe (for receipt and subscription)'),
('Entrar e Continuar para Assinatura','Sign in and Continue to Subscription'),
('Verificando sessão autenticada...','Checking authenticated session...'),
('Organização / Escritório ativo','Active Organization / Office'),
('Ou criar nova organização','Or create a new organization'),
('Escritório Contábil','Accounting Office'),
('Advocacia Tributária','Tax Law Firm'),
('Departamento Fiscal / Empresa','Tax Department / Company'),
('Contador / Consultor Autônomo','Independent Accountant / Consultant'),
('Criar Organização','Create Organization'),
('Histórico de Pedidos &amp; Assinaturas','Order &amp; Subscription History'),
('Histórico de Pedidos & Assinaturas','Order & Subscription History'),
('Cadastrar CNPJ na Carteira','Register CNPJ in the Portfolio'),
('CNPJ (numérico ou alfanumérico)','CNPJ (numeric or alphanumeric)'),
('Código Município IBGE (7 dígitos)','IBGE Municipality Code (7 digits)'),
('Adicionar CNPJ','Add CNPJ'),
('CNPJs da Organização','Organization CNPJs'),
('Equipe &amp; Permissões RBAC','Team &amp; RBAC Permissions'),
('Equipe & Permissões RBAC','Team & RBAC Permissions'),
('UUID da Conta GAIA (account_subject)','GAIA Account UUID (account_subject)'),
('Papel RBAC','RBAC Role'),
('Adicionar / Refresh Membro','Add / Refresh Member'),
('Adicionar / Atualizar Membro','Add / Update Member'),
('Simulação Manual Regime Regular (Motor RTC 1.7.3)','Manual Regular Regime Simulation (RTC Engine 1.7.3)'),
('Empresa da carteira','Portfolio company'),
('Data/Hora Fato Gerador (ISO com fuso)','Taxable Event Date/Time (ISO with timezone)'),
('UF Destino/Operação','Destination/Operation State'),
('Município IBGE (7 dígitos)','IBGE Municipality (7 digits)'),
('Base de Cálculo (R$)','Calculation Base (R$)'),
('Modo RTC','RTC Mode'),
('Observabilidade (aceita simulação)','Observability (accepts simulation)'),
('Integral (estrito)','Full (strict)'),
('Alíquota CBS % (2027+)','CBS Rate % (2027+)'),
('IBS Estadual % (2027+)','State IBS % (2027+)'),
('IBS Municipal % (2027+)','Municipal IBS % (2027+)'),
('Executar Simulação CBS / IBS / IS','Run CBS / IBS / IS Simulation'),
('Auditoria Fiscal em Lote — XML NF-e Modelo 55','Batch Tax Audit — NF-e Model 55 XML'),
('Execuções &amp; Auditorias Recentes','Recent Runs &amp; Audits'),
('Execuções & Auditorias Recentes','Recent Runs & Audits'),
('Consulta Oficial RFB RTC 1.7.3 — NCM · cClassTrib · Fundamentação Legal','Official RFB RTC 1.7.3 Lookup — NCM · cClassTrib · Legal Basis'),
('Data de Vigência','Effective Date'),
('Consultar NCM (8 dígitos)','Look up NCM (8 digits)'),
('Filtro Texto / CST / cClassTrib','Text / CST / cClassTrib Filter'),
('Consultar NCM','Look up NCM'),
('Listar cClassTrib CBS/IBS','List CBS/IBS cClassTrib'),
('Fundamentações Legais','Legal Bases'),
('Chat em Tempo Real com Agentes IA (Ollama qwen3:8b + GUARDIAN)','Real-Time Chat with AI Agents (Ollama qwen3:8b + GUARDIAN)'),
('Chat Liberado após Signup • Delivery/Auditoria após Pagamento','Chat Unlocked after Signup • Delivery/Audit after Payment'),
('GUARDIAN · Chat consultivo ativo','GUARDIAN · Advisory chat active'),
('GAIA TAX — Inteligência Tributária','GAIA TAX — Tax Intelligence'),
('Simulador RTC Simples Nacional 1.0.2 (NT 2026.005 — Offline RFB V0074)','Simples Nacional RTC Simulator 1.0.2 (NT 2026.005 — Offline RFB V0074)'),
('Data do Fato Gerador','Taxable Event Date'),
('Documento (tpDoc)','Document (tpDoc)'),
('CRT Emitente','Issuer CRT'),
('1 — Simples Nacional','1 — Simples Nacional'),
('3 — Normal (Apuração por fora)','3 — Normal (separate assessment)'),
('Padrão / Não aplicável','Default / Not applicable'),
('2 — Apuração por fora','2 — Separate assessment'),
('Modo de Cálculo','Calculation Mode'),
('Não-Assistido (/simples/simulate-nao-assistido)','Non-Assisted (/simples/simulate-nao-assistido)'),
('Atividade Simples (cAtivSN)','Simples Activity (cAtivSN)'),
('Valor IS (vIS)','IS Amount (vIS)'),
('Alíquota pIBSSN (%)','pIBSSN Rate (%)'),
('Alíquota pCBSSN (%)','pCBSSN Rate (%)'),
('Simular Simples Nacional 1.0.2','Simulate Simples Nacional 1.0.2'),
('Consultar Atividades RFB','Look up RFB Activities'),
('Gerador Oficial DANFSe PDF 1.0.0 (NFS-e Padrão Nacional)','Official DANFSe PDF Generator 1.0.0 (National Standard NFS-e)'),
('Arquivo XML NFS-e (.xml)','NFS-e XML File (.xml)'),
('Exibir Canhoto','Show Stub'),
('Sobrescrever cStat (Opcional)','Override cStat (Optional)'),
('Padrão do XML','XML Default'),
('100 — Autorizada','100 — Authorized'),
('101 — Cancelada','101 — Cancelled'),
('102 — Substituída','102 — Replaced'),
('Conteúdo XML da NFS-e','NFS-e XML Content'),
('Gerar PDF DANFSe Oficial (Motor 1.0.0)','Generate Official DANFSe PDF (Engine 1.0.0)'),
('Abrir Workspace Tributário','Open Tax Workspace'),
('Conhecer GAIA TAX e Assinar','Discover GAIA TAX and Subscribe'),
('Calculadora CBS / IBS / IS','CBS / IBS / IS Calculator'),
('Fundamentação &amp; Dossiê PDF','Legal Basis &amp; PDF Dossier'),
('Fundamentação & Dossiê PDF','Legal Basis & PDF Dossier'),
('Gestão Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'),
('Termos Legais &amp; LGPD — GAIA NEMISIS / GAIA TAX','Legal Terms &amp; LGPD — GAIA NEMISIS / GAIA TAX'),
('Termos Legais & LGPD — GAIA NEMISIS / GAIA TAX','Legal Terms & LGPD — GAIA NEMISIS / GAIA TAX'),
('Termos Legais — GAIA TAX','Legal Terms — GAIA TAX'),
('Carregando documento legal...','Loading legal document...'),
('Carregando documento...','Loading document...'),
('Li e concordo com os Termos','I have read and agree to the Terms'),
('Abrir página completa','Open full page'),
('Ler termos por escrito','Read the terms in writing'),
('Ler Termos de Uso','Read Terms of Use'),
('Política de Privacidade (LGPD)','Privacy Policy (LGPD)'),
('Termos de Uso (v.2026-12-13)','Terms of Use (v.2026-12-13)'),
('Termos de Uso','Terms of Use'),
('Experiência 3D','3D Experience'),
('Área do Cliente','Client Area'),
('Baixar App','Download App'),
('Modo Claro','Light Mode'),
('Modo Escuro','Dark Mode'),
('Create account gratuita','Create free account'),
('Criar conta gratuita','Create free account'),
('E-mail da conta GAIA','GAIA account email'),
('Password (12+ caracteres)','Password (12+ characters)'),
('Senha (12+ caracteres)','Password (12+ characters)'),
('Refresh Dados','Refresh Data'),
('Atualizar Dados','Refresh Data'),
('Plans &amp; Assinatura','Plans &amp; Subscription'),
('Plans & Assinatura','Plans & Subscription'),
('Planos &amp; Assinatura','Plans &amp; Subscription'),
('Empresas &amp; Equipe (RBAC)','Companies &amp; Team (RBAC)'),
('Empresas & Equipe (RBAC)','Companies & Team (RBAC)'),
('Simulador CBS/IBS/IS','CBS/IBS/IS Simulator'),
('Auditoria XML NF-e 55 &amp; PDF','NF-e 55 XML Audit &amp; PDF'),
('Auditoria XML NF-e 55 & PDF','NF-e 55 XML Audit & PDF'),
('Fundamentação Legal &amp; NCM','Legal Basis &amp; NCM'),
('Fundamentação Legal & NCM','Legal Basis & NCM'),
('Chat IA em Tempo Real','Real-Time AI Chat'),
('Gerador DANFSe (PDF)','DANFSe Generator (PDF)'),
('Enviar e Auditar XMLs','Send and Audit XMLs'),
('Arquivos XML NF-e 55','NF-e 55 XML Files'),
('Enviar Mensagem','Send Message'),
('Limpar Conversa','Clear Conversation'),
('Razão Social','Legal Name'),
('Analista','Analyst'),('Revisor','Reviewer'),('Financeiro','Finance'),('Gestor','Manager'),('Leitor','Reader'),
('Status','Status'),('Ativo','Active'),('Revogado','Revoked'),
('Empresa','Company'),('Quantidade','Quantity'),('Observabilidade','Observability'),('Integral','Full'),
('Assinaturas','Subscriptions'),('Assinatura','Subscription'),('Perfil','Profile'),
('automatedmente','automatically'),('automatedlly','automatically'),('costmer','customer'),
('e a LGPD','and the LGPD'),('</a> e a <a','</a> and the <a'),('· Inteligência Tributária','· Tax Intelligence'),('Mercado Pago','Stripe'),
]
_GAIA_V18_PT=[('automatedmente','automaticamente'),('automatedlly','automaticamente')]
_GAIA_V18_CSS=('<style id="gaia-v18-css">'
'a[href*="wa.me"],a[href*="whatsapp"]{color:#0f7a3d!important;font-weight:700!important;text-decoration:underline!important}'
'[class*=lang-switch],[class*=language-switch],[data-lang-switch]{flex-wrap:wrap!important;z-index:9999!important;max-width:100vw!important}'
'</style>')
def _gaia_v18_transform(body,lang):
    # fix corrupt client-side i18n dictionary entries at the source (idempotence root cause)
    body=body.replace('["automátically","automatedlly"]','["automátically","automatically"]')
    body=body.replace('["Área do Client","Client Area"]','["Área do Cliente","Client Area"]')
    body=_re_v18.sub(r'Cliente{2,}','Cliente' if lang!='en' else 'Client',body)
    body=_re_v18.sub(r'Client e{2,}','Cliente' if lang!='en' else 'Client',body)
    pairs=_GAIA_V18_EN if lang=='en' else _GAIA_V18_PT
    for a,b in pairs:
        if a in body: body=body.replace(a,b)
    # canonical Tax prices visible before plan buttons on /tax/app (no price change)
    if 'gaia-v18-precos' not in body:
        if lang=='en':
            anchor='Subscribe to or change the official plan (Stripe)</h3>'
            strip='</h3><p id="gaia-v18-precos">GAIA TAX plans: Individual US$ 9.90/month · Accountant US$ 19.90/month · Law Firm US$ 29.90/month · Office US$ 59.90/month · Corporate US$ 119.90/month — checkout via Stripe.</p>'
        else:
            anchor='Assinar ou alterar plano oficial (Mercado Pago)</h3>'
            strip='</h3><p id="gaia-v18-precos">Planos GAIA TAX: Individual R$ 49,90/mês · Contador R$ 99,90/mês · Advocacia R$ 149,90/mês · Escritório R$ 299,90/mês · Empresarial R$ 599,90/mês — checkout via Mercado Pago.</p>'
        if anchor in body: body=body.replace(anchor,anchor[:-5]+strip,1)
    # preserve lang on internal page links (skip assets/anchors/external)
    def _fix(m):
        q,href=m.group(1),m.group(2)
        if 'lang=' in href or href.startswith(('#','//')): return m.group(0)
        path=href.split('?')[0].split('#')[0]
        if _re_v18.search(r'\.(css|js|png|jpg|jpeg|svg|ico|json|webmanifest|woff2?)$',path): return m.group(0)
        sep='&' if '?' in href else '?'
        if '#' in href:
            base,frag=href.split('#',1); sep='&' if '?' in base else '?'
            return 'href='+q+base+sep+'lang='+lang+'#'+frag+q
        return 'href='+q+href+sep+'lang='+lang+q
    body=_re_v18.sub(r'href=(["\'])(/[^"\']*)\1',_fix,body)
    if 'gaia-v18-css' not in body and '</head>' in body:
        body=body.replace('</head>',_GAIA_V18_CSS+'</head>',1)
    return body
def handler(event,context):
    resp=_GAIA_V18_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            q=''
            try:q=str(event.get('rawQueryString') or '')
            except Exception:pass
            lang='en' if 'lang=en' in q else 'pt'
            resp=dict(resp);resp['body']=_gaia_v18_transform(resp['body'],lang)
    except Exception:pass
    return resp

# gaia-v19 wrapper (Pandora One contraste/layout screenshot David 23:23: texto preto fundo preto,
# botoes crus, links azuis; checklist congelado item Pandora, preco canonico intacto)
_GAIA_V19_PREV=handler
_GAIA_V19_CSS=('<style id="gaia-v19-pandora-css">'
'html,body{background:#0b0f17!important;color:#f5f7fa!important}'
'body,body *{color:#f5f7fa!important}'
'h1,h2,h3,h4,strong,b{color:#ffffff!important}'
'p,span,div,li,td,th,label,small{color:#e8edf5!important}'
'a{color:#7dd3fc!important;text-decoration:underline!important}'
'a:visited{color:#c4b5fd!important}'
'button,input[type=button],input[type=submit]{background:#1c2536!important;color:#ffffff!important;'
'border:1px solid #d4af37!important;border-radius:8px!important;padding:8px 14px!important;'
'min-height:40px!important;cursor:pointer!important;font-weight:600!important}'
'button:hover{background:#27334d!important}'
'input,textarea,select{background:#111827!important;color:#ffffff!important;'
'border:1px solid #475569!important;border-radius:8px!important}'
'input::placeholder,textarea::placeholder{color:#a8b3c5!important}'
'[class*=card],[class*=panel],[class*=workspace],[class*=sidebar]{background:#111827!important;'
'border-color:#334155!important}'
'</style>')
def handler(event,context):
    resp=_GAIA_V19_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            path=str(event.get('rawPath') or event.get('path') or '')
            body=resp['body']
            if ('pandora' in path.lower() or 'PANDORA ONE' in body) and 'gaia-v19-pandora-css' not in body and '</head>' in body:
                resp=dict(resp);resp['body']=body.replace('</head>',_GAIA_V19_CSS+'</head>',1)
    except Exception:pass
    return resp

# gaia-v20 wrapper (Pandora One contraste/layout screenshot David 23:23: texto preto fundo preto,
# botoes crus, links azuis; checklist congelado item Pandora, preco canonico intacto)
_GAIA_V20_PREV=handler
_GAIA_V20_CSS=('<style id="gaia-v20-pandora-css">'
'html,body{background:#0b0f17!important;color:#f5f7fa!important}'
'body,body *{color:#f5f7fa!important}'
'h1,h2,h3,h4,strong,b{color:#ffffff!important}'
'p,span,div,li,td,th,label,small{color:#e8edf5!important}'
'a{color:#7dd3fc!important;text-decoration:underline!important}'
'a:visited{color:#c4b5fd!important}'
'button,input[type=button],input[type=submit]{background:#1c2536!important;color:#ffffff!important;'
'border:1px solid #d4af37!important;border-radius:8px!important;padding:8px 14px!important;'
'min-height:40px!important;cursor:pointer!important;font-weight:600!important}'
'button:hover{background:#27334d!important}'
'input,textarea,select{background:#111827!important;color:#ffffff!important;'
'border:1px solid #475569!important;border-radius:8px!important}'
'input::placeholder,textarea::placeholder{color:#a8b3c5!important}'
'[class*=card],[class*=panel],[class*=workspace],[class*=sidebar]{background:#111827!important;'
'border-color:#334155!important}'
'[class*=lang],[id*=lang]{max-width:calc(100vw - 24px)!important;right:12px!important;box-sizing:border-box!important}'
'@media(max-width:768px){button,a{min-height:44px}table{display:block;overflow-x:auto}}'
'</style>')
def handler(event,context):
    resp=_GAIA_V20_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            path=str(event.get('rawPath') or event.get('path') or '')
            body=resp['body']
            if '<html' in body.lower() and 'gaia-v20-pandora-css' not in body and '</head>' in body:
                resp=dict(resp)
                if 'lang=en' in str(event.get('rawQueryString') or ''):
                    for a,b in [('Sua Gaia hoje','Your Gaia today'),('Sua Gaia','Your Gaia'),('Você','You'),('Modo Escuro','Dark mode'),('Modo Claro','Light mode'),('Baixar App','Download App'),('Área do Cliente','Client Area'),('Área do Client','Client Area')]:
                        body=body.replace(a,b)
                resp['body']=body.replace('</head>',_GAIA_V20_CSS+'</head>',1)
    except Exception:pass
    return resp

# gaia-v21 wrapper (itens ja registrados: Pandora One EN corpo PT, cliente EN placeholders/residuos,
# admin EN residuos corpo, planos EN bloco Tax PT, assinaturas EN Autoriz, cadastro versao docs
# 2026-12-01 vs publicada 2026-12-13, termos/privacidade coluna vazia/titulos/seletor cortado,
# cadastro coluna vazia, hamburguer aria-expanded/rotulo; preco canonico intacto, PT MP / EN Stripe)
import re as _re_v21
_GAIA_V21_PREV=handler
_GAIA_V21_EN=[
('NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA (CBS • IBS • IS)','NATIONWIDE EXPANSION • TAX REFORM (CBS • IBS • IS)'),
('GAIA TAX — Inteligência Tributária para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms'),
('Simulação no motor Regime Regular com separação automática 2026 vs 2027+ e alíquotas nominais.','Regular Regime engine simulation with automatic 2026 vs 2027+ separation and nominal rates.'),
('Upload de até 25 XMLs por lote com detecção de divergências item a item e revisão humana auditável.','Upload up to 25 XML files per batch with item-by-item discrepancy detection and auditable human review.'),
('Consulta normativa do motor RTC, recálculo v2 e relatórios executivos PDF com SHA-256.','RTC engine regulatory lookup, v2 recalculation and executive PDF reports with SHA-256.'),
('Fundamentação &amp; Dossiê PDF','Legal Basis &amp; PDF Dossier'),('Fundamentação & Dossiê PDF','Legal Basis & PDF Dossier'),
('Gestão Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'),
('Abrir Workspace Tributário','Open Tax Workspace'),
('AutorizI authorize','I authorize'),('AutorizoI authorize','I authorize'),
# Pandora One EN
('10 grátis','10 free'),('Conversação por voz','Voice conversation'),('Geração de imagens','Image generation'),
('CONVERSAS','CONVERSATIONS'),('Nova conversa','New conversation'),('ADMINISTRAÇÃO MESTRE','MASTER ADMINISTRATION'),
('Segurança e auditoria','Security and auditing'),('ECOSSISTEMA GAIA','GAIA ECOSYSTEM'),
('Processamento local','Local processing'),('Verificando acesso...','Checking access...'),
('Inteligência artificial','Artificial intelligence'),('Sessão protegida','Protected session'),
('Conectando','Connecting'),('Como posso ajudar?','How can I help?'),
('Converse naturalmente, gere código em sandbox seguro com Developer Core e planeje arquiteturas com Antigravity.','Chat naturally, generate code in a secure sandbox with Developer Core and plan architectures with Antigravity.'),
('Organizar uma ideia','Organize an idea'),('Transforme uma ideia em próximos passos.','Turn an idea into next steps.'),
('Entender algo complexo','Understand something complex'),('Explicações claras e exemplos úteis.','Clear explanations and useful examples.'),
('Projects &amp; Código','Projects &amp; Code'),('Projects & Código','Projects & Code'),
('Use Developer Core ou Antigravity no seu workspace.','Use Developer Core or Antigravity in your workspace.'),
('(Isolado ·','(Isolated ·'),('Testar','Test'),('Promover','Promote'),('Parar Execução','Stop Execution'),
('Execução em Tempo Real (Streaming + Terminal + Visão)','Real-Time Execution (Streaming + Terminal + Vision)'),
('Pronto no sandbox','Ready in the sandbox'),('Tokens IA (Live)','AI Tokens (Live)'),
('Screenshots / Diffs / Visão','Screenshots / Diffs / Vision'),
('Iniciar Ubuntu Sandbox','Start Ubuntu Sandbox'),('Encerrar','Close'),('Capturar Tela','Capture Screen'),
('Abrir Terminal','Open Terminal'),('Abrir Chrome','Open Chrome'),('Playwright + Visão','Playwright + Vision'),
('Desktop parado','Desktop stopped'),('Enviar Texto','Send Text'),
('Validando sua sessão...','Validating your session...'),
('Developer Core &amp; Antigravity em modo usuário não alteram servidores.','Developer Core &amp; Antigravity in user mode do not change servers.'),
('Studio: 400/dia · GAIA TAX pago: 300/dia robustos.','Studio: 400/day · paid GAIA TAX: 300/day robust.'),
('Sem projeto selecionado','No project selected'),('Voz','Voice'),
('Terms of Use &amp; Política de Privacidade (LGPD/CDC)','Terms of Use &amp; Privacy Policy (LGPD/CDC)'),
('Toque no orbe para falar','Tap the orb to talk'),('Abrir menu','Open menu'),
('URL localhost ou gaia.lamayoai.com','localhost URL or gaia.lamayoai.com'),
('Digite texto para enviar ao desktop sandbox e pressione Enviar...','Type text to send to the sandbox desktop and press Send...'),
('Envie uma mensagem para Pandora One...','Send a message to Pandora One...'),
# cliente EN placeholders/residuos
('Converse em tempo real com a IA: tire dúvidas técnicas, planeje o escopo do seu projeto ou consulte planos...','Chat in real time with the AI: ask technical questions, plan your project scope or check plans...'),
('Ex.: Brand Horizonte ou Channel Instagram','E.g.: Horizonte Brand or Instagram Channel'),
('Ex.: Pequenas e médias empresas B2B','E.g.: Small and mid-sized B2B companies'),
('Uma linha por item','One line per item'),
('Token recebido na contratação ou ID do provedor','Token received at contracting or provider ID'),
('CREATIVE e DEVELOPER','CREATIVE and DEVELOPER'),
('até 5 MB — opcional','up to 5 MB — optional'),
# admin EN residuos
('Checks do Watchdog','Watchdog Checks'),('Multidisciplinar','Multidisciplinary'),
('Verificação Estrutural, Formal &amp; Testes','Structural, Formal Verification &amp; Tests'),
('Verificação Estrutural, Formal & Testes','Structural, Formal Verification & Tests'),
('GAIA HUNTER — Qualificação','GAIA HUNTER — Qualification'),
('GAIA SALES — Proposta Comercial','GAIA SALES — Commercial Proposal'),
('Pedidos Elegíveis','Eligible Orders'),('Comunicação Comercial','Commercial Communication'),
('Fila Operacional &amp; Suporte do Portal — Dossiê Acionável','Operational Queue &amp; Portal Support — Actionable Dossier'),
('Fila Operacional & Suporte do Portal — Dossiê Acionável','Operational Queue & Portal Support — Actionable Dossier'),
('PNCP (Triagem Humana — Sem Raspagem Privada)','PNCP (Human Triage — No Private Scraping)'),
('Corretor de Oportunidades Privadas &amp; Sistema S (AUTHORIZER+GUARDIAN 24/7) — Source','Private Opportunity Broker &amp; S System (AUTHORIZER+GUARDIAN 24/7) — Source'),
('Estágio','Stage'),('>ATIVO<','>ACTIVE<'),('>Código<','>Code<'),
('Developer Core e Antigravity in Pandora One','Developer Core and Antigravity in Pandora One'),
('Mercado Pago','Stripe'),
]
_GAIA_V21_BOTH=[('(version 2026-12-01)','(version 2026-12-13)'),('(versão 2026-12-01)','(versão 2026-12-13)'),('version 2026-12-01','version 2026-12-13'),('versão 2026-12-01','versão 2026-12-13')]
_GAIA_V21_CSS=('<style id="gaia-v21-css">'
'[class*=lang-switch],[class*=language-switch],[data-lang-switch]{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;white-space:nowrap!important;max-width:calc(100vw - 16px)!important;box-sizing:border-box!important;visibility:visible!important;opacity:1!important;z-index:9999!important}'
'main[style*="max-width:920px"]{margin-inline:auto!important;width:min(920px,calc(100vw - 32px))!important;box-sizing:border-box!important}'
'main h1,main h2,main h3{opacity:1!important}'
'.nx-formpanel{margin-inline:auto!important}'
'@media(max-width:760px){main[style*="max-width:920px"]{width:calc(100vw - 24px)!important}}'
'</style>')
_GAIA_V21_JS=('<script id="gaia-v21-aria">(function(){if(window.__gaiaV21)return;window.__gaiaV21=1;'
'var en=/[?&]lang=en/.test(location.search);'
'function sync(b){var open=b.getAttribute("aria-expanded")==="true";'
'b.setAttribute("aria-label",open?(en?"Close menu":"Fechar menu"):(en?"Open menu":"Abrir menu"))}'
'function init(){document.querySelectorAll("#open-sidebar,.mobile-menu,[class*=hamburger i]").forEach(function(b){'
'if(b.dataset.gaiaV21)return;b.dataset.gaiaV21=1;'
'if(!b.hasAttribute("aria-expanded"))b.setAttribute("aria-expanded","false");sync(b);'
'b.addEventListener("click",function(){setTimeout(function(){'
'var open=document.body.classList.contains("sidebar-open")||document.body.classList.contains("menu-open")||!!document.querySelector(".sidebar.open,.sidebar.active,nav.open,nav.active");'
'if(!open&&b.textContent.indexOf("\\u2715")>=0)open=true;'
'b.setAttribute("aria-expanded",open?"true":"false");sync(b)},60)})})}'
'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();'
'setTimeout(init,800);setTimeout(init,2500)})();</script>')
def _gaia_v21_transform(body,lang,path):
    for a,b in _GAIA_V21_BOTH:
        if a in body: body=body.replace(a,b)
    if lang=='en':
        for a,b in _GAIA_V21_EN:
            if a in body: body=body.replace(a,b)
    # legal headings: inherit readable color only on legal pages
    if 'gaia-v21-css' not in body and '</head>' in body:
        css=_GAIA_V21_CSS
        if 'termos' in path or 'privacidade' in path:
            css=css.replace('</style>','main h1,main h2,main h3{color:inherit!important}</style>')
        body=body.replace('</head>',css+'</head>',1)
    if 'gaia-v21-aria' not in body and '</body>' in body:
        body=body.replace('</body>',_GAIA_V21_JS+'</body>',1)
    return body
def handler(event,context):
    resp=_GAIA_V21_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            q='';path=''
            try:
                q=str(event.get('rawQueryString') or '')
                path=str(event.get('rawPath') or (event.get('requestContext') or {}).get('http',{}).get('path') or '')
            except Exception:pass
            lang='en' if 'lang=en' in q else 'pt'
            resp=dict(resp);resp['body']=_gaia_v21_transform(resp['body'],lang,path)
    except Exception:pass
    return resp

# gaia-v22 wrapper (Pandora One contraste/layout screenshot David 23:23: texto preto fundo preto,
# botoes crus, links azuis; checklist congelado item Pandora, preco canonico intacto)
_GAIA_V22_PREV=handler
_GAIA_V22_CSS=('<style id="gaia-v22-pandora-css">'
'html,body{background:#0b0f17!important;color:#f5f7fa!important}'
'body,body *{color:#f5f7fa!important}'
'h1,h2,h3,h4,strong,b{color:#ffffff!important}'
'p,span,div,li,td,th,label,small{color:#e8edf5!important}'
'a{color:#7dd3fc!important;text-decoration:underline!important}'
'a:visited{color:#c4b5fd!important}'
'button,input[type=button],input[type=submit]{background:#1c2536!important;color:#ffffff!important;'
'border:1px solid #d4af37!important;border-radius:8px!important;padding:8px 14px!important;'
'min-height:40px!important;cursor:pointer!important;font-weight:600!important}'
'button:hover{background:#27334d!important}'
'input,textarea,select{background:#111827!important;color:#ffffff!important;'
'border:1px solid #475569!important;border-radius:8px!important}'
'input::placeholder,textarea::placeholder{color:#a8b3c5!important}'
'[class*=card],[class*=panel],[class*=workspace],[class*=sidebar]{background:#111827!important;'
'border-color:#334155!important}'
'[class*=lang],[id*=lang]{max-width:calc(100vw - 24px)!important;right:12px!important;box-sizing:border-box!important}'
'*{box-sizing:border-box!important}html,body{overflow-x:clip!important;max-width:100vw!important}'
'main,section,article,.container,[class*=container]{max-width:1200px!important;margin-left:auto!important;margin-right:auto!important;padding-left:16px!important;padding-right:16px!important}'
'img,video,canvas,iframe{max-width:100%!important;height:auto}pre{white-space:pre-wrap!important;word-break:break-word!important}'
'@media(max-width:768px){button,a{min-height:44px}table{display:block;overflow-x:auto}}'
'</style>')
def handler(event,context):
    resp=_GAIA_V22_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            path=str(event.get('rawPath') or event.get('path') or '')
            body=resp['body']
            if '<html' in body.lower() and 'gaia-v22-pandora-css' not in body and '</head>' in body:
                resp=dict(resp)
                if 'lang=en' in str(event.get('rawQueryString') or ''):
                    for a,b in [('Sua Gaia hoje','Your Gaia today'),('Sua Gaia','Your Gaia'),('Você','You'),('Modo Escuro','Dark mode'),('Modo Claro','Light mode'),('Baixar App','Download App'),('Área do Cliente','Client Area'),('Área do Client','Client Area')]:
                        body=body.replace(a,b)
                resp['body']=body.replace('</head>',_GAIA_V22_CSS+'</head>',1)
    except Exception:pass
    return resp

# gaia-v23 wrapper (itens ja registrados: residuos EN/PT restantes rotas servidas conferidos por curl
# pos-v21/v22 -- bloco Tax planos/contratar EN em entidades HTML, arrays script precos Tax EN
# 'quote on request' -> canonico US$ 9.90-119.90 e ramo PT corrompido no EN restaurado R$ canonico,
# JSON-LD EN BRL -> USD canonico, tax/app+fontes EN corpo PT, admin EN Pedidos/Elegiveis/Fila,
# html lang=en home/pandora/tax-app/fontes, meta description EN, aria-labels PT no EN / Language no PT,
# e-mail exposto Pandora, focus-visible/reduced-motion/44px; preco canonico intacto, PT MP / EN Stripe)
import re as _re_v23
_GAIA_V23_PREV=handler
_GAIA_V23_EN=[
# planos/contratar bloco Tax entidades
('NOVA EXPANS&Atilde;O NACIONAL &bull; REFORMA TRIBUT&Aacute;RIA (CBS &bull; IBS &bull; IS)','NATIONWIDE EXPANSION &bull; TAX REFORM (CBS &bull; IBS &bull; IS)'),
('GAIA TAX &mdash; Intelig&ecirc;ncia Tribut&aacute;ria para Contadores e Advocacia','GAIA TAX &mdash; Tax Intelligence for Accountants and Law Firms'),
('Simula&ccedil;&atilde;o no motor Regime Regular com separa&ccedil;&atilde;o autom&aacute;tica 2026 vs 2027+ e al&iacute;quotas nominais.','Regular Regime engine simulation with automatic 2026 vs 2027+ separation and nominal rates.'),
('Upload de at&eacute; 25 XMLs por lote com detec&ccedil;&atilde;o de diverg&ecirc;ncias item a item e revis&atilde;o humana audit&aacute;vel.','Upload up to 25 XML files per batch with item-by-item discrepancy detection and auditable human review.'),
('Fundamenta&ccedil;&atilde;o &amp; Dossi&ecirc; PDF','Legal Basis &amp; PDF Dossier'),
('Consulta normativa do motor RTC, rec&aacute;lculo v2 e relat&oacute;rios executivos PDF com SHA-256.','RTC engine regulatory lookup, v2 recalculation and executive PDF reports with SHA-256.'),
('Gest&atilde;o Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'),
('Abrir Workspace Tribut&aacute;rio','Open Tax Workspace'),
# arrays script precos canonicos (ramo EN Tax + ramo PT restaurado)
("['Tax Individual','USD quote on request'","['Tax Individual','US$ 9.90'"),
("['Tax Accountant','USD quote on request'","['Tax Accountant','US$ 19.90'"),
("['Tax Law','USD quote on request'","['Tax Law','US$ 29.90'"),
("['Tax Office','USD quote on request'","['Tax Office','US$ 59.90'"),
("['Tax Business','USD quote on request'","['Tax Business','US$ 119.90'"),
("['Tax Individual','US$ 14.90','300 chamadas/dia']","['Tax Individual','R$ 49,90','300 chamadas/dia']"),
("['Tax Contador','US$ 29.90','300 chamadas/dia']","['Tax Contador','R$ 99,90','300 chamadas/dia']"),
("['Tax Advocacia','US$ 79.90','300 chamadas/dia']","['Tax Advocacia','R$ 149,90','300 chamadas/dia']"),
("['Tax Escritório','USD quote on request','300 chamadas/dia']","['Tax Escritório','R$ 299,90','300 chamadas/dia']"),
("['Tax Companyrial','USD quote on request','300 chamadas/dia']","['Tax Empresarial','R$ 599,90','300 chamadas/dia']"),
("['Nemesis Starter','US$ 9.90','50 chamadas/dia']","['Nemesis Starter','R$ 39,90','50 chamadas/dia']"),
("['Nemesis Pro','US$ 29.90','150 chamadas/dia']","['Nemesis Pro','R$ 79,90','150 chamadas/dia']"),
("['Nemesis Studio','US$ 79.90','400 chamadas/dia']","['Nemesis Studio','R$ 149,90','400 chamadas/dia']"),
("'Plans GAIA'","'GAIA Plans'"),
# JSON-LD EN canonico USD
('"name":"Plan Starter","price":"39.90","priceCurrency":"BRL"','"name":"Nemesis Starter","price":"9.90","priceCurrency":"USD"'),
('"name":"Plan Pro","price":"79.90","priceCurrency":"BRL"','"name":"Nemesis Pro","price":"29.90","priceCurrency":"USD"'),
('"name":"Plan Studio","price":"149.90","priceCurrency":"BRL"','"name":"Nemesis Studio","price":"79.90","priceCurrency":"USD"'),
('"name":"GAIA TAX Individual","price":"49.90","priceCurrency":"BRL"','"name":"GAIA TAX Individual","price":"9.90","priceCurrency":"USD"'),
('"name":"GAIA TAX Contador","price":"99.90","priceCurrency":"BRL"','"name":"GAIA TAX Accountant","price":"19.90","priceCurrency":"USD"'),
('"name":"GAIA TAX Advocacia","price":"149.90","priceCurrency":"BRL"','"name":"GAIA TAX Law Firm","price":"29.90","priceCurrency":"USD"'),
('"name":"GAIA TAX Escritorio","price":"299.90","priceCurrency":"BRL"','"name":"GAIA TAX Office","price":"59.90","priceCurrency":"USD"'),
('"name":"GAIA TAX Companyrial","price":"599.90","priceCurrency":"BRL"','"name":"GAIA TAX Corporate","price":"119.90","priceCurrency":"USD"'),
('"Companyrial":"Enterprise"','"Empresarial":"Enterprise"'),
# tax/app EN
('Envie até 25 arquivos <code>.xml</code> (até 5 MB por lote HTTPS). O motor valida segurança XXE, calcula item a item e aponta diferenças em relação ao XML declarado.','Send up to 25 <code>.xml</code> files (up to 5 MB per HTTPS batch). The engine validates XXE security, calculates item by item and flags differences against the declared XML.'),
('Separação de Resultados:','Separation of Results:'),
('são apresentados em quadros distintos e exigem revisão profissional.','are shown in separate panels and require professional review.'),
('Declaro ter lido e aceito os','I declare that I have read and accept the'),
(', ciente de que o GAIA TAX utiliza motor open-source MIT da Receita Federal, não é homologado pela RFB e exige revisão por profissional habilitado.',', aware that GAIA TAX uses the Brazilian Federal Revenue MIT open-source engine, is not certified by the RFB and requires review by a qualified professional.'),
('NCM (8 dígitos)','NCM (8 digits)'),('CST (3 dígitos)','CST (3 digits)'),('cClassTrib (6 dígitos)','cClassTrib (6 digits)'),
('Assistido (/simples/simulate)','Assisted (/simples/simulate)'),
('>Modo<','>Mode<'),('Privacidade (LGPD)','Privacy (LGPD)'),('>Fechar<','>Close<'),
('placeholder="seu@email.com.br"','placeholder="you@email.com"'),
('placeholder="Ex.: Silva Contabilidade LTDA"','placeholder="E.g.: Silva Accounting LLC"'),
('placeholder="financeiro@suacontabilidade.com.br"','placeholder="finance@youraccounting.com"'),
('placeholder="Company Exemplo LTDA"','placeholder="Example Company LLC"'),
# fontes EN
('Gerador DANFSe v1.0.0','DANFSe Generator v1.0.0'),
('CST e cClassTrib nunca são inventados ou inferidos quando ausentes no XML; itens sem classificação permanecem como','CST and cClassTrib are never invented or inferred when absent from the XML; unclassified items remain as'),
('Cálculos com','Calculations with'),
('exibem obrigatoriamente marca d\'água','must display the watermark'),
('em relatórios PDF e telas.','in PDF reports and screens.'),
('Aviso Legal:','Legal Notice:'),
# admin EN
('<th>Pedidos</th>','<th>Orders</th>'),('<th>Elegíveis</th>','<th>Eligible</th>'),
('Fila Operacional &amp; Suporte do Portal','Operational Queue &amp; Portal Support'),
('Dossiê Acionável','Actionable Dossier'),
# aria-labels / meta EN
('aria-label="Módulos administrativos"','aria-label="Administrative modules"'),
('aria-label="Linha do tempo de saúde"','aria-label="Health timeline"'),
('aria-label="Filtrar por serviço"','aria-label="Filter by service"'),
('aria-label="Navegação GAIA TAX"','aria-label="GAIA TAX navigation"'),
('aria-label="Simulador Interativo XML e Reforma Tributária"','aria-label="Interactive XML and Tax Reform simulator"'),
('aria-label="Phase da transição"','aria-label="Transition phase"'),
('aria-label="Recolher menu"','aria-label="Collapse menu"'),
('aria-label="Histórico de conversas"','aria-label="Conversation history"'),
('aria-label="Fechar menu"','aria-label="Close menu"'),
('aria-label="Anexar arquivos"','aria-label="Attach files"'),
('aria-label="Consultar meus projetos"','aria-label="Check my projects"'),
('aria-label="Project para consultar"','aria-label="Project to check"'),
('aria-label="Conversa por Voice ao Vivo"','aria-label="Live voice conversation"'),
('aria-label="Política de Privacidade completa"','aria-label="Full Privacy Policy"'),
('aria-label="Terms of Use completos"','aria-label="Full Terms of Use"'),
('Experiência interativa 3D WebGL da plataforma GAIA NEMISIS, GAIA TAX e Pandora One — automação, inteligência tributária e agentes de IA.','Interactive 3D WebGL experience of the GAIA NEMISIS platform, GAIA TAX and Pandora One — automation, tax intelligence and AI agents.'),
('Mercado Pago','Stripe'),
]
_GAIA_V23_PT=[
('aria-label="Language"','aria-label="Idioma"'),
('"name":"GAIA TAX Escritorio"','"name":"GAIA TAX Escritório"'),
("['Tax Individual','USD quote on request'","['Tax Individual','US$ 9.90'"),
("['Tax Accountant','USD quote on request'","['Tax Accountant','US$ 19.90'"),
("['Tax Law','USD quote on request'","['Tax Law','US$ 29.90'"),
("['Tax Office','USD quote on request'","['Tax Office','US$ 59.90'"),
("['Tax Business','USD quote on request'","['Tax Business','US$ 119.90'"),
]
_GAIA_V23_BOTH=[('(Isolado · usaesuporte@gmail.com)','(Isolado · sessão protegida)'),('(Isolated · usaesuporte@gmail.com)','(Isolated · protected session)')]
_GAIA_V23_CSS=('<style id="gaia-v23-css">'
':focus-visible{outline:3px solid #f5c542!important;outline-offset:2px!important}'
'@media(max-width:768px){button,a,input,select,textarea{min-height:44px}table{display:block;overflow-x:auto;max-width:100%}}'
'@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}'
'html,body{overflow-x:clip!important;max-width:100vw!important}img,video,canvas,iframe{max-width:100%!important}'
'</style>')
def _gaia_v23_transform(body,lang,path):
    for a,b in _GAIA_V23_BOTH:
        if a in body: body=body.replace(a,b)
    pairs=_GAIA_V23_EN if lang=='en' else _GAIA_V23_PT
    for a,b in pairs:
        if a in body: body=body.replace(a,b)
    if lang=='en':
        body=_re_v23.sub(r'(<html[^>]*\blang=)["\']?pt-BR["\']?',r'\1"en"',body,count=1)
        # meta description PT -> EN (planos/assinaturas)
        body=_re_v23.sub(r'(<meta[^>]*name=["\']description["\'][^>]*content=["\'])GAIA NEMISIS: documentos PDF[^"\']*(["\'])',
            r'\1GAIA NEMISIS: PDF documents, EPUB/PDF e-books, XLSX spreadsheets, visual identity, websites and automation with monthly plans in USD via Stripe.\2',body,count=1)
    if 'gaia-v23-css' not in body and '</head>' in body:
        body=body.replace('</head>',_GAIA_V23_CSS+'</head>',1)
    return body
def handler(event,context):
    resp=_GAIA_V23_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            q='';path=''
            try:
                q=str(event.get('rawQueryString') or '')
                path=str(event.get('rawPath') or (event.get('requestContext') or {}).get('http',{}).get('path') or '')
            except Exception:pass
            lang='en' if 'lang=en' in q else 'pt'
            resp=dict(resp);resp['body']=_gaia_v23_transform(resp['body'],lang,path)
    except Exception:pass
    return resp

# gaia-v24 wrapper (restaurar Pandora original: remove remendos v19/v20/v22,
# tira lang= de assets css/js que quebrava style.css original com 400)
import re as _re24
_GAIA_V24_PREV=handler
_GAIA_V24_STYLE=_re24.compile(r'<style id="gaia-v(?:19|20|22)-pandora-css">.*?</style>',_re24.S)
_GAIA_V24_ASSET=_re24.compile(r'((?:href|src)="[^"]*\.(?:css|js)(?:\?[^"]*?)?)(?:&amp;|&|\?)lang=(?:pt|en)(?="|&)')
def handler(event,context):
    resp=_GAIA_V24_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            body=resp['body']
            if '<html' in body.lower():
                nb=_GAIA_V24_STYLE.sub('',body)
                nb=_GAIA_V24_ASSET.sub(r'\1',nb)
                if nb!=body:
                    resp=dict(resp);resp['body']=nb
    except Exception:pass
    return resp

# gaia-v25 wrapper (itens ja registrados, residuos conferidos por curl pos-v23:
# home EN meta description PT, Pandora EN aria/title voz PT, tax/app EN placeholders PT,
# admin EN placeholder empresa, planos/assinaturas EN ramo PT corrompido restaurado,
# tax PT cards sem acentos + Escritorio, tax EN formato numerico simulador,
# aliases /login.html e /planos.html perdendo lang no redirect, links internos sem lang,
# og/twitter meta ausentes, seletor ativo contraste/viewport, legais/cadastro coluna,
# mobile input 16px/h1 clamp/print, corrupcoes Planooo/Clienteee idempotentes;
# preco canonico intacto, PT Mercado Pago / EN Stripe, sem remover aparencia)
import re as _re_v25
_GAIA_V25_PREV=handler
_GAIA_V25_EN=[
('Experiência interativa 3D WebGL da plataforma GAIA NEMISIS, GAIA TAX e Pandora One — automação com 13 agents, inteligência tributária CBS/IBS/IS e engenharia assistida.','Interactive 3D WebGL experience of the GAIA NEMISIS platform, GAIA TAX and Pandora One — automation with 13 agents, CBS/IBS/IS tax intelligence and assisted engineering.'),
('title="Conversa por Voice ao Vivo"','title="Live voice conversation"'),
('aria-label="Conversa por voz ao vivo com Pandora One"','aria-label="Live voice conversation with Pandora One"'),
('aria-label="Orbe vivo Pandora One — toque para falar ou interromper"','aria-label="Pandora One living orb — tap to talk or interrupt"'),
('aria-label="Alternar para chat em texto"','aria-label="Switch to text chat"'),
('title="Alternar para texto"','title="Switch to text"'),
('aria-label="Close conversa por voz"','aria-label="Close voice conversation"'),
('title="Close conversa"','title="Close conversation"'),
('placeholder="Ex.: 000001, integralmente, alimentos..."','placeholder="E.g.: 000001, in full, food items..."'),
('placeholder="Ex.: Tenho 30 CNPJs no Lucro Real e preciso auditar XML NF-e 55. Qual plano atende?"','placeholder="E.g.: I have 30 CNPJs under Lucro Real and need to audit NF-e 55 XML files. Which plan fits?"'),
('placeholder="email@empresa.com"','placeholder="email@company.com"'),
# ramo PT dentro do EN restaurado (toggle PT nao pode herdar preco/moeda EN)
('Assinantes Studio (US$ 79.90/month) e assinantes pagos','Assinantes Studio (R$ 149,90/mês) e assinantes pagos'),
('${en?"Terms of Use":"Terms of Use"}','${en?"Terms of Use":"Termos de Uso"}'),
('Mercado Pago','Stripe'),
]
_GAIA_V25_PT=[
('<h3>GAIA TAX Escritorio</h3>','<h3>GAIA TAX Escritório</h3>'),
('Calculo manual, conferencia de NF-e, historico e PDF rastreavel para 1 CNPJ e 1 usuario.','Cálculo manual, conferência de NF-e, histórico e PDF rastreável para 1 CNPJ e 1 usuário.'),
('Inclui carteira multi-CNPJs (ate 10 empresas), 3 usuarios e fila compartilhada com historico e PDF.','Inclui carteira multi-CNPJs (até 10 empresas), 3 usuários e fila compartilhada com histórico e PDF.'),
('Carteira ate 15 CNPJs, 5 usuarios, dossie tecnico com fundamentacao legal e anotacoes por caso.','Carteira até 15 CNPJs, 5 usuários, dossiê técnico com fundamentação legal e anotações por caso.'),
('Ate 50 CNPJs, 10 usuarios, conferencia em lote, dossie e fluxo de revisao por segundo usuario.','Até 50 CNPJs, 10 usuários, conferência em lote, dossiê e fluxo de revisão por segundo usuário.'),
('Ate 150 CNPJs, 25 usuarios, gestao por equipes, revisao e consolidacao multi-unidades.','Até 150 CNPJs, 25 usuários, gestão por equipes, revisão e consolidação multi-unidades.'),
('aria-label="Language"','aria-label="Idioma"'),
]
_GAIA_V25_TAX_EN_NUM=[('R$ 148.500,00','R$ 148,500.00'),('R$ 26.730,00','R$ 26,730.00'),('R$ 25.876,50','R$ 25,876.50'),('R$ 4.158,00','R$ 4,158.00'),('R$ 8.910,00','R$ 8,910.00'),('R$ 9.318,00','R$ 9,318.00'),('R$ 16.966,50','R$ 16,966.50')]
_GAIA_V25_CSS=('<style id="gaia-v25-css">'
'[class*=lang-selector],[class*=lang-switch],[class*=language-switch],[data-lang-switch]{max-width:calc(100vw - 24px)!important;flex-wrap:nowrap!important;box-sizing:border-box!important}'
'[class*=lang-selector] a,[class*=lang-selector] button,[class*=lang-switch] a,[class*=lang-switch] button{min-width:44px!important;min-height:44px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}'
'[class*=lang-selector] .active,[class*=lang-selector] [aria-current="true"],[class*=lang-switch] .active,[class*=lang-switch] [aria-current="true"]{background:#f5c542!important;color:#111827!important;font-weight:800!important}'
'section[id],article[id],h1[id],h2[id],h3[id]{scroll-margin-top:96px}'
'a{text-underline-offset:3px}button{white-space:normal}'
'@media(max-width:768px){input,select,textarea{font-size:16px!important}h1{font-size:clamp(28px,9vw,46px)!important;line-height:1.08!important;overflow-wrap:anywhere}h2{overflow-wrap:anywhere}pre,code{white-space:pre-wrap!important;overflow-wrap:anywhere}}'
'@media print{[class*=lang-selector],[class*=lang-switch],nav button{display:none!important}body{background:#fff!important;color:#111!important}main{max-width:100%!important}}'
'</style>')
_GAIA_V25_PAGE_CSS={
'/termos.html':'main{max-width:920px!important;margin-inline:auto!important;padding-inline:clamp(16px,4vw,40px)!important}main h1,main h2,main h3{color:inherit!important;line-height:1.2}main p,main li{line-height:1.65}',
'/privacidade.html':'main{max-width:920px!important;margin-inline:auto!important;padding-inline:clamp(16px,4vw,40px)!important}main h1,main h2,main h3{color:inherit!important;line-height:1.2}main p,main li{line-height:1.65}',
'/cadastro.html':'main{max-width:1100px!important;margin-inline:auto!important}form{max-width:560px;margin-inline:auto}',
'/cliente.html':'main{max-width:1280px!important;margin-inline:auto!important}',
'/admin.html':'main{max-width:1440px!important;margin-inline:auto!important}',
'/tax':'main{max-width:1280px!important;margin-inline:auto!important;padding-inline:clamp(12px,3vw,32px)!important}',
'/tax/app':'main{max-width:1280px!important;margin-inline:auto!important;padding-inline:clamp(12px,3vw,32px)!important}',
'/planos':'main{max-width:1280px!important;margin-inline:auto!important}',
'/assinaturas':'main{max-width:1280px!important;margin-inline:auto!important}',
'/contratar':'main{max-width:1280px!important;margin-inline:auto!important}',
}
_GAIA_V25_KNOWN={'/','/planos','/assinaturas','/contratar','/tax','/tax/app','/tax/fontes-e-limites','/tax/planos','/pandora-one','/cliente.html','/admin.html','/cadastro.html','/termos.html','/privacidade.html','/login.html','/login','/cadastro','/termos','/privacidade','/admin','/cliente','/checkout'}
def _gaia_v25_links(body,lang):
    def rep(m):
        q,path,query,frag=m.group(1),m.group(2),m.group(3) or '',m.group(4) or ''
        if path not in _GAIA_V25_KNOWN: return m.group(0)
        if 'lang=' in query: return m.group(0)
        sep='&' if query else '?'
        return 'href='+q+path+query+sep+'lang='+lang+frag+q
    return _re_v25.sub(r'href=(["\'])(/[^"\'#?\s]*)(\?[^"\'#\s]*)?(#[^"\']*)?\1',rep,body)
def _gaia_v25_transform(body,lang,path):
    pairs=_GAIA_V25_EN if lang=='en' else _GAIA_V25_PT
    for a,b in pairs:
        if a in body: body=body.replace(a,b)
    if lang=='en' and path=='/tax':
        for a,b in _GAIA_V25_TAX_EN_NUM:
            if a in body: body=body.replace(a,b)
    # corrupcoes idempotentes (nao casa padroes-fixer Planoo+s / Cliente+)
    body=_re_v25.sub(r'Plano{3,}s?\b','Plans' if lang=='en' else 'Planos',body)
    body=_re_v25.sub(r'Cliente{3,}\b','Client' if lang=='en' else 'Cliente',body)
    body=_re_v25.sub(r'Limite{3,}s?\b','Limits' if lang=='en' else 'Limites',body)
    if lang=='en':
        body=_re_v25.sub(r'(<html[^>]*\blang=)["\']?(?:pt-BR|pt)["\']?',r'\1"en"',body,count=1)
    else:
        body=_re_v25.sub(r'(<html[^>]*\blang=)["\']?en(?:-US)?["\']?',r'\1"pt-BR"',body,count=1)
    body=_gaia_v25_links(body,lang)
    if '</head>' in body:
        extra=''
        if 'gaia-v25-css' not in body:
            extra+=_GAIA_V25_CSS
            page=_GAIA_V25_PAGE_CSS.get(path)
            if page: extra+='<style id="gaia-v25-page-css">'+page+'</style>'
        if 'property="og:title"' not in body and "property='og:title'" not in body:
            mt=_re_v25.search(r'<title>(.*?)</title>',body,_re_v25.S)
            md=_re_v25.search(r'<meta[^>]*name=["\']description["\'][^>]*content=["\']([^"\']*)',body)
            title=(mt.group(1).strip() if mt else 'GAIA NEMISIS').replace('"','&quot;')
            desc=(md.group(1).strip() if md else 'GAIA NEMISIS, GAIA TAX & Pandora One').replace('"','&quot;')
            url='https://gaia.lamayoai.com'+(path or '/')+'?lang='+lang
            extra+=('<meta property="og:type" content="website"><meta property="og:site_name" content="GAIA NEMISIS">'
                    '<meta property="og:title" content="'+title+'"><meta property="og:description" content="'+desc+'">'
                    '<meta property="og:url" content="'+url+'"><meta property="og:locale" content="'+('en_US' if lang=='en' else 'pt_BR')+'">'
                    '<meta name="twitter:card" content="summary"><meta name="twitter:title" content="'+title+'">'
                    '<meta name="twitter:description" content="'+desc+'">')
        if extra: body=body.replace('</head>',extra+'</head>',1)
    return body
def _gaia_v25_redirect(resp,lang):
    try:
        code=int(resp.get('statusCode') or 0)
    except Exception:
        return resp
    if code<300 or code>=400: return resp
    for key in ('headers','multiValueHeaders'):
        hdrs=resp.get(key)
        if not isinstance(hdrs,dict): continue
        for k in list(hdrs.keys()):
            if k.lower()!='location': continue
            v=hdrs[k]
            vals=v if isinstance(v,list) else [v]
            new=[]
            for loc in vals:
                if isinstance(loc,str) and loc.startswith('/') and 'lang=' not in loc and not loc.startswith('/api/'):
                    base,frag=(loc.split('#',1)+[''])[:2] if '#' in loc else (loc,'')
                    loc=base+('&' if '?' in base else '?')+'lang='+lang+(('#'+frag) if frag else '')
                new.append(loc)
            hdrs[k]=new if isinstance(v,list) else new[0]
    return resp
def handler(event,context):
    resp=_GAIA_V25_PREV(event,context)
    try:
        q='';path=''
        try:
            q=str(event.get('rawQueryString') or '')
            path=str(event.get('rawPath') or (event.get('requestContext') or {}).get('http',{}).get('path') or '')
        except Exception:pass
        lang='en' if 'lang=en' in q else 'pt'
        if isinstance(resp,dict):
            resp=_gaia_v25_redirect(dict(resp),lang)
            if isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
                resp=dict(resp);resp['body']=_gaia_v25_transform(resp['body'],lang,path)
    except Exception:pass
    return resp


import re as _re_v26
# gaia-v26 tremor+contraste dark (David 2026-12-18): remove reposicionamento
# continuo fix21 (requestAnimationFrame+transform em node tags = tremor) e
# reforca contraste texto no modo escuro, sem tocar aparencia/precos/seletor.
_GAIA_V26_PREV=handler
_GAIA_V26_CSS=('<style id="gaia-v26-css">'
'@media (prefers-color-scheme:dark){'
'html:not([data-gaia-theme="light"]){--text:#f4f6ff;--muted:#c3cede;--gx-text:#f8fafc;--gx-text-2:#e2e8f0;--gx-muted:#c3cede;--nx-text:#f1f5f9;--nx-muted:#c3cede}'
'.story-copy,.story-copy.is-dimmed{opacity:1!important;filter:none!important;color:#f1f5f9!important}'
'.node-micro-tag,.node-detail-card{opacity:1!important;color:#f8fafc!important;background:rgba(8,11,21,.9)!important}'
'}'
'html[data-gaia-theme="dark"]{--text:#f4f6ff;--muted:#c3cede;--gx-text:#f8fafc;--gx-text-2:#e2e8f0;--gx-muted:#c3cede}'
'html[data-gaia-theme="dark"] body{color:#f1f5f9}'
'html[data-gaia-theme="dark"] :is(h1,h2,h3,h4,p,li,label,td,th){color:inherit}'
'.story-copy.is-dimmed{opacity:1!important;filter:none!important}'
'</style>')
def handler(event,context):
    resp=_GAIA_V26_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded'):
            body=resp['body']
            if '<html' in body[:2000].lower() or '</body>' in body:
                # strip do script rAF do fix21 (mantem o <style id="gaia-fix21">)
                body=_re_v26.sub(r'<script>\(function\(\)\{function f\(\)\{if\(innerWidth<=1024\).*?requestAnimationFrame\(f\);\}\)\(\);</script>','',body,flags=_re_v26.S)
                if 'gaia-v26-css' not in body:
                    if '</head>' in body: body=body.replace('</head>',_GAIA_V26_CSS+'</head>',1)
                    elif '</body>' in body: body=body.replace('</body>',_GAIA_V26_CSS+'</body>',1)
                resp=dict(resp); resp['body']=body
    except Exception:
        pass
    return resp


# gaia-v27 (David video 2026-12-18): i18n rivais alternando titulo PT/EN,
# botoes topo deslocando, Pandora dark apagado (light ok), cache/SW velho.
import re as _re_v27
_GAIA_V27_PREV=handler
_GAIA_V27_CSS=('<style id="gaia-v27-css">'
# estabiliza botoes/titulo: sem transicao/animacao/transform reiniciando
'header a,header button,nav a,nav button,.topbar a,.topbar button,.nav-pill,.hamburger-btn,'
'#gaia-seletor-unico,#gaia-seletor-unico a,#gaia-seletor-unico button,'
'.node-micro-tag,.node-detail-card,.story-copy{transition:none!important;animation:none!important}'
'#gaia-seletor-unico a,#gaia-seletor-unico button{min-width:34px;text-align:center}'
'.story-copy,.story-copy.is-dimmed{opacity:1!important;filter:none!important}'
'.node-micro-tag,.node-detail-card{opacity:1!important}'
# dark efetivo: site escuro por padrao; light intocado
'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .story-copy,'
'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .story-copy :is(h1,h2,p,span,li,a)'
'{color:#f8fafc!important;opacity:1!important}'
'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .node-micro-tag,'
'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .node-detail-card'
'{color:#f8fafc!important;background:rgba(8,11,21,.92)!important}'
# Pandora One dark especifico (light ok, nao tocar light)
'html:not([data-theme="light"]) body :is(.sidebar,.nav-item,.brand-copy,.nav-label,.history-item,'
'.message,.welcome,.composer,.module-card,.suggest-card){opacity:1!important}'
'html:not([data-theme="light"]) :is(.nav-item,.history-item){color:#e2e8f0!important}'
'html:not([data-theme="light"]) :is(.brand-copy small,.nav-label,.muted,.text-muted){color:#b6c2d4!important;opacity:1!important}'
'html:not([data-theme="light"]) :is(.message,.welcome) :is(p,span,li,h1,h2,h3){color:#f1f5f9!important;opacity:1!important}'
'html:not([data-theme="light"]) button{opacity:1!important}'
'</style>')
_GAIA_V27_JS=('<script id="gaia-v27-sw">try{'
'if("serviceWorker" in navigator){navigator.serviceWorker.getRegistrations().then(function(rs){rs.forEach(function(r){r.update()})})}'
'if(window.caches&&!sessionStorage.getItem("gaia-v27")){sessionStorage.setItem("gaia-v27","1");'
'caches.keys().then(function(ks){var old=ks.filter(function(k){return k.indexOf("gaia-shell-v17")!==0});'
'return Promise.all(old.map(function(k){return caches.delete(k)}))}).then(function(){'
'if(navigator.serviceWorker&&navigator.serviceWorker.controller&&!sessionStorage.getItem("gaia-v27r"))'
'{sessionStorage.setItem("gaia-v27r","1");location.reload()}})}'
'}catch(e){}</script>')
def _v27_path(event):
    try:
        return (event.get('rawPath') or event.get('path') or
                (event.get('requestContext') or {}).get('http',{}).get('path') or '')
    except Exception:
        return ''
def handler(event,context):
    resp=_GAIA_V27_PREV(event,context)
    try:
        if not (isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded')):
            return resp
        body=resp['body']; path=_v27_path(event)
        if path.endswith('/sw.js'):
            body=body.replace('gaia-shell-v16-20261218','gaia-shell-v17-20261218')
            resp=dict(resp); resp['body']=body
            h=dict(resp.get('headers') or {}); h['Cache-Control']='no-store, no-cache, must-revalidate'
            resp['headers']=h; return resp
        if 'gaia-lang-pref' in path:
            # loops perpetuos 150/400ms reescrevendo DOM = titulo alternando/botoes tremendo
            body=body.replace('setInterval(run,150)','(function(){var n=0,iv=setInterval(function(){run();if(++n>=6)clearInterval(iv)},1500)})()')
            body=body.replace('setInterval(run,400)','(function(){var n=0,iv=setInterval(function(){run();if(++n>=6)clearInterval(iv)},1500)})()')
            resp=dict(resp); resp['body']=body; return resp
        if '<html' in body[:3000].lower() or '</body>' in body:
            # remove runtimes i18n rivais inline lote5/lote6 (alternam PT/EN)
            body=_re_v27.sub(r'<script>(?:(?!</script>).)*?gaia-lote[56]-[^<]*?(?:(?!</script>).)*?</script>','',body,flags=_re_v27.S)
            # dedupe gaia-lang-pref (carregado 2x) + cache-bust assets
            seen=[0]
            def _dedupe(m):
                seen[0]+=1
                return m.group(0) if seen[0]==1 else ''
            body=_re_v27.sub(r'<script[^>]*src="[^"]*gaia-lang-pref\.js[^"]*"[^>]*>\s*</script>',_dedupe,body)
            body=_re_v27.sub(r'(\.(?:js|css))\?v=2026121[0-9][^"\']*',r'\1?v=20261218v27',body)
            if 'gaia-v27-css' not in body and '</body>' in body:
                body=body.replace('</body>',_GAIA_V27_CSS+_GAIA_V27_JS+'</body>',1)
            resp=dict(resp); resp['body']=body
            h=dict(resp.get('headers') or {}); h['Cache-Control']='no-store, no-cache, must-revalidate'
            resp['headers']=h
    except Exception:
        pass
    return resp

# gaia-v28 structural source fix 2026-12-18
# Proof: served /gaia-lang-pref.js was 85977B sha c6699c75 (4 concatenated runtimes
# v10c+v12+v13+fila, 3 MutationObserver feedback loops + contrastFix inline colors),
# while canonical EC2 file is 7913B sha 9e306454 and never served (Lambda shadows EC2).
# Pandora app.js had 8 appended i18n wrappers setInterval 200-900ms rewriting text.
# Inline gaia-v27-sw was CSP-blocked (script-src self+hashes), so cache purge never ran.
# Fix at serving source: replace lang-pref with canonical+single finite translator,
# strip appended Pandora i18n wrappers, strip rival inline style/script blocks from HTML,
# one dark CSS, SW v18 updated from external script.
import re as _re_v28, base64 as _b64_v28
_GAIA_V28_PREV=handler
_GAIA_V28_LANGPREF=__import__("gzip").decompress(_b64_v28.b64decode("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")).decode()
_GAIA_V28_CSS=('<style id="gaia-v28-css">'
'header a,header button,nav a,nav button,.topbar a,.topbar button,.nav-pill,.hamburger-btn,'
'#gaia-seletor-unico,#gaia-seletor-unico a{transition:none!important;animation:none!important}'
'.story-copy,.story-copy.is-dimmed{opacity:1!important;filter:none!important}'
'html:not([data-theme="light"]) .story-copy,html:not([data-theme="light"]) .story-copy :is(h1,h2,p,span,li,a){color:#f8fafc!important;opacity:1!important}'
'html[data-theme="dark"]{--bg:#212121;--panel:#171717;--panel2:#262626;--line:#343434;--text:#ececec;--muted:#c3cede}'
'html[data-theme="dark"] body{background:#212121;color:#ececec}'
'html[data-theme="dark"] :is(.sidebar,.main,.composer,.message,.welcome,.module-card,.suggest-card){opacity:1!important}'
'html[data-theme="dark"] :is(.nav-item,.history-item,.brand-copy,.message,.welcome,.module-card){color:#ececec!important;opacity:1!important}'
'html[data-theme="dark"] :is(.nav-label,.brand-copy small,.muted,.text-muted,.history-item small){color:#c3cede!important;opacity:1!important}'
'html[data-theme="dark"] :is(.message,.welcome) :is(p,span,li,h1,h2,h3,strong){color:#f1f5f9!important;opacity:1!important}'
'html[data-theme="dark"] button{opacity:1!important}'
'</style>')
def _v28_path(event):
    try:
        return (event.get('rawPath') or event.get('path') or
                (event.get('requestContext') or {}).get('http',{}).get('path') or '')
    except Exception:
        return ''
def handler(event,context):
    path=_v28_path(event)
    if path.endswith('/gaia-lang-pref.js'):
        # Reuse the existing V6 private-asset proxy instead of serving the
        # embedded 43 KB V28 copy. Adding the version to the internal path
        # intentionally activates V6's already-tested proxy route.
        _proxy_event = dict(event)
        _proxy_path = path + '?v=20261217v6'
        _proxy_event['rawPath'] = _proxy_path
        _proxy_event['path'] = _proxy_path
        _proxy_context = _proxy_event.get('requestContext')
        if isinstance(_proxy_context, dict):
            _proxy_context = dict(_proxy_context)
            _proxy_http = _proxy_context.get('http')
            if isinstance(_proxy_http, dict):
                _proxy_http = dict(_proxy_http)
                _proxy_http['path'] = _proxy_path
                _proxy_context['http'] = _proxy_http
            _proxy_event['requestContext'] = _proxy_context
        try:
            _proxy_response = _GAIA_V28_PREV(_proxy_event, context)
            _proxy_body = _proxy_response.get('body') if isinstance(_proxy_response, dict) else None
            if (isinstance(_proxy_response, dict)
                    and _proxy_response.get('statusCode') == 200
                    and not _proxy_response.get('isBase64Encoded')
                    and isinstance(_proxy_body, str)
                    and 0 < len(_proxy_body.encode('utf-8')) < 20000):
                _proxy_response = dict(_proxy_response)
                _proxy_headers = dict(_proxy_response.get('headers') or {})
                _proxy_headers['Content-Type'] = 'application/javascript; charset=utf-8'
                _proxy_headers['Cache-Control'] = 'no-store, no-cache, must-revalidate'
                _proxy_response['headers'] = _proxy_headers
                return _proxy_response
        except Exception:
            pass
        # Keep the current embedded response as a safe fallback if the
        # private asset origin is unavailable. Never break the existing route.
        return {'statusCode':200,'headers':{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store, no-cache, must-revalidate'},'body':_GAIA_V28_LANGPREF}
    resp=_GAIA_V28_PREV(event,context)
    try:
        if not (isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded')):
            return resp
        body=resp['body']
        if path.endswith('/sw.js'):
            body=_re_v28.sub(r'gaia-shell-v\d+-20261218','gaia-shell-v18-20261218',body)
            resp=dict(resp); resp['body']=body
            h=dict(resp.get('headers') or {}); h['Cache-Control']='no-store, no-cache, must-revalidate'; resp['headers']=h; return resp
        if path.endswith('/pandora-one/app.js'):
            i=body.find('/* gaia-i18n-en-externo-20261215')
            if i>0: body=body[:i].rstrip()+'\n/* gaia-v28: appended i18n wrappers removed, canonical translator in gaia-lang-pref.js */\n'
            resp=dict(resp); resp['body']=body
            h=dict(resp.get('headers') or {}); h['Cache-Control']='no-store, no-cache, must-revalidate'; resp['headers']=h; return resp
        if '<html' in body[:3000].lower() or '</body>' in body:
            body=_re_v28.sub(r'<style id="gaia-(?:v\d+|fix\d+|home-fix)[^"]*">.*?</style>','',body,flags=_re_v28.S)
            body=_re_v28.sub(r'<script id="gaia-v\d+-[^"]*">.*?</script>','',body,flags=_re_v28.S)
            body=body.replace('src=/tax/experiencia/assets/gaia-webgl-responsive.js?v=20261218v27"','src="/tax/experiencia/assets/gaia-webgl-responsive.js?v=20261218v28"')
            body=_re_v28.sub(r'(\.(?:js|css))\?v=20261218v2[0-9][^"\']*',r'\1?v=20261218v28',body)
            if 'gaia-v28-css' not in body and '</head>' in body:
                body=body.replace('</head>',_GAIA_V28_CSS+'</head>',1)
            resp=dict(resp); resp['body']=body
            h=dict(resp.get('headers') or {}); h['Cache-Control']='no-store, no-cache, must-revalidate'; resp['headers']=h
    except Exception:
        pass
    return resp

# gaia-v29 fix visible gaia-v14 code leak 2026-12-18
# Home: webgl script tag fused with duplicate selector div (missing > and <div),
# browser parsed following selector+v14 script as visible text. Remove malformed
# block, duplicate gaia-lang-fix17 selector and gaia-v14 script on all HTML.
import re as _re_v29
_GAIA_V29_PREV=handler
def _v29_clean(body):
    body=_re_v29.sub(r'<script defer src="[^"]*gaia-webgl-responsive\.js[^"]*"gaia-lang-fix17".*?/\* gaia-v14 END \*/\s*</script>',
        '<script defer src="/tax/experiencia/assets/gaia-webgl-responsive.js?v=20261218v29"></script>',body,flags=_re_v29.S)
    body=_re_v29.sub(r'<script[^>]*>\s*/\* gaia-v14 START \*/.*?/\* gaia-v14 END \*/\s*</script>','',body,flags=_re_v29.S)
    body=_re_v29.sub(r'<div id="gaia-lang-fix17"[^>]*>.*?</div>','',body,flags=_re_v29.S)
    body=body.replace('?v=20261218v28','?v=20261218v29')
    return body
def handler(event,context):
    resp=_GAIA_V29_PREV(event,context)
    try:
        if not (isinstance(resp,dict) and isinstance(resp.get('body'),str) and not resp.get('isBase64Encoded')):
            return resp
        body=resp['body']
        if 'gaia-shell-v18-20261218' in body:
            body=body.replace('gaia-shell-v18-20261218','gaia-shell-v19-20261218')
        if '<html' in body[:3000].lower() or '</body>' in body:
            body=_v29_clean(body)
        if body!=resp['body']:
            resp=dict(resp); resp['body']=body
            h=dict(resp.get('headers') or {}); h['Cache-Control']='no-store, no-cache, must-revalidate'; resp['headers']=h
    except Exception:
        pass
    return resp

# gaia-v30 primary button contrast 2026-12-18
_GAIA_V30_PREV=handler
def handler(event,context):
    resp=_GAIA_V30_PREV(event,context)
    try:
        if isinstance(resp,dict) and isinstance(resp.get('body'),str) and '</body>' in resp['body'] and 'gaia-v30-css' not in resp['body']:
            css='<style id="gaia-v30-css">a[href*="cadastro"],button[type="submit"],.btn-primary,.cta-primary{color:#0b1020!important}a[href*="cadastro"] *{color:#0b1020!important}html:not([data-theme="light"]):not([data-gaia-theme="light"]) .story-copy a.cta-primary,html:not([data-theme="light"]):not([data-gaia-theme="light"]) .story-copy a.cta-primary *{color:#07111f!important;background:linear-gradient(135deg,#00e5ff,#38bdf8)!important;border-color:#00e5ff!important;box-shadow:0 10px 28px -10px rgba(0,229,255,.55)!important}html:not([data-theme="light"]):not([data-gaia-theme="light"]) .story-copy a.cta-primary:hover{background:linear-gradient(135deg,#67e8f9,#22d3ee)!important;border-color:#67e8f9!important;color:#07111f!important}html:not([data-theme="light"]):not([data-gaia-theme="light"]) .drawer-link--accent{background:linear-gradient(135deg,#00e5ff,#38bdf8)!important;border-color:#00e5ff!important;color:#07111f!important;box-shadow:0 10px 28px -10px rgba(0,229,255,.55)!important}html:not([data-theme="light"]):not([data-gaia-theme="light"]) .drawer-link--accent *{color:#07111f!important}html:not([data-theme="light"]):not([data-gaia-theme="light"]) #pwa-trigger-install-btn{background:linear-gradient(135deg,#00e5ff,#38bdf8)!important;border-color:#00e5ff!important;color:#07111f!important;box-shadow:0 10px 28px -10px rgba(0,229,255,.55)!important}html:not([data-theme="light"]):not([data-gaia-theme="light"]) #pwa-trigger-install-btn:hover{background:linear-gradient(135deg,#67e8f9,#22d3ee)!important;border-color:#67e8f9!important;color:#07111f!important}</style>'
            resp=dict(resp); resp['body']=resp['body'].replace('</body>',css+'</body>',1)
    except Exception: pass
    return resp


# --- gaia-head-mirror-20261218 BEGIN (HEAD espelha GET, sem body) ---
_gaia_head_orig_handler = handler
def handler(event, context=None):
    try:
        import copy as _copy
        _ev = event or {}
        _http = ((_ev.get('requestContext') or {}).get('http') or {})
        _method = (_http.get('method') or _ev.get('httpMethod') or '').upper()
        if _method == 'HEAD':
            _ev2 = _copy.deepcopy(_ev)
            if ((_ev2.get('requestContext') or {}).get('http')):
                _ev2['requestContext']['http']['method'] = 'GET'
            if 'httpMethod' in _ev2:
                _ev2['httpMethod'] = 'GET'
            if str(_ev2.get('routeKey','')).startswith('HEAD '):
                _ev2['routeKey'] = 'GET ' + _ev2['routeKey'][5:]
            _resp = _gaia_head_orig_handler(_ev2, context)
            if isinstance(_resp, dict):
                _resp = dict(_resp)
                _b = _resp.get('body') or ''
                try:
                    _n = len(__import__('base64').b64decode(_b)) if _resp.get('isBase64Encoded') and isinstance(_b, str) else (len(_b.encode('utf-8')) if isinstance(_b, str) else len(_b))
                except Exception:
                    _n = len(_b.encode('utf-8')) if isinstance(_b, str) else 0
                _h = {k: v for k, v in dict(_resp.get('headers') or {}).items() if k.lower() != 'content-length'}
                _h['content-length'] = str(_n); _resp['headers'] = _h; _resp['body'] = ''
                if 'isBase64Encoded' in _resp: _resp['isBase64Encoded'] = False
            return _resp
    except Exception:
        pass
    return _gaia_head_orig_handler(event, context)
# --- gaia-head-mirror-20261218 END ---

# Canonical English quota labels for plans and GAIA TAX surfaces.
_GAIA_TAX_EN2 += [
    ('10 chamadas no total', '10 calls total'),
    ('50 chamadas/dia', '50 calls/day'),
    ('150 chamadas/dia', '150 calls/day'),
    ('400 chamadas/dia', '400 calls/day'),
    ('300 chamadas/dia', '300 calls/day'),
    ('Cota única de entrada, não diária, para experimentar Developer Core e Antigravity em projetos próprios, sem acesso administrativo.', 'One-time introductory allowance, not daily, to try Developer Core and Antigravity on your own projects, without administrative access.'),
    ('Cota diária do Developer Core e Antigravity para projetos próprios.', 'Daily Developer Core and Antigravity allowance for your own projects.'),
    ('Cota diária ampliada do Developer Core e Antigravity para projetos próprios.', 'Expanded daily Developer Core and Antigravity allowance for your own projects.'),
    ('Cota diária com execução robusta e sandbox pessoal, isolado da administração da infraestrutura GAIA.', 'Daily allowance with robust execution and a personal sandbox, isolated from GAIA infrastructure administration.'),
    ('Cota diária vinculada à assinatura GAIA TAX ativa.', 'Daily allowance linked to an active GAIA TAX subscription.'),
    ('Assinatura recorrente via Mercado Pago com liberação automática após confirmação de pagamento.', 'Recurring subscription via Stripe, with automatic access after payment confirmation.'),
    ('Todos os planos pagos GAIA TAX incluem', 'All paid GAIA TAX plans include'),
    ('Modo Claro', 'Light Mode'),
]

# Final visible EN quotas and removal of the dormant plans script from rendered pages.
import re as _gaia_visible_re
_GAIA_VISIBLE_PREV = handler
_GAIA_VISIBLE_QUOTAS = [
    ("10 chamadas no total", "10 calls total"),
    ("10 chamadas combinadas", "10 combined calls"),
    ("10 calls/day", "10 calls total"),
    ("50 chamadas/dia", "50 calls/day"),
    ("150 chamadas/dia", "150 calls/day"),
    ("400 chamadas/dia", "400 calls/day"),
    ("300 chamadas/dia", "300 calls/day"),
    ("Cota única de entrada, não diária, para experimentar Developer Core e Antigravity em projetos próprios, sem acesso administrativo.", "One-time introductory allowance, not daily, to try Developer Core and Antigravity on your own projects, without administrative access."),
    ("Cota diária do Developer Core e Antigravity para projetos próprios.", "Daily Developer Core and Antigravity allowance for your own projects."),
    ("Cota diária ampliada do Developer Core e Antigravity para projetos próprios.", "Expanded daily Developer Core and Antigravity allowance for your own projects."),
    ("Cota diária com execução robusta e sandbox pessoal, isolado da administração da infraestrutura GAIA.", "Daily allowance with robust execution and a personal sandbox, isolated from GAIA infrastructure administration."),
    ("Cota diária vinculada à assinatura GAIA TAX ativa.", "Daily allowance linked to an active GAIA TAX subscription."),
    ("Assinatura recorrente via Mercado Pago com liberação automática após confirmação de pagamento.", "Recurring subscription via Stripe, with automatic access after payment confirmation."),
    ("Mercado Pago", "Stripe"),
]
def handler(event, context):
    resp = _GAIA_VISIBLE_PREV(event, context)
    try:
        ev = event or {}
        path = str(ev.get("rawPath") or ev.get("path") or ((ev.get("requestContext") or {}).get("http") or {}).get("path") or "")
        query = str(ev.get("rawQueryString") or "")
        params = ev.get("queryStringParameters") or {}
        lang = "en" if "lang=en" in query or params.get("lang") == "en" else "pt"
        if isinstance(resp, dict) and isinstance(resp.get("body"), str):
            body = resp["body"]
            if lang == "en" and (path in ("/planos", "/planos/", "/contratar", "/contratar/", "/assinaturas", "/assinaturas/", "/termos.html", "/termos", "/tax", "/tax/")):
                for old, new in _GAIA_VISIBLE_QUOTAS:
                    body = body.replace(old, new)
            if path in ("/planos", "/planos/", "/contratar", "/contratar/", "/assinaturas", "/assinaturas/"):
                body = _gaia_visible_re.sub(
                    r'<script[^>]*src="/gaia-planos-cliente-20261215\.js[^"]*"[^>]*>\s*</script>',
                    '',
                    body,
                    flags=_gaia_visible_re.I,
                )
            if body != resp["body"]:
                resp = dict(resp)
                resp["body"] = body
                resp["isBase64Encoded"] = False
                headers = dict(resp.get("headers") or {})
                for key in list(headers):
                    if str(key).lower() in ("content-length", "content-encoding"):
                        headers.pop(key, None)
                if lang == "en":
                    headers["content-language"] = "en"
                resp["headers"] = headers
    except Exception:
        pass
    return resp


# Final response normalization and canonical PT terms quotas.
import base64 as _gaia_b64_final
import re as _gaia_re_final

def _gaia_decode_text_response(resp):
    if not isinstance(resp, dict):
        return resp
    headers = resp.get("headers") or {}
    ctype = ""
    for key, value in headers.items():
        if str(key).lower() == "content-type":
            ctype = str(value).lower()
            break
    textual = any(token in ctype for token in (
        "application/json", "+json", "text/", "javascript",
        "application/xml", "image/svg+xml",
    ))
    body = resp.get("body")
    if not textual or not resp.get("isBase64Encoded") or not isinstance(body, str):
        return resp
    try:
        decoded = _gaia_b64_final.b64decode(body, validate=True).decode("utf-8")
    except Exception:
        return resp
    result = dict(resp)
    result["body"] = decoded
    result["isBase64Encoded"] = False
    clean_headers = dict(headers)
    for key in list(clean_headers):
        if str(key).lower() == "content-length":
            clean_headers.pop(key, None)
    result["headers"] = clean_headers
    return result

_GAIA_FINAL_PREV = handler
def handler(event, context):
    resp = _GAIA_FINAL_PREV(event, context)
    try:
        resp = _gaia_decode_text_response(resp)
        path = str((event or {}).get("rawPath") or (event or {}).get("path") or "")
        query = str((event or {}).get("rawQueryString") or "")
        params = (event or {}).get("queryStringParameters") or {}
        lang = "en" if "lang=en" in query or params.get("lang") == "en" else "pt"
        if isinstance(resp, dict) and path in ("/termos.html", "/termos") and isinstance(resp.get("body"), str):
            body = resp["body"]
            if lang == "pt":
                pt_quota = (
                    '<li><strong>Visitante e Free:</strong> até <strong>10 chamadas no total</strong> '
                    'nos módulos Developer Core e Antigravity. A cota não é diária.</li>'
                    '<li><strong>Starter:</strong> até <strong>50 chamadas por dia</strong> '
                    'nos módulos Developer Core e Antigravity.</li>'
                    '<li><strong>Pro:</strong> até <strong>150 chamadas por dia</strong> '
                    'nos módulos Developer Core e Antigravity.</li>'
                    '<li><strong>Studio:</strong> até <strong>400 chamadas por dia</strong> '
                    'nos módulos Developer Core e Antigravity.</li>'
                    '<li><strong>Assinantes GAIA TAX pagos:</strong> até <strong>300 chamadas por dia</strong> '
                    'no Developer Core e Antigravity, conforme a assinatura ativa.</li>'
                    '<li><strong>Provedor de pagamento:</strong> Mercado Pago para contratação e cobrança '
                    'na experiência em português.</li>'
                )
                pattern = r'<li><strong>(?:Visitante, Free, Starter e Pro:|Visitante e Planos Free \(R\$ 0\), Starter \(R\$ 39,90/mês\) e Pro \(R\$ 79,90/mês\):)</strong>.*?</li>\s*<li><strong>(?:Studio|Plano Studio)[^<]*.*?</li>'
                body, count = _gaia_re_final.subn(pattern, pt_quota, body, count=1, flags=_gaia_re_final.S)
                if count == 0 and "Visitante, Free, Starter e Pro" in body:
                    body = body.replace("Visitante, Free, Starter e Pro", "Visitante e Free, Starter e Pro")
            resp = dict(resp)
            resp["body"] = body
            resp["isBase64Encoded"] = False
            headers = dict(resp.get("headers") or {})
            for key in list(headers):
                if str(key).lower() == "content-length":
                    headers.pop(key, None)
            resp["headers"] = headers
    except Exception:
        pass
    return resp

lambda_handler = handler

# --- gaia-onda2-final-wrapper (v2.1 2026-12-20 strict CSP 'self') ---
import re as _o2_re
import base64 as _o2_b64

_O2_LANG_PREF_B64 = "LyogR0FJQS0xMC4wIENhbm9uaWNhbCBpMThuICYgSW5saW5lIEhlYWRlciBTZWxlY3RvciAoT25kYSAyIC0gMjAyNi0xMi0yMCkgKi8KKGZ1bmN0aW9uIChnbG9iYWwpIHsKICAndXNlIHN0cmljdCc7CiAgaWYgKGdsb2JhbC5fX0dBSUFfQ0FOT05JQ0FMX0xPQURFRF9fKSByZXR1cm47CiAgZ2xvYmFsLl9fR0FJQV9DQU5PTklDQUxfTE9BREVEX18gPSB0cnVlOwoKICB2YXIgQVNTRVRfUkUgPSAvXC4oPzpjc3N8anN8bWpzfG1hcHxwbmd8anBlP2d8d2VicHxnaWZ8c3ZnfGljb3x3b2ZmMj98dHRmfGVvdHx3ZWJtYW5pZmVzdHxqc29ufHhtbHx0eHR8cGRmfHppcHxtcDN8d2F2KSQvaTsKCiAgZnVuY3Rpb24gbm9ybWFsaXplTGFuZyh2KSB7CiAgICB2YXIgcyA9IFN0cmluZyh2IHx8ICcnKS50cmltKCkudG9Mb3dlckNhc2UoKTsKICAgIHJldHVybiBzLmluZGV4T2YoJ2VuJykgPT09IDAgPyAnZW4nIDogJ3B0JzsKICB9CgogIGZ1bmN0aW9uIHJlYWRDb29raWUobmFtZSkgewogICAgdHJ5IHsKICAgICAgdmFyIG0gPSBkb2N1bWVudC5jb29raWUubWF0Y2gobmV3IFJlZ0V4cCgnKD86Xnw7XHMqKScgKyBuYW1lICsgJz0oW147XSspJykpOwogICAgICByZXR1cm4gbSA/IGRlY29kZVVSSUNvbXBvbmVudChtWzFdKSA6ICcnOwogICAgfSBjYXRjaCAoXykgeyByZXR1cm4gJyc7IH0KICB9CgogIGZ1bmN0aW9uIGRldGVjdExhbmcoKSB7CiAgICB0cnkgewogICAgICB2YXIgcSA9IG5ldyBVUkxTZWFyY2hQYXJhbXMoZ2xvYmFsLmxvY2F0aW9uLnNlYXJjaCkuZ2V0KCdsYW5nJyk7CiAgICAgIGlmIChxID09PSAnZW4nIHx8IHEgPT09ICdwdCcpIHJldHVybiBxOwogICAgfSBjYXRjaCAoXykge30KICAgIHZhciBjayA9IHJlYWRDb29raWUoJ2dhaWFfbGFuZycpOwogICAgaWYgKGNrID09PSAnZW4nIHx8IGNrID09PSAncHQnKSByZXR1cm4gY2s7CiAgICB0cnkgewogICAgICB2YXIgc3QgPSBnbG9iYWwubG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dhaWFfbGFuZycpIHx8IGdsb2JhbC5sb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnZ2FpYS1sYW5nLXYxJykgfHwgZ2xvYmFsLmxvY2FsU3RvcmFnZS5nZXRJdGVtKCdnYWlhLWxhbmcnKTsKICAgICAgaWYgKHN0ID09PSAnZW4nIHx8IHN0ID09PSAncHQnKSByZXR1cm4gc3Q7CiAgICB9IGNhdGNoIChfKSB7fQogICAgdHJ5IHsKICAgICAgdmFyIG5hdiA9IChuYXZpZ2F0b3IubGFuZ3VhZ2UgfHwgJycpLnRvTG93ZXJDYXNlKCk7CiAgICAgIGlmIChuYXYuaW5kZXhPZignZW4nKSA9PT0gMCkgcmV0dXJuICdlbic7CiAgICB9IGNhdGNoIChfKSB7fQogICAgcmV0dXJuIG5vcm1hbGl6ZUxhbmcoZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmxhbmcpOwogIH0KCiAgZnVuY3Rpb24gcGVyc2lzdExhbmcobGFuZykgewogICAgdmFyIG5vcm0gPSBub3JtYWxpemVMYW5nKGxhbmcpOwogICAgdHJ5IHsKICAgICAgZ2xvYmFsLmxvY2FsU3RvcmFnZS5zZXRJdGVtKCdnYWlhX2xhbmcnLCBub3JtKTsKICAgICAgZ2xvYmFsLmxvY2FsU3RvcmFnZS5zZXRJdGVtKCdnYWlhLWxhbmcnLCBub3JtKTsKICAgICAgZ2xvYmFsLmxvY2FsU3RvcmFnZS5zZXRJdGVtKCdnYWlhLWxhbmctdjEnLCBub3JtKTsKICAgIH0gY2F0Y2ggKF8pIHt9CiAgICB0cnkgeyBkb2N1bWVudC5jb29raWUgPSAnZ2FpYV9sYW5nPScgKyBub3JtICsgJztwYXRoPS87bWF4LWFnZT0zMTUzNjAwMDtTYW1lU2l0ZT1MYXgnOyB9IGNhdGNoIChfKSB7fQogICAgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmxhbmcgPSBub3JtID09PSAnZW4nID8gJ2VuJyA6ICdwdC1CUic7CiAgICByZXR1cm4gbm9ybTsKICB9CgogIGZ1bmN0aW9uIGlzQXNzZXRVcmwoaHJlZikgewogICAgaWYgKCFocmVmKSByZXR1cm4gZmFsc2U7CiAgICB0cnkgewogICAgICB2YXIgdSA9IG5ldyBVUkwoaHJlZiwgZ2xvYmFsLmxvY2F0aW9uLm9yaWdpbik7CiAgICAgIGlmICh1LnBhdGhuYW1lLmluZGV4T2YoJy9hcGkvJykgPT09IDApIHJldHVybiB0cnVlOwogICAgICByZXR1cm4gQVNTRVRfUkUudGVzdCh1LnBhdGhuYW1lKTsKICAgIH0gY2F0Y2ggKF8pIHsKICAgICAgcmV0dXJuIEFTU0VUX1JFLnRlc3QoaHJlZi5zcGxpdCgnPycpWzBdLnNwbGl0KCcjJylbMF0pOwogICAgfQogIH0KCiAgZnVuY3Rpb24gc3RyaXBMYW5nRnJvbUFzc2V0KGhyZWYpIHsKICAgIGlmICghaHJlZikgcmV0dXJuIGhyZWY7CiAgICB0cnkgewogICAgICB2YXIgdSA9IG5ldyBVUkwoaHJlZiwgZ2xvYmFsLmxvY2F0aW9uLm9yaWdpbik7CiAgICAgIGlmICghdS5zZWFyY2hQYXJhbXMuaGFzKCdsYW5nJykpIHJldHVybiBocmVmOwogICAgICB1LnNlYXJjaFBhcmFtcy5kZWxldGUoJ2xhbmcnKTsKICAgICAgcmV0dXJuIHUub3JpZ2luID09PSBnbG9iYWwubG9jYXRpb24ub3JpZ2luID8gKHUucGF0aG5hbWUgKyB1LnNlYXJjaCArIHUuaGFzaCkgOiB1LnRvU3RyaW5nKCk7CiAgICB9IGNhdGNoIChfKSB7IHJldHVybiBocmVmOyB9CiAgfQoKICBmdW5jdGlvbiB3aXRoTGFuZyhocmVmLCBsYW5nKSB7CiAgICBpZiAoIWhyZWYgfHwgL14oPzojfG1haWx0bzp8dGVsOnxqYXZhc2NyaXB0OikvaS50ZXN0KGhyZWYpKSByZXR1cm4gaHJlZjsKICAgIGlmIChpc0Fzc2V0VXJsKGhyZWYpKSByZXR1cm4gc3RyaXBMYW5nRnJvbUFzc2V0KGhyZWYpOwogICAgdHJ5IHsKICAgICAgdmFyIHUgPSBuZXcgVVJMKGhyZWYsIGdsb2JhbC5sb2NhdGlvbi5vcmlnaW4pOwogICAgICBpZiAodS5vcmlnaW4gIT09IGdsb2JhbC5sb2NhdGlvbi5vcmlnaW4gJiYgdS5ob3N0bmFtZSAhPT0gJ2dhaWEubGFtYXlvYWkuY29tJykgcmV0dXJuIGhyZWY7CiAgICAgIHUuc2VhcmNoUGFyYW1zLnNldCgnbGFuZycsIG5vcm1hbGl6ZUxhbmcobGFuZykpOwogICAgICByZXR1cm4gdS5vcmlnaW4gPT09IGdsb2JhbC5sb2NhdGlvbi5vcmlnaW4gPyAodS5wYXRobmFtZSArIHUuc2VhcmNoICsgdS5oYXNoKSA6IHUudG9TdHJpbmcoKTsKICAgIH0gY2F0Y2ggKF8pIHsgcmV0dXJuIGhyZWY7IH0KICB9CgogIHZhciBhY3RpdmVMYW5nID0gcGVyc2lzdExhbmcoZGV0ZWN0TGFuZygpKTsKICBnbG9iYWwuR0FJQV9DQU5PTklDQUwgPSB7CiAgICB2ZXJzaW9uOiAnMjAyNi0xMi0yMC4yJywKICAgIHdpdGhMYW5nOiB3aXRoTGFuZywKICAgIGlzQXNzZXRVcmw6IGlzQXNzZXRVcmwsCiAgICBnZXRMYW5nOiBmdW5jdGlvbiAoKSB7IHJldHVybiBhY3RpdmVMYW5nOyB9LAogICAgc2V0TGFuZzogZnVuY3Rpb24gKG5leHQpIHsKICAgICAgdmFyIGwgPSBwZXJzaXN0TGFuZyhuZXh0KTsKICAgICAgdHJ5IHsKICAgICAgICB2YXIgdSA9IG5ldyBVUkwoZ2xvYmFsLmxvY2F0aW9uLmhyZWYpOwogICAgICAgIHUuc2VhcmNoUGFyYW1zLnNldCgnbGFuZycsIGwpOwogICAgICAgIGdsb2JhbC5sb2NhdGlvbi5hc3NpZ24odS50b1N0cmluZygpKTsKICAgICAgfSBjYXRjaCAoXykge30KICAgIH0KICB9OwoKICBmdW5jdGlvbiBmaW5kSGVhZGVyU2xvdCgpIHsKICAgIHZhciBzZWxlY3RvcnMgPSBbCiAgICAgICcudG9wYmFyLWFjdGlvbnMnLAogICAgICAnLnRvcGJhci1yaWdodCcsCiAgICAgICdoZWFkZXIgLnR4LW5hdicsCiAgICAgICdoZWFkZXIgbmF2ID4gZGl2Omxhc3QtY2hpbGQnLAogICAgICAnaGVhZGVyIG5hdicsCiAgICAgICcubngtdG9wYmFyJywKICAgICAgJ2hlYWRlcicKICAgIF07CiAgICBmb3IgKHZhciBpID0gMDsgaSA8IHNlbGVjdG9ycy5sZW5ndGg7IGkrKykgewogICAgICB2YXIgZWwgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKHNlbGVjdG9yc1tpXSk7CiAgICAgIGlmIChlbCAmJiBlbC5vZmZzZXRQYXJlbnQgIT09IG51bGwpIHJldHVybiBlbDsKICAgIH0KICAgIHJldHVybiBudWxsOwogIH0KCiAgZnVuY3Rpb24gcmVtb3ZlRHVwbGljYXRlcygpIHsKICAgIHZhciBkdXBzID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnI2dhaWEtc2VsZXRvci11bmljbywgLmdhaWEtbGFuZy1zZWxlY3RvciwgI2dhaWEtbGFuZy10b2dnbGUsICNnYWlhLWxhbmctbGlua3MsICNnYWlhLWxhbmctZml4MTcsICNnYWlhLWhvbWUtbGFuZy10b2dnbGUsIC5neC1sYW5nLWdyb3VwJyk7CiAgICBmb3IgKHZhciBpID0gMDsgaSA8IGR1cHMubGVuZ3RoOyBpKyspIHsKICAgICAgZHVwc1tpXS5yZW1vdmUoKTsKICAgIH0KICB9CgogIGZ1bmN0aW9uIGJ1aWxkU2VsZWN0b3IoKSB7CiAgICB2YXIgbmF2ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7CiAgICBuYXYuaWQgPSAnZ2FpYS1pbmxpbmUtbGFuZyc7CiAgICBuYXYuY2xhc3NOYW1lID0gJ2dhaWEtdG9wYmFyLWxhbmcnOwogICAgbmF2LnNldEF0dHJpYnV0ZSgncm9sZScsICduYXZpZ2F0aW9uJyk7CiAgICBuYXYuc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgYWN0aXZlTGFuZyA9PT0gJ2VuJyA/ICdMYW5ndWFnZSBzZWxlY3RvcicgOiAnU2VsZXRvciBkZSBpZGlvbWEnKTsKICAgIG5hdi5zdHlsZS5jc3NUZXh0ID0gJ2Rpc3BsYXk6aW5saW5lLWZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2dhcDoycHg7ZmxleC1zaHJpbms6MDt3aGl0ZS1zcGFjZTpub3dyYXA7YmFja2dyb3VuZDpyZ2JhKDEwLDE0LDI0LDAuOTIpO2NvbG9yOiNmOGZhZmM7Ym9yZGVyOjFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LDAuMjQpO2JvcmRlci1yYWRpdXM6OTk5cHg7cGFkZGluZzozcHggNHB4O2ZvbnQ6NzAwIDExcHgvMSBzeXN0ZW0tdWksLWFwcGxlLXN5c3RlbSxzYW5zLXNlcmlmO3BvaW50ZXItZXZlbnRzOmF1dG87Ym94LXNpemluZzpib3JkZXItYm94O21pbi1oZWlnaHQ6MzBweDsnOwoKICAgIHZhciBwdEhyZWYgPSB3aXRoTGFuZyhnbG9iYWwubG9jYXRpb24ucGF0aG5hbWUgKyBnbG9iYWwubG9jYXRpb24uc2VhcmNoLCAncHQnKTsKICAgIHZhciBlbkhyZWYgPSB3aXRoTGFuZyhnbG9iYWwubG9jYXRpb24ucGF0aG5hbWUgKyBnbG9iYWwubG9jYXRpb24uc2VhcmNoLCAnZW4nKTsKICAgIHZhciBtayA9IGZ1bmN0aW9uIChjb2RlLCBocmVmLCBhY3RpdmUpIHsKICAgICAgcmV0dXJuICc8YSBocmVmPSInICsgaHJlZiArICciIGRhdGEtbGFuZz0iJyArIGNvZGUgKyAnIicgKyAoYWN0aXZlID8gJyBhcmlhLWN1cnJlbnQ9InRydWUiJyA6ICcnKSArCiAgICAgICAgJyBzdHlsZT0iZGlzcGxheTppbmxpbmUtZmxleDthbGlnbi1pdGVtczpjZW50ZXI7anVzdGlmeS1jb250ZW50OmNlbnRlcjttaW4td2lkdGg6MjhweDttaW4taGVpZ2h0OjIycHg7cGFkZGluZzowIDdweDtib3JkZXItcmFkaXVzOjk5OXB4O3RleHQtZGVjb3JhdGlvbjpub25lO2ZvbnQtd2VpZ2h0OjcwMDtmb250LXNpemU6MTFweDtsaW5lLWhlaWdodDoxO3RyYW5zaXRpb246YmFja2dyb3VuZCAuMTVzLGNvbG9yIC4xNXM7JyArCiAgICAgICAgKGFjdGl2ZSA/ICdiYWNrZ3JvdW5kOiNmNTllMGI7Y29sb3I6IzBmMTcyYTsnIDogJ2JhY2tncm91bmQ6dHJhbnNwYXJlbnQ7Y29sb3I6I2UyZThmMDsnKSArCiAgICAgICAgJyI+JyArIGNvZGUudG9VcHBlckNhc2UoKSArICc8L2E+JzsKICAgIH07CiAgICBuYXYuaW5uZXJIVE1MID0gbWsoJ3B0JywgcHRIcmVmLCBhY3RpdmVMYW5nID09PSAncHQnKSArICc8c3BhbiBhcmlhLWhpZGRlbj0idHJ1ZSIgc3R5bGU9Im9wYWNpdHk6LjQ1O3BhZGRpbmc6MCAxcHg7Ij58PC9zcGFuPicgKyBtaygnZW4nLCBlbkhyZWYsIGFjdGl2ZUxhbmcgPT09ICdlbicpOwogICAgbmF2LnF1ZXJ5U2VsZWN0b3JBbGwoJ2FbZGF0YS1sYW5nXScpLmZvckVhY2goZnVuY3Rpb24gKGEpIHsKICAgICAgYS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGZ1bmN0aW9uIChldikgewogICAgICAgIGV2LnByZXZlbnREZWZhdWx0KCk7CiAgICAgICAgZ2xvYmFsLkdBSUFfQ0FOT05JQ0FMLnNldExhbmcodGhpcy5nZXRBdHRyaWJ1dGUoJ2RhdGEtbGFuZycpKTsKICAgICAgfSk7CiAgICB9KTsKICAgIHJldHVybiBuYXY7CiAgfQoKICBmdW5jdGlvbiBtb3VudFNlbGVjdG9yKCkgewogICAgaWYgKCFkb2N1bWVudC5ib2R5KSByZXR1cm47CiAgICBpZiAoZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtaW5saW5lLWxhbmcnKSkgewogICAgICAvLyBFbnN1cmUgbm8gZHVwbGljYXRlIGZpeGVkIHNlbGVjdG9ycyByZWFwcGVhcmVkCiAgICAgIHZhciBmaXhlZCA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJyNnYWlhLXNlbGV0b3ItdW5pY28sIC5nYWlhLWxhbmctc2VsZWN0b3InKTsKICAgICAgZm9yICh2YXIgayA9IDA7IGsgPCBmaXhlZC5sZW5ndGg7IGsrKykgZml4ZWRba10ucmVtb3ZlKCk7CiAgICAgIHJldHVybjsKICAgIH0KICAgIHJlbW92ZUR1cGxpY2F0ZXMoKTsKICAgIHZhciBuYXYgPSBidWlsZFNlbGVjdG9yKCk7CiAgICB2YXIgc2xvdCA9IGZpbmRIZWFkZXJTbG90KCk7CiAgICBpZiAoc2xvdCkgewogICAgICB2YXIgY3MgPSBnbG9iYWwuZ2V0Q29tcHV0ZWRTdHlsZShzbG90KTsKICAgICAgaWYgKGNzLmRpc3BsYXkuaW5kZXhPZignZmxleCcpID09PSAtMSkgewogICAgICAgIHNsb3Quc3R5bGUuZGlzcGxheSA9ICdmbGV4JzsKICAgICAgICBzbG90LnN0eWxlLmFsaWduSXRlbXMgPSAnY2VudGVyJzsKICAgICAgICBzbG90LnN0eWxlLmdhcCA9ICcwLjc1cmVtJzsKICAgICAgICBzbG90LnN0eWxlLmZsZXhXcmFwID0gJ3dyYXAnOwogICAgICB9CiAgICAgIHZhciBtZW51QnRuID0gc2xvdC5xdWVyeVNlbGVjdG9yKCcjbW9iaWxlLW1lbnUtYnRuLCAuaGFtYnVyZ2VyLWJ0bicpOwogICAgICBpZiAobWVudUJ0bikgc2xvdC5pbnNlcnRCZWZvcmUobmF2LCBtZW51QnRuKTsKICAgICAgZWxzZSBzbG90LmFwcGVuZENoaWxkKG5hdik7CiAgICAgIGRvY3VtZW50LmJvZHkuY2xhc3NMaXN0LmFkZCgnaGFzLWlubGluZS1sYW5nJyk7CiAgICB9IGVsc2UgewogICAgICAvLyBGYWxsYmFjayBvbmx5IGZvciBzdGFuZGFsb25lIHBhZ2VzIHdpdGhvdXQgYSBoZWFkZXIgYmFyCiAgICAgIG5hdi5zdHlsZS5wb3NpdGlvbiA9ICdmaXhlZCc7CiAgICAgIG5hdi5zdHlsZS50b3AgPSAnMTJweCc7CiAgICAgIG5hdi5zdHlsZS5yaWdodCA9ICcxNHB4JzsKICAgICAgbmF2LnN0eWxlLnpJbmRleCA9ICc5OTk5JzsKICAgICAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChuYXYpOwogICAgfQogIH0KCiAgZnVuY3Rpb24gcHJlc2VydmVQYWdlTGlua0xhbmcoKSB7CiAgICB2YXIgYW5jaG9ycyA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2FbaHJlZl0nKTsKICAgIGZvciAodmFyIGkgPSAwOyBpIDwgYW5jaG9ycy5sZW5ndGg7IGkrKykgewogICAgICB2YXIgYSA9IGFuY2hvcnNbaV07CiAgICAgIGlmIChhLmNsb3Nlc3QoJyNnYWlhLWlubGluZS1sYW5nJykpIGNvbnRpbnVlOwogICAgICB2YXIgaHJlZiA9IGEuZ2V0QXR0cmlidXRlKCdocmVmJyk7CiAgICAgIGlmICghaHJlZiB8fCBpc0Fzc2V0VXJsKGhyZWYpKSBjb250aW51ZTsKICAgICAgaWYgKC9eXC8oPzpwbGFub3N8YXNzaW5hdHVyYXN8Y29udHJhdGFyfGNoZWNrb3V0fHRheHxjbGllbnRlfHBhbmRvcmEtb25lfGNhZGFzdHJvfGxvZ2lufGFkbWlufHRlcm1vc3xwcml2YWNpZGFkZXxmb250ZXMtZS1saW1pdGVzfHJlY3VwZXJhcnxjb25maXJtYXItZW1haWwpL2kudGVzdChocmVmKSB8fCBocmVmID09PSAnLycpIHsKICAgICAgICBhLnNldEF0dHJpYnV0ZSgnaHJlZicsIHdpdGhMYW5nKGhyZWYsIGFjdGl2ZUxhbmcpKTsKICAgICAgfQogICAgfQogIH0KCiAgZnVuY3Rpb24gaW5pdCgpIHsKICAgIG1vdW50U2VsZWN0b3IoKTsKICAgIHByZXNlcnZlUGFnZUxpbmtMYW5nKCk7CiAgICAvLyBSZS1jaGVjayBvbmNlIGFmdGVyIFNQQS8zRCBtb3VudCBmb3IgLnRvcGJhci1hY3Rpb25zCiAgICBzZXRUaW1lb3V0KGZ1bmN0aW9uICgpIHsKICAgICAgdmFyIGV4aXN0aW5nID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtaW5saW5lLWxhbmcnKTsKICAgICAgdmFyIHNsb3QgPSBmaW5kSGVhZGVyU2xvdCgpOwogICAgICBpZiAoc2xvdCAmJiAoIWV4aXN0aW5nIHx8IGV4aXN0aW5nLnN0eWxlLnBvc2l0aW9uID09PSAnZml4ZWQnKSkgewogICAgICAgIGlmIChleGlzdGluZykgZXhpc3RpbmcucmVtb3ZlKCk7CiAgICAgICAgbW91bnRTZWxlY3RvcigpOwogICAgICB9CiAgICB9LCA2MDApOwogIH0KCiAgaWYgKGRvY3VtZW50LnJlYWR5U3RhdGUgPT09ICdsb2FkaW5nJykgewogICAgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignRE9NQ29udGVudExvYWRlZCcsIGluaXQsIHsgb25jZTogdHJ1ZSB9KTsKICB9IGVsc2UgewogICAgaW5pdCgpOwogIH0KfSkod2luZG93KTsK"
_O2_ADMIN_EXP_B64 = "LyogR0FJQSBBZG1pbiBFeHBhbnNpb24gRGFzaGJvYXJkICh2NCDigJQgQTEwIEdQVSBsaXZlICsgT3BlbkhhbmRzIHRlbGVtZXRyeSArIFBsYW4gU3BsaXQgKyBNYXV0aWMgMjkvMjkpICovCihmdW5jdGlvbiAoKSB7CiAgJ3VzZSBzdHJpY3QnOwogIGZ1bmN0aW9uIGVzYyhzKSB7CiAgICByZXR1cm4gU3RyaW5nKHMgPT0gbnVsbCA/ICcnIDogcykucmVwbGFjZSgvWyY8PiJdL2csIGZ1bmN0aW9uIChjKSB7CiAgICAgIHJldHVybiB7ICcmJzogJyZhbXA7JywgJzwnOiAnJmx0OycsICc+JzogJyZndDsnLCAnIic6ICcmcXVvdDsnIH1bY107CiAgICB9KTsKICB9CiAgZnVuY3Rpb24gcmVuZGVyKGRhdGEpIHsKICAgIHZhciBheiA9IGRhdGEuYXp1cmUgfHwge307CiAgICB2YXIgbWsgPSBkYXRhLm1hcmtldGluZyB8fCB7fTsKICAgIHZhciB2bSA9IGF6LnZtX2ExMF9kYXZpZCB8fCB7fTsKICAgIHZhciBncHQgPSBhei5ncHQ0byB8fCB7fTsKICAgIHZhciBnNTQgPSBhei5ncHQ1XzRfbWluaSB8fCB7fTsKICAgIHZhciBlbSA9IGF6LmVtYWlsX2FjcyB8fCB7fTsKICAgIHZhciBsaW0gPSBtay5uZXdfYXp1cmVfbGltaXRzIHx8IHt9OwogICAgdmFyIGJuID0gbWsuYm90dGxlbmVjayB8fCB7fTsKICAgIHZhciB0YXhEYiA9IG1rLnRheF9wcm9zcGVjdGluZ19kYiB8fCB7fTsKICAgIHZhciBsYyA9IG1rLnRheF9sYXN0X2N5Y2xlIHx8IHt9OwogICAgdmFyIHFzID0gZ3B0LnF1b3RhX3N1bW1hcnkgfHwge307CiAgICB2YXIgcmZiID0gYXoucmZiX3dhdGNoZXIgfHwge307CiAgICB2YXIgdGVybSA9IGF6LnRlcm1pbmFsX3VidW50dSB8fCB7fTsKICAgIHZhciBwcyA9IGF6LnBsYW5fZW50aXRsZW1lbnRfc3BsaXQgfHwge307CiAgICB2YXIgb2hTdW0gPSBhei5vcGVuaGFuZHNfc3VtbWFyeSB8fCB7fTsKICAgIHZhciBvaFJ1bnMgPSBkYXRhLm9wZW5oYW5kc19ydW5zIHx8IFtdOwoKICAgIHZhciBhYiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdleHAtYXp1cmUtYmFkZ2UnKTsKICAgIGlmIChhYikgYWIudGV4dENvbnRlbnQgPSAodm0ud29ya2VyXzg3ODdfcmVhY2hhYmxlID8gJ0ExMCBHUFUgQVRJVk8gMjQvNycgOiAodm0ubGFzdF92ZXJpZmllZF9wb3dlciB8fCAnREVTQ09OSEVDSURPJykudG9VcHBlckNhc2UoKSk7CiAgICB2YXIgYUJvZHkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZXhwLWF6dXJlLWJvZHknKTsKICAgIGlmIChhQm9keSkgewogICAgICB2YXIgd1N0YXR1cyA9IHZtLndvcmtlcl84Nzg3X3JlYWNoYWJsZQogICAgICAgID8gKCdBVElWTyAoJyArIGVzYyh2bS5ncHVfbmFtZSB8fCAnTlZJRElBIEExMC0yNFEnKSArICcgwrcgJyArIGVzYyh2bS52cmFtX3RvdGFsX21pYiB8fCAyNDUxMikgKyAnIE1pQiDCtyBkcml2ZXIgJyArIGVzYyh2bS5kcml2ZXJfdmVyc2lvbiB8fCAnJykgKyAnIMK3IGpvYnM6ICcgKyBlc2Modm0uam9ic19yZWNvcmRlZCB8fCAwKSArICcpJykKICAgICAgICA6IGVzYyh2bS53b3JrZXJfODc4N19zdGF0dXMgfHwgJ2FndWFyZGFuZG8nKTsKICAgICAgYUJvZHkuaW5uZXJIVE1MID0KICAgICAgICAnPGRpdj48c3Ryb25nPnZtLWExMC1kYXZpZDo8L3N0cm9uZz4gJyArIGVzYyh2bS52bV9zaXplIHx8ICfigJQnKSArICcgwrcgPHN0cm9uZz4nICsgZXNjKHZtLmxhc3RfdmVyaWZpZWRfcG93ZXIgfHwgJ+KAlCcpICsgJzwvc3Ryb25nPiDCtyBXb3JrZXIgODc4NzogPHN0cm9uZz4nICsgd1N0YXR1cyArICc8L3N0cm9uZz48L2Rpdj4nICsKICAgICAgICAnPGRpdj48c3Ryb25nPkF1dG8tU2h1dGRvd246PC9zdHJvbmc+ICcgKyBlc2Modm0uYXV0b19zaHV0ZG93biB8fCAn4oCUJykgKyAnICgnICsgZXNjKHZtLnBvbGljeSB8fCAnJykgKyAnKTwvZGl2PicgKwogICAgICAgICc8ZGl2PjxzdHJvbmc+R1BULTRvICgnICsgZXNjKGdwdC5yZWdpb24gfHwgJ+KAlCcpICsgJyk6PC9zdHJvbmc+ICcgKyAoZ3B0LmVudl9jb25maWd1cmVkID8gJ0NvbmZpZ3VyYWRvIChBVElWTyknIDogJ1BlbmRlbnRlJykgKyAnIMK3IEJsb3F1ZWlvIHBvciBjdXN0bzogPHN0cm9uZz4nICsgKGdwdC5jb3N0X2Jsb2NraW5nID8gJ1NpbScgOiAnTsODTyAobW9uaXRvci9hbGVydGEpJykgKyAnPC9zdHJvbmc+PC9kaXY+JyArCiAgICAgICAgJzxkaXY+PHN0cm9uZz5HUFQtNS40LW1pbmkgKCcgKyBlc2MoZzU0LnJlZ2lvbiB8fCAn4oCUJykgKyAnKTo8L3N0cm9uZz4gJyArIGVzYyhnNTQuc3RhdHVzIHx8ICfigJQnKSArICcgwrcgJyArIGVzYyhnNTQuc2t1IHx8ICcnKSArICcgJyArIGVzYyhnNTQuY2FwYWNpdHlfdHBtX2sgfHwgMCkgKyAnSyBUUE0gwrcgPGVtPk51bmNhIGRpc2ZhcsOnYWRvIGRlIEFzdHJhPC9lbT48L2Rpdj4nICsKICAgICAgICAnPGRpdj48c3Ryb25nPkFzdHJhIDYuMzo8L3N0cm9uZz4gJyArIGVzYyhxcy5hc3RyYV82XzNfc3RhdHVzIHx8ICdibG9xdWVhZG8gZXh0ZXJubycpICsgJzwvZGl2PicgKwogICAgICAgICc8ZGl2PjxzdHJvbmc+TGVkZ2VyIHJlYWwgKEF6dXJlKTo8L3N0cm9uZz4gJyArIGVzYyhncHQubGVkZ2VyX2NhbGxzIHx8IDApICsgJyBjaGFtYWRhcyDCtyAnICsgZXNjKGdwdC5sZWRnZXJfdG90YWxfdG9rZW5zIHx8IDApICsgJyB0b2tlbnMgwrcgVVMkICcgKyBlc2MoZ3B0LmxlZGdlcl9lc3RpbWF0ZWRfY29zdF91c2QgfHwgMCkgKyAnIMK3IEJsb3F1ZWlvcyBjb3RhOiAnICsgZXNjKHFzLnF1b3RhX2Jsb2NrcyB8fCAwKSArICcgwrcgQWxlcnRhcyBjdXN0bzogJyArIGVzYyhncHQubGVkZ2VyX2Nvc3RfYWxlcnRzIHx8IDApICsgJzwvZGl2PicgKwogICAgICAgICc8ZGl2IHN0eWxlPSJtYXJnaW4tdG9wOjZweDsiPjxzdHJvbmc+Q29udGFzICZhbXA7IEFzc2luYXR1cmFzIChyZWNvbmNpbGlhw6fDo28gcmVhbCk6PC9zdHJvbmc+ICcgKyBlc2MocHMuYXV0aF91c2Vyc190b3RhbCB8fCAwKSArICcgY29udGFzICgnICsgZXNjKHBzLmF1dGhfdXNlcnNfdmVyaWZpZWQgfHwgMCkgKyAnIHZlcmlmaWNhZGFzKSDCtyAnICsgZXNjKHBzLmFjdGl2ZV9wYWlkX3N1YnNjcmlwdGlvbnMgfHwgMCkgKyAnIGFzc2luYXR1cmFzIHBhZ2FzIGF0aXZhcyDCtyAnICsgZXNjKHBzLmZyZWVfYWNjb3VudHNfZXN0aW1hdGVkIHx8IDApICsgJyBjb250YXMgRnJlZTwvZGl2PicgKwogICAgICAgICc8ZGl2IHN0eWxlPSJtYXJnaW4tdG9wOjZweDsiPjxzdHJvbmc+VGVybWluYWwgVWJ1bnR1Ojwvc3Ryb25nPiAnICsgZXNjKHRlcm0ubW9kZSB8fCAnYXdzX3NzbV9zZXNzaW9uX21hbmFnZXJfYXVkaXRlZCcpICsgJyDCtyBTaGVsbCB3ZWIgcMO6YmxpY286IDxzdHJvbmc+JyArICh0ZXJtLnB1YmxpY193ZWJfc2hlbGxfZXhwb3NlZCA/ICdFWFBPU1RPJyA6ICdCTE9RVUVBRE8nKSArICc8L3N0cm9uZz48L2Rpdj4nOwogICAgfQoKICAgIHZhciBtYiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdleHAtbWF1dGljLWJhZGdlJyk7CiAgICBpZiAobWIpIG1iLnRleHRDb250ZW50ID0gbWsubWF1dGljX2luc3RhbGxlZCA/ICdBVElWTycgOiAnT0ZGTElORSc7CiAgICB2YXIgbUJvZHkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZXhwLW1hdXRpYy1ib2R5Jyk7CiAgICBpZiAobUJvZHkpIHsKICAgICAgdmFyIHNlZ3MgPSAobWsubW90aGVyX3NlZ21lbnRzIHx8IFtdKS5tYXAoZnVuY3Rpb24gKHMpIHsgcmV0dXJuIGVzYyhzLnNlZ21lbnQpOyB9KS5qb2luKCcsICcpOwogICAgICBtQm9keS5pbm5lckhUTUwgPQogICAgICAgICc8ZGl2PjxzdHJvbmc+RG9tw61uaW8gQXp1cmUgRW1haWw6PC9zdHJvbmc+ICcgKyBlc2MoZW0uZG9tYWluIHx8IG1rLmRvbWFpbiB8fCAn4oCUJykgKyAnICgnICsgZXNjKGVtLmRuc19zdGF0dXMgfHwgJ+KAlCcpICsgJyk8L2Rpdj4nICsKICAgICAgICAnPGRpdj48c3Ryb25nPlJlbWV0ZW50ZXM6PC9zdHJvbmc+ICcgKyBlc2MoKGVtLnNlbmRlcnMgfHwgW10pLmpvaW4oJywgJykgfHwgJ+KAlCcpICsgJzwvZGl2PicgKwogICAgICAgICc8ZGl2PjxzdHJvbmc+VGVzdGUgaW50ZXJubzo8L3N0cm9uZz4gJyArIGVzYyhlbS50ZXN0X3NlbmRfc3RhdHVzIHx8ICfigJQnKSArICc8L2Rpdj4nICsKICAgICAgICAnPGRpdj48c3Ryb25nPk1hdXRpYyA1LjIuMTI6PC9zdHJvbmc+ICcgKyAobWsubWF1dGljX2luc3RhbGxlZCA/ICdJbnN0YWxhZG8gJiBIVFRQIDIwMCAoMTI3LjAuMC4xOjgwODgpJyA6ICdQZW5kZW50ZScpICsgJzwvZGl2PicgKwogICAgICAgICc8ZGl2PjxzdHJvbmc+NSBTZWdtZW50b3MtbcOjZTo8L3N0cm9uZz4gJyArIChzZWdzIHx8ICfigJQnKSArICc8L2Rpdj4nICsKICAgICAgICAnPGRpdj48c3Ryb25nPlN1cHJlc3PDo28gcGVybWFuZW50ZSAoaGFzaGVzKTo8L3N0cm9uZz4gJyArIGVzYyhtay5zdXBwcmVzc2lvbl90b3RhbCB8fCAwKSArICc8L2Rpdj4nOwogICAgfQoKICAgIHZhciBibkJveCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdleHAtYm90dGxlbmVjay1ib3gnKTsKICAgIGlmIChibkJveCkgewogICAgICB2YXIgcmZiTGluZXMgPSAocmZiLnJlcG9zIHx8IFtdKS5tYXAoZnVuY3Rpb24gKHJwKSB7CiAgICAgICAgcmV0dXJuICc8Y29kZT4nICsgZXNjKHJwLmtleSkgKyAnICcgKyBlc2MocnAucGlubmVkX3ZlcnNpb24pICsgJyAoJyArIGVzYyhycC5sb2NhbF9oZWFkIHx8IHJwLnBpbm5lZF9jb21taXQpICsgJyDihpIgJyArIGVzYyhycC5yZW1vdGVfaGVhZCB8fCAnPycpICsgKHJwLnVwZGF0ZV9hdmFpbGFibGUgPyAnIFVQREFURSEnIDogJyBPSycpICsgJyk8L2NvZGU+JzsKICAgICAgfSkuam9pbignIMK3ICcpOwogICAgICB2YXIgb2hMaXN0ID0gKG9oU3VtLnJlY2VudCAmJiBvaFN1bS5yZWNlbnQubGVuZ3RoKSA/IG9oU3VtLnJlY2VudCA6IG9oUnVuczsKICAgICAgdmFyIG9oSHRtbCA9IG9oTGlzdC5zbGljZSgwLCA2KS5tYXAoZnVuY3Rpb24gKHIpIHsKICAgICAgICByZXR1cm4gJzxsaT48Y29kZT4nICsgZXNjKHIucHJvamVjdCB8fCByLnJ1bl9pZCB8fCAncnVuJykgKyAnPC9jb2RlPiAoJyArIGVzYyhyLnVzZXIgfHwgJ2FkbWluJykgKyAnIMK3ICcgKyBlc2Moci5wbGFuIHx8ICfigJQnKSArICcpIMK3IDxzdHJvbmc+JyArIGVzYyhyLnN0YXR1cyB8fCAn4oCUJykgKyAnPC9zdHJvbmc+IMK3IGNvbW1pdCA8Y29kZT4nICsgZXNjKChyLmdpdF9jb21taXQgfHwgci5jb21taXQgfHwgJycpLnNsaWNlKDAsIDcpIHx8ICfigJQnKSArICc8L2NvZGU+IMK3ICcgKyBlc2Moci50b2tlbnMgfHwgMCkgKyAnIHRvayDCtyAnICsgZXNjKHIuZmlsZXNfY291bnQgIT0gbnVsbCA/IHIuZmlsZXNfY291bnQgOiAoci5maWxlc19jaGFuZ2VkIHx8IFtdKS5sZW5ndGgpICsgJyBhcnE8L2xpPic7CiAgICAgIH0pLmpvaW4oJycpOwogICAgICB2YXIgb2hTdGF0cyA9IG9oU3VtLnRvdGFsX3J1bnMgIT0gbnVsbAogICAgICAgID8gKCcgKCcgKyBlc2Mob2hTdW0udG90YWxfcnVucykgKyAnIHRvdGFsIMK3ICcgKyBlc2Mob2hTdW0ucGFzc2VkKSArICcgcGFzc2VkIMK3ICcgKyBlc2Mob2hTdW0uZmFpbGVkKSArICcgZmFpbGVkIMK3ICcgKyBlc2Mob2hTdW0udG90YWxfZmlsZXNfZ2VuZXJhdGVkKSArICcgYXJxdWl2b3MgwrcgJyArIGVzYyhvaFN1bS50b3RhbF90b2tlbnMpICsgJyB0b2sgwrcgRVhFIGJ1aWxkczogJyArIGVzYyhvaFN1bS5leGVfYnVpbGRzX3Bhc3NlZCB8fCAwKSArICcvJyArIGVzYyhvaFN1bS5leGVfYnVpbGRzX3RvdGFsIHx8IDApICsgJyAoZmFsaGFzOiAnICsgZXNjKG9oU3VtLmV4ZV9idWlsZHNfZmFpbGVkIHx8IDApICsgJywgZG93bmxvYWRzOiAnICsgZXNjKG9oU3VtLmV4ZV9kb3dubG9hZHNfdG90YWwgfHwgMCkgKyAnKSDCtyBWw61kZW9zIEF2YXRhciBNUDQ6ICcgKyBlc2Mob2hTdW0udmlkZW9fYnVpbGRzX3Bhc3NlZCB8fCAwKSArICcvJyArIGVzYyhvaFN1bS52aWRlb19wcm9qZWN0c190b3RhbCB8fCAwKSArICcgKGZhbGhhczogJyArIGVzYyhvaFN1bS52aWRlb19idWlsZHNfZmFpbGVkIHx8IDApICsgJywgZG93bmxvYWRzOiAnICsgZXNjKG9oU3VtLnZpZGVvX2Rvd25sb2Fkc190b3RhbCB8fCAwKSArICcpIMK3IGJsb3F1ZWlvcyBjb3RhOiAnICsgZXNjKG9oU3VtLnF1b3RhX2Jsb2Nrc190b3RhbCB8fCAwKSArICcpJykKICAgICAgICA6ICgnICgnICsgb2hSdW5zLmxlbmd0aCArICcpJyk7CiAgICAgIHZhciBleGVCdWlsZHNIdG1sID0gKG9oU3VtLnJlY2VudF9idWlsZHMgJiYgb2hTdW0ucmVjZW50X2J1aWxkcy5sZW5ndGgpCiAgICAgICAgPyAoJzxkaXYgc3R5bGU9Im1hcmdpbi10b3A6OHB4OyI+PHN0cm9uZz5CdWlsZHMgRXhlY3V0w6F2ZWlzICguZXhlKSBSZWNlbnRlczo8L3N0cm9uZz48dWwgc3R5bGU9Im1hcmdpbjo0cHggMCAwIDE4cHg7Ij4nICsgb2hTdW0ucmVjZW50X2J1aWxkcy5zbGljZSgwLCA2KS5tYXAoZnVuY3Rpb24gKGIpIHsKICAgICAgICAgICAgcmV0dXJuICc8bGk+PGNvZGU+JyArIGVzYyhiLmZpbGVuYW1lIHx8IGIucHJvamVjdCkgKyAnPC9jb2RlPiAoJyArIGVzYyhiLnVzZXIpICsgJyDCtyAnICsgZXNjKGIucGxhbikgKyAnKSDCtyA8c3Ryb25nPicgKyBlc2MoYi5zdGF0dXMpICsgJzwvc3Ryb25nPiDCtyAnICsgZXNjKE1hdGgucm91bmQoKGIuc2l6ZV9ieXRlcyB8fCAwKSAvIDEwMjQpKSArICcgS0Igwrcgc2hhMjU2Ojxjb2RlPicgKyBlc2MoYi5zaGEyNTYgfHwgJ+KAlCcpICsgJzwvY29kZT4gwrcgRGVmZW5kZXI6JyArIGVzYyhiLmRlZmVuZGVyIHx8ICfigJQnKSArICcgwrcgJyArIGVzYyhiLmR1cmF0aW9uX21zIHx8IDApICsgJ21zIMK3IGRvd25sb2FkczonICsgZXNjKGIuZG93bmxvYWRzIHx8IDApICsgJzwvbGk+JzsKICAgICAgICAgIH0pLmpvaW4oJycpICsgJzwvdWw+PC9kaXY+JykKICAgICAgICA6ICcnOwogICAgICB2YXIgdmlkQnVpbGRzSHRtbCA9IChvaFN1bS5yZWNlbnRfdmlkZW9zICYmIG9oU3VtLnJlY2VudF92aWRlb3MubGVuZ3RoKQogICAgICAgID8gKCc8ZGl2IHN0eWxlPSJtYXJnaW4tdG9wOjhweDsiPjxzdHJvbmc+VsOtZGVvcyBjb20gQXZhdGFyICZhbXA7IFZveiBOZXVyYWwgKEF6dXJlIEExMCk6PC9zdHJvbmc+PHVsIHN0eWxlPSJtYXJnaW46NHB4IDAgMCAxOHB4OyI+JyArIG9oU3VtLnJlY2VudF92aWRlb3Muc2xpY2UoMCwgNikubWFwKGZ1bmN0aW9uICh2KSB7CiAgICAgICAgICAgIHJldHVybiAnPGxpPjxjb2RlPicgKyBlc2Modi5wcm9qZWN0KSArICc8L2NvZGU+ICgnICsgZXNjKHYudXNlcikgKyAnIMK3ICcgKyBlc2Modi5wbGFuKSArICcpIMK3IDxzdHJvbmc+JyArIGVzYyh2LnN0YXR1cykgKyAnPC9zdHJvbmc+IMK3ICcgKyBlc2Modi5hc3BlY3QpICsgJyAoJyArIGVzYyh2LnJlc29sdXRpb24gfHwgJ+KAlCcpICsgJywgJyArIGVzYyh2LmR1cmF0aW9uX3NlYyB8fCAwKSArICdzLCAnICsgZXNjKE1hdGgucm91bmQoKHYuc2l6ZV9ieXRlcyB8fCAwKSAvIDEwMjQpKSArICcgS0IpIMK3IHZvejonICsgZXNjKHYudm9pY2UgfHwgJ+KAlCcpICsgJyDCtyByZW5kZXI6JyArIGVzYyh2LnJlbmRlcl9tcyB8fCAwKSArICdtcyDCtyBkb3dubG9hZHM6JyArIGVzYyh2LmRvd25sb2FkcyB8fCAwKSArICh2LmVycm9yID8gKCcgwrcgZXJybzonICsgZXNjKHYuZXJyb3IpKSA6ICcnKSArICc8L2xpPic7CiAgICAgICAgICB9KS5qb2luKCcnKSArICc8L3VsPjwvZGl2PicpCiAgICAgICAgOiAnJzsKICAgICAgYm5Cb3guaW5uZXJIVE1MID0KICAgICAgICAnPGRpdj48c3Ryb25nPlRldG8gYW50aWdvIEdtYWlsL0dvb2dsZTo8L3N0cm9uZz4gJyArIGVzYyhtay5sZWdhY3lfZ21haWxfY2FwIHx8IDYwKSArICcvZGlhICZuYnNwO+KGkiZuYnNwOyAnICsKICAgICAgICAnPHN0cm9uZz5Ob3ZvIEF6dXJlIEVtYWlsOjwvc3Ryb25nPiAnICsgZXNjKGxpbS5henVyZV9wZXJfbWluIHx8IDMwKSArICcvbWluIMK3ICcgKyBlc2MobGltLmF6dXJlX3Blcl9ob3VyIHx8IDEwMCkgKyAnL2hvcmEgJyArCiAgICAgICAgJyh1c28gaG9yYSBhdHVhbDogPHN0cm9uZz4nICsgZXNjKGxpbS5ob3VyX3V0aWxpemF0aW9uX3BjdCB8fCAwKSArICclPC9zdHJvbmc+IMK3IHBlZGlkbyBhdW1lbnRvIGNvdGE6IDxzdHJvbmc+JyArIChsaW0ucXVvdGFfdXBncmFkZV9yZWNvbW1lbmRlZCA/ICdTSU0nIDogJ07Dg08nKSArICc8L3N0cm9uZz4pPC9kaXY+JyArCiAgICAgICAgJzxkaXYgc3R5bGU9Im1hcmdpbi10b3A6NnB4OyI+PHN0cm9uZz5CYXNlIEdBSUEgVEFYIChQb3N0Z3JlU1FMKTo8L3N0cm9uZz4gJyArIGVzYyh0YXhEYi50b3RhbCB8fCAwKSArICcgbGVhZHMgZW0gJyArIGVzYyh0YXhEYi51ZnMgfHwgMCkgKyAnIFVGcyDCtyAnICsKICAgICAgICBlc2ModGF4RGIuYWN0aXZlIHx8IDApICsgJyBhdGl2b3MgwrcgJyArIGVzYyh0YXhEYi5vcHRfb3V0IHx8IDApICsgJyBvcHQtb3V0PC9kaXY+JyArCiAgICAgICAgJzxkaXYgc3R5bGU9Im1hcmdpbi10b3A6NnB4OyI+PHN0cm9uZz5HYXJnYWxvIGRpYWdub3N0aWNhZG86PC9zdHJvbmc+IDxjb2RlPicgKyBlc2MoYm4uY29kZSB8fCAn4oCUJykgKyAnPC9jb2RlPiDigJQgJyArIGVzYyhibi5kZXRhaWwgfHwgJ+KAlCcpICsgJzwvZGl2PicgKwogICAgICAgICc8ZGl2IHN0eWxlPSJtYXJnaW4tdG9wOjhweDsiPjxzdHJvbmc+UkZCIFdhdGNoZXIgKHNvbWVudGUgbGVpdHVyYSwgc2VtIGF1dG8tdXBncmFkZSk6PC9zdHJvbmc+ICcgKyAocmZiTGluZXMgfHwgJ2FndWFyZGFuZG8nKSArICc8L2Rpdj4nICsKICAgICAgICAnPGRpdiBzdHlsZT0ibWFyZ2luLXRvcDo4cHg7Ij48c3Ryb25nPk9wZW5IYW5kcyDigJQgTWV1cyBQcm9qZXRvcyAmYW1wOyBUZWxlbWV0cmlhJyArIG9oU3RhdHMgKyAnOjwvc3Ryb25nPicgKyAob2hIdG1sID8gJzx1bCBzdHlsZT0ibWFyZ2luOjRweCAwIDAgMThweDsiPicgKyBvaEh0bWwgKyAnPC91bD4nIDogJyBuZW5odW1hJykgKyAnPC9kaXY+JyArCiAgICAgICAgZXhlQnVpbGRzSHRtbCArIHZpZEJ1aWxkc0h0bWw7CiAgICB9CgogICAgdmFyIHRXcmFwID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2V4cC10YXJnZXRzLXdyYXAnKTsKICAgIGlmICh0V3JhcCkgewogICAgICB2YXIgcm93cyA9IChtay5kYWlseV90YXJnZXRzIHx8IFtdKS5tYXAoZnVuY3Rpb24gKHQpIHsKICAgICAgICByZXR1cm4gJzx0cj48dGQ+JyArIGVzYyh0LmFybSkgKyAnPC90ZD48dGQ+JyArIGVzYyh0LmxvY2FsZSkgKyAnPC90ZD48dGQ+JyArIGVzYyh0LnRhcmdldF9jYXB0dXJlZCkgKyAnPC90ZD48dGQ+JyArIGVzYyh0LnRhcmdldF9xdWFsaWZpZWQpICsgJzwvdGQ+PHRkPicgKyBlc2ModC50YXJnZXRfbWF1dGljX3N5bmNlZCkgKyAnPC90ZD48dGQ+JyArIGVzYyh0LnRhcmdldF9lbWFpbHNfc2VudCkgKyAnPC90ZD48L3RyPic7CiAgICAgIH0pLmpvaW4oJycpOwogICAgICB2YXIgcUJ5UGxhbiA9IChxcy5ieV9wbGFuIHx8IFtdKS5tYXAoZnVuY3Rpb24gKHApIHsKICAgICAgICByZXR1cm4gJzx0cj48dGQ+JyArIGVzYyhwLnBsYW4pICsgJzwvdGQ+PHRkPicgKyBlc2MocC5jYWxscykgKyAnPC90ZD48dGQ+JyArIGVzYyhwLmJsb2NrcykgKyAnPC90ZD48dGQ+JyArIGVzYyhwLnRva2VucykgKyAnPC90ZD48dGQ+VVMkICcgKyBlc2MocC5jb3N0X3VzZCkgKyAnPC90ZD48L3RyPic7CiAgICAgIH0pLmpvaW4oJycpOwogICAgICB2YXIgcUJ5TW9kZWwgPSAocXMuYnlfbW9kZWwgfHwgW10pLm1hcChmdW5jdGlvbiAobSkgewogICAgICAgIHJldHVybiAnPGNvZGU+JyArIGVzYyhtLnByb3ZpZGVyKSArICc6JyArIGVzYyhtLm1vZGVsKSArICcgKCcgKyBlc2MobS5jYWxscykgKyAnIGNhbGxzLCAnICsgZXNjKG0udG9rZW5zKSArICcgdG9rKTwvY29kZT4nOwogICAgICB9KS5qb2luKCcgwrcgJyk7CiAgICAgIHRXcmFwLmlubmVySFRNTCA9CiAgICAgICAgJzxkaXYgY2xhc3M9InRhYmxlLXNjcm9sbCI+PHRhYmxlIHN0eWxlPSJ3aWR0aDoxMDAlO2JvcmRlci1jb2xsYXBzZTpjb2xsYXBzZTtmb250LXNpemU6MC44NnJlbTsiPjx0aGVhZD48dHI+PHRoIGFsaWduPSJsZWZ0Ij5GZXJyYW1lbnRhPC90aD48dGggYWxpZ249ImxlZnQiPklkaW9tYTwvdGg+PHRoIGFsaWduPSJsZWZ0Ij5NZXRhIENhcHRhw6fDo28vZGlhPC90aD48dGggYWxpZ249ImxlZnQiPk1ldGEgUXVhbGlmLi9kaWE8L3RoPjx0aCBhbGlnbj0ibGVmdCI+TWV0YSBNYXV0aWMvZGlhPC90aD48dGggYWxpZ249ImxlZnQiPk1ldGEgRW52aW9zL2RpYTwvdGg+PC90cj48L3RoZWFkPjx0Ym9keT4nICsgcm93cyArICc8L3Rib2R5PjwvdGFibGU+PC9kaXY+JyArCiAgICAgICAgKHFCeVBsYW4gPyAnPGRpdiBzdHlsZT0ibWFyZ2luLXRvcDoxMnB4OyI+PHN0cm9uZz5Db3RhcyAmYW1wOyBVc28gcG9yIFBsYW5vIChiYWNrZW5kIGVuZm9yY2VtZW50KTo8L3N0cm9uZz48ZGl2IGNsYXNzPSJ0YWJsZS1zY3JvbGwiPjx0YWJsZSBzdHlsZT0id2lkdGg6MTAwJTtib3JkZXItY29sbGFwc2U6Y29sbGFwc2U7Zm9udC1zaXplOjAuODRyZW07bWFyZ2luLXRvcDo0cHg7Ij48dGhlYWQ+PHRyPjx0aCBhbGlnbj0ibGVmdCI+UGxhbm88L3RoPjx0aCBhbGlnbj0ibGVmdCI+Q2hhbWFkYXM8L3RoPjx0aCBhbGlnbj0ibGVmdCI+QmxvcXVlaW9zIENvdGE8L3RoPjx0aCBhbGlnbj0ibGVmdCI+VG9rZW5zPC90aD48dGggYWxpZ249ImxlZnQiPkN1c3RvIE1vbml0LjwvdGg+PC90cj48L3RoZWFkPjx0Ym9keT4nICsgcUJ5UGxhbiArICc8L3Rib2R5PjwvdGFibGU+PC9kaXY+PC9kaXY+JyA6ICcnKSArCiAgICAgICAgKHFCeU1vZGVsID8gJzxkaXYgc3R5bGU9Im1hcmdpbi10b3A6OHB4OyI+PHN0cm9uZz5Nb2RlbG9zIHJlYWlzIHF1ZSByZXNwb25kZXJhbTo8L3N0cm9uZz4gJyArIHFCeU1vZGVsICsgJzwvZGl2PicgOiAnJyk7CiAgICB9CgogICAgdmFyIHNXcmFwID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2V4cC1zb3VyY2VzLXdyYXAnKTsKICAgIGlmIChzV3JhcCkgewogICAgICB2YXIgc2MgPSBsYy5zb3VyY2VfY291bnRzIHx8IHt9OwogICAgICB2YXIgaXRlbXMgPSBPYmplY3Qua2V5cyhzYykubWFwKGZ1bmN0aW9uIChrKSB7IHJldHVybiAnPGNvZGU+JyArIGVzYyhrKSArICc6ICcgKyBlc2Moc2Nba10pICsgJzwvY29kZT4nOyB9KS5qb2luKCcgwrcgJyk7CiAgICAgIHNXcmFwLmlubmVySFRNTCA9ICc8c3Ryb25nPsOabHRpbW8gY2ljbG8gKCcgKyBlc2MobGMuYXQgfHwgJ+KAlCcpICsgJyk6PC9zdHJvbmc+ICcgKyBlc2MobGMuc3RvcmVkX2NvdW50IHx8IDApICsgJyBncmF2YWRvcywgJyArIGVzYyhsYy5kcmFmdHNfY3JlYXRlZCB8fCAwKSArICcgZHJhZnRzIMK3ICcgKyAoaXRlbXMgfHwgJ+KAlCcpOwogICAgfQoKICAgIHZhciBpbnRlclUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaW50ZXItdXBkYXRlZCcpOwogICAgaWYgKGludGVyVSkgaW50ZXJVLnRleHRDb250ZW50ID0gbWsudXBkYXRlZF9hdCB8fCAn4oCUJzsKICAgIHZhciBpbnRlclQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaW50ZXItdGltZWxpbmUnKTsKICAgIGlmIChpbnRlclQpIHsKICAgICAgaW50ZXJULmlubmVySFRNTCA9CiAgICAgICAgJzx1bD4nICsKICAgICAgICAnPGxpPjxzdHJvbmc+JyArIGVzYyhhei51cGRhdGVkX2F0IHx8ICfigJQnKSArICc8L3N0cm9uZz4g4oCUIEF6dXJlIDI0Lzc6IHZtLWExMC1kYXZpZCBhdGl2YSAoJyArIGVzYyh2bS5ncHVfbmFtZSB8fCAnQTEwJykgKyAnLCB3b3JrZXIgODc4Nz0nICsgKHZtLndvcmtlcl84Nzg3X3JlYWNoYWJsZSA/ICdPSycgOiAncGVuZGVudGUnKSArICcpLiBHUFQtNG8gKyBHUFQtNS40LW1pbmkgYXRpdm9zLjwvbGk+JyArCiAgICAgICAgJzxsaT48c3Ryb25nPicgKyBlc2MoZW0udGVzdF9zZW5kX3N0YXR1cyB8fCAn4oCUJykgKyAnPC9zdHJvbmc+IOKAlCBUZXN0ZSByZWFsIEF6dXJlIEVtYWlsIChtYWlsLmxhbWF5b2FpLmNvbSkuPC9saT4nICsKICAgICAgICAnPGxpPjxzdHJvbmc+JyArIGVzYyhsYy5hdCB8fCAn4oCUJykgKyAnPC9zdHJvbmc+IOKAlCBDaWNsbyBwcm9zcGVjw6fDo28gMjcgVUZzOiAnICsgZXNjKGxjLnN0b3JlZF9jb3VudCB8fCAwKSArICcgY2FwdGFkb3MsIGdhcmdhbG89PGNvZGU+JyArIGVzYyhibi5jb2RlIHx8ICfigJQnKSArICc8L2NvZGU+LjwvbGk+JyArCiAgICAgICAgJzxsaT48c3Ryb25nPicgKyBlc2MocmZiLnVwZGF0ZWRfYXQgfHwgJ+KAlCcpICsgJzwvc3Ryb25nPiDigJQgUkZCIFdhdGNoZXI6ICcgKyBlc2MocmZiLnJlcG9zX2NoZWNrZWQgfHwgMCkgKyAnIHJlcG9zIG1vbml0b3JhZG9zLCAnICsgZXNjKHJmYi51cGRhdGVzX2F2YWlsYWJsZSB8fCAwKSArICcgdXBkYXRlcyBkaXNwb27DrXZlaXMuPC9saT4nICsKICAgICAgICAnPC91bD4nOwogICAgfQogIH0KCiAgZnVuY3Rpb24gbG9hZCgpIHsKICAgIGZldGNoKCcvYXBpL2FkbWluL2V4cGFuc2lvbicsIHsgY3JlZGVudGlhbHM6ICdpbmNsdWRlJyB9KQogICAgICAudGhlbihmdW5jdGlvbiAocikgeyByZXR1cm4gci5vayA/IHIuanNvbigpIDogbnVsbDsgfSkKICAgICAgLnRoZW4oZnVuY3Rpb24gKGQpIHsgaWYgKGQgJiYgZC5zdWNjZXNzKSByZW5kZXIoZCk7IH0pCiAgICAgIC5jYXRjaChmdW5jdGlvbiAoKSB7fSk7CiAgfQoKICBmdW5jdGlvbiBiaW5kKCkgewogICAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnLnRhYltkYXRhLXRhYj0iZXhwYW5zaW9uIl0sIC50YWJbZGF0YS10YWI9ImludGVyYWN0aW9uIl0nKS5mb3JFYWNoKGZ1bmN0aW9uIChidG4pIHsKICAgICAgYnRuLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgbG9hZCk7CiAgICB9KTsKICAgIHNldFRpbWVvdXQobG9hZCwgMTIwMCk7CiAgfQogIGlmIChkb2N1bWVudC5yZWFkeVN0YXRlID09PSAnbG9hZGluZycpIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLCBiaW5kLCB7IG9uY2U6IHRydWUgfSk7CiAgZWxzZSBiaW5kKCk7Cn0pKCk7Cg=="
_O2_ONDA2_JS_B64 = "LyogR0FJQSBPbmRhIDIuNCBFeHRlcm5hbCBVSS9pMThuL0ExMXkgU2NyaXB0IChzdHJpY3QgQ1NQICdzZWxmJyBjb21wYXRpYmxlIC0gMjAyNi0xMi0yMCkgKi8NCihmdW5jdGlvbiAoKSB7DQogICd1c2Ugc3RyaWN0JzsNCiAgaWYgKHdpbmRvdy5fX0dBSUFfT05EQTJfSlNfXykgcmV0dXJuOw0KICB3aW5kb3cuX19HQUlBX09OREEyX0pTX18gPSB0cnVlOw0KDQogIGZ1bmN0aW9uIGlzRW4oKSB7DQogICAgdHJ5IHsNCiAgICAgIHZhciBxID0gbmV3IFVSTFNlYXJjaFBhcmFtcyhsb2NhdGlvbi5zZWFyY2gpLmdldCgnbGFuZycpOw0KICAgICAgaWYgKHEgPT09ICdlbicpIHJldHVybiB0cnVlOw0KICAgICAgaWYgKHEgPT09ICdwdCcpIHJldHVybiBmYWxzZTsNCiAgICB9IGNhdGNoIChfKSB7fQ0KICAgIHJldHVybiAoZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmxhbmcgfHwgJycpLnRvTG93ZXJDYXNlKCkuaW5kZXhPZignZW4nKSA9PT0gMDsNCiAgfQ0KDQogIGZ1bmN0aW9uIGFwcGx5VGF4RW5CYW5uZXIoKSB7DQogICAgaWYgKCFpc0VuKCkpIHJldHVybjsNCiAgICB2YXIgYiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd0eC1lbi13b3Jrc3BhY2UtYmFubmVyJyk7DQogICAgaWYgKGIpIGIuc3R5bGUuZGlzcGxheSA9ICdibG9jayc7DQogIH0NCg0KICBmdW5jdGlvbiBhcHBseUZlYXR1cmVkQmFkZ2UoKSB7DQogICAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnYXJ0aWNsZVtkYXRhLXNrdT0icHJvIl0sIC5ncmlkLnBsYW5zID4gYXJ0aWNsZSwgLmdyaWQucGxhbnMgPiAuY2FyZCcpLmZvckVhY2goZnVuY3Rpb24gKGNhcmQpIHsNCiAgICAgIHZhciBub2RlcyA9IGNhcmQucXVlcnlTZWxlY3RvckFsbCgnc3BhbiwgZGl2LCBwJyk7DQogICAgICBmb3IgKHZhciBpID0gMDsgaSA8IG5vZGVzLmxlbmd0aDsgaSsrKSB7DQogICAgICAgIHZhciBlbCA9IG5vZGVzW2ldOw0KICAgICAgICBpZiAoZWwuY2hpbGRyZW4ubGVuZ3RoID4gMCkgY29udGludWU7DQogICAgICAgIHZhciB0ID0gKGVsLnRleHRDb250ZW50IHx8ICcnKS50cmltKCk7DQogICAgICAgIGlmICgvXihGRUFUVVJFRCBQTEFOfFBMQU5PIEVNIERFU1RBUVVFKSQvaS50ZXN0KHQpKSB7DQogICAgICAgICAgZWwuY2xhc3NMaXN0LmFkZCgnZ2FpYS1mZWF0dXJlZC1iYWRnZScpOw0KICAgICAgICAgIGNhcmQuc3R5bGUucG9zaXRpb24gPSAncmVsYXRpdmUnOw0KICAgICAgICAgIGNhcmQuc3R5bGUub3ZlcmZsb3cgPSAndmlzaWJsZSc7DQogICAgICAgICAgY2FyZC5zdHlsZS5ib3hTaGFkb3cgPSAnMCAwIDI0cHggcmdiYSgyNTAsIDIwNCwgMjEsIDAuMTQpJzsNCiAgICAgICAgfQ0KICAgICAgfQ0KICAgIH0pOw0KICB9DQoNCiAgZnVuY3Rpb24gYXBwbHlTZXJ2aWNlVGFicygpIHsNCiAgICB2YXIgc3ZjU2VjID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3NlcnZpY29zJyk7DQogICAgaWYgKCFzdmNTZWMgfHwgc3ZjU2VjLnF1ZXJ5U2VsZWN0b3IoJy5nYWlhLXN2Yy10YWJzJykpIHJldHVybjsNCiAgICB2YXIgZ3JpZCA9IHN2Y1NlYy5xdWVyeVNlbGVjdG9yKCcuZ3JpZCcpOw0KICAgIGlmICghZ3JpZCkgcmV0dXJuOw0KICAgIHZhciBjYXJkcyA9IEFycmF5LnByb3RvdHlwZS5zbGljZS5jYWxsKGdyaWQuY2hpbGRyZW4pLmZpbHRlcihmdW5jdGlvbiAoYykgew0KICAgICAgcmV0dXJuIGMudGFnTmFtZSA9PT0gJ0FSVElDTEUnIHx8IGMuY2xhc3NMaXN0LmNvbnRhaW5zKCdjYXJkJykgfHwgYy5oYXNBdHRyaWJ1dGUoJ2RhdGEtc2t1Jyk7DQogICAgfSk7DQogICAgaWYgKGNhcmRzLmxlbmd0aCA8IDYpIHJldHVybjsNCiAgICB2YXIgZW4gPSBpc0VuKCk7DQogICAgdmFyIHRhYnMgPSBbDQogICAgICBbJ2FsbCcsIGVuID8gJ0FsbCcgOiAnVG9kb3MnXSwNCiAgICAgIFsnbWFya2V0aW5nJywgZW4gPyAnTWFya2V0aW5nICYgQ29udGVudCcgOiAnTWFya2V0aW5nICYgQ29udGVcdTAwZmFkbyddLA0KICAgICAgWydkZXNpZ24nLCBlbiA/ICdEZXNpZ24gJiBEb2NzJyA6ICdEZXNpZ24gJiBEb2NzJ10sDQogICAgICBbJ3dlYicsIGVuID8gJ1dlYiAmIFN5c3RlbXMnIDogJ1dlYiAmIFNpc3RlbWFzJ10NCiAgICBdOw0KICAgIGZ1bmN0aW9uIGNsYXNzaWZ5KGVsKSB7DQogICAgICB2YXIgdCA9IChlbC50ZXh0Q29udGVudCB8fCAnJykudG9Mb3dlckNhc2UoKTsNCiAgICAgIGlmICgvc2l0ZXxsYW5kaW5nfGxvamF8c3RvcmV8ZS0/Y29tbWVyY2V8c2lzdGVtYXx3ZWIgc3lzdGVtfGF1dG9tYXx3b3JrZmxvdy8udGVzdCh0KSkgcmV0dXJuICd3ZWInOw0KICAgICAgaWYgKC9kZXNpZ258aWRlbnRpZGFkZXx2aXN1YWx8cGRmfGUtP2Jvb2t8cGxhbmlsaGF8c3ByZWFkc2hlZXR8ZG9jfGRvY3gvLnRlc3QodCkpIHJldHVybiAnZGVzaWduJzsNCiAgICAgIHJldHVybiAnbWFya2V0aW5nJzsNCiAgICB9DQogICAgdmFyIGJhciA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpOw0KICAgIGJhci5jbGFzc05hbWUgPSAnZ2FpYS1zdmMtdGFicyc7DQogICAgYmFyLnNldEF0dHJpYnV0ZSgncm9sZScsICd0YWJsaXN0Jyk7DQogICAgdGFicy5mb3JFYWNoKGZ1bmN0aW9uIChwYWlyLCBpZHgpIHsNCiAgICAgIHZhciBiID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYnV0dG9uJyk7DQogICAgICBiLnR5cGUgPSAnYnV0dG9uJzsNCiAgICAgIGIuY2xhc3NOYW1lID0gJ2dhaWEtc3ZjLXRhYicgKyAoaWR4ID09PSAwID8gJyBpcy1hY3RpdmUnIDogJycpOw0KICAgICAgYi50ZXh0Q29udGVudCA9IHBhaXJbMV07DQogICAgICBiLnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIGlkeCA9PT0gMCA/ICd0cnVlJyA6ICdmYWxzZScpOw0KICAgICAgYi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGZ1bmN0aW9uICgpIHsNCiAgICAgICAgYmFyLnF1ZXJ5U2VsZWN0b3JBbGwoJy5nYWlhLXN2Yy10YWInKS5mb3JFYWNoKGZ1bmN0aW9uICh4KSB7DQogICAgICAgICAgeC5jbGFzc0xpc3QucmVtb3ZlKCdpcy1hY3RpdmUnKTsNCiAgICAgICAgICB4LnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsICdmYWxzZScpOw0KICAgICAgICB9KTsNCiAgICAgICAgYi5jbGFzc0xpc3QuYWRkKCdpcy1hY3RpdmUnKTsNCiAgICAgICAgYi5zZXRBdHRyaWJ1dGUoJ2FyaWEtc2VsZWN0ZWQnLCAndHJ1ZScpOw0KICAgICAgICBjYXJkcy5mb3JFYWNoKGZ1bmN0aW9uIChjKSB7DQogICAgICAgICAgYy5zdHlsZS5kaXNwbGF5ID0gKHBhaXJbMF0gPT09ICdhbGwnIHx8IGNsYXNzaWZ5KGMpID09PSBwYWlyWzBdKSA/ICcnIDogJ25vbmUnOw0KICAgICAgICB9KTsNCiAgICAgIH0pOw0KICAgICAgYmFyLmFwcGVuZENoaWxkKGIpOw0KICAgIH0pOw0KICAgIGdyaWQucGFyZW50Tm9kZS5pbnNlcnRCZWZvcmUoYmFyLCBncmlkKTsNCiAgfQ0KDQogIGZ1bmN0aW9uIGNsYW1wTm9kZVRhZ3MoKSB7DQogICAgdmFyIHZ3ID0gd2luZG93LmlubmVyV2lkdGggfHwgMTQ0MDsNCiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCcubm9kZS1taWNyby10YWcnKS5mb3JFYWNoKGZ1bmN0aW9uIChlbCkgew0KICAgICAgdmFyIHIgPSBlbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTsNCiAgICAgIGlmIChyLnJpZ2h0ID4gdncgLSAxMiAmJiByLndpZHRoID4gMCkgew0KICAgICAgICBlbC5zdHlsZS5sZWZ0ID0gTWF0aC5tYXgoMTIsIHZ3IC0gci53aWR0aCAtIDE0KSArICdweCc7DQogICAgICB9DQogICAgICBpZiAoci5sZWZ0IDwgMTIgJiYgci53aWR0aCA+IDApIHsNCiAgICAgICAgZWwuc3R5bGUubGVmdCA9ICcxMnB4JzsNCiAgICAgIH0NCiAgICB9KTsNCiAgfQ0KDQogIGZ1bmN0aW9uIGJpbmRIYW1idXJnZXJBMTF5KCkgew0KICAgIHZhciBlbiA9IGlzRW4oKTsNCiAgICB2YXIgYnRucyA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJyNtb2JpbGUtbWVudS1idG4sIC5oYW1idXJnZXItYnRuLCAubngtYnVyZ2VyLCAuZ3BjMi1idXJnZXInKTsNCiAgICBidG5zLmZvckVhY2goZnVuY3Rpb24gKGJ0bikgew0KICAgICAgaWYgKCFidG4uaGFzQXR0cmlidXRlKCdhcmlhLWV4cGFuZGVkJykpIHsNCiAgICAgICAgYnRuLnNldEF0dHJpYnV0ZSgnYXJpYS1leHBhbmRlZCcsICdmYWxzZScpOw0KICAgICAgfQ0KICAgICAgdmFyIHN5bmNMYWJlbCA9IGZ1bmN0aW9uICgpIHsNCiAgICAgICAgdmFyIGV4cGFuZGVkID0gYnRuLmdldEF0dHJpYnV0ZSgnYXJpYS1leHBhbmRlZCcpID09PSAndHJ1ZSc7DQogICAgICAgIGJ0bi5zZXRBdHRyaWJ1dGUoJ2FyaWEtbGFiZWwnLCBlbiA/IChleHBhbmRlZCA/ICdDbG9zZSBtZW51JyA6ICdPcGVuIG1lbnUnKSA6IChleHBhbmRlZCA/ICdGZWNoYXIgbWVudScgOiAnQWJyaXIgbWVudScpKTsNCiAgICAgIH07DQogICAgICBzeW5jTGFiZWwoKTsNCiAgICAgIGlmICghYnRuLmRhdGFzZXQuZ2FpYUExMXlCb3VuZCkgew0KICAgICAgICBidG4uZGF0YXNldC5nYWlhQTExeUJvdW5kID0gJzEnOw0KICAgICAgICBidG4uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBmdW5jdGlvbiAoKSB7DQogICAgICAgICAgc2V0VGltZW91dChmdW5jdGlvbiAoKSB7DQogICAgICAgICAgICB2YXIgZHJhd2VyID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ21vYmlsZS1kcmF3ZXInKSB8fCBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcubW9iaWxlLWRyYXdlcicpOw0KICAgICAgICAgICAgaWYgKGRyYXdlcikgew0KICAgICAgICAgICAgICB2YXIgaXNPcGVuID0gIWRyYXdlci5oaWRkZW4gJiYgZHJhd2VyLnN0eWxlLmRpc3BsYXkgIT09ICdub25lJzsNCiAgICAgICAgICAgICAgYnRuLnNldEF0dHJpYnV0ZSgnYXJpYS1leHBhbmRlZCcsIGlzT3BlbiA/ICd0cnVlJyA6ICdmYWxzZScpOw0KICAgICAgICAgICAgfQ0KICAgICAgICAgICAgc3luY0xhYmVsKCk7DQogICAgICAgICAgfSwgMzApOw0KICAgICAgICB9KTsNCiAgICAgIH0NCiAgICB9KTsNCiAgfQ0KDQogIHZhciBFTl9QQUlSUyA9IFsNCiAgICAvLyBIb21lIDNEIEludHJvICYgM0QgTm9kZSBDYXJkcw0KICAgIFsnQUJSSU5ETyBDQUlYQSBERSBQQU5ET1JBJywgJ09QRU5JTkcgUEFORE9SQSBCT1gnXSwNCiAgICBbJ1B1bGFyIGludHJvZHVcdTAwZTdcdTAwZTNvJywgJ1NraXAgaW50cm8nXSwNCiAgICBbJ1sgMDEgXHUwMGI3IENCUy9JQlMgXScsICdbIDAxIFx1MDBiNyBDQlMvSUJTIF0nXSwNCiAgICBbJ1sgMDIgXHUwMGI3IEFVRElUT1JJQSBYTUwgXScsICdbIDAyIFx1MDBiNyBYTUwgQVVESVQgXSddLA0KICAgIFsnWyAwMyBcdTAwYjcgQUdFTlRFUyBJQSBdJywgJ1sgMDMgXHUwMGI3IEFJIEFHRU5UUyBdJ10sDQogICAgWydbIDA0IFx1MDBiNyBTSU1QTEVTL1JFR1VMQVIgXScsICdbIDA0IFx1MDBiNyBTSU1QTEVTL1JFR1VMQVIgXSddLA0KICAgIFsnTU9UT1IgQ0JTL0lCUycsICdDQlMvSUJTIEVOR0lORSddLA0KICAgIFsnQ1x1MDBlMWxjdWxvIGF1dG9tYXRpemFkbyBkYSBSZWZvcm1hIFRyaWJ1dFx1MDBlMXJpYSAoTEMgMjE0LzIwMjUpLicsICdBdXRvbWF0ZWQgQnJhemlsaWFuIFRheCBSZWZvcm0gY2FsY3VsYXRpb24gKExDIDIxNC8yMDI1KS4nXSwNCiAgICBbJ0FVRElUT1JJQSBYTUwnLCAnWE1MIEFVRElUJ10sDQogICAgWydWYWxpZGFcdTAwZTdcdTAwZTNvIGVtIGxvdGUgZGUgTkYtZSA1NSBlIERBTkZTZSBlbSBtaWxpc3NlZ3VuZG9zLicsICdCYXRjaCBORi1lIDU1IGFuZCBEQU5GU2UgdmFsaWRhdGlvbiBpbiBtaWxsaXNlY29uZHMuJ10sDQogICAgWycxMyBBR0VOVEVTIElBJywgJzEzIEFJIEFHRU5UUyddLA0KICAgIFsnT3JxdWVzdHJhXHUwMGU3XHUwMGUzbyBhdXRcdTAwZjRub21hIHZpYSBQYW5kb3JhIE9uZSBlbSBsb29wYmFjay4nLCAnQXV0b25vbW91cyBvcmNoZXN0cmF0aW9uIHZpYSBQYW5kb3JhIE9uZSBpbiBpc29sYXRlZCBsb29wYmFjay4nXSwNCiAgICBbJ1NJTVBMRVMgJiBSRUdVTEFSJywgJ1NJTVBMRVMgJiBSRUdVTEFSJ10sDQogICAgWydNb3RvcmVzIGZpc2NhaXMgaXNvbGFkb3MgY29tIHJhc3RyZWFiaWxpZGFkZSBqdXJcdTAwZWRkaWNhLicsICdJc29sYXRlZCB0YXggZW5naW5lcyB3aXRoIGxlZ2FsIHRyYWNlYWJpbGl0eS4nXSwNCg0KICAgIC8vIEhvbWUgM0QgU2VjdGlvbiAwMQ0KICAgIFsnMDEgXHUwMGI3IEVjb3NzaXN0ZW1hIEF1dFx1MDBmNG5vbW8gZW0gRXNjYWxhIFJlYWwnLCAnMDEgXHUwMGI3IEF1dG9ub21vdXMgRWNvc3lzdGVtIGF0IFJlYWwgU2NhbGUnXSwNCiAgICBbJzAxIFx1MDBiNyBFQ09TU0lTVEVNQSBBVVRcdTAwZDROT01PJywgJzAxIFx1MDBiNyBBVVRPTk9NT1VTIEVDT1NZU1RFTSddLA0KICAgIFsnSW50ZWxpZ1x1MDBlYW5jaWEgY29ycG9yYXRpdmEgbW9sZGFkYSBlbSBwcmVjaXNcdTAwZTNvIGUgZXhlY3VcdTAwZTdcdTAwZTNvLicsICdDb3Jwb3JhdGUgaW50ZWxsaWdlbmNlIHNoYXBlZCBieSBwcmVjaXNpb24gYW5kIGV4ZWN1dGlvbi4nXSwNCiAgICBbJ0ludGVsaWdcdTAwZWFuY2lhIGNvcnBvcmF0aXZhIG1vbGRhZGEgZW0nLCAnQ29ycG9yYXRlIGludGVsbGlnZW5jZSBzaGFwZWQgYnknXSwNCiAgICBbJ3ByZWNpc1x1MDBlM28gZSBleGVjdVx1MDBlN1x1MDBlM28uJywgJ3ByZWNpc2lvbiBhbmQgZXhlY3V0aW9uLiddLA0KICAgIFsnR0FJQS1ORU1JU0lTIG9ycXVlc3RyYSAxMyBhZ2VudGVzIGVzcGVjaWFsaXphZG9zLCBHQUlBIFRBWCBjYWxjdWxhIGEgUmVmb3JtYSBUcmlidXRcdTAwZTFyaWEnLCAnR0FJQS1ORU1JU0lTIG9yY2hlc3RyYXRlcyAxMyBzcGVjaWFsaXplZCBhZ2VudHMsIEdBSUEgVEFYIGNhbGN1bGF0ZXMgdGhlIFRheCBSZWZvcm0nXSwNCiAgICBbJ2NvbSBtb3RvcmVzIG9maWNpYWlzIFJGQiBlbSB0ZW1wbyByZWFsIGUgUGFuZG9yYSBPbmUgdW5pZmljYSBjcmlhXHUwMGU3XHUwMGUzbywgY1x1MDBmM2RpZ28gZSBvcGVyYVx1MDBlN1x1MDBlM28uJywgJ3dpdGggb2ZmaWNpYWwgUkZCIG9wZW4tc291cmNlIGVuZ2luZXMgaW4gcmVhbCB0aW1lIGFuZCBQYW5kb3JhIE9uZSB1bmlmaWVzIGNyZWF0aW9uLCBjb2RlIGFuZCBvcGVyYXRpb25zLiddLA0KICAgIFsnQWdlbnRlcyBPcGVyYWNpb25haXMnLCAnT3BlcmF0aW9uYWwgQWdlbnRzJ10sDQogICAgWydNb3RvcmVzIEZpc2NhaXMgKFJlZ3VsYXIgXHUwMGI3IFNpbXBsZXMgXHUwMGI3IERBTkZTZSknLCAnVGF4IEVuZ2luZXMgKFJlZ3VsYXIgXHUwMGI3IFNpbXBsZXMgXHUwMGI3IERBTkZTZSknXSwNCiAgICBbJ1Rlc3RhciBQYW5kb3JhIE9uZSAoMTAgY2hhbWFkYXMgZ3JcdTAwZTF0aXMpJywgJ1RyeSBQYW5kb3JhIE9uZSAoMTAgZnJlZSBjYWxscyknXSwNCiAgICBbJ0V4cGxvcmFyIEFzc2luYXR1cmFzJywgJ0V4cGxvcmUgU3Vic2NyaXB0aW9ucyddLA0KICAgIFsnRXhwbG9yYXIgU3Vic2NyaXB0aW9ucycsICdFeHBsb3JlIFN1YnNjcmlwdGlvbnMnXSwNCiAgICBbJ1BhbmRvcmEgT25lIChDaGF0IFx1MDBiNyBEZXYgXHUwMGI3IFZveiknLCAnUGFuZG9yYSBPbmUgKENoYXQgXHUwMGI3IERldiBcdTAwYjcgVm9pY2UpJ10sDQogICAgWydCYWl4YXIgQXBsaWNhdGl2byAoUFdBKScsICdEb3dubG9hZCBBcHAgKFBXQSknXSwNCiAgICBbJ01lbnUgZGUgbmF2ZWdhXHUwMGU3XHUwMGUzbyBtXHUwMGYzdmVsJywgJ01vYmlsZSBuYXZpZ2F0aW9uIG1lbnUnXSwNCiAgICBbJ0ZlY2hhcicsICdDbG9zZSddLA0KDQogICAgLy8gSG9tZSAzRCBTZWN0aW9uIDAyDQogICAgWycwMiBcdTAwYjcgVGVjbm9sb2dpYSAmIEVuZ2VuaGFyaWEgRmlzY2FsJywgJzAyIFx1MDBiNyBUZWNobm9sb2d5ICYgVGF4IEVuZ2luZWVyaW5nJ10sDQogICAgWydNb3RvcmVzIENCUywgSUJTIGUgSVMgYXVkaXRcdTAwZTF2ZWlzIGVtIGxvb3BiYWNrIGlzb2xhZG8uJywgJ0F1ZGl0YWJsZSBDQlMsIElCUyBhbmQgSVMgZW5naW5lcyBpbiBpc29sYXRlZCBsb29wYmFjay4nXSwNCiAgICBbJ1NpbXVsZSBvIFJlZ2ltZSBSZWd1bGFyIDEuNy4zLCBvIFNpbXBsZXMgTmFjaW9uYWwgMS4wLjIgZSBnZXJlIFBERnMgb2ZpY2lhaXMgREFORlNlIDEuMC4wJywgJ1NpbXVsYXRlIFJlZ3VsYXIgUmVnaW1lIDEuNy4zLCBTaW1wbGVzIE5hY2lvbmFsIDEuMC4yIGFuZCBnZW5lcmF0ZSBvZmZpY2lhbCBEQU5GU2UgMS4wLjAgUERGcyddLA0KICAgIFsnZW0gbWlsaXNzZWd1bmRvcywgY29tIHZhbGlkYVx1MDBlN1x1MDBlM28gWFhFLCBkb3NzaVx1MDBlYXMgU0hBLTI1NiBlIGJhc2UgbG9jYWwgc2luY3Jvbml6YWRhIFx1MDBlMCBSZWNlaXRhIEZlZGVyYWwgKExpY2VuXHUwMGU3YSBNSVQpLicsICdpbiBtaWxsaXNlY29uZHMsIHdpdGggWFhFIHZhbGlkYXRpb24sIFNIQS0yNTYgZG9zc2llcnMgYW5kIGxvY2FsIHJlZmVyZW5jZSBkYXRhIHN5bmNlZCB0byBSRkIgb3Blbi1zb3VyY2UgcmVwb3NpdG9yaWVzIChNSVQgTGljZW5zZSkuJ10sDQogICAgWydlbSBsb3RlJywgJ2luIGJhdGNoJ10sDQogICAgWyczMDAgcmVxL2RpYSBEZXYgKyBBbnRpZ3Jhdml0eScsICczMDAgY2FsbHMvZGF5IERldiArIEFudGlncmF2aXR5J10sDQogICAgWydBc3NpbmFyIEdBSUEgVEFYJywgJ1N1YnNjcmliZSB0byBHQUlBIFRBWCddLA0KICAgIFsnQWJyaXIgV29ya3NwYWNlIFRyaWJ1dFx1MDBlMXJpbycsICdPcGVuIFRheCBXb3Jrc3BhY2UnXSwNCg0KICAgIC8vIEhvbWUgM0QgU2VjdGlvbiAwMw0KICAgIFsnMDMgXHUwMGI3IEV4cGVyaVx1MDBlYW5jaWEgSW50ZXJhdGl2YSAmIENvbGFib3JhXHUwMGU3XHUwMGUzbycsICcwMyBcdTAwYjcgSW50ZXJhY3RpdmUgRXhwZXJpZW5jZSAmIENvbGxhYm9yYXRpb24nXSwNCiAgICBbJ1dlYkdMLCBPZmZzY3JlZW5DYW52YXMgZSBwcmVzZW5cdTAwZTdhIGVtIHRlbXBvIHJlYWwgbm8gbmF2ZWdhZG9yLicsICdXZWJHTCwgT2Zmc2NyZWVuQ2FudmFzIGFuZCByZWFsLXRpbWUgcHJlc2VuY2UgaW4gdGhlIGJyb3dzZXIuJ10sDQogICAgWydEZXNibG9xdWVpZSBEZXZlbG9wZXIgQ29yZSBlIEFudGlncmF2aXR5IHBhcmEgc2V1cyBwcm9qZXRvczogdmlzaXRhbnRlcyBjb21lXHUwMGU3YW0gY29tIDEwIGNoYW1hZGFzIGdyYXR1aXRhcycsICdVbmxvY2sgRGV2ZWxvcGVyIENvcmUgYW5kIEFudGlncmF2aXR5IGZvciB5b3VyIHByb2plY3RzOiB2aXNpdG9ycyBzdGFydCB3aXRoIDEwIGZyZWUgY2FsbHMnXSwNCiAgICBbJ2UgYXNzaW5hbnRlcyBTdHVkaW8gb3UgR0FJQSBUQVggZXZvbHVlbSBwYXJhIGZsdXhvcyByb2J1c3RvcywgbWFpb3IgY29udGV4dG8gZSAzMDAgZXhlY3VcdTAwZTdcdTAwZjVlcyBkaVx1MDBlMXJpYXMuJywgJ2FuZCBTdHVkaW8gb3IgR0FJQSBUQVggc3Vic2NyaWJlcnMgc2NhbGUgdG8gcm9idXN0IHdvcmtmbG93cywgZXh0ZW5kZWQgY29udGV4dCBhbmQgaGlnaCBkYWlseSBxdW90YXMuJ10sDQogICAgWydQcmVzZW5cdTAwZTdhJywgJ1ByZXNlbmNlJ10sDQogICAgWydTaW5jcm9uaWEgaW5zdGFudFx1MDBlMm5lYScsICdJbnN0YW50IHN5bmMnXSwNCiAgICBbJ0lzb2xhbWVudG8nLCAnSXNvbGF0aW9uJ10sDQogICAgWyd6ZXJvIGltcGFjdG8gbmEgaW5mcmEnLCAnemVybyBpbXBhY3Qgb24gaW5mcmFzdHJ1Y3R1cmUnXSwNCiAgICBbJ0NyaWFyIENvbnRhIGUgVGVzdGFyIEFnb3JhJywgJ0NyZWF0ZSBBY2NvdW50ICYgVHJ5IE5vdyddLA0KICAgIFsnQ3JlYXRlIEFjY291bnQgZSBUZXN0YXIgQWdvcmEnLCAnQ3JlYXRlIEFjY291bnQgJiBUcnkgTm93J10sDQogICAgWydlIFRlc3RhciBBZ29yYScsICcmIFRyeSBOb3cnXSwNCg0KICAgIC8vIEhvbWUgM0QgU2VjdGlvbiAwNA0KICAgIFsnMDQgXHUwMGI3IENvbnRhdG8gJiBBdGl2YVx1MDBlN1x1MDBlM28gSW1lZGlhdGEnLCAnMDQgXHUwMGI3IENvbnRhY3QgJiBJbnN0YW50IEFjdGl2YXRpb24nXSwNCiAgICBbJ1Byb250byBwYXJhIG9wZXJhciBkbyByYXNjdW5obyBcdTAwZTAgZW50cmVnYSBhc3NpbmFkYS4nLCAnUmVhZHkgdG8gb3BlcmF0ZSBmcm9tIGRyYWZ0IHRvIHNpZ25lZCBkZWxpdmVyeS4nXSwNCiAgICBbJ0Fzc2luYXR1cmEgc2VtIGZpZGVsaWRhZGUsIGF0aXZhXHUwMGU3XHUwMGUzbyBpbWVkaWF0YSBwXHUwMGYzcy1wYWdhbWVudG8gZSBzdXBvcnRlIGNvbnZlcnNhY2lvbmFsIG5hdHVyYWwgMjQvNyBlbSBwb3J0dWd1XHUwMGVhcywnLCAnTm8gbG9jay1pbiBzdWJzY3JpcHRpb24sIGluc3RhbnQgYWN0aXZhdGlvbiBhZnRlciBwYXltZW50IGFuZCBuYXR1cmFsIDI0LzcgY29udmVyc2F0aW9uYWwgc3VwcG9ydCwnXSwNCiAgICBbJ2NvbSB0b3RhbCB0cmFuc3Bhclx1MDBlYW5jaWEgc29iIGEgTEdQRCwgTWFyY28gQ2l2aWwgZGEgSW50ZXJuZXQgZSBDXHUwMGYzZGlnbyBkZSBEZWZlc2EgZG8gQ29uc3VtaWRvci4nLCAnd2l0aCBmdWxsIHRyYW5zcGFyZW5jeSB1bmRlciBMR1BEIGFuZCBkaWdpdGFsIGNvbnN1bWVyIHByb3RlY3Rpb24gc3RhbmRhcmRzLiddLA0KICAgIFsnQ29udHJhdGFyIFBsYW5vIEFnb3JhJywgJ1N1YnNjcmliZSB0byBhIFBsYW4gTm93J10sDQogICAgWydDb21wYXJhciBCZW5lZlx1MDBlZGNpb3MnLCAnQ29tcGFyZSBCZW5lZml0cyddLA0KICAgIFsnQ29uZm9ybWlkYWRlIExlZ2FsIEJyYXNpbDonLCAnTGVnYWwgQ29tcGxpYW5jZTonXSwNCiAgICBbJ1Rlcm1vcyBkZSBVc28nLCAnVGVybXMgb2YgVXNlJ10sDQogICAgWydQb2xcdTAwZWR0aWNhIGRlIFByaXZhY2lkYWRlIChMR1BEKScsICdQcml2YWN5IFBvbGljeSAoTEdQRCknXSwNCiAgICBbJ1BvbFx1MDBlZHRpY2EgZGUgUHJpdmFjeSAoTEdQRCknLCAnUHJpdmFjeSBQb2xpY3kgKExHUEQpJ10sDQoNCiAgICAvLyBTaGFyZWQgVUkgbGFiZWxzIGFjcm9zcyBwYWdlcw0KICAgIFsnRXhwbG9yYXIgbGl2cmVtZW50ZScsICdFeHBsb3JlIGZyZWVseSddLA0KICAgIFsnVm9sdGFyIFx1MDBlMCBuYXJyYXRpdmEnLCAnQmFjayB0byBzdG9yeSddLA0KICAgIFsnTW9kbyBDbGFybycsICdMaWdodCBNb2RlJ10sDQogICAgWydNb2RvIEVzY3VybycsICdEYXJrIE1vZGUnXSwNCiAgICBbJ1BvcnRhbCBHQUlBIE5FTUlTSVMnLCAnR0FJQSBORU1JU0lTIFBvcnRhbCddLA0KICAgIFsnSW5jbHVpIFBhbmRvcmEgT25lICgzMDAgY2hhbWFkYXMvZGlhKScsICdJbmNsdWRlcyBQYW5kb3JhIE9uZSAoMzAwIGNhbGxzL2RheSknXSwNCiAgICBbJ0luY2x1aSBQYW5kb3JhIE9uZSAoMzAwIGNhbGxzL2RheSknLCAnSW5jbHVkZXMgUGFuZG9yYSBPbmUgKDMwMCBjYWxscy9kYXkpJ10sDQogICAgWydJbmNsdWkgUGFuZG9yYSBPbmUnLCAnSW5jbHVkZXMgUGFuZG9yYSBPbmUnXSwNCiAgICBbJ1JlZ2ltZSBSZWd1bGFyIFx1MDBiNyBTaW1wbGVzIE5hY2lvbmFsIFx1MDBiNyBEQU5GU2UnLCAnUmVndWxhciBSZWdpbWUgXHUwMGI3IFNpbXBsZXMgTmFjaW9uYWwgXHUwMGI3IERBTkZTZSddLA0KICAgIFsnRW50cmUgY29tIHN1YSBjb250YSBHQUlBIHBhcmEgY29uY2x1aXIgYSBhc3NpbmF0dXJhIGUgYWJyaXIgbyBXb3Jrc3BhY2UuJywgJ1NpZ24gaW4gd2l0aCB5b3VyIEdBSUEgYWNjb3VudCB0byBjb21wbGV0ZSB5b3VyIHN1YnNjcmlwdGlvbiBhbmQgb3BlbiB0aGUgV29ya3NwYWNlLiddLA0KICAgIFsnRW50cmUgbmEgc3VhIGNvbnRhIEdBSUEgcGFyYSBhc3NpbmFyIGUgYWNlc3NhciBvIFdvcmtzcGFjZScsICdTaWduIGluIHdpdGggeW91ciBHQUlBIGFjY291bnQgdG8gY29tcGxldGUgeW91ciBzdWJzY3JpcHRpb24gYW5kIG9wZW4gdGhlIFdvcmtzcGFjZSddLA0KICAgIFsnQ29udGludWFyIGNvbSBvIEdvb2dsZScsICdDb250aW51ZSB3aXRoIEdvb2dsZSddLA0KICAgIFsnQ29udGludWFyIGNvbSBHb29nbGUnLCAnQ29udGludWUgd2l0aCBHb29nbGUnXSwNCiAgICBbJ1x1MjAxNCBvdSBcdTIwMTQnLCAnXHUyMDE0IG9yIFx1MjAxNCddLA0KICAgIFsnU3VhIEdhaWEgaG9qZScsICdZb3VyIEdhaWEgdG9kYXknXSwNCiAgICBbJ0VudHJlIHBhcmEgdmVyIHBsYW5vLCBxdW90YSwgcGVkaWRvcyBlIHByb2pldG9zIHJlYWlzIGRhIHN1YSBjb250YS4nLCAnU2lnbiBpbiB0byB2aWV3IHlvdXIgcmVhbCBwbGFuLCBxdW90YSwgb3JkZXJzIGFuZCBwcm9qZWN0cy4nXSwNCiAgICBbJ1BvcnRhbCBkaWdpdGFsIGNvbnRcdTAwZWRudW8gZSBhdWRpdGFkbycsICdDb250aW51b3VzIGF1ZGl0ZWQgZGlnaXRhbCBwb3J0YWwnXSwNCiAgICBbJ0NyaWFyIENvbnRhJywgJ0NyZWF0ZSBBY2NvdW50J10sDQogICAgWydDcmlhciBjb250YSBncmF0dWl0YScsICdDcmVhdGUgZnJlZSBhY2NvdW50J10sDQogICAgWydDcmlhciBjb250YScsICdDcmVhdGUgYWNjb3VudCddLA0KICAgIFsnKyBOb3ZvIHBlZGlkbycsICcrIE5ldyBvcmRlciddLA0KICAgIFsnTm92byBwZWRpZG8nLCAnTmV3IG9yZGVyJ10sDQogICAgWydBc3NpbmF0dXJhcycsICdTdWJzY3JpcHRpb25zJ10sDQogICAgWydQcml2YWNpZGFkZSAoTEdQRCknLCAnUHJpdmFjeSAoTEdQRCknXSwNCiAgICBbJ1ByaXZhY2lkYWRlIGUgTEdQRCcsICdQcml2YWN5IGFuZCBMR1BEJ10sDQogICAgWydNYWlzJywgJ01vcmUnXSwNCiAgICBbJ1BsYW5vcycsICdQbGFucyddLA0KICAgIFsnU29tIGRlc2F0aXZhZG8nLCAnU291bmQgb2ZmJ10sDQogICAgWydTb20gYXRpdm8nLCAnU291bmQgb24nXSwNCiAgICBbJ0JhaXhhciBBcHAnLCAnRG93bmxvYWQgQXBwJ10sDQogICAgWydcdTAwYzFyZWEgZG8gQ2xpZW50ZScsICdDbGllbnQgQXJlYSddLA0KICAgIFsnXHUwMGMxcmVhIGRvIGNsaWVudGUnLCAnQ2xpZW50IEFyZWEnXSwNCiAgICBbJ0VzcXVlY2kgbWluaGEgc2VuaGEnLCAnRm9yZ290IG15IHBhc3N3b3JkJ10sDQogICAgWydFbnRyYXIgbmEgbWluaGEgY29udGEnLCAnU2lnbiBpbiB0byBteSBhY2NvdW50J10sDQogICAgWydDYXRcdTAwZTFsb2dvIGUgY29udHJhdGFcdTAwZTdcdTAwZTNvJywgJ0NhdGFsb2cgJiBwbGFucyddLA0KICAgIFsnQ29uZmlybWFyIGUtbWFpbCcsICdDb25maXJtIGVtYWlsJ10NCiAgXTsNCg0KICBmdW5jdGlvbiB0cmFuc2xhdGVFblBhc3MoKSB7DQogICAgaWYgKCFpc0VuKCkpIHJldHVybjsNCiAgICBpZiAoIWRvY3VtZW50LmJvZHkpIHJldHVybjsNCiAgICB2YXIgd2Fsa2VyID0gZG9jdW1lbnQuY3JlYXRlVHJlZVdhbGtlcihkb2N1bWVudC5ib2R5LCBOb2RlRmlsdGVyLlNIT1dfVEVYVCk7DQogICAgdmFyIG47DQogICAgd2hpbGUgKChuID0gd2Fsa2VyLm5leHROb2RlKCkpKSB7DQogICAgICB2YXIgcCA9IG4ucGFyZW50RWxlbWVudDsNCiAgICAgIGlmICghcCB8fCAvU0NSSVBUfFNUWUxFfFRFWFRBUkVBLy50ZXN0KHAudGFnTmFtZSkgfHwgcC5jbG9zZXN0KCcjZ2FpYS1pbmxpbmUtbGFuZycpKSBjb250aW51ZTsNCiAgICAgIHZhciB2ID0gbi5ub2RlVmFsdWU7DQogICAgICB2YXIgb3JpZyA9IHY7DQogICAgICAvLyBOb3JtYWxpemUgaW50ZXJuYWwgd2hpdGVzcGFjZSBvbmx5IGZvciBsb29rdXAgaWYgZXhhY3QgcGhyYXNlIHNwYW5zIG5ld2xpbmVzDQogICAgICB2YXIgbm9ybSA9IHYucmVwbGFjZSgvXHMrL2csICcgJyk7DQogICAgICB2YXIgY2hhbmdlZCA9IGZhbHNlOw0KICAgICAgZm9yICh2YXIgaSA9IDA7IGkgPCBFTl9QQUlSUy5sZW5ndGg7IGkrKykgew0KICAgICAgICB2YXIgc3JjID0gRU5fUEFJUlNbaV1bMF07DQogICAgICAgIHZhciBkc3QgPSBFTl9QQUlSU1tpXVsxXTsNCiAgICAgICAgaWYgKHYuaW5kZXhPZihzcmMpICE9PSAtMSkgew0KICAgICAgICAgIHYgPSB2LnNwbGl0KHNyYykuam9pbihkc3QpOw0KICAgICAgICAgIGNoYW5nZWQgPSB0cnVlOw0KICAgICAgICB9IGVsc2UgaWYgKG5vcm0uaW5kZXhPZihzcmMpICE9PSAtMSkgew0KICAgICAgICAgIG5vcm0gPSBub3JtLnNwbGl0KHNyYykuam9pbihkc3QpOw0KICAgICAgICAgIHYgPSBub3JtOw0KICAgICAgICAgIGNoYW5nZWQgPSB0cnVlOw0KICAgICAgICB9DQogICAgICB9DQogICAgICBpZiAoY2hhbmdlZCAmJiB2ICE9PSBvcmlnKSBuLm5vZGVWYWx1ZSA9IHY7DQogICAgfQ0KICAgIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJy50eC1hdXRoLWRpdmlkZXIgc3BhbiwgLmdhaWEtYXV0aC1kaXZpZGVyIHNwYW4nKS5mb3JFYWNoKGZ1bmN0aW9uIChlbCkgew0KICAgICAgaWYgKChlbC50ZXh0Q29udGVudCB8fCAnJykudHJpbSgpID09PSAnb3UnKSBlbC50ZXh0Q29udGVudCA9ICdvcic7DQogICAgfSk7DQogICAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnYVtocmVmKj0ibGFuZz1wdCJdJykuZm9yRWFjaChmdW5jdGlvbiAoYSkgew0KICAgICAgaWYgKGEuY2xvc2VzdCgnI2dhaWEtaW5saW5lLWxhbmcnKSkgcmV0dXJuOw0KICAgICAgYS5zZXRBdHRyaWJ1dGUoJ2hyZWYnLCBhLmdldEF0dHJpYnV0ZSgnaHJlZicpLnJlcGxhY2UoJ2xhbmc9cHQnLCAnbGFuZz1lbicpKTsNCiAgICB9KTsNCiAgICB2YXIgdEJ0biA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd0eC10aGVtZS10b2dnbGUnKTsNCiAgICBpZiAodEJ0bikgew0KICAgICAgdmFyIHR0ID0gKHRCdG4udGV4dENvbnRlbnQgfHwgJycpLnRyaW0oKTsNCiAgICAgIGlmICh0dCA9PT0gJ01vZG8gQ2xhcm8nKSB0QnRuLnRleHRDb250ZW50ID0gJ0xpZ2h0IE1vZGUnOw0KICAgICAgZWxzZSBpZiAodHQgPT09ICdNb2RvIEVzY3VybycpIHRCdG4udGV4dENvbnRlbnQgPSAnRGFyayBNb2RlJzsNCiAgICB9DQogICAgdmFyIGZvcm1Hb29nbGUgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCcjbG9naW4gLmdhaWEtZ29vZ2xlLWJ0bicpOw0KICAgIGlmIChmb3JtR29vZ2xlKSB7DQogICAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdoZWFkZXIubngtaW50cm8gYSwgaGVhZGVyLm54LWludHJvIGJ1dHRvbiwgaGVhZGVyLm54LWludHJvIFtpZCo9Imdvb2dsZSJdLCAuZ19pZF9zaWduaW4nKS5mb3JFYWNoKGZ1bmN0aW9uIChlbCkgew0KICAgICAgICBpZiAoZWwuY2xvc2VzdCgnI2xvZ2luJykpIHJldHVybjsNCiAgICAgICAgdmFyIHR4dCA9IChlbC50ZXh0Q29udGVudCB8fCAnJykudHJpbSgpOw0KICAgICAgICBpZiAoZWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdnX2lkX3NpZ25pbicpIHx8IC9nb29nbGUvaS50ZXN0KHR4dCkgfHwgL2dvb2dsZS9pLnRlc3QoZWwuaWQgfHwgJycpKSB7DQogICAgICAgICAgZWwuc3R5bGUuZGlzcGxheSA9ICdub25lJzsNCiAgICAgICAgfQ0KICAgICAgfSk7DQogICAgfQ0KICB9DQoNCiAgdmFyIF9vYnNUaW1lciA9IG51bGw7DQogIGZ1bmN0aW9uIHN0YXJ0RW5PYnNlcnZlcigpIHsNCiAgICB2YXIgcCA9IChsb2NhdGlvbi5wYXRobmFtZSB8fCAnJykudG9Mb3dlckNhc2UoKTsNCiAgICAvLyBTa2lwIGhlYXZ5IE11dGF0aW9uT2JzZXJ2ZXIgb24gL2Fzc2luYXR1cmFzIHdoZXJlIHNlcnZlci1zaWRlICsgaW5saW5lIHNjcmlwdHMgYWxyZWFkeSB0cmFuc2xhdGUgRU4NCiAgICBpZiAocC5pbmRleE9mKCcvYXNzaW5hdHVyYXMnKSA9PT0gMCkgcmV0dXJuOw0KICAgIGlmICghaXNFbigpIHx8ICF3aW5kb3cuTXV0YXRpb25PYnNlcnZlciB8fCAhZG9jdW1lbnQuYm9keSB8fCB3aW5kb3cuX19HQUlBX0VOX09CU19fKSByZXR1cm47DQogICAgd2luZG93Ll9fR0FJQV9FTl9PQlNfXyA9IHRydWU7DQogICAgdmFyIG9icyA9IG5ldyBNdXRhdGlvbk9ic2VydmVyKGZ1bmN0aW9uICgpIHsNCiAgICAgIGlmIChfb2JzVGltZXIpIHJldHVybjsNCiAgICAgIF9vYnNUaW1lciA9IHNldFRpbWVvdXQoZnVuY3Rpb24gKCkgew0KICAgICAgICBfb2JzVGltZXIgPSBudWxsOw0KICAgICAgICB0cmFuc2xhdGVFblBhc3MoKTsNCiAgICAgICAgY2xhbXBOb2RlVGFncygpOw0KICAgICAgICBiaW5kSGFtYnVyZ2VyQTExeSgpOw0KICAgICAgfSwgMTUwKTsNCiAgICB9KTsNCiAgICBvYnMub2JzZXJ2ZShkb2N1bWVudC5ib2R5LCB7IGNoaWxkTGlzdDogdHJ1ZSwgc3VidHJlZTogdHJ1ZSB9KTsNCiAgfQ0KDQogIGZ1bmN0aW9uIGRlZHVwbGljYXRlTGFuZ1N3aXRjaGVzKCkgew0KICAgIHZhciBjYW5vbmljYWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZ2FpYS1pbmxpbmUtbGFuZycpOw0KICAgIGlmICghY2Fub25pY2FsKSByZXR1cm47DQogICAgLy8gUmVtb3ZlL2hpZGUgYW55IHNlY29uZCBQVHxFTiBzd2l0Y2hlciByZW5kZXJlZCBpbiBoZWFkZXIgb3IgZml4ZWQgb3ZlcmxheXMNCiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCcjZ2FpYS1zZWxldG9yLXVuaWNvLCAuZ2FpYS1sYW5nLXNlbGVjdG9yLCAjZ2FpYS1sYW5nLXN0YXRpYywgI2dhaWEtbGFuZy1maXgxNywgLmd4LWxhbmctZ3JvdXAnKS5mb3JFYWNoKGZ1bmN0aW9uIChlbCkgew0KICAgICAgaWYgKGVsICE9PSBjYW5vbmljYWwpIGVsLnJlbW92ZSgpOw0KICAgIH0pOw0KICAgIHZhciBjYW5kaWRhdGVzID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnaGVhZGVyIGRpdiwgaGVhZGVyIG5hdiwgaGVhZGVyIHNwYW4sIC50b3BiYXIgZGl2LCAudG9wYmFyLXJpZ2h0IGRpdicpOw0KICAgIGNhbmRpZGF0ZXMuZm9yRWFjaChmdW5jdGlvbiAoZWwpIHsNCiAgICAgIGlmIChlbCA9PT0gY2Fub25pY2FsIHx8IGVsLmNvbnRhaW5zKGNhbm9uaWNhbCkgfHwgY2Fub25pY2FsLmNvbnRhaW5zKGVsKSkgcmV0dXJuOw0KICAgICAgdmFyIHR4dCA9IChlbC50ZXh0Q29udGVudCB8fCAnJykucmVwbGFjZSgvXHMrL2csICcgJykudHJpbSgpLnRvVXBwZXJDYXNlKCk7DQogICAgICBpZiAodHh0ID09PSAnUFQgRU4nIHx8IHR4dCA9PT0gJ1BUIHwgRU4nIHx8IHR4dCA9PT0gJ1BUfEVOJykgew0KICAgICAgICB2YXIgYnRucyA9IGVsLnF1ZXJ5U2VsZWN0b3JBbGwoJ2EsIGJ1dHRvbicpOw0KICAgICAgICBpZiAoYnRucy5sZW5ndGggPT09IDIpIHsNCiAgICAgICAgICBlbC5zdHlsZS5kaXNwbGF5ID0gJ25vbmUnOw0KICAgICAgICAgIGVsLnNldEF0dHJpYnV0ZSgnZGF0YS1nYWlhLWR1cC1sYW5nLWhpZGRlbicsICcxJyk7DQogICAgICAgIH0NCiAgICAgIH0NCiAgICB9KTsNCiAgfQ0KDQogIGZ1bmN0aW9uIGVuc3VyZUFzc2luYXR1cmFzQ3RhcygpIHsNCiAgICB2YXIgcCA9IChsb2NhdGlvbi5wYXRobmFtZSB8fCAnJykudG9Mb3dlckNhc2UoKTsNCiAgICBpZiAocC5pbmRleE9mKCcvYXNzaW5hdHVyYXMnKSAhPT0gMCkgcmV0dXJuOw0KICAgIHZhciBlbiA9IGlzRW4oKTsNCiAgICB2YXIgY2FyZHMgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCdhcnRpY2xlLmNhcmRbZGF0YS1za3VdJyk7DQogICAgY2FyZHMuZm9yRWFjaChmdW5jdGlvbiAoY2FyZCkgew0KICAgICAgdmFyIHNrdSA9IChjYXJkLmdldEF0dHJpYnV0ZSgnZGF0YS1za3UnKSB8fCAnJykudG9Mb3dlckNhc2UoKTsNCiAgICAgIGlmICghc2t1KSByZXR1cm47DQogICAgICAvLyBEbyBOT1QgdG91Y2ggY2FyZHMgdGhhdCBhbHJlYWR5IGhhdmUgYSBmb3JtLCBzdWJtaXQgYnV0dG9uLCBTdHJpcGUgQ1RBLCBvciBvdXIgQ1RBDQogICAgICBpZiAoY2FyZC5xdWVyeVNlbGVjdG9yKCdmb3JtLCBidXR0b24sIGEuZ2FpYS1zdHJpcGUtY3RhLCBhLmdhaWEtYnV5LCBhLmdhaWEtbXAtY3RhLCBhLmN0YScpKSByZXR1cm47DQogICAgICB2YXIgaXNQbGFuID0gKHNrdSA9PT0gJ2ZyZWUnIHx8IHNrdSA9PT0gJ3N0YXJ0ZXInIHx8IHNrdSA9PT0gJ3BybycgfHwgc2t1ID09PSAnc3R1ZGlvJyk7DQogICAgICB2YXIgYSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2EnKTsNCiAgICAgIGlmIChza3UgPT09ICdmcmVlJykgew0KICAgICAgICBhLmNsYXNzTmFtZSA9ICdjdGEgZ2FpYS1tcC1jdGEnOw0KICAgICAgICBhLmhyZWYgPSBlbiA/ICcvY2FkYXN0cm8uaHRtbD9sYW5nPWVuJyA6ICcvY2FkYXN0cm8uaHRtbD9sYW5nPXB0JzsNCiAgICAgICAgYS50ZXh0Q29udGVudCA9IGVuID8gJ1N0YXJ0IEZyZWUg4oaSJyA6ICdDb21lw6dhciBncsOhdGlzIOKGkic7DQogICAgICB9IGVsc2UgaWYgKGVuKSB7DQogICAgICAgIGEuY2xhc3NOYW1lID0gJ2N0YSBnYWlhLXN0cmlwZS1jdGEgZ2FpYS1tcC1jdGEnOw0KICAgICAgICBhLmhyZWYgPSBpc1BsYW4gPyAnL3BsYW5vcz9sYW5nPWVuI3BsYW5vcycgOiAnL3BsYW5vcz9sYW5nPWVuI3NlcnZpY29zJzsNCiAgICAgICAgYS50ZXh0Q29udGVudCA9IGlzUGxhbiA/ICdTdWJzY3JpYmUgd2l0aCBTdHJpcGUg4oaSJyA6ICdPcmRlciB3aXRoIFN0cmlwZSDihpInOw0KICAgICAgfSBlbHNlIHsNCiAgICAgICAgYS5jbGFzc05hbWUgPSAnY3RhIGdhaWEtbXAtY3RhJzsNCiAgICAgICAgYS5ocmVmID0gaXNQbGFuID8gJy9wbGFub3M/bGFuZz1wdCNwbGFub3MnIDogJy9wbGFub3M/bGFuZz1wdCNzZXJ2aWNvcyc7DQogICAgICAgIGEudGV4dENvbnRlbnQgPSBpc1BsYW4gPyAnQXNzaW5hciB2aWEgTWVyY2FkbyBQYWdvIOKGkicgOiAnQ29udHJhdGFyIHZpYSBNZXJjYWRvIFBhZ28g4oaSJzsNCiAgICAgIH0NCiAgICAgIGEuc3R5bGUubWFyZ2luVG9wID0gJ2F1dG8nOw0KICAgICAgYS5zdHlsZS53aWR0aCA9ICcxMDAlJzsNCiAgICAgIGNhcmQuYXBwZW5kQ2hpbGQoYSk7DQogICAgfSk7DQogIH0NCg0KICBmdW5jdGlvbiBydW4oKSB7DQogICAgYXBwbHlUYXhFbkJhbm5lcigpOw0KICAgIGFwcGx5RmVhdHVyZWRCYWRnZSgpOw0KICAgIGFwcGx5U2VydmljZVRhYnMoKTsNCiAgICBkZWR1cGxpY2F0ZUxhbmdTd2l0Y2hlcygpOw0KICAgIGVuc3VyZUFzc2luYXR1cmFzQ3RhcygpOw0KICAgIHRyYW5zbGF0ZUVuUGFzcygpOw0KICAgIGNsYW1wTm9kZVRhZ3MoKTsNCiAgICBiaW5kSGFtYnVyZ2VyQTExeSgpOw0KICAgIHN0YXJ0RW5PYnNlcnZlcigpOw0KICB9DQoNCiAgaWYgKGRvY3VtZW50LnJlYWR5U3RhdGUgPT09ICdsb2FkaW5nJykgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignRE9NQ29udGVudExvYWRlZCcsIHJ1biwgeyBvbmNlOiB0cnVlIH0pOw0KICBlbHNlIHJ1bigpOw0KICBzZXRUaW1lb3V0KHJ1biwgNDAwKTsNCiAgc2V0VGltZW91dChydW4sIDExMDApOw0KICBzZXRUaW1lb3V0KHJ1biwgMjIwMCk7DQogIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCBjbGFtcE5vZGVUYWdzKTsNCn0pKCk7DQo="
_O2_LIVE_BG_B64 = "LyogR0FJQSBMaXZlIEFtYmllbnQgQmFja2dyb3VuZCBmb3IgSW50ZXJuYWwgUGFnZXMgKDIwMjYtMTItMjApCiAqIC0gTkVWRVIgdG91Y2hlcyBIb21lIDNEIChsb2NhdGlvbi5wYXRobmFtZSA9PT0gJy8nKQogKiAtIExpZ2h0d2VpZ2h0IDJEIENhbnZhcyArIENTUyBmYWxsYmFjaywgRGFyayAmIExpZ2h0IGFkYXB0aXZlLCBwcmVmZXJzLXJlZHVjZWQtbW90aW9uIHNhZmUKICogLSBNb2JpbGUgR1BVLXJlZHVjZWQsIGxhenktaW5pdGlhbGl6ZWQgYWZ0ZXIgZmlyc3QgcGFpbnQsIHplcm8gaW50ZXJmZXJlbmNlIHdpdGggY2xpY2tzL3Njcm9sbC9yZWFkYWJpbGl0eSAqLwooZnVuY3Rpb24gKCkgewogICd1c2Ugc3RyaWN0JzsKICBpZiAod2luZG93Ll9fR0FJQV9MSVZFX0JHX0xPQURFRF9fKSByZXR1cm47CiAgdmFyIHAgPSAobG9jYXRpb24ucGF0aG5hbWUgfHwgJy8nKS5yZXBsYWNlKC9cLyskLywgJycpIHx8ICcvJzsKICBpZiAocCA9PT0gJy8nKSByZXR1cm47IC8vIFByZXNlcnZlIEhvbWUgM0QgMTAwJSB1bnRvdWNoZWQhCiAgd2luZG93Ll9fR0FJQV9MSVZFX0JHX0xPQURFRF9fID0gdHJ1ZTsKCiAgZnVuY3Rpb24gaXNMaWdodCgpIHsKICAgIHZhciBodG1sID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50OwogICAgcmV0dXJuIGh0bWwuZ2V0QXR0cmlidXRlKCdkYXRhLXRoZW1lJykgPT09ICdsaWdodCcgfHwgaHRtbC5nZXRBdHRyaWJ1dGUoJ2RhdGEtZ2FpYS10aGVtZScpID09PSAnbGlnaHQnOwogIH0KCiAgZnVuY3Rpb24gaW5qZWN0Q3NzKCkgewogICAgaWYgKGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnYWlhLWxpdmUtYmctY3NzJykpIHJldHVybjsKICAgIHZhciBzdCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7CiAgICBzdC5pZCA9ICdnYWlhLWxpdmUtYmctY3NzJzsKICAgIHN0LnRleHRDb250ZW50ID0KICAgICAgJyNnYWlhLWxpdmUtYmctd3JhcHtwb3NpdGlvbjpmaXhlZDtpbnNldDowO3otaW5kZXg6MDtwb2ludGVyLWV2ZW50czpub25lO292ZXJmbG93OmhpZGRlbjsnICsKICAgICAgJ2JhY2tncm91bmQ6cmFkaWFsLWdyYWRpZW50KGVsbGlwc2UgODAlIDYwJSBhdCAxOCUgMTIlLHJnYmEoNTYsMTg5LDI0OCwuMTEpLHRyYW5zcGFyZW50IDYyJSksJyArCiAgICAgICdyYWRpYWwtZ3JhZGllbnQoZWxsaXBzZSA3MCUgNTUlIGF0IDgyJSA4NCUscmdiYSgyNDUsMTU4LDExLC4wOSksdHJhbnNwYXJlbnQgNjAlKSwnICsKICAgICAgJ3JhZGlhbC1ncmFkaWVudChlbGxpcHNlIDYwJSA1MCUgYXQgNTUlIDQwJSxyZ2JhKDk5LDEwMiwyNDEsLjA3KSx0cmFuc3BhcmVudCA2NSUpOycgKwogICAgICAndHJhbnNpdGlvbjpvcGFjaXR5IC4yNXMgZWFzZTt9JyArCiAgICAgICdodG1sW2RhdGEtdGhlbWU9ImxpZ2h0Il0gI2dhaWEtbGl2ZS1iZy13cmFwLGh0bWxbZGF0YS1nYWlhLXRoZW1lPSJsaWdodCJdICNnYWlhLWxpdmUtYmctd3JhcHsnICsKICAgICAgJ2JhY2tncm91bmQ6cmFkaWFsLWdyYWRpZW50KGVsbGlwc2UgODAlIDYwJSBhdCAxNSUgMTAlLHJnYmEoMjksNzgsMjE2LC4wNyksdHJhbnNwYXJlbnQgNjIlKSwnICsKICAgICAgJ3JhZGlhbC1ncmFkaWVudChlbGxpcHNlIDcwJSA1NSUgYXQgODYlIDg1JSxyZ2JhKDI0NSwxNTgsMTEsLjA5KSx0cmFuc3BhcmVudCA2MCUpLCcgKwogICAgICAncmFkaWFsLWdyYWRpZW50KGVsbGlwc2UgNjAlIDUwJSBhdCA1MCUgNDUlLHJnYmEoMTQsMTY1LDIzMywuMDYpLHRyYW5zcGFyZW50IDY1JSk7fScgKwogICAgICAnI2dhaWEtbGl2ZS1iZy1jYW52YXN7ZGlzcGxheTpibG9jazt3aWR0aDoxMDAlO2hlaWdodDoxMDAlO29wYWNpdHk6Ljc1O30nICsKICAgICAgJ2h0bWxbZGF0YS10aGVtZT0ibGlnaHQiXSAjZ2FpYS1saXZlLWJnLWNhbnZhcyxodG1sW2RhdGEtZ2FpYS10aGVtZT0ibGlnaHQiXSAjZ2FpYS1saXZlLWJnLWNhbnZhc3tvcGFjaXR5Oi42NTt9JyArCiAgICAgICdib2R5ID4gKjpub3QoI2dhaWEtbGl2ZS1iZy13cmFwKTpub3Qoc2NyaXB0KTpub3Qoc3R5bGUpOm5vdChsaW5rKXtwb3NpdGlvbjpyZWxhdGl2ZTt6LWluZGV4OjE7fScgKwogICAgICAnaGVhZGVyLC50b3BiYXIsLnR4LWhlYWRlciwubngtdG9wYmFyLC5zaWRlYmFyLC5hcHAtc2hlbGx7ei1pbmRleDoyO30nOwogICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzdCk7CiAgfQoKICBmdW5jdGlvbiBzdGFydCgpIHsKICAgIGlmICghZG9jdW1lbnQuYm9keSB8fCBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZ2FpYS1saXZlLWJnLXdyYXAnKSkgcmV0dXJuOwogICAgaW5qZWN0Q3NzKCk7CiAgICB2YXIgd3JhcCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpOwogICAgd3JhcC5pZCA9ICdnYWlhLWxpdmUtYmctd3JhcCc7CiAgICB3cmFwLnNldEF0dHJpYnV0ZSgnYXJpYS1oaWRkZW4nLCAndHJ1ZScpOwogICAgZG9jdW1lbnQuYm9keS5pbnNlcnRCZWZvcmUod3JhcCwgZG9jdW1lbnQuYm9keS5maXJzdENoaWxkKTsKCiAgICB2YXIgcmVkdWNlZCA9IGZhbHNlOwogICAgdHJ5IHsgcmVkdWNlZCA9IHdpbmRvdy5tYXRjaE1lZGlhICYmIHdpbmRvdy5tYXRjaE1lZGlhKCcocHJlZmVycy1yZWR1Y2VkLW1vdGlvbjogcmVkdWNlKScpLm1hdGNoZXM7IH0gY2F0Y2ggKF8pIHt9CiAgICBpZiAocmVkdWNlZCkgcmV0dXJuOyAvLyBTdGF0aWMgZWxlZ2FudCBncmFkaWVudCBmYWxsYmFjayBmb3IgcmVkdWNlZCBtb3Rpb24KCiAgICB2YXIgY2FudmFzID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnY2FudmFzJyk7CiAgICBjYW52YXMuaWQgPSAnZ2FpYS1saXZlLWJnLWNhbnZhcyc7CiAgICB3cmFwLmFwcGVuZENoaWxkKGNhbnZhcyk7CiAgICB2YXIgY3R4ID0gbnVsbDsKICAgIHRyeSB7IGN0eCA9IGNhbnZhcy5nZXRDb250ZXh0KCcyZCcpOyB9IGNhdGNoIChfKSB7fQogICAgaWYgKCFjdHgpIHJldHVybjsgLy8gU2FmZSBDU1MgZ3JhZGllbnQgZmFsbGJhY2sgaWYgY2FudmFzIHVuYXZhaWxhYmxlCgogICAgdmFyIGlzTW9iID0gKHdpbmRvdy5pbm5lcldpZHRoIHx8IDEyODApIDwgNzY4OwogICAgdmFyIGNvdW50ID0gaXNNb2IgPyAxNiA6IDM0OwogICAgdmFyIG5vZGVzID0gW107CiAgICB2YXIgdyA9IDAsIGggPSAwLCBkcHIgPSBNYXRoLm1pbih3aW5kb3cuZGV2aWNlUGl4ZWxSYXRpbyB8fCAxLCBpc01vYiA/IDEuMjUgOiAxLjUpOwoKICAgIGZ1bmN0aW9uIHJlc2l6ZSgpIHsKICAgICAgdyA9IHdpbmRvdy5pbm5lcldpZHRoIHx8IDEyODA7CiAgICAgIGggPSB3aW5kb3cuaW5uZXJIZWlnaHQgfHwgNzIwOwogICAgICBjYW52YXMud2lkdGggPSBNYXRoLm1heCgxLCBNYXRoLmZsb29yKHcgKiBkcHIpKTsKICAgICAgY2FudmFzLmhlaWdodCA9IE1hdGgubWF4KDEsIE1hdGguZmxvb3IoaCAqIGRwcikpOwogICAgICBjdHguc2V0VHJhbnNmb3JtKGRwciwgMCwgMCwgZHByLCAwLCAwKTsKICAgIH0KICAgIHJlc2l6ZSgpOwogICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3Jlc2l6ZScsIHJlc2l6ZSwgeyBwYXNzaXZlOiB0cnVlIH0pOwoKICAgIGZvciAodmFyIGkgPSAwOyBpIDwgY291bnQ7IGkrKykgewogICAgICBub2Rlcy5wdXNoKHsKICAgICAgICB4OiBNYXRoLnJhbmRvbSgpICogdywKICAgICAgICB5OiBNYXRoLnJhbmRvbSgpICogaCwKICAgICAgICB2eDogKE1hdGgucmFuZG9tKCkgLSAwLjUpICogKGlzTW9iID8gMC4xNiA6IDAuMjQpLAogICAgICAgIHZ5OiAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAoaXNNb2IgPyAwLjE2IDogMC4yNCksCiAgICAgICAgcjogMS4yICsgTWF0aC5yYW5kb20oKSAqIDEuOCwKICAgICAgICBnb2xkOiAoaSAlIDQgPT09IDApCiAgICAgIH0pOwogICAgfQoKICAgIHZhciBsYXN0VHMgPSAwOwogICAgdmFyIGZyYW1lTXMgPSBpc01vYiA/IDUwIDogMzQ7IC8vIH4yMGZwcyBtb2JpbGUgLyB+MzBmcHMgZGVza3RvcCAtPiB1bHRyYSBsb3cgQ1BVL0dQVQogICAgZnVuY3Rpb24gdGljayh0cykgewogICAgICBpZiAoZG9jdW1lbnQuaGlkZGVuKSB7IHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTsgcmV0dXJuOyB9CiAgICAgIGlmICh0cyAtIGxhc3RUcyA8IGZyYW1lTXMpIHsgcmVxdWVzdEFuaW1hdGlvbkZyYW1lKHRpY2spOyByZXR1cm47IH0KICAgICAgbGFzdFRzID0gdHM7CiAgICAgIGN0eC5jbGVhclJlY3QoMCwgMCwgdywgaCk7CiAgICAgIHZhciBsaWdodCA9IGlzTGlnaHQoKTsKICAgICAgdmFyIGxpbmtEaXN0ID0gaXNNb2IgPyAxMDUgOiAxNDU7CiAgICAgIGZvciAodmFyIGkgPSAwOyBpIDwgbm9kZXMubGVuZ3RoOyBpKyspIHsKICAgICAgICB2YXIgYSA9IG5vZGVzW2ldOwogICAgICAgIGEueCArPSBhLnZ4OyBhLnkgKz0gYS52eTsKICAgICAgICBpZiAoYS54IDwgLTEwKSBhLnggPSB3ICsgMTA7CiAgICAgICAgaWYgKGEueCA+IHcgKyAxMCkgYS54ID0gLTEwOwogICAgICAgIGlmIChhLnkgPCAtMTApIGEueSA9IGggKyAxMDsKICAgICAgICBpZiAoYS55ID4gaCArIDEwKSBhLnkgPSAtMTA7CiAgICAgICAgY3R4LmJlZ2luUGF0aCgpOwogICAgICAgIGN0eC5hcmMoYS54LCBhLnksIGEuciwgMCwgTWF0aC5QSSAqIDIpOwogICAgICAgIGN0eC5maWxsU3R5bGUgPSBhLmdvbGQKICAgICAgICAgID8gKGxpZ2h0ID8gJ3JnYmEoMjE3LDExOSw2LDAuMzQpJyA6ICdyZ2JhKDI0NSwxNTgsMTEsMC40MiknKQogICAgICAgICAgOiAobGlnaHQgPyAncmdiYSgyOSw3OCwyMTYsMC4yMiknIDogJ3JnYmEoNTYsMTg5LDI0OCwwLjMyKScpOwogICAgICAgIGN0eC5maWxsKCk7CiAgICAgICAgZm9yICh2YXIgaiA9IGkgKyAxOyBqIDwgbm9kZXMubGVuZ3RoOyBqKyspIHsKICAgICAgICAgIHZhciBiID0gbm9kZXNbal07CiAgICAgICAgICB2YXIgZHggPSBhLnggLSBiLngsIGR5ID0gYS55IC0gYi55OwogICAgICAgICAgdmFyIGRpc3QgPSBNYXRoLnNxcnQoZHggKiBkeCArIGR5ICogZHkpOwogICAgICAgICAgaWYgKGRpc3QgPCBsaW5rRGlzdCkgewogICAgICAgICAgICB2YXIgYWxwaGEgPSAoMSAtIGRpc3QgLyBsaW5rRGlzdCkgKiAobGlnaHQgPyAwLjExIDogMC4xNCk7CiAgICAgICAgICAgIGN0eC5zdHJva2VTdHlsZSA9IGEuZ29sZAogICAgICAgICAgICAgID8gKCdyZ2JhKDI0NSwxNTgsMTEsJyArIGFscGhhLnRvRml4ZWQoMykgKyAnKScpCiAgICAgICAgICAgICAgOiAobGlnaHQgPyAoJ3JnYmEoMjksNzgsMjE2LCcgKyBhbHBoYS50b0ZpeGVkKDMpICsgJyknKSA6ICgncmdiYSg1NiwxODksMjQ4LCcgKyBhbHBoYS50b0ZpeGVkKDMpICsgJyknKSk7CiAgICAgICAgICAgIGN0eC5saW5lV2lkdGggPSAwLjg7CiAgICAgICAgICAgIGN0eC5iZWdpblBhdGgoKTsKICAgICAgICAgICAgY3R4Lm1vdmVUbyhhLngsIGEueSk7CiAgICAgICAgICAgIGN0eC5saW5lVG8oYi54LCBiLnkpOwogICAgICAgICAgICBjdHguc3Ryb2tlKCk7CiAgICAgICAgICB9CiAgICAgICAgfQogICAgICB9CiAgICAgIHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTsKICAgIH0KICAgIHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTsKICB9CgogIGZ1bmN0aW9uIHNjaGVkdWxlKCkgewogICAgaWYgKHdpbmRvdy5yZXF1ZXN0SWRsZUNhbGxiYWNrKSB3aW5kb3cucmVxdWVzdElkbGVDYWxsYmFjayhzdGFydCwgeyB0aW1lb3V0OiA5MDAgfSk7CiAgICBlbHNlIHNldFRpbWVvdXQoc3RhcnQsIDIyMCk7CiAgfQogIGlmIChkb2N1bWVudC5yZWFkeVN0YXRlID09PSAnbG9hZGluZycpIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLCBzY2hlZHVsZSwgeyBvbmNlOiB0cnVlIH0pOwogIGVsc2Ugc2NoZWR1bGUoKTsKfSkoKTsK"
_O2_MY_PROJECTS_B64 = "LyogR0FJQSDDgXJlYSBkbyBDbGllbnRlIOKAlCAiTWV1cyBQcm9qZXRvcyAvIEFycXVpdm9zIEdlcmFkb3MiICsgLmV4ZSAmIEF2YXRhciBNUDQgUHJldmlldyAodjMgLSAyMDI2LTEyLTIwKQogKiBNZXNtbyBiYWNrZW5kIE9wZW5IYW5kcyBkYSBQYW5kb3JhIE9uZSAoemVybyBkdXBsaWNhw6fDo28gZGUgZGFkb3MpCiAqIEV4dGVybmFsIENTUCAnc2VsZicgwrcgUFQtQlIgJiBFTiDCtyBEYXJrICYgTGlnaHQgaGlnaC1jb250cmFzdCDCtyBNb2JpbGUvVGFibGV0L0Rlc2t0b3AgcmVzcG9uc2l2ZSAqLwooZnVuY3Rpb24gKCkgewogICd1c2Ugc3RyaWN0JzsKICBpZiAod2luZG93Ll9fR0FJQV9DTElFTlRfTVlfUFJPSkVDVFNfXykgcmV0dXJuOwogIGlmICgobG9jYXRpb24ucGF0aG5hbWUgfHwgJycpLmluZGV4T2YoJy9jbGllbnRlJykgIT09IDApIHJldHVybjsKICB3aW5kb3cuX19HQUlBX0NMSUVOVF9NWV9QUk9KRUNUU19fID0gdHJ1ZTsKCiAgZnVuY3Rpb24gaXNFbigpIHsKICAgIHRyeSB7CiAgICAgIHZhciBxID0gbmV3IFVSTFNlYXJjaFBhcmFtcyhsb2NhdGlvbi5zZWFyY2gpLmdldCgnbGFuZycpOwogICAgICBpZiAocSA9PT0gJ2VuJykgcmV0dXJuIHRydWU7CiAgICAgIGlmIChxID09PSAncHQnKSByZXR1cm4gZmFsc2U7CiAgICB9IGNhdGNoIChfKSB7fQogICAgcmV0dXJuIChkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQubGFuZyB8fCAnJykudG9Mb3dlckNhc2UoKS5pbmRleE9mKCdlbicpID09PSAwOwogIH0KICBmdW5jdGlvbiBUKHB0LCBlbikgeyByZXR1cm4gaXNFbigpID8gZW4gOiBwdDsgfQoKICBmdW5jdGlvbiBnZXRBdXRoSGVhZGVyKCkgewogICAgdHJ5IHsKICAgICAgdmFyIHRvayA9IGxvY2FsU3RvcmFnZS5nZXRJdGVtKCdnYWlhX3Rva2VuJykgfHwgbG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dhaWFfc2Vzc2lvbicpIHx8IGxvY2FsU3RvcmFnZS5nZXRJdGVtKCd0b2tlbicpIHx8ICcnOwogICAgICByZXR1cm4gdG9rID8geyAnQXV0aG9yaXphdGlvbic6ICdCZWFyZXIgJyArIHRvayB9IDoge307CiAgICB9IGNhdGNoIChfKSB7IHJldHVybiB7fTsgfQogIH0KICBmdW5jdGlvbiBlc2MocykgewogICAgcmV0dXJuIFN0cmluZyhzID09IG51bGwgPyAnJyA6IHMpLnJlcGxhY2UoL1smPD4iXS9nLCBmdW5jdGlvbiAoYykgewogICAgICByZXR1cm4geyAnJic6ICcmYW1wOycsICc8JzogJyZsdDsnLCAnPic6ICcmZ3Q7JywgJyInOiAnJnF1b3Q7JyB9W2NdOwogICAgfSk7CiAgfQogIGZ1bmN0aW9uIGZtdERhdGUoaXNvKSB7CiAgICBpZiAoIWlzbykgcmV0dXJuICfigJQnOwogICAgdHJ5IHsgcmV0dXJuIG5ldyBEYXRlKGlzbykudG9Mb2NhbGVTdHJpbmcoaXNFbigpID8gJ2VuLVVTJyA6ICdwdC1CUicsIHsgZGF0ZVN0eWxlOiAnc2hvcnQnLCB0aW1lU3R5bGU6ICdzaG9ydCcgfSk7IH0KICAgIGNhdGNoIChfKSB7IHJldHVybiBTdHJpbmcoaXNvKS5zbGljZSgwLCAxNik7IH0KICB9CiAgZnVuY3Rpb24gZm10Qnl0ZXMobikgewogICAgbiA9IE51bWJlcihuIHx8IDApOwogICAgaWYgKG4gPCAxMDI0KSByZXR1cm4gbiArICcgQic7CiAgICBpZiAobiA8IDEwNDg1NzYpIHJldHVybiAobiAvIDEwMjQpLnRvRml4ZWQoMSkgKyAnIEtCJzsKICAgIHJldHVybiAobiAvIDEwNDg1NzYpLnRvRml4ZWQoMikgKyAnIE1CJzsKICB9CiAgZnVuY3Rpb24gdHJpZ2dlckJsb2IoZGF0YSwgZmlsZW5hbWUsIG1pbWUpIHsKICAgIHZhciBibG9iID0gbmV3IEJsb2IoW2RhdGFdLCB7IHR5cGU6IG1pbWUgfHwgJ2FwcGxpY2F0aW9uL29jdGV0LXN0cmVhbScgfSk7CiAgICB2YXIgdXJsID0gVVJMLmNyZWF0ZU9iamVjdFVSTChibG9iKTsKICAgIHZhciBhID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpOwogICAgYS5ocmVmID0gdXJsOyBhLmRvd25sb2FkID0gZmlsZW5hbWUgfHwgJ2Rvd25sb2FkLnR4dCc7CiAgICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKGEpOyBhLmNsaWNrKCk7CiAgICBzZXRUaW1lb3V0KGZ1bmN0aW9uICgpIHsgVVJMLnJldm9rZU9iamVjdFVSTCh1cmwpOyBhLnJlbW92ZSgpOyB9LCA0MDApOwogIH0KICBmdW5jdGlvbiBiNjRUb0J5dGVzKGI2NCkgewogICAgdmFyIGJpbiA9IGF0b2IoYjY0KSwgb3V0ID0gbmV3IFVpbnQ4QXJyYXkoYmluLmxlbmd0aCk7CiAgICBmb3IgKHZhciBpID0gMDsgaSA8IGJpbi5sZW5ndGg7IGkrKykgb3V0W2ldID0gYmluLmNoYXJDb2RlQXQoaSk7CiAgICByZXR1cm4gb3V0OwogIH0KICBmdW5jdGlvbiBjb3B5VGV4dCh0ZXh0LCBidG4pIHsKICAgIHZhciBvayA9IGZ1bmN0aW9uICgpIHsKICAgICAgaWYgKCFidG4pIHJldHVybjsKICAgICAgdmFyIG8gPSBidG4udGV4dENvbnRlbnQ7IGJ0bi50ZXh0Q29udGVudCA9IFQoJ0NvcGlhZG8hJywgJ0NvcGllZCEnKTsKICAgICAgc2V0VGltZW91dChmdW5jdGlvbiAoKSB7IGJ0bi50ZXh0Q29udGVudCA9IG87IH0sIDE2MDApOwogICAgfTsKICAgIGlmIChuYXZpZ2F0b3IuY2xpcGJvYXJkICYmIG5hdmlnYXRvci5jbGlwYm9hcmQud3JpdGVUZXh0KSBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dCh0ZXh0KS50aGVuKG9rKS5jYXRjaChmdW5jdGlvbiAoKSB7fSk7CiAgfQoKICBmdW5jdGlvbiBpbmplY3RDc3MoKSB7CiAgICBpZiAoZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtY21wLWNzcycpKSByZXR1cm47CiAgICB2YXIgc3QgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzdHlsZScpOwogICAgc3QuaWQgPSAnZ2FpYS1jbXAtY3NzJzsKICAgIHN0LnRleHRDb250ZW50ID0KICAgICAgJyNnYWlhLWNsaWVudC1teS1wcm9qZWN0c3ttYXJnaW46MjRweCBhdXRvO21heC13aWR0aDoxMTYwcHg7Ym9yZGVyLXJhZGl1czoxOHB4O3BhZGRpbmc6MjJweCAyNHB4OycgKwogICAgICAnYmFja2dyb3VuZDpyZ2JhKDE1LDIzLDQyLC45Mik7Y29sb3I6I2YxZjVmOTtib3JkZXI6MXB4IHNvbGlkIHJnYmEoNTYsMTg5LDI0OCwuMzUpO2JveC1zaGFkb3c6MCAxMnB4IDMycHggcmdiYSgwLDAsMCwuMjgpO30nICsKICAgICAgJ2h0bWxbZGF0YS10aGVtZT0ibGlnaHQiXSAjZ2FpYS1jbGllbnQtbXktcHJvamVjdHMsaHRtbFtkYXRhLWdhaWEtdGhlbWU9ImxpZ2h0Il0gI2dhaWEtY2xpZW50LW15LXByb2plY3RzeycgKwogICAgICAnYmFja2dyb3VuZDojZmZmZmZmIWltcG9ydGFudDtjb2xvcjojMGYxNzJhIWltcG9ydGFudDtib3JkZXI6MXB4IHNvbGlkICNjYmQ1ZTEhaW1wb3J0YW50O2JveC1zaGFkb3c6MCA4cHggMjRweCByZ2JhKDE1LDIzLDQyLC4wOCkhaW1wb3J0YW50O30nICsKICAgICAgJy5jbXAtaGVhZHtkaXNwbGF5OmZsZXg7ZmxleC13cmFwOndyYXA7anVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47YWxpZ24taXRlbXM6Y2VudGVyO2dhcDoxMHB4O21hcmdpbi1ib3R0b206MTRweDt9JyArCiAgICAgICcuY21wLWhlYWQgaDJ7bWFyZ2luOjA7Zm9udC1zaXplOjEuMjVyZW07ZGlzcGxheTpmbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6OHB4O30nICsKICAgICAgJy5jbXAtcGlsbHtmb250LXNpemU6MTEuNXB4O2ZvbnQtd2VpZ2h0OjcwMDtwYWRkaW5nOjRweCAxMHB4O2JvcmRlci1yYWRpdXM6OTk5cHg7YmFja2dyb3VuZDpyZ2JhKDI0NSwxNTgsMTEsLjE4KTtjb2xvcjojZmJiZjI0O2JvcmRlcjoxcHggc29saWQgcmdiYSgyNDUsMTU4LDExLC40NSk7fScgKwogICAgICAnaHRtbFtkYXRhLXRoZW1lPSJsaWdodCJdIC5jbXAtcGlsbCxodG1sW2RhdGEtZ2FpYS10aGVtZT0ibGlnaHQiXSAuY21wLXBpbGx7YmFja2dyb3VuZDojZmVmM2M3IWltcG9ydGFudDtjb2xvcjojOTI0MDBlIWltcG9ydGFudDtib3JkZXItY29sb3I6I2Y1OWUwYiFpbXBvcnRhbnQ7fScgKwogICAgICAnLmNtcC1ncmlke2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6cmVwZWF0KGF1dG8tZmlsbCxtaW5tYXgoMzEwcHgsMWZyKSk7Z2FwOjE0cHg7fScgKwogICAgICAnLmNtcC1jYXJke2JvcmRlcjoxcHggc29saWQgcmdiYSgxNDgsMTYzLDE4NCwuMjgpO2JvcmRlci1yYWRpdXM6MTRweDtwYWRkaW5nOjE0cHggMTZweDtiYWNrZ3JvdW5kOnJnYmEoMzAsNDEsNTksLjYyKTtkaXNwbGF5OmZsZXg7ZmxleC1kaXJlY3Rpb246Y29sdW1uO2dhcDo4cHg7fScgKwogICAgICAnaHRtbFtkYXRhLXRoZW1lPSJsaWdodCJdIC5jbXAtY2FyZCxodG1sW2RhdGEtZ2FpYS10aGVtZT0ibGlnaHQiXSAuY21wLWNhcmR7YmFja2dyb3VuZDojZjhmYWZjIWltcG9ydGFudDtjb2xvcjojMGYxNzJhIWltcG9ydGFudDtib3JkZXItY29sb3I6I2NiZDVlMSFpbXBvcnRhbnQ7fScgKwogICAgICAnLmNtcC10aHVtYi13cmFwe3Bvc2l0aW9uOnJlbGF0aXZlO3dpZHRoOjEwMCU7YXNwZWN0LXJhdGlvOjE2Lzk7Ym9yZGVyLXJhZGl1czoxMHB4O292ZXJmbG93OmhpZGRlbjtiYWNrZ3JvdW5kOiMwMjA2MTc7Ym9yZGVyOjFweCBzb2xpZCByZ2JhKDU2LDE4OSwyNDgsLjI4KTtkaXNwbGF5OmZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2p1c3RpZnktY29udGVudDpjZW50ZXI7fScgKwogICAgICAnLmNtcC10aHVtYi1pbWd7d2lkdGg6MTAwJTtoZWlnaHQ6MTAwJTtvYmplY3QtZml0OmNvbnRhaW47YmFja2dyb3VuZDojMDIwNjE3O2Rpc3BsYXk6YmxvY2s7fScgKwogICAgICAnLmNtcC10aHVtYi1waWxse3Bvc2l0aW9uOmFic29sdXRlO2JvdHRvbTo3cHg7cmlnaHQ6N3B4O2JhY2tncm91bmQ6cmdiYSgyLDYsMjMsLjg0KTtjb2xvcjojZjhmYWZjO3BhZGRpbmc6MnB4IDhweDtib3JkZXItcmFkaXVzOjk5OXB4O2ZvbnQtc2l6ZToxMXB4O2ZvbnQtd2VpZ2h0OjcwMDtib3JkZXI6MXB4IHNvbGlkIHJnYmEoNTYsMTg5LDI0OCwuNDUpO30nICsKICAgICAgJy5jbXAtcm93e2Rpc3BsYXk6ZmxleDtmbGV4LXdyYXA6d3JhcDtnYXA6NnB4O2FsaWduLWl0ZW1zOmNlbnRlcjt9JyArCiAgICAgICcuY21wLWJ0bntiYWNrZ3JvdW5kOiNmNTllMGIhaW1wb3J0YW50O2NvbG9yOiMwYjExMjAhaW1wb3J0YW50O2JvcmRlcjowO2JvcmRlci1yYWRpdXM6OXB4O3BhZGRpbmc6N3B4IDEycHg7Zm9udC13ZWlnaHQ6NzAwO2ZvbnQtc2l6ZToxMi41cHg7Y3Vyc29yOnBvaW50ZXI7dGV4dC1kZWNvcmF0aW9uOm5vbmU7ZGlzcGxheTppbmxpbmUtZmxleDthbGlnbi1pdGVtczpjZW50ZXI7Z2FwOjRweDt9JyArCiAgICAgICcuY21wLWJ0bi1leGV7YmFja2dyb3VuZDojMTBiOTgxIWltcG9ydGFudDtjb2xvcjojMDUyZTE2IWltcG9ydGFudDtib3JkZXI6MDtib3JkZXItcmFkaXVzOjlweDtwYWRkaW5nOjhweCAxM3B4O2ZvbnQtd2VpZ2h0OjgwMDtmb250LXNpemU6MTIuNXB4O2N1cnNvcjpwb2ludGVyO3RleHQtZGVjb3JhdGlvbjpub25lO2Rpc3BsYXk6aW5saW5lLWZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2dhcDo1cHg7fScgKwogICAgICAnaHRtbFtkYXRhLXRoZW1lPSJsaWdodCJdIC5jbXAtYnRuLWV4ZSxodG1sW2RhdGEtZ2FpYS10aGVtZT0ibGlnaHQiXSAuY21wLWJ0bi1leGV7YmFja2dyb3VuZDojMDQ3ODU3IWltcG9ydGFudDtjb2xvcjojZmZmZmZmIWltcG9ydGFudDt9JyArCiAgICAgICcuY21wLWJ0bi12aWR7YmFja2dyb3VuZDojMDI4NGM3IWltcG9ydGFudDtjb2xvcjojZmZmZmZmIWltcG9ydGFudDtib3JkZXI6MDtib3JkZXItcmFkaXVzOjlweDtwYWRkaW5nOjhweCAxM3B4O2ZvbnQtd2VpZ2h0OjgwMDtmb250LXNpemU6MTIuNXB4O2N1cnNvcjpwb2ludGVyO3RleHQtZGVjb3JhdGlvbjpub25lO2Rpc3BsYXk6aW5saW5lLWZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2dhcDo1cHg7fScgKwogICAgICAnLmNtcC1idG4tc2Vje2JhY2tncm91bmQ6dHJhbnNwYXJlbnQ7Y29sb3I6aW5oZXJpdDtib3JkZXI6MXB4IHNvbGlkIHJnYmEoMTQ4LDE2MywxODQsLjUpO2JvcmRlci1yYWRpdXM6OXB4O3BhZGRpbmc6NnB4IDEwcHg7Zm9udC13ZWlnaHQ6NjAwO2ZvbnQtc2l6ZToxMnB4O2N1cnNvcjpwb2ludGVyO3RleHQtZGVjb3JhdGlvbjpub25lO30nICsKICAgICAgJ2h0bWxbZGF0YS10aGVtZT0ibGlnaHQiXSAuY21wLWJ0bi1zZWMsaHRtbFtkYXRhLWdhaWEtdGhlbWU9ImxpZ2h0Il0gLmNtcC1idG4tc2Vje2JhY2tncm91bmQ6I2ZmZmZmZiFpbXBvcnRhbnQ7Y29sb3I6IzBmMTcyYSFpbXBvcnRhbnQ7Ym9yZGVyLWNvbG9yOiM5NGEzYjghaW1wb3J0YW50O30nICsKICAgICAgJy5jbXAtYnRuLWRhbmdlcntiYWNrZ3JvdW5kOnRyYW5zcGFyZW50O2NvbG9yOiNmODcxNzE7Ym9yZGVyOjFweCBzb2xpZCByZ2JhKDI0OCwxMTMsMTEzLC41KTtib3JkZXItcmFkaXVzOjlweDtwYWRkaW5nOjZweCAxMHB4O2ZvbnQtd2VpZ2h0OjYwMDtmb250LXNpemU6MTJweDtjdXJzb3I6cG9pbnRlcjt9JyArCiAgICAgICdodG1sW2RhdGEtdGhlbWU9ImxpZ2h0Il0gLmNtcC1idG4tZGFuZ2VyLGh0bWxbZGF0YS1nYWlhLXRoZW1lPSJsaWdodCJdIC5jbXAtYnRuLWRhbmdlcntjb2xvcjojYjkxYzFjIWltcG9ydGFudDtib3JkZXItY29sb3I6I2RjMjYyNiFpbXBvcnRhbnQ7fScgKwogICAgICAnLmNtcC1iYWRnZXtwYWRkaW5nOjJweCA4cHg7Ym9yZGVyLXJhZGl1czo5OTlweDtmb250LXNpemU6MTFweDtmb250LXdlaWdodDo3MDA7dGV4dC10cmFuc2Zvcm06dXBwZXJjYXNlO30nICsKICAgICAgJy5jbXAtb2t7YmFja2dyb3VuZDpyZ2JhKDM0LDE5Nyw5NCwuMik7Y29sb3I6IzRhZGU4MDtib3JkZXI6MXB4IHNvbGlkIHJnYmEoMzQsMTk3LDk0LC40KTt9JyArCiAgICAgICcuY21wLWV4ZXtiYWNrZ3JvdW5kOnJnYmEoMTYsMTg1LDEyOSwuMjIpO2NvbG9yOiMzNGQzOTk7Ym9yZGVyOjFweCBzb2xpZCByZ2JhKDE2LDE4NSwxMjksLjQ1KTt9JyArCiAgICAgICcuY21wLXZpZHtiYWNrZ3JvdW5kOnJnYmEoMTQsMTY1LDIzMywuMjIpO2NvbG9yOiMzOGJkZjg7Ym9yZGVyOjFweCBzb2xpZCByZ2JhKDE0LDE2NSwyMzMsLjQ1KTt9JyArCiAgICAgICcuY21wLWZhaWx7YmFja2dyb3VuZDpyZ2JhKDIzOSw2OCw2OCwuMik7Y29sb3I6I2Y4NzE3MTtib3JkZXI6MXB4IHNvbGlkIHJnYmEoMjM5LDY4LDY4LC40KTt9JyArCiAgICAgICdodG1sW2RhdGEtdGhlbWU9ImxpZ2h0Il0gLmNtcC1vayxodG1sW2RhdGEtZ2FpYS10aGVtZT0ibGlnaHQiXSAuY21wLW9re2JhY2tncm91bmQ6I2RjZmNlNyFpbXBvcnRhbnQ7Y29sb3I6IzE2NjUzNCFpbXBvcnRhbnQ7fScgKwogICAgICAnaHRtbFtkYXRhLXRoZW1lPSJsaWdodCJdIC5jbXAtZXhlLGh0bWxbZGF0YS1nYWlhLXRoZW1lPSJsaWdodCJdIC5jbXAtZXhle2JhY2tncm91bmQ6I2QxZmFlNSFpbXBvcnRhbnQ7Y29sb3I6IzA2NWY0NiFpbXBvcnRhbnQ7fScgKwogICAgICAnaHRtbFtkYXRhLXRoZW1lPSJsaWdodCJdIC5jbXAtdmlkLGh0bWxbZGF0YS1nYWlhLXRoZW1lPSJsaWdodCJdIC5jbXAtdmlke2JhY2tncm91bmQ6I2UwZjJmZSFpbXBvcnRhbnQ7Y29sb3I6IzA3NTk4NSFpbXBvcnRhbnQ7fScgKwogICAgICAnaHRtbFtkYXRhLXRoZW1lPSJsaWdodCJdIC5jbXAtZmFpbCxodG1sW2RhdGEtZ2FpYS10aGVtZT0ibGlnaHQiXSAuY21wLWZhaWx7YmFja2dyb3VuZDojZmVlMmUyIWltcG9ydGFudDtjb2xvcjojOTkxYjFiIWltcG9ydGFudDt9JyArCiAgICAgICcuY21wLXNlYy1ub3Rle3BhZGRpbmc6OXB4IDExcHg7Ym9yZGVyLXJhZGl1czo4cHg7YmFja2dyb3VuZDpyZ2JhKDI0NSwxNTgsMTEsLjEyKTtib3JkZXI6MXB4IHNvbGlkIHJnYmEoMjQ1LDE1OCwxMSwuMzUpO2ZvbnQtc2l6ZToxMnB4O21hcmdpbi10b3A6OHB4O30nICsKICAgICAgJ2h0bWxbZGF0YS10aGVtZT0ibGlnaHQiXSAuY21wLXNlYy1ub3RlLGh0bWxbZGF0YS1nYWlhLXRoZW1lPSJsaWdodCJdIC5jbXAtc2VjLW5vdGV7YmFja2dyb3VuZDojZmZmYmViIWltcG9ydGFudDtib3JkZXItY29sb3I6I2Y1OWUwYiFpbXBvcnRhbnQ7Y29sb3I6Izc4MzUwZiFpbXBvcnRhbnQ7fScgKwogICAgICAnLmNtcC1jb2Rle2JhY2tncm91bmQ6IzAyMDYxNztjb2xvcjojZTJlOGYwO2JvcmRlcjoxcHggc29saWQgcmdiYSgxNDgsMTYzLDE4NCwuMyk7Ym9yZGVyLXJhZGl1czo4cHg7cGFkZGluZzoxMnB4O292ZXJmbG93OmF1dG87bWF4LWhlaWdodDozMjBweDtmb250OjEycHgvMS40NSB1aS1tb25vc3BhY2UsU0ZNb25vLVJlZ3VsYXIsQ29uc29sYXMsbW9ub3NwYWNlO3doaXRlLXNwYWNlOnByZTttYXJnaW46OHB4IDA7fScgKwogICAgICAnaHRtbFtkYXRhLXRoZW1lPSJsaWdodCJdIC5jbXAtY29kZSxodG1sW2RhdGEtZ2FpYS10aGVtZT0ibGlnaHQiXSAuY21wLWNvZGV7YmFja2dyb3VuZDojZjFmNWY5IWltcG9ydGFudDtjb2xvcjojMGYxNzJhIWltcG9ydGFudDtib3JkZXItY29sb3I6I2NiZDVlMSFpbXBvcnRhbnQ7fScgKwogICAgICAnLmNtcC12aWRlby13cmFwe2Rpc3BsYXk6ZmxleDtmbGV4LWRpcmVjdGlvbjpjb2x1bW47YWxpZ24taXRlbXM6Y2VudGVyO2JhY2tncm91bmQ6IzAyMDYxNztib3JkZXItcmFkaXVzOjEycHg7cGFkZGluZzoxMHB4O2JvcmRlcjoxcHggc29saWQgcmdiYSg1NiwxODksMjQ4LC4zMik7bWFyZ2luLXRvcDo4cHg7fScgKwogICAgICAnLmNtcC12aWRlb3t3aWR0aDoxMDAlO21heC13aWR0aDo2ODBweDttYXgtaGVpZ2h0OjUwMHB4O2JvcmRlci1yYWRpdXM6OXB4O2JhY2tncm91bmQ6IzAwMDtkaXNwbGF5OmJsb2NrO30nICsKICAgICAgJy5jbXAtbXV0ZWR7Zm9udC1zaXplOjEycHg7b3BhY2l0eTouODI7fScgKwogICAgICAnLmNtcC1lbXB0eXt0ZXh0LWFsaWduOmNlbnRlcjtwYWRkaW5nOjI0cHggMTRweDtib3JkZXI6MXB4IGRhc2hlZCByZ2JhKDE0OCwxNjMsMTg0LC40NSk7Ym9yZGVyLXJhZGl1czoxMnB4O30nOwogICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzdCk7CiAgfQoKICB2YXIgc3RhdGUgPSB7IHJ1bnM6IFtdLCBxdW90YTogbnVsbCwgc2VsZWN0ZWQ6IG51bGwsIHByZXZpZXc6IG51bGwsIHZpZGVvRGF0YTogbnVsbCwgYXV0aEVycm9yOiBmYWxzZSB9OwoKICBmdW5jdGlvbiBhcGkocGF0aCwgbWV0aG9kLCBib2R5KSB7CiAgICB2YXIgb3B0cyA9IHsgbWV0aG9kOiBtZXRob2QgfHwgJ0dFVCcsIGNyZWRlbnRpYWxzOiAnaW5jbHVkZScsIGhlYWRlcnM6IE9iamVjdC5hc3NpZ24oeyAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nIH0sIGdldEF1dGhIZWFkZXIoKSkgfTsKICAgIGlmIChib2R5KSBvcHRzLmJvZHkgPSBKU09OLnN0cmluZ2lmeShib2R5KTsKICAgIHJldHVybiBmZXRjaChwYXRoLCBvcHRzKS50aGVuKGZ1bmN0aW9uIChyKSB7CiAgICAgIHJldHVybiByLmpzb24oKS5jYXRjaChmdW5jdGlvbiAoKSB7IHJldHVybiB7fTsgfSkudGhlbihmdW5jdGlvbiAoZCkgeyByZXR1cm4geyBvazogci5vaywgY29kZTogci5zdGF0dXMsIGQ6IGQgfTsgfSk7CiAgICB9KTsKICB9CgogIGZ1bmN0aW9uIGRvd25sb2FkRXhlKHJpZCkgewogICAgYXBpKCcvYXBpL3BhbmRvcmEtb25lL29wZW5oYW5kcy9hY3Rpb24nLCAnUE9TVCcsIHsgYWN0aW9uOiAnZXhlJywgcnVuX2lkOiByaWQgfSkudGhlbihmdW5jdGlvbiAocmVzKSB7CiAgICAgIGlmIChyZXMub2sgJiYgcmVzLmQuZG93bmxvYWRfdXJsKSB7CiAgICAgICAgdmFyIGEgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdhJyk7CiAgICAgICAgYS5ocmVmID0gcmVzLmQuZG93bmxvYWRfdXJsOyBhLmRvd25sb2FkID0gcmVzLmQuZmlsZW5hbWUgfHwgJ2FwcC5leGUnOyBhLnJlbCA9ICdub29wZW5lcic7CiAgICAgICAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChhKTsgYS5jbGljaygpOwogICAgICAgIHNldFRpbWVvdXQoZnVuY3Rpb24gKCkgeyBhLnJlbW92ZSgpOyB9LCA0MDApOwogICAgICB9CiAgICB9KTsKICB9CgogIGZ1bmN0aW9uIGRvd25sb2FkVmlkZW8ocmlkLCB3YW50VGh1bWIpIHsKICAgIGFwaSgnL2FwaS9wYW5kb3JhLW9uZS9vcGVuaGFuZHMvYWN0aW9uJywgJ1BPU1QnLCB7IGFjdGlvbjogJ3ZpZGVvJywgcnVuX2lkOiByaWQsIGRvd25sb2FkOiAhd2FudFRodW1iIH0pLnRoZW4oZnVuY3Rpb24gKHJlcykgewogICAgICB2YXIgdSA9IHdhbnRUaHVtYiA/IChyZXMuZCAmJiByZXMuZC50aHVtYl9kb3dubG9hZF91cmwpIDogKHJlcy5kICYmIHJlcy5kLmRvd25sb2FkX3VybCk7CiAgICAgIGlmIChyZXMub2sgJiYgdSkgd2luZG93Lm9wZW4odSwgJ19ibGFuaycsICdub29wZW5lcicpOwogICAgfSk7CiAgfQoKICBmdW5jdGlvbiByZW5kZXIoKSB7CiAgICB2YXIgc2VjID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtY2xpZW50LW15LXByb2plY3RzJyk7CiAgICBpZiAoIXNlYykgcmV0dXJuOwogICAgdmFyIHEgPSBzdGF0ZS5xdW90YTsKICAgIHZhciBxTGFiZWwgPSBxCiAgICAgID8gKFN0cmluZyhxLnBsYW4gfHwgJ2ZyZWUnKS50b1VwcGVyQ2FzZSgpICsgJyDCtyAnICsgcS51c2VkICsgJy8nICsgcS5saW1pdCArICcgJyArIChxLnBlcmlvZCA9PT0gJ3RvdGFsJyA/IFQoJ3RvdGFsJywgJ3RvdGFsJykgOiBUKCcvZGlhJywgJy9kYXknKSkgKyAnICgnICsgVCgncmVzdGFtICcsICdsZWZ0ICcpICsgcS5yZW1haW5pbmcgKyAnKScpCiAgICAgIDogVCgnU2luY3Jvbml6YWRvIGNvbSBQYW5kb3JhIE9uZScsICdTeW5jZWQgd2l0aCBQYW5kb3JhIE9uZScpOwoKICAgIHZhciB0b3AgPSAnPGRpdiBjbGFzcz0iY21wLWhlYWQiPicgKwogICAgICAnPGRpdj48aDI+4pqhICcgKyBUKCdNZXVzIFByb2pldG9zIC8gQXJxdWl2b3MgR2VyYWRvcycsICdNeSBQcm9qZWN0cyAvIEdlbmVyYXRlZCBGaWxlcycpICsgJzwvaDI+JyArCiAgICAgICc8ZGl2IGNsYXNzPSJjbXAtbXV0ZWQiPicgKyBUKCdPcyBtZXNtb3MgcHJvamV0b3MsIGV4ZWN1dMOhdmVpcyAuZXhlIGUgdsOtZGVvcyBjb20gQXZhdGFyIGRvIE9wZW5IYW5kcyBuYSBQYW5kb3JhIE9uZSDigJQgZm9udGUgw7puaWNhIGRhIHZlcmRhZGUuJywgJ1RoZSBleGFjdCBzYW1lIE9wZW5IYW5kcyBwcm9qZWN0cywgLmV4ZSBiaW5hcmllcyAmIEF2YXRhciB2aWRlb3MgZnJvbSBQYW5kb3JhIE9uZSDigJQgc2luZ2xlIHNvdXJjZSBvZiB0cnV0aC4nKSArICc8L2Rpdj48L2Rpdj4nICsKICAgICAgJzxkaXYgY2xhc3M9ImNtcC1yb3ciPicgKwogICAgICAnPHNwYW4gY2xhc3M9ImNtcC1waWxsIj4nICsgZXNjKHFMYWJlbCkgKyAnPC9zcGFuPicgKwogICAgICAnPGEgY2xhc3M9ImNtcC1idG4iIGhyZWY9Ii9wYW5kb3JhLW9uZScgKyAoaXNFbigpID8gJz9sYW5nPWVuJyA6ICc/bGFuZz1wdCcpICsgJyNvcGVuaGFuZHMiPisgJyArIFQoJ0FicmlyIE9wZW5IYW5kcyBTdHVkaW8nLCAnT3BlbiBPcGVuSGFuZHMgU3R1ZGlvJykgKyAnPC9hPicgKwogICAgICAnPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJjbXAtYnRuLXNlYyIgaWQ9ImNtcC1yZWZyZXNoIj4nICsgVCgnQXR1YWxpemFyJywgJ1JlZnJlc2gnKSArICc8L2J1dHRvbj4nICsKICAgICAgJzwvZGl2PjwvZGl2Pic7CgogICAgaWYgKHN0YXRlLmF1dGhFcnJvcikgewogICAgICBzZWMuaW5uZXJIVE1MID0gdG9wICsgJzxkaXYgY2xhc3M9ImNtcC1lbXB0eSI+PHN0cm9uZz4nICsgVCgnRmHDp2EgbG9naW4gbmEgc3VhIGNvbnRhIEdBSUEgYWNpbWEnLCAnU2lnbiBpbiB0byB5b3VyIEdBSUEgYWNjb3VudCBhYm92ZScpICsgJzwvc3Ryb25nPjxkaXYgY2xhc3M9ImNtcC1tdXRlZCIgc3R5bGU9Im1hcmdpbi10b3A6NnB4OyI+JyArIFQoJ1NldXMgcHJvamV0b3MsIGV4ZWN1dMOhdmVpcyAuZXhlIGUgdsOtZGVvcyBjb20gQXZhdGFyIGFwYXJlY2VtIGF1dG9tYXRpY2FtZW50ZSBhcXVpIGNvbSBpc29sYW1lbnRvIHBvciB1c3XDoXJpby4nLCAnWW91ciBwcm9qZWN0cywgLmV4ZSBleGVjdXRhYmxlcyBhbmQgQXZhdGFyIHZpZGVvcyBhcHBlYXIgYXV0b21hdGljYWxseSBoZXJlIHdpdGggc3RyaWN0IHBlci11c2VyIGlzb2xhdGlvbi4nKSArICc8L2Rpdj48L2Rpdj4nOwogICAgICBiaW5kQ29tbW9uKHNlYyk7CiAgICAgIHJldHVybjsKICAgIH0KCiAgICBpZiAoc3RhdGUuc2VsZWN0ZWQpIHsgcmVuZGVyRGV0YWlsKHNlYywgdG9wLCBzdGF0ZS5zZWxlY3RlZCk7IHJldHVybjsgfQoKICAgIGlmICghc3RhdGUucnVucy5sZW5ndGgpIHsKICAgICAgc2VjLmlubmVySFRNTCA9IHRvcCArICc8ZGl2IGNsYXNzPSJjbXAtZW1wdHkiPjxzdHJvbmc+JyArIFQoJ1ZvY8OqIGFpbmRhIG7Do28gZ2Vyb3UgcHJvamV0b3Mgbm8gT3BlbkhhbmRzJywgJ1lvdSBoYXZlIG5vdCBnZW5lcmF0ZWQgYW55IE9wZW5IYW5kcyBwcm9qZWN0cyB5ZXQnKSArICc8L3N0cm9uZz48ZGl2IGNsYXNzPSJjbXAtbXV0ZWQiIHN0eWxlPSJtYXJnaW46NnB4IDAgMTJweDsiPicgKyBUKCdDcmllIHVtIGFwcCAoLmV4ZSkgb3UgdsOtZGVvIGNvbSBBdmF0YXIgbmEgUGFuZG9yYSBPbmUgZSBlbGUgYXBhcmVjZXLDoSBhcXVpIGF1dG9tYXRpY2FtZW50ZS4nLCAnQ3JlYXRlIGFuIGFwcCAoLmV4ZSkgb3IgQXZhdGFyIHZpZGVvIGluIFBhbmRvcmEgT25lIGFuZCBpdCB3aWxsIGFwcGVhciBoZXJlIGF1dG9tYXRpY2FsbHkuJykgKyAnPC9kaXY+PGEgY2xhc3M9ImNtcC1idG4iIGhyZWY9Ii9wYW5kb3JhLW9uZScgKyAoaXNFbigpID8gJz9sYW5nPWVuJyA6ICc/bGFuZz1wdCcpICsgJyNvcGVuaGFuZHMiPicgKyBUKCdBYnJpciBPcGVuSGFuZHMgbmEgUGFuZG9yYSBPbmUnLCAnT3BlbiBPcGVuSGFuZHMgaW4gUGFuZG9yYSBPbmUnKSArICc8L2E+PC9kaXY+JzsKICAgICAgYmluZENvbW1vbihzZWMpOwogICAgICByZXR1cm47CiAgICB9CgogICAgdmFyIGNhcmRzID0gc3RhdGUucnVucy5tYXAoZnVuY3Rpb24gKHIpIHsKICAgICAgdmFyIGJDbHMgPSByLnN0YXR1cyA9PT0gJ3Bhc3NlZCcgPyAnY21wLW9rJyA6ICdjbXAtZmFpbCc7CiAgICAgIHZhciBmQ250ID0gKHIuZmlsZXNfY2hhbmdlZCB8fCBbXSkubGVuZ3RoOwogICAgICB2YXIgZWkgPSByLmV4ZV9pbmZvIHx8IHt9OwogICAgICB2YXIgdmkgPSByLnZpZGVvX2luZm8gfHwge307CiAgICAgIHZhciBiYWRnZSA9IGVpLmF2YWlsYWJsZQogICAgICAgID8gKCcgPHNwYW4gY2xhc3M9ImNtcC1iYWRnZSBjbXAtZXhlIj5FWEUgwrcgJyArIGZtdEJ5dGVzKGVpLnNpemVfYnl0ZXMpICsgJzwvc3Bhbj4nKQogICAgICAgIDogKHZpLmF2YWlsYWJsZSA/ICgnIDxzcGFuIGNsYXNzPSJjbXAtYmFkZ2UgY21wLXZpZCI+8J+OrCAnICsgZXNjKHZpLmFzcGVjdCB8fCAnOToxNicpICsgJyDCtyAnICsgZXNjKHZpLmR1cmF0aW9uX3NlYyB8fCAwKSArICdzPC9zcGFuPicpIDogJycpOwogICAgICB2YXIgdGh1bWJIdG1sID0gJyc7CiAgICAgIGlmIChyLmtpbmQgPT09ICd2aWRlbycpIHsKICAgICAgICB0aHVtYkh0bWwgPSAnPGRpdiBjbGFzcz0iY21wLXRodW1iLXdyYXAiPicgKwogICAgICAgICAgKHZpLnRodW1iX3VybAogICAgICAgICAgICA/ICc8aW1nIGNsYXNzPSJjbXAtdGh1bWItaW1nIiBzcmM9IicgKyBlc2ModmkudGh1bWJfdXJsKSArICciIGFsdD0iJyArIGVzYyhyLnByb2plY3QpICsgJyIgbG9hZGluZz0ibGF6eSI+JwogICAgICAgICAgICA6ICc8ZGl2IGNsYXNzPSJjbXAtbXV0ZWQiPvCfjqwgTVA0IMK3IEF6dXJlIEExMDwvZGl2PicpICsKICAgICAgICAgICh2aS5hdmFpbGFibGUgPyAnPHNwYW4gY2xhc3M9ImNtcC10aHVtYi1waWxsIj4nICsgZXNjKHZpLnJlc29sdXRpb24gfHwgJycpICsgJyDCtyAnICsgZm10Qnl0ZXModmkuc2l6ZV9ieXRlcykgKyAnPC9zcGFuPicgOiAnJykgKwogICAgICAgICAgJzwvZGl2Pic7CiAgICAgIH0KICAgICAgdmFyIHNoYVNob3J0ID0gZWkuc2hhMjU2ID8gKCcgwrcgc2hhMjU2OiA8Y29kZT4nICsgZXNjKGVpLnNoYTI1Ni5zbGljZSgwLCAxMikpICsgJzwvY29kZT4nKSA6ICcnOwogICAgICB2YXIgYWN0aW9ucyA9IHIua2luZCA9PT0gJ3ZpZGVvJwogICAgICAgID8gKCc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tdmlkIiBkYXRhLWNtcC1vcGVuPSInICsgZXNjKHIucnVuX2lkKSArICciPuKWtiAnICsgVCgnQXNzaXN0aXIgcHLDqXZpYScsICdXYXRjaCBwcmV2aWV3JykgKyAnPC9idXR0b24+JyArCiAgICAgICAgICAgKHZpLmF2YWlsYWJsZSA/ICc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tZXhlIiBkYXRhLWNtcC1tcDQ9IicgKyBlc2Moci5ydW5faWQpICsgJyI+4qyHICcgKyBUKCdCYWl4YXIgTVA0JywgJ0Rvd25sb2FkIE1QNCcpICsgJzwvYnV0dG9uPicgOiAnJykpCiAgICAgICAgOiAoKGVpLmF2YWlsYWJsZSA/ICc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tZXhlIiBkYXRhLWNtcC1leGU9IicgKyBlc2Moci5ydW5faWQpICsgJyI+4qyHICcgKyBUKCdCYWl4YXIgZXhlY3V0w6F2ZWwgKC5leGUpJywgJ0Rvd25sb2FkIC5leGUnKSArICc8L2J1dHRvbj4nIDogJycpICsKICAgICAgICAgICAnPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSInICsgKGVpLmF2YWlsYWJsZSA/ICdjbXAtYnRuLXNlYycgOiAnY21wLWJ0bicpICsgJyIgZGF0YS1jbXAtb3Blbj0iJyArIGVzYyhyLnJ1bl9pZCkgKyAnIj4nICsgVCgnQ8OzZGlnby1mb250ZSAmIERldGFsaGVzJywgJ1NvdXJjZSAmIERldGFpbHMnKSArICc8L2J1dHRvbj4nICsKICAgICAgICAgICAnPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJjbXAtYnRuLXNlYyIgZGF0YS1jbXAtemlwPSInICsgZXNjKHIucnVuX2lkKSArICciPicgKyBUKCdCYWl4YXIgWklQJywgJ0Rvd25sb2FkIFpJUCcpICsgJzwvYnV0dG9uPicpOwogICAgICByZXR1cm4gJzxhcnRpY2xlIGNsYXNzPSJjbXAtY2FyZCI+JyArIHRodW1iSHRtbCArCiAgICAgICAgJzxkaXYgY2xhc3M9ImNtcC1yb3ciIHN0eWxlPSJqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjsiPicgKwogICAgICAgICc8ZGl2PjxzdHJvbmc+JyArIGVzYyhyLnByb2plY3QpICsgJzwvc3Ryb25nPiAnICsgYmFkZ2UgKyAnPC9kaXY+PHNwYW4gY2xhc3M9ImNtcC1iYWRnZSAnICsgYkNscyArICciPicgKyBlc2Moci5zdGF0dXMpICsgJzwvc3Bhbj48L2Rpdj4nICsKICAgICAgICAnPGRpdiBjbGFzcz0iY21wLW11dGVkIj4nICsgZXNjKGZtdERhdGUoci5hdCkpICsgJyDCtyA8Y29kZT4nICsgZXNjKHIubW9kZWwgfHwgJ+KAlCcpICsgJzwvY29kZT4gwrcgJyArIGZDbnQgKyAnICcgKyBUKCdhcnF1aXZvKHMpJywgJ2ZpbGUocyknKSArIHNoYVNob3J0ICsgJzwvZGl2PicgKwogICAgICAgICc8ZGl2IGNsYXNzPSJjbXAtcm93IiBzdHlsZT0ibWFyZ2luLXRvcDphdXRvOyI+JyArIGFjdGlvbnMgKyAnPC9kaXY+PC9hcnRpY2xlPic7CiAgICB9KS5qb2luKCcnKTsKCiAgICBzZWMuaW5uZXJIVE1MID0gdG9wICsgJzxkaXYgY2xhc3M9ImNtcC1ncmlkIj4nICsgY2FyZHMgKyAnPC9kaXY+JzsKICAgIGJpbmRDb21tb24oc2VjKTsKICAgIHNlYy5xdWVyeVNlbGVjdG9yQWxsKCdbZGF0YS1jbXAtZXhlXScpLmZvckVhY2goZnVuY3Rpb24gKGIpIHsgYi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGZ1bmN0aW9uICgpIHsgZG93bmxvYWRFeGUoYi5nZXRBdHRyaWJ1dGUoJ2RhdGEtY21wLWV4ZScpKTsgfSk7IH0pOwogICAgc2VjLnF1ZXJ5U2VsZWN0b3JBbGwoJ1tkYXRhLWNtcC1tcDRdJykuZm9yRWFjaChmdW5jdGlvbiAoYikgeyBiLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBkb3dubG9hZFZpZGVvKGIuZ2V0QXR0cmlidXRlKCdkYXRhLWNtcC1tcDQnKSwgZmFsc2UpOyB9KTsgfSk7CiAgICBzZWMucXVlcnlTZWxlY3RvckFsbCgnW2RhdGEtY21wLW9wZW5dJykuZm9yRWFjaChmdW5jdGlvbiAoYikgeyBiLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBvcGVuRGV0YWlsKGIuZ2V0QXR0cmlidXRlKCdkYXRhLWNtcC1vcGVuJykpOyB9KTsgfSk7CiAgICBzZWMucXVlcnlTZWxlY3RvckFsbCgnW2RhdGEtY21wLXppcF0nKS5mb3JFYWNoKGZ1bmN0aW9uIChiKSB7IGIuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBmdW5jdGlvbiAoKSB7IGRvd25sb2FkWmlwKGIuZ2V0QXR0cmlidXRlKCdkYXRhLWNtcC16aXAnKSk7IH0pOyB9KTsKICB9CgogIGZ1bmN0aW9uIHJlbmRlckRldGFpbChzZWMsIHRvcCwgcikgewogICAgdmFyIGZpbGVzID0gKHIuZmlsZXNfbWV0YSAmJiByLmZpbGVzX21ldGEubGVuZ3RoKSA/IHIuZmlsZXNfbWV0YSA6IChyLmZpbGVzX2NoYW5nZWQgfHwgW10pLm1hcChmdW5jdGlvbiAocCkgeyByZXR1cm4geyBwYXRoOiBwLCBzaXplX2J5dGVzOiAwIH07IH0pOwogICAgdmFyIGVpID0gci5leGVfaW5mbzsKICAgIHZhciB2aSA9IHIudmlkZW9faW5mbzsKICAgIHZhciBleGVIdG1sID0gKGVpICYmIGVpLmF2YWlsYWJsZSkKICAgICAgPyAnPGRpdiBjbGFzcz0iY21wLWNhcmQiIHN0eWxlPSJtYXJnaW4tdG9wOjEwcHg7Ij48ZGl2IGNsYXNzPSJjbXAtcm93IiBzdHlsZT0ianVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47Ij48ZGl2PjxzdHJvbmc+8J+WpSAnICsgVCgnRXhlY3V0w6F2ZWwgV2luZG93cyBQb3J0w6F0aWwgKC5leGUpJywgJ1BvcnRhYmxlIFdpbmRvd3MgRXhlY3V0YWJsZSAoLmV4ZSknKSArICc8L3N0cm9uZz4gPHNwYW4gY2xhc3M9ImNtcC1iYWRnZSBjbXAtZXhlIj4nICsgZm10Qnl0ZXMoZWkuc2l6ZV9ieXRlcykgKyAnPC9zcGFuPiA8c3BhbiBjbGFzcz0iY21wLWJhZGdlIGNtcC1vayI+RGVmZW5kZXI6ICcgKyBlc2MoZWkuZGVmZW5kZXJfc3RhdHVzIHx8ICdjbGVhbicpICsgJzwvc3Bhbj48L2Rpdj4nICsKICAgICAgICAnPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJjbXAtYnRuLWV4ZSIgaWQ9ImNtcC1kZXQtZXhlIj7irIcgJyArIFQoJ0JhaXhhciBleGVjdXTDoXZlbCAoLmV4ZSknLCAnRG93bmxvYWQgLmV4ZScpICsgJyAoJyArIGVzYyhlaS5maWxlbmFtZSkgKyAnKTwvYnV0dG9uPjwvZGl2PicgKwogICAgICAgICc8ZGl2IGNsYXNzPSJjbXAtbXV0ZWQiPlNIQS0yNTY6IDxjb2RlIHN0eWxlPSJ3b3JkLWJyZWFrOmJyZWFrLWFsbDsiPicgKyBlc2MoZWkuc2hhMjU2KSArICc8L2NvZGU+IDxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0iY21wLWJ0bi1zZWMiIGlkPSJjbXAtY29weS1zaGEiIHN0eWxlPSJwYWRkaW5nOjJweCA3cHg7Zm9udC1zaXplOjExcHg7Ij4nICsgVCgnQ29waWFyJywgJ0NvcHknKSArICc8L2J1dHRvbj48L2Rpdj4nICsKICAgICAgICAnPGRpdiBjbGFzcz0iY21wLXNlYy1ub3RlIj7wn5uhICcgKyBUKCdBcnF1aXZvIC5leGUgY29tcGlsYWRvIG5hIEF6dXJlIEExMCBjb20gY2hlY2tzdW0gU0hBLTI1NiBlIHZhcnJlZHVyYSBXaW5kb3dzIERlZmVuZGVyLiBBYnJlIGNvbSAyIGNsaXF1ZXMgbm8gV2luZG93cy4nLCAnV2luZG93cyAuZXhlIGJ1aWx0IG9uIEF6dXJlIEExMCB3aXRoIFNIQS0yNTYgY2hlY2tzdW0gJiBXaW5kb3dzIERlZmVuZGVyIHNjYW4uIERvdWJsZS1jbGljayByZWFkeS4nKSArICc8L2Rpdj48L2Rpdj4nCiAgICAgIDogJyc7CiAgICB2YXIgdlVybCA9IHN0YXRlLnZpZGVvRGF0YSAmJiBzdGF0ZS52aWRlb0RhdGEudmlkZW9fdXJsOwogICAgdmFyIHRVcmwgPSAoc3RhdGUudmlkZW9EYXRhICYmIHN0YXRlLnZpZGVvRGF0YS50aHVtYl91cmwpIHx8ICh2aSAmJiB2aS50aHVtYl91cmwpIHx8ICcnOwogICAgdmFyIHZpZEh0bWwgPSAodmkgJiYgdmkuYXZhaWxhYmxlKQogICAgICA/ICc8ZGl2IGNsYXNzPSJjbXAtY2FyZCIgc3R5bGU9Im1hcmdpbi10b3A6MTBweDsiPjxkaXYgY2xhc3M9ImNtcC1yb3ciIHN0eWxlPSJqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjsiPjxzdHJvbmc+8J+OrCAnICsgVCgnVsOtZGVvIGNvbSBBdmF0YXIgKEF6dXJlIEExMCknLCAnQXZhdGFyIFZpZGVvIChBenVyZSBBMTApJykgKyAnICgnICsgZXNjKHZpLmFzcGVjdCB8fCAnOToxNicpICsgJyDCtyAnICsgZXNjKHZpLnJlc29sdXRpb24pICsgJyDCtyAnICsgZXNjKHZpLmR1cmF0aW9uX3NlYykgKyAncyk8L3N0cm9uZz4nICsKICAgICAgICAnPGRpdiBjbGFzcz0iY21wLXJvdyI+PGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJjbXAtYnRuLWV4ZSIgaWQ9ImNtcC1kbC1tcDQiPuKshyAnICsgVCgnQmFpeGFyIE1QNCcsICdEb3dubG9hZCBNUDQnKSArICc8L2J1dHRvbj4nICsKICAgICAgICAodFVybCA/ICc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tc2VjIiBpZD0iY21wLWRsLXRodW1iIj7wn5a8ICcgKyBUKCdCYWl4YXIgY2FwYScsICdEb3dubG9hZCBjb3ZlcicpICsgJzwvYnV0dG9uPicgOiAnJykgKwogICAgICAgICc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tc2VjIiBpZD0iY21wLWNvcHktc2NyaXB0Ij7wn5OLICcgKyBUKCdDb3BpYXIgcm90ZWlybycsICdDb3B5IHNjcmlwdCcpICsgJzwvYnV0dG9uPjwvZGl2PjwvZGl2PicgKwogICAgICAgICc8ZGl2IGNsYXNzPSJjbXAtdmlkZW8td3JhcCI+JyArCiAgICAgICAgKHZVcmwgPyAnPHZpZGVvIGlkPSJjbXAtcGxheWVyIiBjbGFzcz0iY21wLXZpZGVvIiBjb250cm9scyBwbGF5c2lubGluZSBwcmVsb2FkPSJtZXRhZGF0YSInICsgKHRVcmwgPyAnIHBvc3Rlcj0iJyArIGVzYyh0VXJsKSArICciJyA6ICcnKSArICcgc3JjPSInICsgZXNjKHZVcmwpICsgJyI+PC92aWRlbz4nIDogJzxkaXYgY2xhc3M9ImNtcC1tdXRlZCIgc3R5bGU9InBhZGRpbmc6MjBweDsiPicgKyBUKCdDYXJyZWdhbmRvIHBsYXllciBNUDQgc2VndXJvLi4uJywgJ0xvYWRpbmcgc2VjdXJlIE1QNCBwbGF5ZXIuLi4nKSArICc8L2Rpdj4nKSArCiAgICAgICAgJzwvZGl2PjxkaXYgaWQ9ImNtcC12aWQtZXJyIiBjbGFzcz0iY21wLW11dGVkIj48L2Rpdj48L2Rpdj4nCiAgICAgIDogJyc7CiAgICB2YXIgc2hhcmVIdG1sID0gci5zaGFyZV90b2tlbgogICAgICA/ICc8ZGl2IGNsYXNzPSJjbXAtY2FyZCIgc3R5bGU9Im1hcmdpbjoxMHB4IDA7Ij48c3Ryb25nPicgKyBUKCdMaW5rIHNlZ3VybyAoc29tZW50ZSBsZWl0dXJhKTonLCAnU2VjdXJlIHJlYWQtb25seSBsaW5rOicpICsgJzwvc3Ryb25nPjxkaXYgY2xhc3M9ImNtcC1yb3ciPjxjb2RlIHN0eWxlPSJ3b3JkLWJyZWFrOmJyZWFrLWFsbDtmb250LXNpemU6MTEuNXB4OyI+aHR0cHM6Ly9nYWlhLmxhbWF5b2FpLmNvbS9hcGkvcGFuZG9yYS1vbmUvb3BlbmhhbmRzL3NoYXJlP3Rva2VuPScgKyBlc2Moci5zaGFyZV90b2tlbikgKyAnPC9jb2RlPjxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0iY21wLWJ0bi1zZWMiIGlkPSJjbXAtY29weS1zaCI+JyArIFQoJ0NvcGlhciBsaW5rJywgJ0NvcHkgbGluaycpICsgJzwvYnV0dG9uPjxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0iY21wLWJ0bi1kYW5nZXIiIGlkPSJjbXAtcmV2LXNoIj4nICsgVCgnUmV2b2dhcicsICdSZXZva2UnKSArICc8L2J1dHRvbj48L2Rpdj48L2Rpdj4nCiAgICAgIDogJyc7CiAgICB2YXIgcHJldkh0bWwgPSBzdGF0ZS5wcmV2aWV3CiAgICAgID8gJzxkaXYgY2xhc3M9ImNtcC1jYXJkIiBzdHlsZT0ibWFyZ2luLXRvcDoxMHB4OyI+PGRpdiBjbGFzcz0iY21wLXJvdyIgc3R5bGU9Imp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOyI+PHN0cm9uZz4nICsgZXNjKHN0YXRlLnByZXZpZXcucGF0aCkgKyAnIDxzcGFuIGNsYXNzPSJjbXAtbXV0ZWQiPignICsgZm10Qnl0ZXMoc3RhdGUucHJldmlldy5zaXplX2J5dGVzKSArICcpPC9zcGFuPjwvc3Ryb25nPjxkaXYgY2xhc3M9ImNtcC1yb3ciPjxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0iY21wLWJ0bi1zZWMiIGlkPSJjbXAtY29weS1mIj4nICsgVCgnQ29waWFyJywgJ0NvcHknKSArICc8L2J1dHRvbj48YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tc2VjIiBpZD0iY21wLWRsLWYiPicgKyBUKCdCYWl4YXIgYXJxdWl2bycsICdEb3dubG9hZCBmaWxlJykgKyAnPC9idXR0b24+PC9kaXY+PC9kaXY+PHByZSBjbGFzcz0iY21wLWNvZGUiPjxjb2RlPicgKyBlc2Moc3RhdGUucHJldmlldy5jb250ZW50IHx8ICcnKSArICc8L2NvZGU+PC9wcmU+PC9kaXY+JwogICAgICA6ICcnOwoKICAgIHNlYy5pbm5lckhUTUwgPSB0b3AgKwogICAgICAnPGRpdiBjbGFzcz0iY21wLXJvdyIgc3R5bGU9Imp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuO21hcmdpbi1ib3R0b206MTBweDsiPjxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0iY21wLWJ0bi1zZWMiIGlkPSJjbXAtYmFjayI+4oaQICcgKyBUKCdWb2x0YXIgcGFyYSBNZXVzIFByb2pldG9zJywgJ0JhY2sgdG8gTXkgUHJvamVjdHMnKSArICc8L2J1dHRvbj48c3BhbiBjbGFzcz0iY21wLWJhZGdlICcgKyAoci5zdGF0dXMgPT09ICdwYXNzZWQnID8gJ2NtcC1vaycgOiAnY21wLWZhaWwnKSArICciPicgKyBlc2Moci5zdGF0dXMpICsgJzwvc3Bhbj48L2Rpdj4nICsKICAgICAgJzxkaXYgY2xhc3M9ImNtcC1jYXJkIj48ZGl2IHN0eWxlPSJmb250LXdlaWdodDo3MDA7Zm9udC1zaXplOjE1cHg7Ij4nICsgZXNjKHIucHJvamVjdCkgKyAnPC9kaXY+JyArCiAgICAgICc8ZGl2IGNsYXNzPSJjbXAtbXV0ZWQiPicgKyBlc2MoZm10RGF0ZShyLmF0KSkgKyAnIMK3ICcgKyBlc2Moci5tb2RlbCB8fCAn4oCUJykgKyAoci5naXRfY29tbWl0ID8gKCcgwrcgY29tbWl0IDxjb2RlPicgKyBlc2Moci5naXRfY29tbWl0KSArICc8L2NvZGU+JykgOiAnJykgKyAnPC9kaXY+JyArCiAgICAgICc8ZGl2PjxzdHJvbmc+JyArIFQoJ1BlZGlkbzonLCAnUHJvbXB0OicpICsgJzwvc3Ryb25nPiAnICsgZXNjKHIucHJvbXB0IHx8ICfigJQnKSArICc8L2Rpdj4nICsKICAgICAgJzxkaXYgY2xhc3M9ImNtcC1yb3ciPicgKwogICAgICAoci5raW5kICE9PSAndmlkZW8nID8gJzxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0iY21wLWJ0bi1zZWMiIGlkPSJjbXAtZGV0LXppcCI+8J+TpiAnICsgVCgnQmFpeGFyIFpJUCAoY8OzZGlnbyknLCAnRG93bmxvYWQgWklQIChjb2RlKScpICsgJzwvYnV0dG9uPicgOiAnJykgKwogICAgICAnPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJjbXAtYnRuLXNlYyIgaWQ9ImNtcC1kZXQtc2giPicgKyBUKCdDb21wYXJ0aWxoYXIgbGluaycsICdTaGFyZSBsaW5rJykgKyAnPC9idXR0b24+JyArCiAgICAgICc8YSBjbGFzcz0iY21wLWJ0bi1zZWMiIGhyZWY9Ii9wYW5kb3JhLW9uZScgKyAoaXNFbigpID8gJz9sYW5nPWVuJyA6ICc/bGFuZz1wdCcpICsgJyNvcGVuaGFuZHMiPicgKyBUKCdHZXJhciBub3ZhIHZlcnPDo28nLCAnTmV3IHZlcnNpb24nKSArICc8L2E+JyArCiAgICAgICc8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tc2VjIiBpZD0iY21wLWRldC1hcmNoIj4nICsgVCgnQXJxdWl2YXInLCAnQXJjaGl2ZScpICsgJzwvYnV0dG9uPicgKwogICAgICAnPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJjbXAtYnRuLWRhbmdlciIgaWQ9ImNtcC1kZXQtZGVsIj4nICsgVCgnRXhjbHVpcicsICdEZWxldGUnKSArICc8L2J1dHRvbj4nICsKICAgICAgJzwvZGl2PjwvZGl2PicgKyBleGVIdG1sICsgdmlkSHRtbCArIHNoYXJlSHRtbCArCiAgICAgICc8ZGl2IGNsYXNzPSJjbXAtY2FyZCIgc3R5bGU9Im1hcmdpbi10b3A6MTBweDsiPjxzdHJvbmc+JyArIChyLmtpbmQgPT09ICd2aWRlbycgPyBUKCdSb3RlaXJvICYgTWV0YWRhZG9zJywgJ1NjcmlwdCAmIE1ldGFkYXRhJykgOiBUKCdDw7NkaWdvLWZvbnRlICYgQXJxdWl2b3MnLCAnU291cmNlIENvZGUgJiBGaWxlcycpKSArICcgKCcgKyBmaWxlcy5sZW5ndGggKyAnKTo8L3N0cm9uZz4nICsKICAgICAgZmlsZXMubWFwKGZ1bmN0aW9uIChmKSB7CiAgICAgICAgcmV0dXJuICc8ZGl2IGNsYXNzPSJjbXAtcm93IiBzdHlsZT0ianVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47cGFkZGluZzo2cHggMDtib3JkZXItYm90dG9tOjFweCBzb2xpZCByZ2JhKDE0OCwxNjMsMTg0LC4yKTsiPjxzcGFuPjxjb2RlPicgKyBlc2MoZi5wYXRoKSArICc8L2NvZGU+IDxzcGFuIGNsYXNzPSJjbXAtbXV0ZWQiPicgKyAoZi5zaXplX2J5dGVzID8gJygnICsgZm10Qnl0ZXMoZi5zaXplX2J5dGVzKSArICcpJyA6ICcnKSArICc8L3NwYW4+PC9zcGFuPjxkaXYgY2xhc3M9ImNtcC1yb3ciPjxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0iY21wLWJ0bi1zZWMiIGRhdGEtY21wLXA9IicgKyBlc2MoZi5wYXRoKSArICciPicgKyBUKCdQcsOpdmlhJywgJ1ByZXZpZXcnKSArICc8L2J1dHRvbj48YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9ImNtcC1idG4tc2VjIiBkYXRhLWNtcC1kPSInICsgZXNjKGYucGF0aCkgKyAnIj4nICsgVCgnQmFpeGFyJywgJ0Rvd25sb2FkJykgKyAnPC9idXR0b24+PC9kaXY+PC9kaXY+JzsKICAgICAgfSkuam9pbignJykgKyAnPC9kaXY+JyArIHByZXZIdG1sOwoKICAgIGJpbmRDb21tb24oc2VjKTsKICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtYmFjaycpLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBzdGF0ZS5zZWxlY3RlZCA9IG51bGw7IHN0YXRlLnByZXZpZXcgPSBudWxsOyBzdGF0ZS52aWRlb0RhdGEgPSBudWxsOyByZW5kZXIoKTsgfSk7CiAgICB2YXIgYkV4ZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtZGV0LWV4ZScpOyBpZiAoYkV4ZSkgYkV4ZS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGZ1bmN0aW9uICgpIHsgZG93bmxvYWRFeGUoci5ydW5faWQpOyB9KTsKICAgIHZhciBiU2hhID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2NtcC1jb3B5LXNoYScpOyBpZiAoYlNoYSAmJiBlaSkgYlNoYS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGZ1bmN0aW9uICgpIHsgY29weVRleHQoZWkuc2hhMjU2IHx8ICcnLCBiU2hhKTsgfSk7CiAgICB2YXIgYk1wNCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtZGwtbXA0Jyk7IGlmIChiTXA0KSBiTXA0LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBkb3dubG9hZFZpZGVvKHIucnVuX2lkLCBmYWxzZSk7IH0pOwogICAgdmFyIGJUaCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtZGwtdGh1bWInKTsgaWYgKGJUaCkgYlRoLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBkb3dubG9hZFZpZGVvKHIucnVuX2lkLCB0cnVlKTsgfSk7CiAgICB2YXIgYkNzMiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtY29weS1zY3JpcHQnKTsKICAgIGlmIChiQ3MyKSBiQ3MyLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgewogICAgICBhcGkoJy9hcGkvcGFuZG9yYS1vbmUvb3BlbmhhbmRzL2FjdGlvbicsICdQT1NUJywgeyBhY3Rpb246ICdmaWxlJywgcnVuX2lkOiByLnJ1bl9pZCwgcGF0aDogJ3JvdGVpcm8udHh0JyB9KS50aGVuKGZ1bmN0aW9uIChmcikgewogICAgICAgIGlmIChmci5vayAmJiBmci5kLmZpbGUpIGNvcHlUZXh0KGZyLmQuZmlsZS5jb250ZW50IHx8IHIucHJvbXB0IHx8ICcnLCBiQ3MyKTsKICAgICAgICBlbHNlIGNvcHlUZXh0KHIucHJvbXB0IHx8ICcnLCBiQ3MyKTsKICAgICAgfSk7CiAgICB9KTsKICAgIHZhciBwbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtcGxheWVyJyk7CiAgICBpZiAocGwpIHBsLmFkZEV2ZW50TGlzdGVuZXIoJ2Vycm9yJywgZnVuY3Rpb24gKCkgewogICAgICB2YXIgZWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnY21wLXZpZC1lcnInKTsKICAgICAgaWYgKGVsKSBlbC50ZXh0Q29udGVudCA9IFQoJ1Byw6l2aWEgaW5kaXNwb27DrXZlbCBuZXN0ZSBuYXZlZ2Fkb3IuIFVzZSAiQmFpeGFyIE1QNCIgYWNpbWEuJywgJ1ByZXZpZXcgdW5hdmFpbGFibGUgaW4gdGhpcyBicm93c2VyLiBVc2UgIkRvd25sb2FkIE1QNCIgYWJvdmUuJyk7CiAgICB9KTsKICAgIHZhciBiWmlwID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2NtcC1kZXQtemlwJyk7IGlmIChiWmlwKSBiWmlwLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBkb3dubG9hZFppcChyLnJ1bl9pZCk7IH0pOwogICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2NtcC1kZXQtc2gnKS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGZ1bmN0aW9uICgpIHsKICAgICAgYXBpKCcvYXBpL3BhbmRvcmEtb25lL29wZW5oYW5kcy9hY3Rpb24nLCAnUE9TVCcsIHsgYWN0aW9uOiAnc2hhcmUnLCBydW5faWQ6IHIucnVuX2lkIH0pLnRoZW4oZnVuY3Rpb24gKHJlcykgewogICAgICAgIGlmIChyZXMub2sgJiYgcmVzLmQuc2hhcmUpIHsgc3RhdGUuc2VsZWN0ZWQuc2hhcmVfdG9rZW4gPSByZXMuZC5zaGFyZS5zaGFyZV90b2tlbjsgcmVuZGVyKCk7IH0KICAgICAgfSk7CiAgICB9KTsKICAgIHZhciBiQ3MgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnY21wLWNvcHktc2gnKTsgaWYgKGJDcykgYkNzLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBjb3B5VGV4dCgnaHR0cHM6Ly9nYWlhLmxhbWF5b2FpLmNvbS9hcGkvcGFuZG9yYS1vbmUvb3BlbmhhbmRzL3NoYXJlP3Rva2VuPScgKyByLnNoYXJlX3Rva2VuLCBiQ3MpOyB9KTsKICAgIHZhciBiUnMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnY21wLXJldi1zaCcpOyBpZiAoYlJzKSBiUnMuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBmdW5jdGlvbiAoKSB7CiAgICAgIGFwaSgnL2FwaS9wYW5kb3JhLW9uZS9vcGVuaGFuZHMvYWN0aW9uJywgJ1BPU1QnLCB7IGFjdGlvbjogJ3Vuc2hhcmUnLCBydW5faWQ6IHIucnVuX2lkIH0pLnRoZW4oZnVuY3Rpb24gKHJlcykgewogICAgICAgIGlmIChyZXMub2spIHsgc3RhdGUuc2VsZWN0ZWQuc2hhcmVfdG9rZW4gPSBudWxsOyByZW5kZXIoKTsgfQogICAgICB9KTsKICAgIH0pOwogICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2NtcC1kZXQtYXJjaCcpLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgewogICAgICBhcGkoJy9hcGkvcGFuZG9yYS1vbmUvb3BlbmhhbmRzL2FjdGlvbicsICdQT1NUJywgeyBhY3Rpb246ICdhcmNoaXZlJywgcnVuX2lkOiByLnJ1bl9pZCB9KS50aGVuKGZ1bmN0aW9uIChyZXMpIHsKICAgICAgICBpZiAocmVzLm9rKSB7IHN0YXRlLnNlbGVjdGVkID0gbnVsbDsgc3RhdGUucHJldmlldyA9IG51bGw7IGxvYWQoKTsgfQogICAgICB9KTsKICAgIH0pOwogICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2NtcC1kZXQtZGVsJykuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBmdW5jdGlvbiAoKSB7CiAgICAgIGlmICghY29uZmlybShUKCdFeGNsdWlyIGVzdGUgcHJvamV0byBwZXJtYW5lbnRlbWVudGU/JywgJ0RlbGV0ZSB0aGlzIHByb2plY3QgcGVybWFuZW50bHk/JykpKSByZXR1cm47CiAgICAgIGFwaSgnL2FwaS9wYW5kb3JhLW9uZS9vcGVuaGFuZHMvYWN0aW9uJywgJ1BPU1QnLCB7IGFjdGlvbjogJ2RlbGV0ZScsIHJ1bl9pZDogci5ydW5faWQgfSkudGhlbihmdW5jdGlvbiAocmVzKSB7CiAgICAgICAgaWYgKHJlcy5vaykgeyBzdGF0ZS5zZWxlY3RlZCA9IG51bGw7IHN0YXRlLnByZXZpZXcgPSBudWxsOyBsb2FkKCk7IH0KICAgICAgfSk7CiAgICB9KTsKICAgIHNlYy5xdWVyeVNlbGVjdG9yQWxsKCdbZGF0YS1jbXAtcF0nKS5mb3JFYWNoKGZ1bmN0aW9uIChiKSB7IGIuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBmdW5jdGlvbiAoKSB7IG9wZW5GaWxlKHIucnVuX2lkLCBiLmdldEF0dHJpYnV0ZSgnZGF0YS1jbXAtcCcpLCBmYWxzZSk7IH0pOyB9KTsKICAgIHNlYy5xdWVyeVNlbGVjdG9yQWxsKCdbZGF0YS1jbXAtZF0nKS5mb3JFYWNoKGZ1bmN0aW9uIChiKSB7IGIuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBmdW5jdGlvbiAoKSB7IG9wZW5GaWxlKHIucnVuX2lkLCBiLmdldEF0dHJpYnV0ZSgnZGF0YS1jbXAtZCcpLCB0cnVlKTsgfSk7IH0pOwogICAgdmFyIGJDZiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtY29weS1mJyk7IGlmIChiQ2YgJiYgc3RhdGUucHJldmlldykgYkNmLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgZnVuY3Rpb24gKCkgeyBjb3B5VGV4dChzdGF0ZS5wcmV2aWV3LmNvbnRlbnQgfHwgJycsIGJDZik7IH0pOwogICAgdmFyIGJEZiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbXAtZGwtZicpOyBpZiAoYkRmICYmIHN0YXRlLnByZXZpZXcpIGJEZi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGZ1bmN0aW9uICgpIHsgdHJpZ2dlckJsb2Ioc3RhdGUucHJldmlldy5jb250ZW50IHx8ICcnLCBzdGF0ZS5wcmV2aWV3LnBhdGguc3BsaXQoJy8nKS5wb3AoKSwgJ3RleHQvcGxhaW47Y2hhcnNldD11dGYtOCcpOyB9KTsKICB9CgogIGZ1bmN0aW9uIGJpbmRDb21tb24oc2VjKSB7IHZhciBiUmVmID0gc2VjLnF1ZXJ5U2VsZWN0b3IoJyNjbXAtcmVmcmVzaCcpOyBpZiAoYlJlZikgYlJlZi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIGxvYWQpOyB9CiAgZnVuY3Rpb24gb3BlbkRldGFpbChyaWQpIHsKICAgIGFwaSgnL2FwaS9wYW5kb3JhLW9uZS9vcGVuaGFuZHMvYWN0aW9uJywgJ1BPU1QnLCB7IGFjdGlvbjogJ2RldGFpbCcsIHJ1bl9pZDogcmlkIH0pLnRoZW4oZnVuY3Rpb24gKHJlcykgewogICAgICBpZiAoIXJlcy5vaykgcmV0dXJuOwogICAgICBzdGF0ZS5zZWxlY3RlZCA9IHJlcy5kLnJ1bjsgc3RhdGUucHJldmlldyA9IG51bGw7IHN0YXRlLnZpZGVvRGF0YSA9IG51bGw7IHJlbmRlcigpOwogICAgICBpZiAoc3RhdGUuc2VsZWN0ZWQudmlkZW9faW5mbyAmJiBzdGF0ZS5zZWxlY3RlZC52aWRlb19pbmZvLmF2YWlsYWJsZSkgewogICAgICAgIGFwaSgnL2FwaS9wYW5kb3JhLW9uZS9vcGVuaGFuZHMvYWN0aW9uJywgJ1BPU1QnLCB7IGFjdGlvbjogJ3ZpZGVvJywgcnVuX2lkOiByaWQgfSkudGhlbihmdW5jdGlvbiAodnIpIHsKICAgICAgICAgIGlmICh2ci5vayAmJiB2ci5kLnZpZGVvX3VybCkgeyBzdGF0ZS52aWRlb0RhdGEgPSB2ci5kOyByZW5kZXIoKTsgfQogICAgICAgIH0pOwogICAgICB9CiAgICAgIHZhciBmMCA9IChzdGF0ZS5zZWxlY3RlZC5maWxlc19jaGFuZ2VkIHx8IFtdKVswXTsKICAgICAgaWYgKGYwICYmICFzdGF0ZS5zZWxlY3RlZC5leHBpcmVkKSBvcGVuRmlsZShyaWQsIGYwLCBmYWxzZSk7CiAgICB9KTsKICB9CiAgZnVuY3Rpb24gb3BlbkZpbGUocmlkLCBwLCBkbCkgewogICAgYXBpKCcvYXBpL3BhbmRvcmEtb25lL29wZW5oYW5kcy9hY3Rpb24nLCAnUE9TVCcsIHsgYWN0aW9uOiAnZmlsZScsIHJ1bl9pZDogcmlkLCBwYXRoOiBwIH0pLnRoZW4oZnVuY3Rpb24gKHJlcykgewogICAgICBpZiAoIXJlcy5vaykgcmV0dXJuOwogICAgICBzdGF0ZS5wcmV2aWV3ID0gcmVzLmQuZmlsZTsKICAgICAgaWYgKGRsKSB0cmlnZ2VyQmxvYihzdGF0ZS5wcmV2aWV3LmNvbnRlbnQgfHwgJycsIHAuc3BsaXQoJy8nKS5wb3AoKSwgJ3RleHQvcGxhaW47Y2hhcnNldD11dGYtOCcpOwogICAgICByZW5kZXIoKTsKICAgIH0pOwogIH0KICBmdW5jdGlvbiBkb3dubG9hZFppcChyaWQpIHsKICAgIGFwaSgnL2FwaS9wYW5kb3JhLW9uZS9vcGVuaGFuZHMvYWN0aW9uJywgJ1BPU1QnLCB7IGFjdGlvbjogJ3ppcCcsIHJ1bl9pZDogcmlkIH0pLnRoZW4oZnVuY3Rpb24gKHJlcykgewogICAgICBpZiAocmVzLm9rICYmIHJlcy5kLnppcF9iNjQpIHRyaWdnZXJCbG9iKGI2NFRvQnl0ZXMocmVzLmQuemlwX2I2NCksIHJlcy5kLmZpbGVuYW1lIHx8ICdwcm9qZXRvLnppcCcsICdhcHBsaWNhdGlvbi96aXAnKTsKICAgIH0pOwogIH0KICBmdW5jdGlvbiBsb2FkKCkgewogICAgYXBpKCcvYXBpL3BhbmRvcmEtb25lL29wZW5oYW5kcy9ydW5zJywgJ0dFVCcpLnRoZW4oZnVuY3Rpb24gKHJlcykgewogICAgICBpZiAoIXJlcy5vaykgeyBzdGF0ZS5hdXRoRXJyb3IgPSB0cnVlOyByZW5kZXIoKTsgcmV0dXJuOyB9CiAgICAgIHN0YXRlLmF1dGhFcnJvciA9IGZhbHNlOwogICAgICBzdGF0ZS5ydW5zID0gKHJlcy5kICYmIHJlcy5kLnJ1bnMpIHx8IFtdOwogICAgICBzdGF0ZS5xdW90YSA9IChyZXMuZCAmJiByZXMuZC5xdW90YSkgfHwgbnVsbDsKICAgICAgcmVuZGVyKCk7CiAgICB9KS5jYXRjaChmdW5jdGlvbiAoKSB7IHN0YXRlLmF1dGhFcnJvciA9IHRydWU7IHJlbmRlcigpOyB9KTsKICB9CiAgZnVuY3Rpb24gbW91bnQoKSB7CiAgICBpZiAoZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhaWEtY2xpZW50LW15LXByb2plY3RzJykpIHJldHVybjsKICAgIGluamVjdENzcygpOwogICAgdmFyIHNlYyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3NlY3Rpb24nKTsKICAgIHNlYy5pZCA9ICdnYWlhLWNsaWVudC1teS1wcm9qZWN0cyc7CiAgICBzZWMuc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgVCgnTWV1cyBQcm9qZXRvcyAvIEFycXVpdm9zIEdlcmFkb3MnLCAnTXkgUHJvamVjdHMgLyBHZW5lcmF0ZWQgRmlsZXMnKSk7CiAgICB2YXIgYW5jaG9yID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dwYzItY2xpZW50ZScpIHx8IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ21haW4nKSB8fCBkb2N1bWVudC5ib2R5OwogICAgaWYgKGFuY2hvci5pZCA9PT0gJ2dwYzItY2xpZW50ZScgJiYgYW5jaG9yLnBhcmVudE5vZGUpIGFuY2hvci5wYXJlbnROb2RlLmluc2VydEJlZm9yZShzZWMsIGFuY2hvci5uZXh0U2libGluZyk7CiAgICBlbHNlIGlmIChhbmNob3IudGFnTmFtZSA9PT0gJ01BSU4nKSBhbmNob3IuYXBwZW5kQ2hpbGQoc2VjKTsKICAgIGVsc2UgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChzZWMpOwogICAgbG9hZCgpOwogIH0KICBpZiAoZG9jdW1lbnQucmVhZHlTdGF0ZSA9PT0gJ2xvYWRpbmcnKSBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdET01Db250ZW50TG9hZGVkJywgZnVuY3Rpb24gKCkgeyBzZXRUaW1lb3V0KG1vdW50LCAyNTApOyB9LCB7IG9uY2U6IHRydWUgfSk7CiAgZWxzZSBzZXRUaW1lb3V0KG1vdW50LCAyNTApOwp9KSgpOwo="
_O2_STYLE = """<style id="gaia-onda2-global">
body.has-inline-lang #gaia-seletor-unico,
body.has-inline-lang .gaia-lang-selector,
.gaia-lang-selector { display: none !important; }
header nav, .topbar-actions, .topbar-right, .tx-nav { display: flex; align-items: center; gap: 0.75rem; flex-shrink: 0; }
header nav a, header nav button, .topbar-actions > *, .tx-nav > * { white-space: nowrap; flex-shrink: 0; }
main { padding-bottom: 108px !important; }
.hero { padding-top: 26px !important; padding-bottom: 20px !important; }
.grid.plans { align-items: stretch !important; padding-top: 20px !important; }
.grid.plans > article, .grid.plans > .card { position: relative !important; overflow: visible !important; display: flex !important; flex-direction: column !important; }
article[data-sku="pro"], .card.featured, .tx-card-featured { border-color: rgba(250, 204, 21, 0.76) !important; box-shadow: 0 0 24px rgba(250, 204, 21, 0.14) !important; }
article[data-sku="pro"] .badge, .card.featured .badge, .gaia-featured-badge {
  position: absolute !important; top: -12px !important; left: 50% !important; transform: translateX(-50%) !important;
  white-space: nowrap !important; z-index: 4 !important; margin: 0 !important;
}
.gaia-svc-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 20px; }
.gaia-svc-tab { padding: 8px 14px; border-radius: 999px; font-weight: 700; font-size: 0.85rem; cursor: pointer; }
#lgpd-section { clear: both !important; position: relative !important; z-index: 1 !important; margin-top: 28px !important; }
a[href*="wa.me"], .whatsapp-float, #gaia-whatsapp-float { bottom: 14px !important; right: 14px !important; }
@media (max-width: 720px) {
  .tx-header { position: static !important; }
  table { display: block !important; overflow-x: auto !important; -webkit-overflow-scrolling: touch !important; }
  table thead, table tbody { display: table !important; width: 100% !important; min-width: 520px !important; }
  table th, table td { white-space: nowrap !important; }
}

/* === GAIA-THEME-SYNC-V3 (Light & Dark zero vanishing text - 2026-12-20) === */
html, body, header, main, footer, section, article, aside, nav, .tx-card, .nx-panel, .card, input, select, textarea, button, a {
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
/* Dark mode explicit high-contrast defaults (when NOT light) */
html:not([data-gaia-theme="light"]):not([data-theme="light"]) .tx-btn,
html:not([data-gaia-theme="light"]):not([data-theme="light"]) .tx-card-footer a.tx-btn {
  background: #f59e0b !important; color: #0f172a !important; border-color: #f59e0b !important;
}
html:not([data-gaia-theme="light"]):not([data-theme="light"]) :is(.tx-btn.tx-btn-secondary, a.tx-btn-secondary, button.secondary, .tx-theme-toggle, .gaia-google-btn, .gaia-svc-tab:not(.is-active)) {
  background: #1e293b !important; color: #f1f5f9 !important; border: 1px solid rgba(255,255,255,0.28) !important;
}
html:not([data-gaia-theme="light"]):not([data-theme="light"]) :is(.gaia-quote-cta, a.gaia-quote-cta) {
  background: transparent !important; color: #f8fafc !important; border: 1px solid rgba(245,158,11,0.72) !important;
}
html:not([data-gaia-theme="light"]):not([data-theme="light"]) .tx-cta-nav {
  background: transparent !important; color: #fbbf24 !important; border: 1px solid rgba(245,158,11,0.65) !important;
}
html:not([data-gaia-theme="light"]):not([data-theme="light"]) .tx-nav-more-menu {
  background: #0f172a !important; border-color: rgba(255,255,255,0.22) !important;
}
html:not([data-gaia-theme="light"]):not([data-theme="light"]) .tx-nav-more-menu a { color: #f1f5f9 !important; }
html:not([data-gaia-theme="light"]):not([data-theme="light"]) ::placeholder { color: #94a3b8 !important; opacity: 1 !important; }

/* Light mode explicit high-contrast overrides (supports BOTH data-gaia-theme & data-theme!) */
html[data-gaia-theme="light"], html[data-theme="light"],
html[data-gaia-theme="light"] body, html[data-theme="light"] body {
  background: #f4f7fb !important; color: #0f172a !important; color-scheme: light !important;
}
html[data-gaia-theme="light"] :is(h1,h2,h3,h4,strong,label,th,dt),
html[data-theme="light"] :is(h1,h2,h3,h4,strong,label,th,dt) { color: #0f172a !important; }
html[data-gaia-theme="light"] :is(p,small,li,td,dd,.muted,.tx-muted,.hint,.subtitle),
html[data-theme="light"] :is(p,small,li,td,dd,.muted,.tx-muted,.hint,.subtitle) { color: #334155 !important; }
html[data-gaia-theme="light"] a:not(.tx-btn):not(.cta-primary):not(.gaia-stripe-cta):not(.gaia-mp-cta):not(.gaia-google-btn):not(.cta):not(.tx-cta-nav):not([aria-current="true"]),
html[data-theme="light"] a:not(.tx-btn):not(.cta-primary):not(.gaia-stripe-cta):not(.gaia-mp-cta):not(.gaia-google-btn):not(.cta):not(.tx-cta-nav):not([aria-current="true"]) { color: #1d4ed8 !important; }
html[data-gaia-theme="light"] :is(.tx-btn, .tx-card-footer a.tx-btn, button[type="submit"]:not(.secondary)),
html[data-theme="light"] :is(.tx-btn, .tx-card-footer a.tx-btn, button[type="submit"]:not(.secondary)) {
  background: #1d4ed8 !important; color: #ffffff !important; border-color: #1d4ed8 !important;
}
html[data-gaia-theme="light"] :is(.tx-btn.tx-btn-secondary, a.tx-btn-secondary, button.secondary, a.secondary, .tx-theme-toggle, .gaia-google-btn, .gaia-svc-tab:not(.is-active), .btn-ghost),
html[data-theme="light"] :is(.tx-btn.tx-btn-secondary, a.tx-btn-secondary, button.secondary, a.secondary, .tx-theme-toggle, .gaia-google-btn, .gaia-svc-tab:not(.is-active), .btn-ghost) {
  background: #ffffff !important; color: #0f172a !important; border: 1px solid #94a3b8 !important;
}
html[data-gaia-theme="light"] :is(.gaia-quote-cta, a.gaia-quote-cta),
html[data-theme="light"] :is(.gaia-quote-cta, a.gaia-quote-cta) {
  background: #ffffff !important; color: #0f172a !important; border: 1px solid #1d4ed8 !important;
}
html[data-gaia-theme="light"] :is(.gaia-stripe-cta, a.gaia-stripe-cta, .gaia-svc-tab.is-active),
html[data-theme="light"] :is(.gaia-stripe-cta, a.gaia-stripe-cta, .gaia-svc-tab.is-active) {
  background: #f59e0b !important; color: #0f172a !important; border-color: #d97706 !important;
}
html[data-gaia-theme="light"] .tx-cta-nav,
html[data-theme="light"] .tx-cta-nav {
  background: #ffffff !important; color: #1d4ed8 !important; border: 1px solid #1d4ed8 !important;
}
html[data-gaia-theme="light"] :is(.tx-nav-more summary, .tx-nav a, header nav a),
html[data-theme="light"] :is(.tx-nav-more summary, .tx-nav a, header nav a) { color: #0f172a !important; }
html[data-gaia-theme="light"] .tx-nav-more-menu,
html[data-theme="light"] .tx-nav-more-menu {
  background: #ffffff !important; border: 1px solid #cbd5e1 !important; box-shadow: 0 12px 28px rgba(15,23,42,0.14) !important;
}
html[data-gaia-theme="light"] .tx-nav-more-menu a,
html[data-theme="light"] .tx-nav-more-menu a { color: #0f172a !important; }
html[data-gaia-theme="light"] :is(input,select,textarea),
html[data-theme="light"] :is(input,select,textarea) {
  background: #ffffff !important; color: #0f172a !important; border: 1px solid #94a3b8 !important;
}
html[data-gaia-theme="light"] ::placeholder,
html[data-theme="light"] ::placeholder { color: #64748b !important; opacity: 1 !important; }
html[data-gaia-theme="light"] :is(.tx-card,.nx-panel,.card,article[data-sku],.panel,.auth-card,.tx-legal-card),
html[data-theme="light"] :is(.tx-card,.nx-panel,.card,article[data-sku],.panel,.auth-card,.tx-legal-card) {
  background: #ffffff !important; color: #0f172a !important; border-color: #cbd5e1 !important;
}
html[data-gaia-theme="light"] :is(header,.tx-header,.topbar),
html[data-theme="light"] :is(header,.tx-header,.topbar) {
  background: rgba(255,255,255,0.96) !important; border-color: #cbd5e1 !important;
}
html[data-gaia-theme="light"] #gaia-inline-lang,
html[data-theme="light"] #gaia-inline-lang {
  background: #ffffff !important; color: #0f172a !important; border: 1px solid #94a3b8 !important;
}
html[data-gaia-theme="light"] #gaia-inline-lang a:not([aria-current="true"]),
html[data-theme="light"] #gaia-inline-lang a:not([aria-current="true"]) { color: #0f172a !important; }
html[data-gaia-theme="light"] :is(.gaia-auth-divider,.tx-auth-divider),
html[data-theme="light"] :is(.gaia-auth-divider,.tx-auth-divider) { color: #475569 !important; }
html[data-gaia-theme="light"] :is(.tx-badge,.pill),
html[data-theme="light"] :is(.tx-badge,.pill) { background: #e2e8f0 !important; color: #0f172a !important; border-color: #cbd5e1 !important; }
/* === GAIA-QA4-VISUAL-FIXES (2026-12-20): WCAG AA active pill, WhatsApp contrast, Mobile header wrap & clearance === */
html #gaia-inline-lang a[aria-current="true"],
html #gaia-inline-lang a.is-active,
html #gaia-inline-lang button[aria-pressed="true"],
html .gaia-lang-btn.is-active,
html .gaia-lang-btn[aria-pressed="true"],
html [data-gaia-lang].is-active,
html .lang-switch [aria-current="true"] {
  background: #f59e0b !important; color: #0b1120 !important; font-weight: 700 !important; border-color: #d97706 !important;
}
html a[href*="wa.me"], html a[href*="whatsapp.com"], html .whatsapp-float, html .gx-wa-float, html #gaia-whatsapp-float, html .gaia-wa-fab {
  color: #ffffff !important; background-color: #15803d !important; border-color: #166534 !important;
}
html a[href*="wa.me"] *, html a[href*="whatsapp.com"] *, html .whatsapp-float *, html .gx-wa-float *, html #gaia-whatsapp-float * {
  color: #ffffff !important;
}
@media (max-width: 640px) {
  header nav, .tx-nav, .nx-nav, .portal-nav, .gaia-header-nav {
    flex-wrap: wrap !important; row-gap: 6px !important; column-gap: 8px !important; overflow: visible !important; max-width: 100% !important;
  }
  .nx-header, .tx-header, header { overflow: visible !important; }
  header nav a, .tx-nav a, .nx-nav a, .portal-nav a { white-space: nowrap !important; }
  body { padding-bottom: 120px !important; }
  a[href*="wa.me"], .whatsapp-float, .gx-wa-float, #gaia-whatsapp-float {
    bottom: 6px !important; right: 6px !important; padding: 5px 10px !important; font-size: 11px !important; z-index: 80 !important;
  }
}

/* === GAIA-QA4B-MOBILE-DRAWER-CONTRAST === */
.mobile-drawer a, .mobile-drawer button, .mobile-drawer .drawer-link { color: #f8fafc !important; }
html[data-gaia-theme="light"] button[type="submit"]:not(.secondary),
html[data-theme="light"] button[type="submit"]:not(.secondary) {
  background: #1d4ed8 !important; color: #ffffff !important; border-color: #1d4ed8 !important;
}
html:not([data-gaia-theme="light"]):not([data-theme="light"]) button[type="submit"]:not(.secondary) {
  color: #0b1120 !important;
}
@media (max-width: 640px) {
  html body .nx-topbar, html body .nx-header { height: auto !important; max-height: none !important; min-height: 52px !important; flex-wrap: wrap !important; row-gap: 6px !important; overflow: visible !important; }
  html body .nx-topbar .nx-nav, html body .nx-nav { flex-wrap: wrap !important; height: auto !important; max-height: none !important; overflow: visible !important; width: 100% !important; }
  html body form, html body #login { margin-bottom: 72px !important; }
  .gx-wa-float, a[href*="wa.me"].gx-wa-float {
    bottom: 6px !important; right: 6px !important; max-width: 118px !important;
    padding: 5px 9px !important; font-size: 11px !important; opacity: 0.94 !important;
  }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}


/* === GAIA-COMP-LIGHT-GPC2-FIX (2026-12-20): fix dark-on-dark, Google button on /cadastro.html & Manus/ChatGPT polish (Home 3D untouched) === */
html[data-gaia-theme="light"] :is(#gpc2-cliente, #gpc2-drawer, .gpc2, .gpc2-sec, .gpc2-card, .gpc2-kpi, .gpc2-empty, .gpc2-box, .gpc2-panel, .gpc2-modal, .gpc2-sheet),
html[data-theme="light"] :is(#gpc2-cliente, #gpc2-drawer, .gpc2, .gpc2-sec, .gpc2-card, .gpc2-kpi, .gpc2-empty, .gpc2-box, .gpc2-panel, .gpc2-modal, .gpc2-sheet) {
  background: #ffffff !important;
  background-color: #ffffff !important;
  color: #0f172a !important;
  border-color: #cbd5e1 !important;
  box-shadow: 0 8px 28px rgba(15, 23, 42, 0.08) !important;
}
html[data-gaia-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(.gpc2-kpi, .gpc2-empty, .gpc2-box, .gpc2-item, .gpc2-card, .gpc2-row),
html[data-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(.gpc2-kpi, .gpc2-empty, .gpc2-box, .gpc2-item, .gpc2-card, .gpc2-row) {
  background: #f8fafc !important;
  color: #0f172a !important;
  border-color: #cbd5e1 !important;
}
html[data-gaia-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(h1,h2,h3,h4,h5,p,span,div,strong,small,label,b,li),
html[data-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(h1,h2,h3,h4,h5,p,span,div,strong,small,label,b,li) {
  color: #0f172a !important;
}
html[data-gaia-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(.gpc2-sub, .gpc2-muted, small, .muted),
html[data-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(.gpc2-sub, .gpc2-muted, small, .muted) {
  color: #475569 !important;
}
html[data-gaia-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(button, a.gpc2-btn, .gpc2-btn),
html[data-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(button, a.gpc2-btn, .gpc2-btn) {
  color: #ffffff !important;
}
html[data-gaia-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(a.gpc2-chip, .gpc2-chip, .gpc2-link),
html[data-theme="light"] :is(#gpc2-cliente, #gpc2-drawer) :is(a.gpc2-chip, .gpc2-chip, .gpc2-link) {
  background: #eff6ff !important;
  color: #1d4ed8 !important;
  border: 1px solid #93c5fd !important;
}
html[data-gaia-theme="light"] #gpc2-cliente .gpc2-badge,
html[data-theme="light"] #gpc2-cliente .gpc2-badge {
  background: #f59e0b !important;
  color: #0f172a !important;
}
.gaia-mp-cta {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 100% !important;
  min-height: 46px !important;
  margin-top: auto !important;
  padding: 12px 16px !important;
  border-radius: 12px !important;
  font: 700 0.94rem/1.3 system-ui, sans-serif !important;
  text-decoration: none !important;
  box-sizing: border-box !important;
}
html:not([data-gaia-theme="light"]):not([data-theme="light"]) .gaia-mp-cta:not(.gaia-stripe-cta) {
  background: #5eead4 !important;
  color: #052d2b !important;
  border: 1px solid #5eead4 !important;
}
html[data-gaia-theme="light"] body article.card a.cta.gaia-mp-cta:not(.gaia-stripe-cta),
html[data-theme="light"] body article.card a.cta.gaia-mp-cta:not(.gaia-stripe-cta),
html[data-gaia-theme="light"] a.cta.gaia-mp-cta:not(.gaia-stripe-cta):not(#x1):not(#x2):not(#x3),
html[data-theme="light"] a.cta.gaia-mp-cta:not(.gaia-stripe-cta):not(#x1):not(#x2):not(#x3) {
  background: #1d4ed8 !important;
  color: #ffffff !important;
  border: 1px solid #1d4ed8 !important;
}
/* === GAIA-GOOGLE-OAUTH-BTN (Dark & Light, /cadastro.html + /cliente.html) === */
.gaia-auth-divider {
  display: flex !important;
  align-items: center !important;
  gap: 10px !important;
  margin: 14px 0 12px !important;
  color: #94a3b8 !important;
  font-size: 0.82rem !important;
}
.gaia-auth-divider::before, .gaia-auth-divider::after {
  content: "" !important;
  flex: 1 !important;
  height: 1px !important;
  background: rgba(148, 163, 184, 0.28) !important;
}
.gaia-google-btn {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 10px !important;
  width: 100% !important;
  min-height: 46px !important;
  padding: 11px 16px !important;
  border-radius: 12px !important;
  background: #111827 !important;
  color: #f8fafc !important;
  border: 1px solid rgba(255, 255, 255, 0.24) !important;
  font: 700 0.94rem/1.3 system-ui, -apple-system, Segoe UI, sans-serif !important;
  text-decoration: none !important;
  cursor: pointer !important;
  box-sizing: border-box !important;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.12s ease !important;
}
.gaia-google-btn:hover {
  background: #1e293b !important;
  border-color: rgba(245, 158, 11, 0.72) !important;
  transform: translateY(-1px) !important;
}
.gaia-google-btn svg { flex: 0 0 auto !important; }
html[data-gaia-theme="light"] .gaia-google-btn,
html[data-theme="light"] .gaia-google-btn {
  background: #ffffff !important;
  color: #0f172a !important;
  border: 1px solid #cbd5e1 !important;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06) !important;
}
html[data-gaia-theme="light"] .gaia-google-btn:hover,
html[data-theme="light"] .gaia-google-btn:hover {
  background: #f8fafc !important;
  border-color: #2563eb !important;
}
/* === GAIA-MANUS-POLISH-V1 (Internal pages only; Home 3D untouched) === */
body.gaia-portal .nx-formpanel,
body.gaia-portal .nx-panel,
body.gaia-portal article.card {
  border-radius: 18px !important;
  transition: border-color 0.18s ease, box-shadow 0.18s ease !important;
}
body.gaia-portal input:focus,
body.gaia-portal select:focus,
body.gaia-portal textarea:focus {
  outline: none !important;
  border-color: #f59e0b !important;
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.18) !important;
}
html[data-gaia-theme="light"] body.gaia-portal input:focus,
html[data-theme="light"] body.gaia-portal input:focus,
html[data-gaia-theme="light"] body.gaia-portal textarea:focus,
html[data-theme="light"] body.gaia-portal textarea:focus {
  border-color: #2563eb !important;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.16) !important;
}
[data-gaia-dup-lang-hidden="1"] { display: none !important; }
</style>"""

import hashlib as _o2_hashlib
def _o2_ensure_csp_self(headers, body=""):
    inline_hashes = []
    if body:
        for _attrs, _sbody in _o2_re.findall(r'<script([^>]*)>(.*?)</script>', body, flags=_o2_re.S | _o2_re.I):
            al = _attrs.lower()
            if 'src=' in al or 'application/ld+json' in al or not _sbody.strip():
                continue
            _h = "'sha256-" + _o2_b64.b64encode(_o2_hashlib.sha256(_sbody.encode("utf-8")).digest()).decode("ascii") + "'"
            if _h not in inline_hashes:
                inline_hashes.append(_h)
    for k in list(headers.keys()):
        if str(k).lower() == "content-security-policy":
            val = str(headers[k])
            if "script-src " in val:
                pre, rest = val.split("script-src ", 1)
                if ";" in rest:
                    dir_val, tail = rest.split(";", 1)
                    tail = ";" + tail
                else:
                    dir_val, tail = rest, ""
                tokens = dir_val.split()
                if "'self'" not in tokens:
                    tokens.insert(0, "'self'")
                for _h in inline_hashes:
                    if _h not in tokens:
                        tokens.append(_h)
                headers[k] = pre + "script-src " + " ".join(tokens) + tail
            # Allow S3 presigned URLs for OpenHands MP4 video previews & JPG covers (media-src & img-src)
            _val2 = str(headers[k])
            _s3_toks = ["https://gaia-nemisis-backups-495331822182-us-east-1.s3.amazonaws.com", "https://gaia-nemisis-backups-495331822182-us-east-1.s3.us-east-1.amazonaws.com"]
            for _dname in ("media-src", "img-src"):
                if (_dname + " ") in _val2:
                    _p1, _r1 = _val2.split(_dname + " ", 1)
                    if ";" in _r1:
                        _dv, _tl = _r1.split(";", 1)
                        _tl = ";" + _tl
                    else:
                        _dv, _tl = _r1, ""
                    _tks = _dv.split()
                    for _st in _s3_toks:
                        if _st not in _tks:
                            _tks.append(_st)
                    _val2 = _p1 + _dname + " " + " ".join(_tks) + _tl
                elif _dname == "media-src":
                    _val2 = _val2.rstrip("; ") + "; media-src 'self' data: blob: " + " ".join(_s3_toks)
            headers[k] = _val2
    return headers

_o2_prev_handler = handler
def handler(event, context):
    ev = event or {}
    _p = str(ev.get("rawPath") or (ev.get("requestContext") or {}).get("http", {}).get("path") or ev.get("path") or "")
    if _p == "/gaia-lang-pref.js":
        return {
            "statusCode": 200,
            "headers": {"content-type": "application/javascript; charset=utf-8", "cache-control": "no-store, no-cache, must-revalidate"},
            "body": _o2_b64.b64decode(_O2_LANG_PREF_B64).decode("utf-8"),
            "isBase64Encoded": False,
        }
    if _p == "/admin-expansion.js":
        return {
            "statusCode": 200,
            "headers": {"content-type": "application/javascript; charset=utf-8", "cache-control": "no-store, no-cache, must-revalidate", "x-content-type-options": "nosniff"},
            "body": _o2_b64.b64decode(_O2_ADMIN_EXP_B64).decode("utf-8"),
            "isBase64Encoded": False,
        }
    if _p == "/gaia-live-bg.js":
        return {
            "statusCode": 200,
            "headers": {"content-type": "application/javascript; charset=utf-8", "cache-control": "no-store, no-cache, must-revalidate", "x-content-type-options": "nosniff"},
            "body": _o2_b64.b64decode(_O2_LIVE_BG_B64).decode("utf-8"),
            "isBase64Encoded": False,
        }
    if _p == "/gaia-my-projects.js":
        return {
            "statusCode": 200,
            "headers": {"content-type": "application/javascript; charset=utf-8", "cache-control": "no-store, no-cache, must-revalidate", "x-content-type-options": "nosniff"},
            "body": _o2_b64.b64decode(_O2_MY_PROJECTS_B64).decode("utf-8"),
            "isBase64Encoded": False,
        }
    if _p == "/gaia-onda2.js":
        return {
            "statusCode": 200,
            "headers": {"content-type": "application/javascript; charset=utf-8", "cache-control": "no-store, no-cache, must-revalidate"},
            "body": _o2_b64.b64decode(_O2_ONDA2_JS_B64).decode("utf-8"),
            "isBase64Encoded": False,
        }
    resp = _o2_prev_handler(event, context)
    try:
        if not isinstance(resp, dict):
            return resp
        body = resp.get("body")
        if not isinstance(body, str) or resp.get("isBase64Encoded") or ("<html" not in body.lower() and "<body" not in body.lower()):
            return resp
        q = str(ev.get("rawQueryString") or "")
        qp = ev.get("queryStringParameters") or {}
        lang = "en" if ("lang=en" in q or str(qp.get("lang") or "").lower() == "en") else "pt"

        # 1. Strip injected fixed #gaia-seletor-unico & duplicate .gaia-lang-selector divs
        body = _o2_re.sub(r'<div[^>]*id="gaia-seletor-unico"[^>]*>.*?</div>', "", body, flags=_o2_re.S | _o2_re.I)
        body = _o2_re.sub(r'<div[^>]*class="[^"]*gaia-lang-selector[^"]*"[^>]*>.*?</div>', "", body, flags=_o2_re.S | _o2_re.I)

        # 2. Bump /gaia-lang-pref.js cache buster
        body = _o2_re.sub(r'gaia-lang-pref\.js\?v=[^"\']+', "gaia-lang-pref.js?v=20261220v3", body)

        # 3. NEVER leak Stripe checkout URLs in PT HTML
        if lang == "pt" and _p in ("/planos", "/planos/", "/assinaturas", "/assinaturas/", "/contratar", "/contratar/", "/tax/app", "/tax/app/"):
            body = _o2_re.sub(r'var\s+stripe\s*=\s*\{[^}]*\}\s*;', "var stripe={};", body, flags=_o2_re.S)
            body = _o2_re.sub(r'var\s+STRIPE\s*=\s*\{[^}]*\}\s*;', "var STRIPE={};", body, flags=_o2_re.S)
            body = _o2_re.sub(r'https://buy\.stripe\.com/[A-Za-z0-9]+(?:\?[^"\'\s<>]*)?', "/planos?lang=pt", body)

        # 4. Complete server-side EN translations (zero JS dependency!)
        if lang == "en":
            _reps = [
                ("Automation, marketing, development and solutions\nprofessional services on a single platform.", "Automation, marketing, development, and professional services on a single platform."),
                ("Automation, marketing, development and solutions professional services on a single platform.", "Automation, marketing, development, and professional services on a single platform."),
                ("Automation, marketing, development and professional solutions in one platform.", "Automation, marketing, development, and professional services on a single platform."),
                (">Modo Claro<", ">Light Mode<"),
                (">Mais<", ">More<"),
                (">ou<", ">or<"),
                ("— ou —", "— or —"),
                (">Portal GAIA NEMISIS<", ">GAIA NEMISIS Portal<"),
                ("Inclui Pandora One (300 chamadas/dia)", "Includes Pandora One (300 calls/day)"),
                ("Inclui Pandora One (300 calls/day)", "Includes Pandora One (300 calls/day)"),
                ("Inclui Pandora One", "Includes Pandora One"),
                ("Regime Regular · Simples Nacional · DANFSe", "Regular Regime · Simples Nacional · DANFSe"),
                ("Regime Regular (CBS, IBS e IS + XML NF-e modelo 55), Simples Nacional (CBS/IBS) e DANFSe PDF Generator", "Regular Regime (CBS, IBS and IS + NF-e model 55 XML), Simples Nacional (CBS/IBS) and DANFSe PDF Generator"),
                ("Regime Regular (CBS, IBS e IS + XML NF-e modelo 55), Simples Nacional (CBS/IBS) e Gerador DANFSe PDF", "Regular Regime (CBS, IBS and IS + NF-e model 55 XML), Simples Nacional (CBS/IBS) and DANFSe PDF Generator"),
                ("Entre com sua conta GAIA para concluir a assinatura e abrir o Workspace.", "Sign in with your GAIA account to complete your subscription and open the Workspace."),
                ("Entre na sua conta GAIA para assinar e acessar o Workspace", "Sign in with your GAIA account to complete your subscription and open the Workspace"),
                (">Criar conta gratuita<", ">Create free account<"),
                (">Continuar com o Google<", ">Continue with Google<"),
                ("Crie sua conta", "Create your account"),
                ("Dados do titular", "Account holder details"),
                ("Criar minha conta", "Create my account"),
                ("Já tenho conta", "I already have an account"),
                (">Continuar com Google<", ">Continue with Google<"),
                ("Sua Gaia hoje", "Your Gaia today"),
                ("Entre para ver plano, quota, pedidos e projetos reais da sua conta.", "Sign in to view your real plan, quota, orders and projects."),
                ("Portal digital contínuo e auditado", "Continuous audited digital portal"),
                (">Assinaturas<", ">Subscriptions<"),
                (">Privacidade (LGPD)<", ">Privacy (LGPD)<"),
                (">Planos<", ">Plans<"),
                ("/planos?lang=pt", "/planos?lang=en"),
                ("ABRINDO CAIXA DE PANDORA", "OPENING PANDORA BOX"),
                ("Pular introdução", "Skip intro"),
                (">Criar Conta<", ">Create Account<"),
                ("Catalog and contracting", "Catalog & plans"),
            ]
            for a, b in _reps:
                body = body.replace(a, b)

        # 4b. Strip redundant /tax/app inline banner script (now in external /gaia-onda2.js)
        if _p in ("/tax/app", "/tax/app/"):
            body = _o2_re.sub(r"<script>\(function\(\)\{[^<]*tx-en-workspace-banner[^<]*</script>", "", body, flags=_o2_re.S | _o2_re.I)

        # 4c. Ensure SEO canonical & hreflang tags on main public landing pages
        if 'rel="canonical"' not in body.lower() and "</head>" in body:
            _seo = ""
            if _p in ("/", ""):
                _seo = (
                    '<link rel="canonical" href="https://gaia.lamayoai.com/" />'
                    '<link rel="alternate" hreflang="pt-BR" href="https://gaia.lamayoai.com/?lang=pt" />'
                    '<link rel="alternate" hreflang="en" href="https://gaia.lamayoai.com/?lang=en" />'
                    '<link rel="alternate" hreflang="x-default" href="https://gaia.lamayoai.com/" />'
                )
            elif _p in ("/tax", "/tax/"):
                _seo = (
                    '<link rel="canonical" href="https://gaia.lamayoai.com/tax" />'
                    '<link rel="alternate" hreflang="pt-BR" href="https://gaia.lamayoai.com/tax" />'
                )
            elif _p in ("/pandora-one", "/pandora-one/"):
                _seo = (
                    '<link rel="canonical" href="https://gaia.lamayoai.com/pandora-one" />'
                    '<link rel="alternate" hreflang="pt-BR" href="https://gaia.lamayoai.com/pandora-one?lang=pt" />'
                    '<link rel="alternate" hreflang="en" href="https://gaia.lamayoai.com/pandora-one?lang=en" />'
                    '<link rel="alternate" hreflang="x-default" href="https://gaia.lamayoai.com/pandora-one" />'
                )
            if _seo:
                body = body.replace("</head>", _seo + "</head>", 1)

        # 5. Inject global style + EXTERNAL /gaia-onda2.js (CSP 'self' clean!)
        if 'id="gaia-onda2-global"' not in body and "</head>" in body:
            body = body.replace("</head>", _O2_STYLE + "</head>", 1)
        if 'src="/gaia-onda2.js' not in body and "</body>" in body:
            body = body.replace("</body>", '<script src="/gaia-onda2.js?v=20261220v7" defer></script></body>', 1)
        if _p not in ("/", "") and 'src="/gaia-live-bg.js' not in body and "</body>" in body:
            body = body.replace("</body>", '<script src="/gaia-live-bg.js?v=20261220v1" defer></script></body>', 1)
        if _p in ("/cliente.html", "/cliente") and 'src="/gaia-my-projects.js' not in body and "</body>" in body:
            body = body.replace("</body>", '<script src="/gaia-my-projects.js?v=20261220v3" defer></script></body>', 1)

        hd = dict(resp.get("headers") or {})
        hd = _o2_ensure_csp_self(hd, body)
        for k in list(hd):
            if str(k).lower() in ("content-length", "content-encoding"):
                hd.pop(k, None)
        hd["cache-control"] = "no-store, no-cache, must-revalidate"
        resp = dict(resp)
        resp["body"] = body
        resp["isBase64Encoded"] = False
        resp["headers"] = hd
    except Exception:
        pass
    return resp

lambda_handler = handler
