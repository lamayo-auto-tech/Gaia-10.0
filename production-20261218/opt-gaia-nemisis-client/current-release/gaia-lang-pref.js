/* gaia-canonical-v10c START */
(function(){try{if(window.__gaiaV10c)return;window.__gaiaV10c=1;
var q=new URLSearchParams(location.search),lang=q.get('lang');
if(lang!=='pt'&&lang!=='en'){try{lang=localStorage.getItem('gaia_lang')}catch(e){}}
if(lang!=='pt'&&lang!=='en')lang='pt';
function store(v){try{['gaia_lang','gaia-lang','gaia-lang-v1'].forEach(function(k){localStorage.setItem(k,v)})}catch(e){}
 try{document.cookie='gaia_lang='+v+';path=/;max-age=31536000;SameSite=Lax'}catch(e){}}
store(lang);document.documentElement.lang=lang==='en'?'en':'pt-BR';
try{var _hs=document.createElement('style');_hs.id='gaia-v10-hide-rivals';
_hs.textContent='#gaia-lang-toggle,#gaia-lang-static,.gx-lang-group,.gx-lang-btn{display:none!important;visibility:hidden!important;pointer-events:none!important}';
(document.head||document.documentElement).appendChild(_hs);}catch(e){}
var PLANS=[
[/\bstarter\b/i,'39,90','9.90','fZu7sN4Oa8iNbNN22EgnK0N'],
[/\bpro\b/i,'79,90','29.90','9B6dRb3K66aF0555eQgnK0O'],
[/\bstudio\b/i,'149,90','79.90','00w9AV4OaeHb199cHignK0P'],
[/\bindividual\b/i,'49,90','9.90','bJe6oJa8u8iN6ttePqgnK0U'],
[/contador|accountant/i,'99,90','19.90','28EcN7bcy9mR6tt22EgnK0V'],
[/advocacia|law\s*firm/i,'149,90','29.90','3cI5kF94qbuZ3hh6iUgnK0W'],
[/escrit(?:ó|o)rio|\boffice\b/i,'299,90','59.90','dRm7sN6Wi56B8BB36IgnK0X'],
[/empresarial|enterprise|corporate/i,'599,90','119.90','dRm7sNbcy7eJcRRbDegnK0Y']];
var SERVICES=[
[/legendas|social captions/i,'19,90','5.90'],[/calend[áa]rio|content calendar/i,'39,90','9.90'],
[/auditoria.*perfil|profile audit/i,'49,90','14.90'],[/relat[óo]rio.*campanha|campaign performance report/i,'29,90','8.90'],
[/site profissional|professional website/i,'997,00','299.00'],[/landing/i,'497,00','149.00'],
[/loja|online store|e-?commerce/i,'2.497,00','749.00'],[/sistema web|web system/i,'3.500,00','999.00'],
[/e-?book/i,'197,00','59.00'],[/pdf/i,'97,00','29.00'],[/planilha|spreadsheet/i,'197,00','59.00'],
[/design|identidade visual|visual identity/i,'197,00','59.00'],[/automa[çc][ãa]o de processos|process automation/i,'797,00','239.00'],
[/reda[çc][ãa]o comercial|commercial copywriting/i,'147,00','44.00'],[/configura[çc][ãa]o.*campanha|assisted campaign|campaign setup/i,'99,90','29.90']];
var DICT=[
["Inteligência Corporativa","Corporate Intelligence"],["Inteligência tributária e automação para o seu escritório","Tax intelligence and automation for your firm"],
["GAIA TAX, Pandora e agentes de IA em uma única plataforma.","GAIA TAX, Pandora and AI agents in a single platform."],
["agentes de IA em uma única plataforma","AI agents on a single platform"],["Criar conta grátis","Create free account"],["Criar Conta","Create Account"],
["Ver planos","View plans"],["Começar agora","Get started"],["Saiba mais","Learn more"],["Explorar livremente","Explore freely"],
["Inteligência corporativa moldada em","Corporate intelligence shaped by"],["precisão e execução.","precision and execution."],
["01 · ECOSSISTEMA AUTÔNOMO EM ESCALA REAL","01 · AUTONOMOUS ECOSYSTEM AT REAL SCALE"],["Agentes Operacionais","Operational Agents"],
["Motores Fiscais","Tax Engines"],["10 chamadas grátis","10 free calls"],["Planos Studio","Studio Plans"],["Baixar App","Download App"],
["Som ativo","Sound on"],["Som mudo","Sound off"],["Ativar som","Enable sound"],["Desativar som","Disable sound"],["Som","Sound"],
["Assinar GAIA TAX","Subscribe to GAIA TAX"],["Abrir Workspace Tributário","Open Tax Workspace"],["Termos de Uso","Terms of Use"],
["Política de Privacidade (LGPD)","Privacy Policy (LGPD)"],["Ativar plano gratuito","Activate free plan"],["Entrar","Sign in"],
["Cadastrar","Sign up"],["Cadastro","Sign up"],["Área do Cliente","Client Area"],["Área do cliente","Client area"],
["Assinaturas","Subscriptions"],["Planos","Plans"],["Agentes","Agents"],["Automação","Automation"],["Auditoria","Audit"],
["Inteligência tributária","Tax intelligence"],["Pular","Skip"],["Continuar","Continue"],["Falar no WhatsApp","Chat on WhatsApp"],
["Conhecer a GAIA NEMESIS","Discover GAIA NEMESIS"],["Conhecer o GAIA TAX","Discover GAIA TAX"],["Assinar","Subscribe"],
["Sua Gaia hoje","Your Gaia today"],["Meus pedidos","My orders"],["Meus projetos","My projects"],["ADMINISTRADOR","ADMINISTRATOR"],
["painel admin sem reutilizar o Mercado Pago da Gaia (integrações externas próprias sob orçamento)","admin panel without reusing Gaia's payment account (your own external integrations, quoted separately)"],
["painel admin sem reutilizar o Mercado Pago da Gaia (integrations externas próprias sob quote)","admin panel without reusing Gaia's payment account (your own external integrations, quoted separately)"],
["antes de confirmar no Mercado Pago","before confirming in Stripe"],["confirming in Mercado Pago","confirming in Stripe"],
["estoque","inventory"],["workflow de ordens e trilha de auditoria","order workflow and audit trail"],
["Não acessa automaticamente contas externas do cliente","Does not automatically access the client's external accounts"],
["acssa automaticamente contas externas do client","automatically access the client's external accounts"],
["Pacote Editorial & Planilha Dinâmica","Editorial Package & Dynamic Spreadsheet"],
["customização testada em 2 briefings distintos e manifesto","customization tested in 2 distinct briefings and manifest"],
["customizationl testada em 2 briefings distintos e manifesto","customization tested in 2 distinct briefings and manifest"],
["revisão automática QUALITY","automatic QUALITY review"],["revisão automática","automatic review"],
["suíte de testes aprovada em sandbox","test suite approved in sandbox"],["suitees aprovada em sandbox","suite approved in sandbox"],
["integrações externas próprias","your own external integrations"],["sob orçamento","quoted separately"],["sob quote","quoted separately"],["Escolha sua frente Gaia","Choose your Gaia front"],["Alterne entre Nemesis/Studio e Tax. Preços e checkout são os já publicados.","Switch between Nemesis/Studio and Tax. Prices and checkout are the published ones."],
["Entregas homologadas","Approved deliveries"],["Portal 24/7, PT e EN, sem fidelidade.","24/7 portal, PT and EN, no lock-in."],
["Limites fiscais","Tax limits"],["Motor MIT da Receita, não homologado, revisão profissional exigida.","MIT engine from Receita, not certified, professional review required."],
["Rastreabilidade","Traceability"],["Perguntas frequentes","Frequently asked questions"],["Como funciona a assinatura?","How does the subscription work?"],
["Pague pelo fluxo existente (Mercado Pago) e acompanhe na Área do Cliente.","Pay through the existing flow (Stripe) and track it in the Client Area."],
["Visitante testa?","Can visitors try it?"],["Cancelar?","Cancel?"],["Sem fidelidade. Pela Área do Cliente ou suporte.","No lock-in. Through the Client Area or support."],
["Tax homologado?","Is Tax certified?"],["Não, exige revisão profissional.","No, it requires professional review."],
["Carregando dados reais da sessão…","Loading real session data…"],["Entre para ver plano e uso reais.","Sign in to see your real plan and usage."],
["Planos / upgrade","Plans / upgrade"],["Suporte","Support"],["Enviar arquivos","Upload files"],["Simulador de cenários e custos","Scenario and cost simulator"],
["Receita mensal","Monthly revenue"],["Custos fixos","Fixed costs"],["Variáveis %","Variable %"],["Investimento","Investment"],["Simular","Simulate"],
["Início","Home"],["Modo Escuro","Dark mode"],["Modo Claro","Light mode"],["Imprimir","Print"],["Abrir menu","Open menu"],["Fechar menu","Close menu"],
["Todos os direitos reservados","All rights reserved"],["Privacidade e LGPD","Privacy and LGPD"],["Privacy e LGPD","Privacy and LGPD"],
["Portal do cliente","Client portal"],["Portal do client","Client portal"],["Área do Client","Client Area"],["Sessão protegida","Protected session"],
["VISITANTE","VISITOR"],["Recuperar senha","Recover password"],["Esqueci minha senha","Forgot my password"],["Sair","Sign out"],["Voltar","Back"],
["Ver Planos Oficiais","See Official Plans"],["Assinar agora","Subscribe now"],["Simulador","Simulator"],["Fontes e limites","Sources and limits"],
["dossiêr","dossier"],["costmer","customer"],["e a LGPD","and the LGPD"],["automátically","automatically"],
["Pagamentos pelo Mercado Pago","Payments via Stripe"],["Payments via Mercado Pago","Payments via Stripe"],
["Cobrança recorrente segura via Mercado Pago","Secure recurring billing via Stripe"],
["Testar TAX agora","Try TAX now"],["Explorar Pandora One","Explore Pandora One"],["Testar agora","Try now"],
["Inteligência Corporativa 3D","3D Corporate Intelligence"],["/mês","/month"],["por mês","per month"],["mês","month"],
["grátis","free"],["Grátis","Free"],["chamadas","calls"],["usuários","users"],["Usuários","Users"],["Recuperar acesso","Recover access"],
["Plano atual","Current plan"],["Exportar meus dados","Export my data"],["Excluir minha conta","Delete my account"],
["Nome completo","Full name"],["Confirmar senha","Confirm password"],["Já tem conta?","Already have an account?"],
["Aceito os Termos de Uso e a Política de Privacidade (LGPD)","I accept the Terms of Use and the Privacy Policy (LGPD)"],
["Workspace Tributário","Tax Workspace"],["Comece grátis","Start free"],["Fale conosco","Contact us"],["Saiba como funciona","See how it works"],
["Automação inteligente","Intelligent automation"],["Marketing","Marketing"],["Vendas","Sales"],["Atendimento","Customer service"],
["Relatórios","Reports"],["Campanhas","Campaigns"],["Conteúdo","Content"],["Design","Design"],["Sites","Websites"],
["sem fidelidade","no lock-in"],["Sem fidelidade","No lock-in"],["cancele quando quiser","cancel anytime"],
["O que você recebe","What you get"],["Recursos","Features"],["Benefícios","Benefits"],["Como funciona","How it works"],
["Depoimentos","Testimonials"],["Preços","Prices"],["Preço","Price"],["Serviços avulsos","One-off services"],["Serviços","Services"],
["Pedidos","Orders"],["Projetos","Projects"],["Configurações","Settings"],["Perfil","Profile"],["Conta","Account"],
["Limite","Limit"],["Uso do dia","Daily usage"],["Uso","Usage"],["Plano","Plan"],["planos","plans"],
["Claro","Light"],["Escuro","Dark"],["Tema","Theme"],["Idioma","Language"],
["INTELIGÊNCIA DIGITAL","DIGITAL INTELLIGENCE"],["Transforme ideias em","Turn ideas into"],["resultados digitais.","digital results."],
["Automação, marketing, desenvolvimento e soluções profissionais em uma única plataforma.","Automation, marketing, development and professional solutions on a single platform."],
["Assinaturas mensais","Monthly subscriptions"],["Conheça os planos da GAIA NEMISIS.","Discover the GAIA NEMISIS plans."],
["Plano recorrente • Limites mensais definidos","Recurring plan • Defined monthly limits"],
["Ideal para iniciar na plataforma sem custo mensal.","Ideal to start on the platform with no monthly cost."],
["Capacidade mensal para 1 marca e até 60 tarefas.","Monthly capacity for 1 brand and up to 60 tasks."],
["Capacidade mensal para 2 marcas e até 250 tarefas.","Monthly capacity for 2 brands and up to 250 tasks."],
["Capacidade mensal para 5 marcas e até 800 tarefas.","Monthly capacity for 5 brands and up to 800 tasks."],
["PLANO EM DESTAQUE","FEATURED PLAN"],["marca(s)","brand(s)"],["canal(is)","channel(s)"],["tarefas por mês","tasks per month"],
["tarefas","tasks"],["marcas","brands"],["canais","channels"],
["Seu ambiente de trabalho","Your workspace"],["Acompanhe seus projetos em tempo real, envie briefings estruturados, baixe entregas ZIP verificadas e conte com suporte contínuo.","Track your projects in real time, send structured briefings, download verified ZIP deliveries and get continuous support."],
["Painel contínuo em múltiplas abas","Continuous multi-tab dashboard"],["Briefings versionados e pacotes ZIP auditados","Versioned briefings and audited ZIP packages"],
["Workspace dedicado e suporte inteligente 24/7","Dedicated workspace and intelligent 24/7 support"],["Bem-vindo à GAIA","Welcome to GAIA"],
["Entre com o e-mail da sua conta verificada.","Sign in with your verified account email."],["Senha","Password"],["Entrar na minha conta","Sign in to my account"],
["Confirmar e-mail","Confirm email"],["Catálogo e contratação","Catalog and hiring"],["Resumo da sua conta","Your account summary"],
["Chamados abertos","Open tickets"],["Atualizar dados","Update details"],["Contratar novo serviço","Hire a new service"],
["Abrir GAIA TAX (Tributário)","Open GAIA TAX (Tax)"],["Abrir Pandora One","Open Pandora One"],
["GAIA TAX — Inteligência Tributária (CBS · IBS · IS)","GAIA TAX — Tax Intelligence (CBS · IBS · IS)"],
["Calculadora do Regime Regular da Reforma Tributária, auditoria em lote de XML NF-e modelo 55, revisão humana rastreável, gestão multi-CNPJ e dossiês PDF.","Tax Reform Regular Regime calculator, batch NF-e XML model 55 auditing, traceable human review, multi-CNPJ management and PDF dossiers."],
["Acessar Workspace Tributário","Access Tax Workspace"],["Ver Planos GAIA TAX","See GAIA TAX Plans"],
["Baseado no motor open-source da Receita Federal (Licença MIT), não homologado pela RFB.","Based on Receita Federal's open-source engine (MIT License), not certified by RFB."],
["Console de Chat IA em Tempo Real","Real-Time AI Chat Console"],["Chat liberado automaticamente após o cadastro para tirar dúvidas, simular cenários e planejar seu projeto.","Chat is automatically unlocked after sign-up to ask questions, simulate scenarios and plan your project."],
["Chat Liberado • Entrega após Pagamento","Chat Unlocked • Delivery after Payment"],["GUARDIAN · Chat consultivo em tempo real","GUARDIAN · Real-time advisory chat"],
["Sua mensagem para a IA","Your message to the AI"],["Conversar com Agente IA","Chat with AI Agent"],["Limpar conversa","Clear conversation"],
["Assinatura & Workspace Operacional","Subscription & Operational Workspace"],["Carregando dados da assinatura...","Loading subscription data..."],
["Marcas","Brands"],["Canais","Channels"],["Tarefas no ciclo","Tasks in cycle"],["Recurso no workspace","Workspace resource"],
["Nome / identificador","Name / identifier"],["Criar no workspace","Create in workspace"],["Minhas entregas","My deliveries"],
["Downloads privados validados por sessão, titularidade, grant ativo e integridade SHA-256.","Private downloads validated by session, ownership, active grant and SHA-256 integrity."],
["Consultar arquivos disponíveis","Check available files"],["Meus pedidos e briefings","My orders and briefings"],
["Acompanhe cada etapa: pagamento, briefing versionado, produção, revisão editorial e entrega final.","Track every step: payment, versioned briefing, production, editorial review and final delivery."],
["Atualizar pedidos","Refresh orders"],["Enviar ou atualizar briefing","Send or update briefing"],["Pedido elegível","Eligible order"],
["Marca / Título do projeto","Brand / Project title"],["Público-alvo e contexto","Target audience and context"],
["Objetivo e requisitos detalhados","Goal and detailed requirements"],["Itens reais do projeto","Real project items"],
["Anexo de referência opcional","Optional reference attachment"],["Enviar briefing para produção","Send briefing to production"],
["Vincular pedido iniciado antes do login","Link an order started before sign-in"],["Referência do pedido","Order reference"],
["Token de comprovação do pedido","Order proof token"],["Comprovar titularidade e vincular","Prove ownership and link"],
["Meus projetos e chamados","My projects and tickets"],["Consultar projetos","Check projects"],["Projeto","Project"],
["Assunto","Subject"],["Descrição","Description"],["Abrir chamado","Open ticket"],["Sair da conta","Sign out of account"],
["Exporte os dados da sua conta ou exclua sua conta definitivamente. Registros de pagamento e auditoria são retidos por obrigação legal.","Export your account data or permanently delete your account. Payment and audit records are retained as legally required."],
["Exportar meus dados (JSON)","Export my data (JSON)"],["Excluir minha conta definitivamente","Permanently delete my account"],
["Cérebro digital da sua empresa","Your company's digital brain"],["Acesso Administrativo","Admin Access"],["Fale com a GAIA","Talk to GAIA"],
["Serviços Digitais","Digital Services"],["Automação e IA","Automation and AI"],["Desenvolvimento","Development"],
["Marketing e Conteúdo","Marketing and Content"],["Agentes 24/7","24/7 Agents"],["Assinaturas e Serviços","Subscriptions and Services"],
["Planos mensais","Monthly plans"],["Ver planos e serviços","See plans and services"],["Acesso rápido","Quick access"],
["Privacidade (LGPD)","Privacy (LGPD)"],["Conversação por voz","Voice conversation"],["Geração de imagens","Image generation"],
["CONVERSAS","CONVERSATIONS"],["Nova conversa","New conversation"],["ADMINISTRAÇÃO MESTRE","MASTER ADMINISTRATION"],
["Segurança e auditoria","Security and audit"],["ECOSSISTEMA GAIA","GAIA ECOSYSTEM"],["Planos Studio & Assinaturas","Studio Plans & Subscriptions"],
["Experiência 3D","3D Experience"],["Processamento local","Local processing"],["Verificando acesso...","Checking access..."],
["Inteligência artificial","Artificial intelligence"],["Sessão protegida","Protected session"],["Conectando","Connecting"],
["Como posso ajudar?","How can I help?"],["Converse naturalmente, gere código em sandbox seguro com Developer Core e planeje arquiteturas com Antigravity.","Chat naturally, generate code in a secure sandbox with Developer Core and plan architectures with Antigravity."],
["Organizar uma ideia","Organize an idea"],["Transforme uma ideia em próximos passos.","Turn an idea into next steps."],
["Entender algo complexo","Understand something complex"],["Explicações claras e exemplos úteis.","Clear explanations and useful examples."],
["Projetos & Código","Projects & Code"],["Use Developer Core ou Antigravity no seu workspace.","Use Developer Core or Antigravity in your workspace."],
["Execução em Tempo Real (Streaming + Terminal + Visão)","Real-Time Execution (Streaming + Terminal + Vision)"],
["Pronto no sandbox","Ready in the sandbox"],["Iniciar Ubuntu Sandbox","Start Ubuntu Sandbox"],["Encerrar","Stop"],
["Capturar Tela","Capture Screen"],["Abrir Terminal","Open Terminal"],["Abrir Chrome","Open Chrome"],["Desktop parado","Desktop stopped"],
["Enviar Texto","Send Text"],["Validando sua sessão...","Validating your session..."],["Sem projeto selecionado","No project selected"],
["Voz","Voice"],["Termos de Uso & Política de Privacidade (LGPD/CDC)","Terms of Use & Privacy Policy (LGPD/CDC)"],
["Toque no orbe para falar","Tap the orb to speak"],["10 grátis","10 free"],["Testar","Test"],["Promover","Promote"],["Parar Execução","Stop Execution"],
["Agente IA","AI Agent"],["Atendimento em Tempo Real","Real-Time Support"],["Qualificação & Escopo","Qualification & Scope"],
["Planos & Proposta Comercial","Plans & Commercial Proposal"],["Revisão & QA","Review & QA"],["Editorial & Design","Editorial & Design"],
["Arquitetura & Código","Architecture & Code"],["Inteligência Tributária (CBS/IBS/IS e NF-e)","Tax Intelligence (CBS/IBS/IS and NF-e)"],
["Olá! Sua conta já está liberada para conversar em tempo real com nossos agentes IA","Hello! Your account is already unlocked to chat in real time with our AI agents"],
["A execução e entrega de projetos ou auditorias fiscais começam assim que o pagamento for confirmado.","Project execution and delivery or tax audits begin as soon as payment is confirmed."],
["Regra transparente: a conversa consultiva com a IA é livre após o cadastro; entregas técnicas, downloads ZIP, créditos de workspace e auditorias XML/PDF são liberados após confirmação do pagamento.","Transparent rule: advisory AI chat is free after sign-up; technical deliveries, ZIP downloads, workspace credits and XML/PDF audits are unlocked after payment confirmation."],
["Developer Core & Antigravity em modo usuário não alteram servidores.","Developer Core & Antigravity in user mode do not change servers."],
["Studio: 400/dia · GAIA TAX pago: 300/dia robustos.","Studio: 400/day · Paid GAIA TAX: 300/day robust."],
["pagamento único","one-time payment"],["Assine com Stripe","Subscribe with Stripe"],["Assinar com Stripe","Subscribe with Stripe"],
["Assine pelo Mercado Pago","Subscribe via Mercado Pago"],["Contratação individual","Individual hiring"],
["Escopo e prazo a confirmar","Scope and deadline to confirm"],["Entrega editorial assistida","Assisted editorial delivery"],
["Briefing após confirmação","Briefing after confirmation"],["Soluções individuais, sem mensalidade.","Individual solutions, no monthly fee."],
["Compare os planos mensais da GAIA NEMISIS.","Compare GAIA NEMISIS monthly plans."],["Limites mensais claros","Clear monthly limits"],
["Ideal para começar com custo mensal zero.","Ideal to get started with zero monthly cost."],
["Capacidade mensal para 1 marca e até 60 tarefas.","Monthly capacity for 1 brand and up to 60 tasks."],
["Capacidade mensal para 2 marcas e até 250 tarefas.","Monthly capacity for 2 brands and up to 250 tasks."],
["Capacidade mensal para 5 marcas e até 800 tarefas.","Monthly capacity for 5 brands and up to 800 tasks."],
["Meu plano","My plan"],["Planos e preços","Plans and pricing"],["Ver planos e preços","See plans and pricing"],["Painel do Cliente","Client Dashboard"],["Soluções por área","Solutions by area"],["Perguntas frequentes","Frequently asked questions"],["Serviços avulsos","One-off services"],["Nenhum projeto ainda.","No projects yet."],["Nenhum projeto ainda","No projects yet"],["Exporte os dados da sua conta em JSON","Export your account data as JSON"],["registrado","registered"],["Mestre Ilimitado","Unlimited Master"],["Digite sua mensagem","Type your message"],["Histórico","History"],["Modo Claro","Light Mode"],["Modo Escuro","Dark Mode"],["Falar com a Gaia","Talk to Gaia"],["Configurações","Settings"],["Notificações","Notifications"],["Perfil","Profile"],["Início","Home"],["Voltar","Back"],["Salvar","Save"],["Cancelar","Cancel"],["Confirmar","Confirm"],["Carregando","Loading"],["01 · Ecossistema Autônomo em Escala Real","01 · Autonomous Ecosystem at Real Scale"],["Ecossistema Autônomo em Escala Real","Autonomous Ecosystem at Real Scale"],
["GAIA-NEMISIS orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tributária","GAIA-NEMISIS orchestrates 13 specialized agents, GAIA TAX calculates the Tax Reform"],
["com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação.","with official RFB engines in real time and Pandora One unifies creation, code and operations."],
["orquestra","orchestrates"],["agentes especializados","specialized agents"],["calcula a Reforma Tributária","calculates the Tax Reform"],
["motores oficiais RFB em tempo real","official RFB engines in real time"],["unifica criação, código e operação","unifies creation, code and operations"],
["Motores Fiscais (Regular · Simples · DANFSe)","Tax Engines (Regular · Simples · DANFSe)"],["Testar Pandora One (10 chamadas grátis)","Try Pandora One (10 free calls)"],
["chamadas grátis","free calls"],["Explorar Assinaturas","Explore Subscriptions"],["02 · Tecnologia & Engenharia Fiscal","02 · Technology & Tax Engineering"],
["Tecnologia & Engenharia Fiscal","Technology & Tax Engineering"],["Motores CBS, IBS e IS auditáveis em loopback isolado.","Auditable CBS, IBS and IS engines in isolated loopback."],
["auditáveis em loopback isolado","auditable in isolated loopback"],["em lote","in batch"],["300 req/dia Dev + Antigravity","300 req/day Dev + Antigravity"],["req/dia","req/day"],
["03 · Experiência Interativa & Colaboração","03 · Interactive Experience & Collaboration"],["Experiência Interativa & Colaboração","Interactive Experience & Collaboration"],
["WebGL, OffscreenCanvas e presença em tempo real no navegador.","WebGL, OffscreenCanvas and real-time presence in the browser."],
["presença em tempo real no navegador","real-time presence in the browser"],["Presença","Presence"],["Sincronia instantânea","Instant synchronization"],
["Isolamento","Isolation"],["zero impacto na infra","zero impact on infrastructure"],["Criar Conta e Testar Agora","Create Account and Try Now"],
["04 · Contato & Ativação Imediata","04 · Contact & Immediate Activation"],["Contato & Ativação Imediata","Contact & Immediate Activation"],
["Pronto para operar do rascunho à entrega assinada.","Ready to operate from draft to signed delivery."],["Contratar Plano Agora","Subscribe to a Plan Now"],
["Comparar Benefícios","Compare Benefits"],["Conformidade Legal Brasil:","Brazil Legal Compliance:"],["Baixar Aplicativo GAIA NEMISIS","Download the GAIA NEMISIS App"],
["Instale o aplicativo oficial GAIA (com ícone oficial e acesso em tela cheia) no seu Android, iPhone ou computador.","Install the official GAIA app (with official icon and full-screen access) on your Android, iPhone or computer."],
["Instale o aplicativo oficial GAIA","Install the official GAIA app"],["com ícone oficial e acesso em tela cheia","with official icon and full-screen access"],
["no seu Android, iPhone ou computador","on your Android, iPhone or computer"],["Toque em","Tap"],["Instalar aplicativo agora","Install the app now"],
["abaixo ou abra o menu","below or open the menu"],["do navegador","of the browser"],["Instalar aplicativo","Install app"],
["Toque no ícone","Tap the icon"],["Compartilhar","Share"],["na barra inferior e escolha","in the bottom bar and choose"],
["Adicionar à Tela de Início","Add to Home Screen"],["Abrir Pandora One","Open Pandora One"],["ABRINDO CAIXA DE PANDORA","OPENING PANDORA'S BOX"],
["Pular introdução","Skip intro"],["Pular introdução e ir para a página inicial","Skip intro and go to the home page"],
["Introdução 3D Caixa de Pandora","3D Pandora's Box Introduction"],["Voltar à narrativa","Back to the story"],["Modo Estático (CSS)","Static Mode (CSS)"],
["Sincronização local ativa","Local synchronization active"],["Instalação nativa pronta neste dispositivo.","Native installation ready on this device."],
["Aplicativo adicionado à tela inicial com sucesso.","App successfully added to the home screen."],
["Você pode instalar quando quiser pelo menu do navegador.","You can install anytime from the browser menu."],
["Siga o passo indicado acima para seu sistema","Follow the step shown above for your system"],
["Cálculo automatizado da Reforma Tributária (LC 214/2025).","Automated Tax Reform calculation (LC 214/2025)."],
["AUDITORIA XML","XML AUDIT"],["Validação em lote de NF-e 55 e DANFSe em milissegundos.","Batch validation of NF-e 55 and DANFSe in milliseconds."],
["13 AGENTES IA","13 AI AGENTS"],["AGENTES IA","AI AGENTS"],["Orquestração autônoma via Pandora One em loopback.","Autonomous orchestration via Pandora One in loopback."],
["Motores fiscais isolados com rastreabilidade jurídica.","Isolated tax engines with legal traceability."],
["Menu de navegação móvel","Mobile navigation menu"],["Fechar","Close"],["Pandora One (Chat · Dev · Voz)","Pandora One (Chat · Dev · Voice)"],
["Baixar Aplicativo (PWA)","Download App (PWA)"],["NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA","NEW NATIONAL EXPANSION • TAX REFORM"],
["EXPANSÃO NACIONAL","NATIONAL EXPANSION"],["REFORMA TRIBUTÁRIA","TAX REFORM"],["Reforma Tributária","Tax Reform"],
["Simulação no motor Regime Regular","Simulation in the Regular Regime engine"],["Upload de até 25 XMLs","Upload up to 25 XMLs"],
["Fundamentação & Dossiê PDF","Legal Basis & PDF Dossier"],["Gestão Multi-CNPJ","Multi-CNPJ Management"],["gestão multi-CNPJ","multi-CNPJ management"],
["dossiês PDF","PDF dossiers"],["revisão humana rastreável","traceable human review"],["auditoria em lote de XML NF-e modelo 55","batch auditing of NF-e XML model 55"],
["Calculadora do Regime Regular da Reforma Tributária","Tax Reform Regular Regime calculator"],
["Baseado no motor open-source da Receita Federal (Licença MIT), não homologado pela RFB.","Based on Receita Federal's open-source engine (MIT License), not certified by RFB."],
["não homologado pela RFB","not certified by RFB"],["Licença MIT","MIT License"],["motor open-source da Receita Federal","Receita Federal open-source engine"],
["Console de Chat IA em Tempo Real","Real-Time AI Chat Console"],["Chat liberado automaticamente após o cadastro","Chat automatically unlocked after sign-up"],
["para tirar dúvidas, simular cenários e planejar seu projeto","to ask questions, simulate scenarios and plan your project"],
["Chat Liberado • Entrega após Pagamento","Chat Unlocked • Delivery after Payment"],["Sua mensagem para a IA","Your message to the AI"],
["Conversar com Agente IA","Chat with AI Agent"],["Limpar conversa","Clear conversation"],["Agente IA","AI Agent"],
["Atendimento em Tempo Real","Real-Time Support"],["Qualificação & Escopo","Qualification & Scope"],["Planos & Proposta Comercial","Plans & Commercial Proposal"],
["Revisão & QA","Review & QA"],["Arquitetura & Código","Architecture & Code"],["Inteligência Tributária (CBS/IBS/IS e NF-e)","Tax Intelligence (CBS/IBS/IS and NF-e)"],
["Seu ambiente de trabalho","Your workspace"],["Acompanhe seus projetos em tempo real","Track your projects in real time"],
["envie briefings estruturados, baixe entregas ZIP verificadas e conte com suporte contínuo","send structured briefings, download verified ZIP deliveries and get continuous support"],
["Painel contínuo em múltiplas abas","Continuous multi-tab dashboard"],["Briefings versionados e pacotes ZIP auditados","Versioned briefings and audited ZIP packages"],
["Workspace dedicado e suporte inteligente 24/7","Dedicated workspace and intelligent 24/7 support"],["Bem-vindo à GAIA","Welcome to GAIA"],
["Entre com o e-mail da sua conta verificada.","Sign in with your verified account email."],["Entrar na minha conta","Sign in to my account"],
["Confirmar e-mail","Confirm email"],["Catálogo e contratação","Catalog and hiring"],["Resumo da sua conta","Your account summary"],
["Chamados abertos","Open tickets"],["Atualizar dados","Update details"],["Contratar novo serviço","Hire a new service"],
["Abrir GAIA TAX (Tributário)","Open GAIA TAX (Tax)"],["Ver Planos GAIA TAX","See GAIA TAX Plans"],["Acessar Workspace Tributário","Access Tax Workspace"],
["Assinatura & Workspace Operacional","Subscription & Operational Workspace"],["Carregando dados da assinatura...","Loading subscription data..."],
["Tarefas no ciclo","Tasks in cycle"],["Recurso no workspace","Workspace resource"],["Nome / identificador","Name / identifier"],
["Criar no workspace","Create in workspace"],["Minhas entregas","My deliveries"],["Consultar arquivos disponíveis","Check available files"],
["Meus pedidos e briefings","My orders and briefings"],["Atualizar pedidos","Refresh orders"],["Enviar ou atualizar briefing","Send or update briefing"],
["Pedido elegível","Eligible order"],["Marca / Título do projeto","Brand / Project title"],["Público-alvo e contexto","Target audience and context"],
["Objetivo e requisitos detalhados","Goal and detailed requirements"],["Itens reais do projeto","Real project items"],
["Anexo de referência opcional","Optional reference attachment"],["Enviar briefing para produção","Send briefing to production"],
["Vincular pedido iniciado antes do login","Link an order started before sign-in"],["Referência do pedido","Order reference"],
["Token de comprovação do pedido","Order proof token"],["Comprovar titularidade e vincular","Prove ownership and link"],
["Meus projetos e chamados","My projects and tickets"],["Consultar projetos","Check projects"],["Abrir chamado","Open ticket"],
["Sair da conta","Sign out of account"],["Exporte os dados da sua conta ou exclua sua conta definitivamente.","Export your account data or permanently delete your account."],
["Registros de pagamento e auditoria são retidos por obrigação legal.","Payment and audit records are retained as legally required."],
["Excluir minha conta definitivamente","Permanently delete my account"],["Accountdores","Accountants"],["Contadores","Accountants"],
["Accountct","Account"],["Clienteeeee","Client"],["Creatand theccount","Create account"],["theuditoria","the audit"],
["customizationl","customization"],["suitees","suite"],["automática","automatic"],["tributária","tax"],["Tributária","Tax"],
["fiscal","tax"],["Fiscais","Tax"],["fiscais","tax"],["em tempo real","in real time"],["Tempo Real","Real Time"],
["gratuito","free"],["gratuita","free"],["gratuitas","free"],["incluídas","included"],["incluídos","included"],
["Não foi possível conectar ao serviço da Pandora One. Verifique a conexão e tente novamente.","Could not connect to the Pandora One service. Check your connection and try again."],
["Sua sessão expirou. Entre novamente no portal.","Your session expired. Sign in again on the portal."],
["Esta função é exclusiva do administrador.","This feature is administrator-only."],["Limite gratuito atingido.","Free limit reached."],
["Envie uma mensagem para Pandora One...","Send a message to Pandora One..."],["Digite sua mensagem...","Type your message..."],
["Pode falar, estou te ouvindo...","You can speak, I'm listening..."],["Microfone silenciado","Microphone muted"],
["Microfone indisponível","Microphone unavailable"],["Permita o acesso ao microfone para falar","Allow microphone access to speak"],
["Não consegui responder agora.","I couldn't respond right now."],["Conversa carregada com histórico privado.","Conversation loaded with private history."],
["Histórico de conversas","Conversation history"],["Renomear conversa","Rename conversation"],["Encerrar conversa","End conversation"],
["Nova conversa pronta. O contexto anterior ficou separado.","New conversation ready. The previous context was kept separate."],
["Workspace: arquivos e projetos","Workspace: files and projects"],["Conversa por voz","Voice conversation"],
["Sem projeto selecionado","No project selected"],["Validando sua sessão...","Validating your session..."],
["Verificando acesso...","Checking access..."],["Processamento local","Local processing"],["Conectando","Connecting"],
["Sessão protegida","Protected session"],["Mestre Ilimitado","Unlimited Master"],["ADMINISTRADOR","ADMINISTRATOR"],
["Planos e Serviços","Plans and Services"],["Planos & Serviços","Plans & Services"],["Solicitar orçamento","Request a quote"],["Pedir orçamento","Request a quote"],
["Suporte 24/7 em português","24/7 support in Portuguese"],["em português","in Portuguese"],["português","Portuguese"],["inglês","English"],
["Três frentes, uma plataforma.","Three fronts, one platform."],["Do briefing à entrega, sem caixa-preta.","From briefing to delivery, no black box."],
["Planos para cada estágio","Plans for every stage"],["Sites, lojas, sistemas, automações e inteligência tributária com IA","Websites, stores, systems, automations and tax intelligence with AI"],
["Inteligência corporativa moldada em precisão e execução.","Corporate intelligence shaped by precision and execution."],
["Pronto para operar do rascunho à entrega assinada.","Ready to operate from draft to signed delivery."],
["Planoo","Plan"],["Conta","Account"],["Sair","Sign out"],
];
function cardFor(node){var el=node&&node.parentElement;
 for(var i=0;i<8&&el;i++,el=el.parentElement){
  var hs=el.querySelectorAll?el.querySelectorAll('h1,h2,h3,h4,strong'):[];
  for(var hi=0;hi<hs.length;hi++){var t=hs[hi].textContent.replace(/\s+/g,' ').trim();
   if(t&&t.length<90){var j;
    for(j=0;j<SERVICES.length;j++)if(SERVICES[j][0].test(t))return SERVICES[j];
    for(j=0;j<PLANS.length;j++)if(PLANS[j][0].test(t))return PLANS[j];}}
  if(el.textContent&&el.textContent.length>3000)break;}
 return null;}
DICT.sort(function(a,b){return b[0].length-a[0].length});
function esc(x){return x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
var RXEN=[],RXPT=[];
DICT.forEach(function(d){try{RXEN.push([new RegExp('(?<![A-Za-zÀ-ÿ0-9])'+esc(d[0])+'(?![A-Za-zÀ-ÿ0-9])','g'),d[1],d[0]])}catch(e){RXEN.push([null,d[1],d[0]])}
 try{RXPT.push([new RegExp('(?<![A-Za-zÀ-ÿ0-9])'+esc(d[1])+'(?![A-Za-zÀ-ÿ0-9])','g'),d[0],d[1]])}catch(e){RXPT.push([null,d[0],d[1]])}});
RXPT.reverse();
function tr(v,en){var list=en?RXEN:RXPT;for(var i=0;i<list.length;i++){var d=list[i];
 if(v.indexOf(d[2])<0)continue;
 if(d[0]){d[0].lastIndex=0;v=v.replace(d[0],d[1]);}else v=v.split(d[2]).join(d[1]);}return v}
var ORIG=new WeakMap(),DONE=new WeakMap();
var PRICE=/(R\$|US\$|USD|BRL)\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?/g;
function fixText(){if(!document.body)return;
 var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),nodes=[],n;
 while(n=w.nextNode()){var p=n.parentElement;if(!p||/SCRIPT|STYLE|TEXTAREA/.test(p.tagName)||p.closest('#gaia-seletor-unico'))continue;nodes.push(n);}
 nodes.forEach(function(n){var o=n.nodeValue;
  if(DONE.get(n)===o)return;
  if(!ORIG.has(n)||DONE.get(n)!==undefined&&o!==DONE.get(n))ORIG.set(n,o);
  var v=ORIG.get(n);
  if(lang==='en'){v=tr(v,true).replace(/Planoo+/g,'Plan');v=v.replace(/Mercado Pago/g,'Stripe').replace(/US\$\s*9\.90\s*[\u2013-]\s*599,90/g,'US$ 9.90\u2013119.90');}
  else{v=tr(v,false).replace(/Planoo+/g,'Plano');v=v.replace(/\bStripe\b/g,'Mercado Pago');}
  if(PRICE.test(v)){PRICE.lastIndex=0;var c=cardFor(n);
   if(c)v=v.replace(PRICE,lang==='en'?('US$ '+c[2]):('R$ '+c[1]));
   else if(lang==='en')v=v.replace(/US\$\s*7\.99/g,'US$ 9.90').replace(/US\$\s*15\.99/g,'US$ 29.90').replace(/US\$\s*29\.99/g,'US$ 79.90').replace(/US\$\s*3\.99/g,'US$ 5.90').replace(/US\$\s*12\.90/g,'US$ 14.90').replace(/US\$\s*7\.90/g,'US$ 8.90').replace(/US\$\s*699(?:\.00)?/g,'US$ 749.00');}
  PRICE.lastIndex=0;DONE.set(n,v);if(v!==o)n.nodeValue=v;});
 document.querySelectorAll('a[href]').forEach(function(a){if(a.__gv10===lang)return;a.__gv10=lang;var h=a.getAttribute('href')||'';
  if(lang==='pt'&&/buy\.stripe\.com/.test(h))a.setAttribute('href','/planos?lang=pt');
  if(lang==='en'&&/mercadopago/i.test(h)){var c=cardFor(a.firstChild||a);
   a.setAttribute('href',(c&&c[3])?('https://buy.stripe.com/'+c[3]+'?locale=en'):'/planos?lang=en');}
  else if(/^\/(planos|assinaturas|contratar|tax|cliente|pandora-one|cadastro|login|admin)/.test(h)&&!/lang=/.test(h))
   a.setAttribute('href',h+(h.indexOf('?')>=0?'&':'?')+'lang='+lang);});
 if(document.title){if(lang==='en')DICT.forEach(function(d){document.title=document.title.split(d[0]).join(d[1])});
  else DICT.slice().reverse().forEach(function(d){document.title=document.title.split(d[1]).join(d[0])});}
 document.querySelectorAll('[aria-label],[title],[placeholder]').forEach(function(e){if(e.__gv10a===lang)return;e.__gv10a=lang;
  ['aria-label','title','placeholder'].forEach(function(a){var s=e.getAttribute(a);if(!s)return;
   if(lang==='en')DICT.forEach(function(d){s=s.split(d[0]).join(d[1])});
   else DICT.slice().reverse().forEach(function(d){s=s.split(d[1]).join(d[0])});
   e.setAttribute(a,s)});});
}
function go(v){store(v);var u=new URL(location.href);u.searchParams.set('lang',v);location.assign(u.toString());}
document.addEventListener('click',function(ev){
 var b=ev.target.closest&&ev.target.closest('#gaia-seletor-unico button[data-l]');
 if(!b&&ev.target.closest){var r=ev.target.closest('button,a,[role=button]');
  if(r&&!r.closest('#gaia-seletor-unico')){var t=(r.textContent||'').trim().toUpperCase();
   var dl=r.getAttribute&& (r.getAttribute('data-lang')||r.getAttribute('data-l'));
   if(dl==='pt'||dl==='en')b={getAttribute:function(){return dl}};
   else if(t==='PT'||t==='EN')b={getAttribute:function(){return t.toLowerCase()}};}}
 if(b){ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();go(b.getAttribute('data-l'));}},true);
function selector(){if(!document.body)return;
 var s=document.getElementById('gaia-seletor-unico');
 if(!s){s=document.createElement('div');s.id='gaia-seletor-unico';document.body.appendChild(s);}
 if(!s.querySelector('button[data-l]'))s.innerHTML='<button type="button" data-l="pt">PT</button><span>|</span><button type="button" data-l="en">EN</button>';
 var path=location.pathname,home=(path==='/'||path==='/index.html'),pan=/pandora/.test(path);
 var top=home?'112px':(pan?'76px':'12px');
 s.style.cssText='position:fixed!important;top:'+top+'!important;right:12px!important;z-index:2147483000!important;display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;align-items:center;flex-wrap:nowrap!important;white-space:nowrap!important;min-width:104px!important;width:auto!important;max-width:none!important;gap:2px;background:rgba(10,14,24,.96);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:3px 6px;font:600 13px system-ui';
 s.removeAttribute('aria-hidden');if(document.body.lastChild!==s)document.body.appendChild(s);
 s.querySelectorAll('button').forEach(function(b){var on=b.getAttribute('data-l')===lang;
  b.style.cssText='border:0;border-radius:999px;min-width:38px!important;min-height:28px;white-space:nowrap!important;flex:none!important;cursor:pointer;pointer-events:auto!important;display:inline-block!important;visibility:visible!important;opacity:1!important;'+(on?'background:#fff;color:#111':'background:transparent;color:#fff');});
 document.querySelectorAll('#gaia-lang-toggle,#gaia-lang-static,.gx-lang-group,.gx-lang-btn,button[data-lang],a[data-lang],[aria-label="Language / Idioma"],[aria-label="Idioma"],[aria-label="Language"]').forEach(function(e){
  if(e.id==='gaia-seletor-unico'||e.closest('#gaia-seletor-unico'))return;
  e.style.setProperty('display','none','important');
  if(e.parentNode)e.parentNode.removeChild(e);});
 document.querySelectorAll('button,a,div,nav,span').forEach(function(e){
  if(e===s||s.contains(e))return;
  var t=(e.textContent||'').replace(/\s+/g,' ').trim();
  if(t.length<=14&&/^(PT|EN|PT\s*[|\/]\s*EN|EN\s*[|\/]\s*PT|Language|Idioma|Language \/ Idioma)$/.test(t)&&e.querySelectorAll('button,a').length<=2)
   if(e.parentNode)e.parentNode.removeChild(e);});
}
function lum(c){var m=(c||'').match(/[\d.]+/g);if(!m||m.length<3)return null;
 if(m.length>3&&+m[3]===0)return null;return (+m[0]*299+ +m[1]*587+ +m[2]*114)/1000}
function bgLum(e){var n=e;while(n&&n!==document.documentElement){var l=lum(getComputedStyle(n).backgroundColor);if(l!==null)return l;n=n.parentElement}
 return document.body?lum(getComputedStyle(document.body).backgroundColor):null}
function contrast(){document.querySelectorAll('h1,h2,h3,h4,.card h3,.card h2,.card h4,.plan-name,.plan-title,.price-name,.price,.plan-price,[class*=price],[class*=plan] h3,[class*=plan] h4,[class*=card] h3,[class*=card] h4,section h2,section h3,article h3').forEach(function(e){
  if(e.closest('#gaia-seletor-unico')||!(e.textContent||'').trim())return;
  var fg=lum(getComputedStyle(e).color),bg=bgLum(e);
  if(fg===null||bg===null)return;
  if(Math.abs(fg-bg)<170)e.style.setProperty('color',bg>150?'#101828':'#f8fafc','important');});
 document.querySelectorAll('a[href*="wa.me"],a[href*="whatsapp"]').forEach(function(e){e.style.setProperty('color','#ffffff','important')});}
function cliente(){if(!/cliente/.test(location.pathname))return;
 var st=document.getElementById('gaia-v10-cliente');
 if(!st){st=document.createElement('style');st.id='gaia-v10-cliente';document.head.appendChild(st);}
 st.textContent='#gaia-lang-toggle,#gaia-lang-static{display:none!important}#gaia-seletor-unico{white-space:nowrap!important;min-width:104px!important;flex-wrap:nowrap!important}body{visibility:visible!important;opacity:1!important}.grid{display:flex!important;flex-direction:column!important;gap:16px!important}.nx-panel{width:100%!important;box-sizing:border-box!important}.nx-summary,.nx-summary *{color:#f4f7ff!important}.nx-summary a{color:#9fd0ff!important}button,a{pointer-events:auto!important}';}
var busy=false,tick=0,pending=null;
function run(){if(busy||!document.body)return;busy=true;tick++;
 try{selector();cliente();fixText();if(tick%5===1)contrast();}catch(e){}busy=false;}
function queue(){if(pending)return;pending=setTimeout(function(){pending=null;run();},120);}
run();document.addEventListener('DOMContentLoaded',run);
// No polling loop: the debounced MutationObserver below handles dynamic content.
try{new MutationObserver(function(muts){
 for(var i=0;i<muts.length;i++){var t=muts[i].target;
  if(t&&t.nodeType===1&&t.closest&&t.closest('#gaia-seletor-unico'))continue;
  queue();return;}}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});}catch(e){}
}catch(e){}})();
/* gaia-canonical-v10c END */
/* gaia-canonical-v12 START */
(function(){try{if(window.__gaiaV12)return;window.__gaiaV12=1;
var q=new URLSearchParams(location.search),lang=q.get('lang');
if(lang!=='pt'&&lang!=='en'){try{lang=localStorage.getItem('gaia_lang')}catch(e){}}
if(lang!=='en')lang='pt';
var D=[
["02 · Tecnologia & Engenharia Fiscal","02 · Technology & Tax Engineering"],
["Tecnologia & Engenharia Fiscal","Technology & Tax Engineering"],
["Motores CBS, IBS e IS auditáveis em loopback isolado.","Auditable CBS, IBS and IS engines in isolated loopback."],
["Motores Fiscais (Regular · Simples · DANFSe)","Tax Engines (Regular · Simples · DANFSe)"],
["Validação em lote de NF-e 55 e DANFSe em milissegundos.","Batch validation of NF-e 55 and DANFSe in milliseconds."],
["Orquestração autônoma via Pandora One em loopback.","Autonomous orchestration via Pandora One in loopback."],
["Motores fiscais isolados com rastreabilidade jurídica.","Isolated tax engines with legal traceability."],
["Cálculo automatizado da Reforma Tributária (LC 214/2025).","Automated Tax Reform calculation (LC 214/2025)."],
["300 req/dia Dev + Antigravity","300 req/day Dev + Antigravity"],
["03 · Experiência Interativa & Colaboração","03 · Interactive Experience & Collaboration"],
["Experiência Interativa & Colaboração","Interactive Experience & Collaboration"],
["WebGL, OffscreenCanvas e presença em tempo real no navegador.","WebGL, OffscreenCanvas and real-time presence in the browser."],
["presença em tempo real no navegador","real-time presence in the browser"],
["Sincronia instantânea","Instant synchronization"],["zero impacto na infra","zero impact on infrastructure"],
["Criar Conta e Testar Agora","Create Account and Try Now"],
["Colaboração em tempo real","Real-time collaboration"],["Salas compartilhadas","Shared rooms"],
["04 · Contato & Ativação Imediata","04 · Contact & Immediate Activation"],
["Contato & Ativação Imediata","Contact & Immediate Activation"],
["Pronto para operar do rascunho à entrega assinada.","Ready to operate from draft to signed delivery."],
["Contratar Plano Agora","Subscribe to a Plan Now"],["Comparar Benefícios","Compare Benefits"],
["Conformidade Legal Brasil:","Brazil Legal Compliance:"],
["Baixar Aplicativo GAIA NEMISIS","Download the GAIA NEMISIS App"],
["Instale o aplicativo oficial GAIA (com ícone oficial e acesso em tela cheia) no seu Android, iPhone ou computador.","Install the official GAIA app (with official icon and full-screen access) on your Android, iPhone or computer."],
["Instalar aplicativo agora","Install the app now"],["Instalar aplicativo","Install app"],
["Adicionar à Tela de Início","Add to Home Screen"],["Pular introdução","Skip intro"],
["Cérebro digital da sua empresa","Your company's digital brain"],
["Acesso Administrativo","Admin Access"],["Fale com a GAIA","Talk to GAIA"],
["Serviços Digitais","Digital Services"],["Automação e IA","Automation and AI"],
["Marketing e Conteúdo","Marketing and Content"],["Assinaturas e Serviços","Subscriptions and Services"],
["Planos mensais","Monthly plans"],["Ver planos e serviços","See plans and services"],
["Ver planos e preços","See plans and pricing"],["Acesso rápido","Quick access"],
["Soluções por área","Solutions by area"],["Painel do Cliente","Client Dashboard"],
["Política de Privacidade (LGPD)","Privacy Policy (LGPD)"],["Privacidade (LGPD)","Privacy (LGPD)"],
["Termos de Uso","Terms of Use"],["Todos os direitos reservados","All rights reserved"],
["Falar no WhatsApp","Chat on WhatsApp"],["Perguntas frequentes","Frequently asked questions"],
["Serviços avulsos","One-off services"],["Área do Cliente","Client Area"],["Área do cliente","Client area"],
["Portal do cliente","Client portal"],["Sua Gaia hoje","Your Gaia today"],
["Meus pedidos","My orders"],["Meus projetos","My projects"],
["Exportar meus dados","Export my data"],["Excluir minha conta","Delete my account"],
["Testar TAX agora","Try TAX now"],["Explorar Pandora One","Explore Pandora One"],
["Explorar Assinaturas","Explore Subscriptions"],["Baixar App","Download App"],
["Central de ajuda","Help center"],["Status do sistema","System status"],
["Redes sociais","Social media"],["Siga a GAIA","Follow GAIA"],
["AUDITORIA XML","XML AUDIT"],["13 AGENTES IA","13 AI AGENTS"],["AGENTES IA","AI AGENTS"],
["Desenvolvimento","Development"],["Agentes 24/7","24/7 Agents"],["Presença","Presence"],
["Isolamento","Isolation"],["Institucional","Institutional"],["Navegação","Navigation"],
["Produtos","Products"],["Empresa","Company"],["Comunidade","Community"],["Documentação","Documentation"],
["Recursos","Features"],["Contato","Contact"],["Suporte","Support"],["Início","Home"],
["Entrar","Sign in"],["Cadastrar","Sign up"],["Configurações","Settings"],["Notificações","Notifications"],
["Perfil","Profile"],["Histórico","History"],["Sair","Sign out"],["Voltar","Back"],
["Salvar","Save"],["Cancelar","Cancel"],["Confirmar","Confirm"],["Carregando","Loading"],
["Ajuda","Help"],["Sobre nós","About us"],["Legal","Legal"],["Planos","Plans"],["Serviços","Services"],
["Criar conta grátis","Create free account"],["Criar conta","Create account"],["Nome completo","Full name"],
["Confirmar senha","Confirm password"],["Já tem conta?","Already have an account?"],
["Ainda não tem conta?","Don't have an account yet?"],["Esqueci minha senha","Forgot my password"],
["Recuperar senha","Recover password"],["Recuperar acesso","Recover access"],
["Aceito os Termos de Uso e a Política de Privacidade (LGPD)","I accept the Terms of Use and the Privacy Policy (LGPD)"],
["Bem-vindo à GAIA","Welcome to GAIA"],["Bem-vindo","Welcome"],
["Entre com o e-mail da sua conta verificada.","Sign in with your verified account email."],
["Entrar na minha conta","Sign in to my account"],["Confirmar e-mail","Confirm email"],
["Verifique seu e-mail","Check your email"],["Reenviar e-mail","Resend email"],
["costmer","customer"],["e a LGPD","and the LGPD"],["automátically","automatically"],
["Última atualização","Last updated"],["Vigência","Effective date"],["Imprimir","Print"],
["Voltar ao início","Back to home"],["Disposições gerais","General provisions"],
["Responsabilidades","Responsibilities"],["Cancelamento","Cancellation"],
["Dados pessoais","Personal data"],["Direitos do titular","Data subject rights"],
["Segurança","Security"],["Alterações","Changes"],["Definições","Definitions"],
["Objeto","Purpose"],["Pagamentos","Payments"],["Privacidade","Privacy"],
["Modo Escuro","Dark mode"],["Modo Claro","Light mode"],["Abrir menu","Open menu"],["Fechar menu","Close menu"],
["Grátis","Free"],["grátis","free"],["Sem fidelidade","No lock-in"],["cancele quando quiser","cancel anytime"],
["Assinar agora","Subscribe now"],["Assine agora","Subscribe now"],["Começar agora","Get started"],
["Saiba mais","Learn more"],["Ver planos","View plans"],["Planos e preços","Plans and pricing"],
["Compare os planos mensais da GAIA NEMISIS.","Compare GAIA NEMISIS monthly plans."],
["Limites mensais claros","Clear monthly limits"],["Plano em destaque","Featured plan"],
["PLANO EM DESTAQUE","FEATURED PLAN"],["por mês","per month"],["/mês","/month"],
["chamadas grátis","free calls"],["10 chamadas grátis","10 free calls"],
["Workspace Tributário","Tax Workspace"],["Abrir Workspace Tributário","Open Tax Workspace"],
["Fontes e limites","Sources and limits"],["Ver Planos Oficiais","See Official Plans"],
["Sua sessão expirou. Entre novamente no portal.","Your session expired. Sign in again on the portal."],
["Carregando dados reais da sessão…","Loading real session data…"],
["Entre para ver plano e uso reais.","Sign in to see your real plan and usage."],
["Exporte os dados da sua conta em JSON","Export your account data as JSON"],
["Nenhum projeto ainda.","No projects yet."],["registrado","registered"],
["Mestre Ilimitado","Unlimited Master"],["ADMINISTRADOR","ADMINISTRATOR"],["VISITANTE","VISITOR"],
["Sessão protegida","Protected session"],["Digite sua mensagem","Type your message"],
["Falar com a Gaia","Talk to Gaia"],["Nova conversa","New conversation"],["CONVERSAS","CONVERSATIONS"],
];
D.sort(function(a,b){return b[0].length-a[0].length});
var MAP={};D.forEach(function(d){MAP[d[0]]=d[1]});
function tr(v){if(lang!=='en'||!v)return v;var s=v.replace(/ /g,' ');
 for(var i=0;i<D.length;i++){if(s.indexOf(D[i][0])>=0)s=s.split(D[i][0]).join(D[i][1]);}
 return s}
function roots(){var out=[document],seen=[];
 function scan(r){var els=r.querySelectorAll?r.querySelectorAll('*'):[];
  for(var i=0;i<els.length;i++){var e=els[i];
   if(e.shadowRoot&&seen.indexOf(e.shadowRoot)<0){seen.push(e.shadowRoot);out.push(e.shadowRoot);scan(e.shadowRoot);}
   if(e.tagName==='IFRAME'){try{var d=e.contentDocument;if(d&&out.indexOf(d)<0){out.push(d);scan(d);}}catch(x){}}}}
 try{scan(document)}catch(e){}return out}
function fixRoot(r){var legal=/termos|privacidade/.test(location.pathname);if(legal&&r===document){['header','footer','nav'].forEach(function(sel){document.querySelectorAll(sel).forEach(function(el){fixRoot(el)});});document.querySelectorAll('h1,h2,h3,button').forEach(function(e){var t=(e.textContent||'').replace(/\s+/g,' ').trim();if(MAP[t])e.textContent=MAP[t];});return;}
 try{var w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT),nodes=[],n;
  while(n=w.nextNode()){var p=n.parentElement;
   if(!p||/SCRIPT|STYLE|TEXTAREA/.test(p.tagName)||p.closest('#gaia-seletor-unico'))continue;nodes.push(n);}
  nodes.forEach(function(n){var v=priceFix(tr(n.nodeValue));if(v!==n.nodeValue)n.nodeValue=v;});}catch(e){}
 try{r.querySelectorAll('h1,h2,h3,h4,p,a,button,li,span,div,footer *').forEach(function(e){
   if(e.closest&&e.closest('#gaia-seletor-unico'))return;
   var t=(e.textContent||'').replace(/\s+/g,' ').trim();
   if(!MAP[t])return;
   var kids=e.children,ok=true;
   for(var i=0;i<kids.length;i++){if(!/^(SPAN|STRONG|EM|I|B|BR|SMALL)$/.test(kids[i].tagName)){ok=false;break}}
   if(ok&&e.textContent.trim()!==MAP[t])e.textContent=MAP[t];});}catch(e){}
 try{r.querySelectorAll('[aria-label],[title],[placeholder],[alt]').forEach(function(e){
   ['aria-label','title','placeholder','alt'].forEach(function(a){var s=e.getAttribute(a);
    if(s){var v=tr(s);if(v!==s)e.setAttribute(a,v)}});});}catch(e){}
}
function selectorFix(){var s=document.getElementById('gaia-seletor-unico');if(!s)return;
 if(s.parentNode!==document.documentElement)document.documentElement.appendChild(s);
 var st=s.style;
 st.setProperty('position','fixed','important');
 st.setProperty('right','12px','important');
 st.setProperty('left','auto','important');
 st.setProperty('max-width','calc(100vw - 24px)','important');
 st.setProperty('width','auto','important');
 st.setProperty('min-width','104px','important');
 st.setProperty('box-sizing','border-box','important');
 st.setProperty('transform','none','important');
 st.setProperty('margin','0','important');
 st.setProperty('flex-wrap','nowrap','important');
 st.setProperty('white-space','nowrap','important');
 s.querySelectorAll('button').forEach(function(b){
  b.style.setProperty('flex','none','important');
  b.style.setProperty('white-space','nowrap','important');});
 if(/cliente/.test(location.pathname)){
  document.documentElement.style.setProperty('overflow-x','clip','important');
  if(document.body)document.body.style.setProperty('overflow-x','clip','important');}}

function priceFix(v){
 if(lang==='en'){
  v=v.replace(/R\$\s*0(?:[.,]00)?(?![\d.,])/g,'US$ 0.00')
     .replace(/US\$\s*0(?![\d.,])/g,'US$ 0.00')
     .replace(/US\$\s*7\.99/g,'US$ 9.90').replace(/US\$\s*15\.99/g,'US$ 29.90')
     .replace(/US\$\s*29\.99/g,'US$ 79.90').replace(/US\$\s*3\.99/g,'US$ 5.90')
     .replace(/Mercado Pago/g,'Stripe');
 }else{
  v=v.replace(/US\$\s*0(?:[.,]00)?(?![\d.,])/g,'R$ 0,00')
     .replace(/R\$\s*0(?![\d.,])/g,'R$ 0,00');
 }
 return v}
function titleFix(){
 var p=location.pathname,t=null;
 var PT={'/':'GAIA NEMISIS | Inteligência Corporativa 3D · TAX · Pandora One',
 '/planos':'Planos | GAIA NEMISIS','/assinaturas':'Assinaturas | GAIA NEMISIS',
 '/contratar':'Contratar | GAIA NEMISIS','/tax':'GAIA TAX | GAIA NEMISIS',
 '/cliente':'Portal do cliente | GAIA NEMISIS','/cadastro.html':'Cadastro | GAIA NEMISIS',
 '/login':'Entrar | GAIA NEMISIS','/termos.html':'Termos de Uso | GAIA NEMISIS',
 '/privacidade.html':'Privacidade (LGPD) | GAIA NEMISIS','/admin.html':'Admin | GAIA NEMISIS',
 '/pandora-one':'Pandora One | GAIA NEMISIS'};
 var EN={'/':'GAIA NEMISIS | 3D Corporate Intelligence · TAX · Pandora One',
 '/planos':'Plans | GAIA NEMISIS','/assinaturas':'Subscriptions | GAIA NEMISIS',
 '/contratar':'Subscribe | GAIA NEMISIS','/tax':'GAIA TAX | GAIA NEMISIS',
 '/cliente':'Client portal | GAIA NEMISIS','/cadastro.html':'Sign up | GAIA NEMISIS',
 '/login':'Sign in | GAIA NEMISIS','/termos.html':'Terms of Use | GAIA NEMISIS',
 '/privacidade.html':'Privacy (LGPD) | GAIA NEMISIS','/admin.html':'Admin | GAIA NEMISIS',
 '/pandora-one':'Pandora One | GAIA NEMISIS'};
 t=(lang==='en'?EN:PT)[p];
 if(t&&document.title!==t)document.title=t;}
function linksFix(){
 document.querySelectorAll('a[href]').forEach(function(a){
  var h=a.getAttribute('href')||'';
  if(!h||h.charAt(0)==='#'||/^(mailto:|tel:|javascript:)/i.test(h))return;
  if(lang==='pt'&&/buy\.stripe\.com/.test(h)){a.setAttribute('href','/planos?lang=pt');return}
  if(lang==='en'&&/mercadopago/i.test(h)){a.setAttribute('href','/planos?lang=en');return}
  var internal=/^\/(?!\/)/.test(h)||/^[\w-]+\.html(\?|#|$)/.test(h)||/^(planos|assinaturas|contratar|tax|cliente|pandora-one|cadastro|login|admin|termos|privacidade)(\?|#|\/|$)/.test(h);
  if(!internal||/^\/api\//.test(h))return;
  try{var u=new URL(h,location.origin);
   if(u.origin!==location.origin)return;
   u.searchParams.set('lang',lang);
   var nh=u.pathname+u.search+u.hash;
   if(nh!==h)a.setAttribute('href',nh);}catch(e){}});}
function rivalsFix(){
 document.querySelectorAll('#gaia-lang-toggle,#gaia-lang-static,.gx-lang-group,.gx-lang-btn,button[data-lang],a[data-lang]').forEach(function(e){
  if(e.closest&&e.closest('#gaia-seletor-unico'))return;
  e.style.setProperty('display','none','important');
  if(e.parentNode)e.parentNode.removeChild(e);});
 document.querySelectorAll('button,a,div,nav,span').forEach(function(e){
  if(e.id==='gaia-seletor-unico'||(e.closest&&e.closest('#gaia-seletor-unico')))return;
  var t=(e.textContent||'').replace(/\s+/g,' ').trim();
  if(t.length<=14&&/^(PT|EN|PT\s*[|/]\s*EN|EN\s*[|/]\s*PT|Language|Idioma|Language \/ Idioma)$/.test(t)&&e.querySelectorAll('button,a').length<=2)
   if(e.parentNode)e.parentNode.removeChild(e);});}
function lum(c){var m=(c||'').match(/[\d.]+/g);if(!m||m.length<3)return null;
 if(m.length>3&&+m[3]===0)return null;return (+m[0]*299+ +m[1]*587+ +m[2]*114)/1000}
function bgLum(e){var n=e;while(n&&n!==document.documentElement){
  var l=lum(getComputedStyle(n).backgroundColor);if(l!==null)return l;n=n.parentElement}
 return document.body?lum(getComputedStyle(document.body).backgroundColor):null}
function contrastFix(){
 document.querySelectorAll('h1,h2,h3,h4,p,li,a,label,td,th,small,span,button').forEach(function(e){
  if(e.closest&&e.closest('#gaia-seletor-unico'))return;
  if(!(e.textContent||'').trim())return;
  var fg=lum(getComputedStyle(e).color),bg=bgLum(e);
  if(fg===null||bg===null)return;
  if(Math.abs(fg-bg)<150)e.style.setProperty('color',bg>150?'#101828':'#f8fafc','important');});}

function run(){try{selectorFix();rivalsFix();titleFix();linksFix();roots().forEach(fixRoot);contrastFix();}catch(e){}}
run();document.addEventListener('DOMContentLoaded',run);
// No polling loop: MutationObserver handles dynamic content changes.
try{new MutationObserver(function(){setTimeout(run,30)}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});}catch(e){}
}catch(e){}})();
/* gaia-canonical-v12 END */
/* gaia-canonical-v13 START */
(function(){try{if(window.__gaiaV13)return;window.__gaiaV13=1;
var q=new URLSearchParams(location.search),lang=q.get('lang');
if(lang!=='pt'&&lang!=='en'){try{lang=localStorage.getItem('gaia_lang')}catch(e){}}
if(lang!=='en')lang='pt';
var D=[
["02 · Tecnologia & Engenharia Fiscal","02 · Technology & Tax Engineering"],
["Tecnologia & Engenharia Fiscal","Technology & Tax Engineering"],
["Motores CBS, IBS e IS auditáveis em loopback isolado.","Auditable CBS, IBS and IS engines in isolated loopback."],
["Motores Fiscais (Regular · Simples · DANFSe)","Tax Engines (Regular · Simples · DANFSe)"],
["Validação em lote de NF-e 55 e DANFSe em milissegundos.","Batch validation of NF-e 55 and DANFSe in milliseconds."],
["Orquestração autônoma via Pandora One em loopback.","Autonomous orchestration via Pandora One in loopback."],
["Motores fiscais isolados com rastreabilidade jurídica.","Isolated tax engines with legal traceability."],
["Cálculo automatizado da Reforma Tributária (LC 214/2025).","Automated Tax Reform calculation (LC 214/2025)."],
["300 req/dia Dev + Antigravity","300 req/day Dev + Antigravity"],
["03 · Experiência Interativa & Colaboração","03 · Interactive Experience & Collaboration"],
["Experiência Interativa & Colaboração","Interactive Experience & Collaboration"],
["WebGL, OffscreenCanvas e presença em tempo real no navegador.","WebGL, OffscreenCanvas and real-time presence in the browser."],
["presença em tempo real no navegador","real-time presence in the browser"],
["Sincronia instantânea","Instant synchronization"],["zero impacto na infra","zero impact on infrastructure"],
["Criar Conta e Testar Agora","Create Account and Try Now"],
["Colaboração em tempo real","Real-time collaboration"],["Salas compartilhadas","Shared rooms"],
["04 · Contato & Ativação Imediata","04 · Contact & Immediate Activation"],
["Contato & Ativação Imediata","Contact & Immediate Activation"],
["Pronto para operar do rascunho à entrega assinada.","Ready to operate from draft to signed delivery."],
["Contratar Plano Agora","Subscribe to a Plan Now"],["Comparar Benefícios","Compare Benefits"],
["Conformidade Legal Brasil:","Brazil Legal Compliance:"],
["Baixar Aplicativo GAIA NEMISIS","Download the GAIA NEMISIS App"],
["Instale o aplicativo oficial GAIA (com ícone oficial e acesso em tela cheia) no seu Android, iPhone ou computador.","Install the official GAIA app (with official icon and full-screen access) on your Android, iPhone or computer."],
["Instalar aplicativo agora","Install the app now"],["Instalar aplicativo","Install app"],
["Adicionar à Tela de Início","Add to Home Screen"],["Pular introdução","Skip intro"],
["Cérebro digital da sua empresa","Your company's digital brain"],
["Acesso Administrativo","Admin Access"],["Fale com a GAIA","Talk to GAIA"],
["Serviços Digitais","Digital Services"],["Automação e IA","Automation and AI"],
["Marketing e Conteúdo","Marketing and Content"],["Assinaturas e Serviços","Subscriptions and Services"],
["Planos mensais","Monthly plans"],["Ver planos e serviços","See plans and services"],
["Ver planos e preços","See plans and pricing"],["Acesso rápido","Quick access"],
["Soluções por área","Solutions by area"],["Painel do Cliente","Client Dashboard"],
["Política de Privacidade (LGPD)","Privacy Policy (LGPD)"],["Privacidade (LGPD)","Privacy (LGPD)"],
["Termos de Uso","Terms of Use"],["Todos os direitos reservados","All rights reserved"],
["Falar no WhatsApp","Chat on WhatsApp"],["Perguntas frequentes","Frequently asked questions"],
["Serviços avulsos","One-off services"],["Área do Cliente","Client Area"],["Área do cliente","Client area"],
["Portal do cliente","Client portal"],["Sua Gaia hoje","Your Gaia today"],
["Meus pedidos","My orders"],["Meus projetos","My projects"],
["Exportar meus dados","Export my data"],["Excluir minha conta","Delete my account"],
["Testar TAX agora","Try TAX now"],["Explorar Pandora One","Explore Pandora One"],
["Explorar Assinaturas","Explore Subscriptions"],["Baixar App","Download App"],
["Central de ajuda","Help center"],["Status do sistema","System status"],
["Redes sociais","Social media"],["Siga a GAIA","Follow GAIA"],
["AUDITORIA XML","XML AUDIT"],["13 AGENTES IA","13 AI AGENTS"],["AGENTES IA","AI AGENTS"],
["Desenvolvimento","Development"],["Agentes 24/7","24/7 Agents"],["Presença","Presence"],
["Isolamento","Isolation"],["Institucional","Institutional"],["Navegação","Navigation"],
["Produtos","Products"],["Empresa","Company"],["Comunidade","Community"],["Documentação","Documentation"],
["Recursos","Features"],["Contato","Contact"],["Suporte","Support"],["Início","Home"],
["Entrar","Sign in"],["Cadastrar","Sign up"],["Configurações","Settings"],["Notificações","Notifications"],
["Perfil","Profile"],["Histórico","History"],["Sair","Sign out"],["Voltar","Back"],
["Salvar","Save"],["Cancelar","Cancel"],["Confirmar","Confirm"],["Carregando","Loading"],
[["Centro de Comando Administrativo","Administrative Command Center"],["Estabilidade Contínua 24h (operacao.jsonl)","24h Continuous Stability (operacao.jsonl)"],["Auto-Reparo Delimitado (Bounded Self-Healing)","Bounded Self-Healing"],["Alertas de Operador / Circuit Breaker","Operator Alerts / Circuit Breaker"],["Serviços Systemd, Timers & Checks do Watchdog","Systemd Services, Timers & Watchdog Checks"],["Matriz Viva dos 13 Agentes GAIA (6 IA + 7 Determinísticos • Individual & Conjunta)","Live Matrix of the 13 GAIA Agents (6 AI + 7 Deterministic • Individual & Joint)"],["9 Linguagens Ativas","9 Active Languages"],["Verificação Estrutural, Formal & Testes","Structural & Formal Verification and Tests"],["Auto-Evolução Controlada (Bounded Self-Deploy • GUARDIAN + AUTHORIZER + Rollback)","Controlled Self-Evolution (Bounded Self-Deploy • GUARDIAN + AUTHORIZER + Rollback)"],["Console Técnico de Execução de Agentes IA (Ollama qwen3:30b-a3b / qwen3:8b + GUARDIAN)","AI Agent Technical Execution Console (Ollama qwen3:30b-a3b / qwen3:8b + GUARDIAN)"],["Somente Rascunho Auditado • Zero Disparo Externo","Audited Draft Only • Zero External Dispatch"],["Aguardando comando administrativo...","Waiting for an administrative command..."],["Homologação Comercial dos 10 Produtos","Commercial Certification of the 10 Products"],["Financeiro & Mercado Pago (Somente Leitura)","Finance & Mercado Pago (Read Only)"],["Resumo por SKU","Summary by SKU"],["QA Funcional de Soluções & Entrega Privada","Functional QA of Solutions & Private Delivery"],["Relatórios de Homologação (/var/lib/gaia-homologacao)","Certification Reports (/var/lib/gaia-homologacao)"],["CRM, Leads Inbound & Comunicação Comercial","CRM, Inbound Leads & Commercial Communication"],["Fila Operacional & Suporte do Portal","Operational Queue & Portal Support"],["Dossiê Acionável PNCP (Triagem Humana — Sem Raspagem Privada)","Actionable PNCP Dossier (Human Triage — No Private Scraping)"],["Corretor de Oportunidades Privadas & Sistema S (AUTHORIZER+GUARDIAN 24/7)","Private Opportunity Broker & Sistema S (AUTHORIZER+GUARDIAN 24/7)"],["Backups & Drill Real de Restauração Isolada","Backups & Real Isolated Restore Drill"],["Manifesto SHA-256 de Release & Rollback","SHA-256 Release & Rollback Manifest"],["Trilha de Auditoria Administrativa (admin_audit_log)","Administrative Audit Trail (admin_audit_log)"],["Últimos 25 eventos","Latest 25 events"],["Componente / Check","Component / Check"],["Estado","Status"],["Detalhe / Latência","Detail / Latency"],["Código","Code"],["Serviço","Service"],["Produção","Production"],["Qualidade","Quality"],["Entrega","Delivery"],["Habilitado","Enabled"],["Referência Auditável (SHA-256)","Auditable Reference (SHA-256)"],["Fase","Phase"],["Pedidos","Orders"],["Elegíveis","Eligible"],["Órgão","Agency"],["Referência","Reference"],["Prazo","Deadline"],["Ação","Action"],["Fonte","Source"],["Entidade","Entity"],["Tipo","Type"],["Estágio Pipeline","Pipeline Stage"],["Timestamp (UTC)","Timestamp (UTC)"],["Detalhes","Details"],["PRODUÇÃO LIVE","LIVE PRODUCTION"],["INBOUND ATIVO","INBOUND ACTIVE"],["ATIVO","ACTIVE"],["Acesso Administrativo","Admin Access"],["Recuperar acesso","Recover access"],["Recuperar senha","Recover password"],["Esqueci minha senha","Forgot my password"],["Usuários","Users"],["Total de usuários","Total users"],["Sessão protegida","Protected session"],["ADMINISTRADOR","ADMINISTRATOR"],["VISITANTE","VISITOR"],["Entrar","Sign in"],["Sair","Sign out"],["Carregando","Loading"],["Atualizar","Refresh"],["Salvar","Save"],["Cancelar","Cancel"]],["Ajuda","Help"],["Sobre nós","About us"],["Legal","Legal"],["Planos","Plans"],["Serviços","Services"],
["Criar conta grátis","Create free account"],["Criar conta","Create account"],["Nome completo","Full name"],
["Confirmar senha","Confirm password"],["Já tem conta?","Already have an account?"],
["Ainda não tem conta?","Don't have an account yet?"],["Esqueci minha senha","Forgot my password"],
["Recuperar senha","Recover password"],["Recuperar acesso","Recover access"],
["Aceito os Termos de Uso e a Política de Privacidade (LGPD)","I accept the Terms of Use and the Privacy Policy (LGPD)"],
["Bem-vindo à GAIA","Welcome to GAIA"],["Bem-vindo","Welcome"],
["Entre com o e-mail da sua conta verificada.","Sign in with your verified account email."],
["Entrar na minha conta","Sign in to my account"],["Confirmar e-mail","Confirm email"],
["Verifique seu e-mail","Check your email"],["Reenviar e-mail","Resend email"],
["costmer","customer"],["e a LGPD","and the LGPD"],["automátically","automatically"],
["Última atualização","Last updated"],["Vigência","Effective date"],["Imprimir","Print"],
["Voltar ao início","Back to home"],["Disposições gerais","General provisions"],
["Responsabilidades","Responsibilities"],["Cancelamento","Cancellation"],
["Dados pessoais","Personal data"],["Direitos do titular","Data subject rights"],
["Segurança","Security"],["Alterações","Changes"],["Definições","Definitions"],
["Objeto","Purpose"],["Pagamentos","Payments"],["Privacidade","Privacy"],
["Modo Escuro","Dark mode"],["Modo Claro","Light mode"],["Abrir menu","Open menu"],["Fechar menu","Close menu"],
["Grátis","Free"],["grátis","free"],["Sem fidelidade","No lock-in"],["cancele quando quiser","cancel anytime"],
["Assinar agora","Subscribe now"],["Assine agora","Subscribe now"],["Começar agora","Get started"],
["Saiba mais","Learn more"],["Ver planos","View plans"],["Planos e preços","Plans and pricing"],
["Compare os planos mensais da GAIA NEMISIS.","Compare GAIA NEMISIS monthly plans."],
["Limites mensais claros","Clear monthly limits"],["Plano em destaque","Featured plan"],
["PLANO EM DESTAQUE","FEATURED PLAN"],["por mês","per month"],["/mês","/month"],
["chamadas grátis","free calls"],["10 chamadas grátis","10 free calls"],
["Workspace Tributário","Tax Workspace"],["Abrir Workspace Tributário","Open Tax Workspace"],
["Fontes e limites","Sources and limits"],["Ver Planos Oficiais","See Official Plans"],
["Sua sessão expirou. Entre novamente no portal.","Your session expired. Sign in again on the portal."],
["Carregando dados reais da sessão…","Loading real session data…"],
["Entre para ver plano e uso reais.","Sign in to see your real plan and usage."],
["Exporte os dados da sua conta em JSON","Export your account data as JSON"],
["Nenhum projeto ainda.","No projects yet."],["registrado","registered"],
["Mestre Ilimitado","Unlimited Master"],["ADMINISTRADOR","ADMINISTRATOR"],["VISITANTE","VISITOR"],
["Sessão protegida","Protected session"],["Digite sua mensagem","Type your message"],
["Falar com a Gaia","Talk to Gaia"],["Nova conversa","New conversation"],["CONVERSAS","CONVERSATIONS"],
];
D.sort(function(a,b){return b[0].length-a[0].length});
var MAP={};D.forEach(function(d){MAP[d[0]]=d[1]});
function tr(v){if(lang!=='en'||!v)return v;var s=v.replace(/ /g,' ');
 for(var i=0;i<D.length;i++){if(s.indexOf(D[i][0])>=0)s=s.split(D[i][0]).join(D[i][1]);}
 return s}
function roots(){var out=[document],seen=[];
 function scan(r){var els=r.querySelectorAll?r.querySelectorAll('*'):[];
  for(var i=0;i<els.length;i++){var e=els[i];
   if(e.shadowRoot&&seen.indexOf(e.shadowRoot)<0){seen.push(e.shadowRoot);out.push(e.shadowRoot);scan(e.shadowRoot);}
   if(e.tagName==='IFRAME'){try{var d=e.contentDocument;if(d&&out.indexOf(d)<0){out.push(d);scan(d);}}catch(x){}}}}
 try{scan(document)}catch(e){}return out}
function fixRoot(r){var legal=/termos|privacidade/.test(location.pathname);if(legal&&r===document){['header','footer','nav'].forEach(function(sel){document.querySelectorAll(sel).forEach(function(el){fixRoot(el)});});document.querySelectorAll('h1,h2,h3,button').forEach(function(e){var t=(e.textContent||'').replace(/\s+/g,' ').trim();if(MAP[t])e.textContent=MAP[t];});return;}
 try{var w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT),nodes=[],n;
  while(n=w.nextNode()){var p=n.parentElement;
   if(!p||/SCRIPT|STYLE|TEXTAREA/.test(p.tagName)||p.closest('#gaia-seletor-unico'))continue;nodes.push(n);}
  nodes.forEach(function(n){var v=priceFix(tr(n.nodeValue)).replace(/Plano{3,}s?/g,lang==='en'?'Plans':'Planos').replace(/Planoo\b/g,lang==='en'?'Plan':'Plano');if(v!==n.nodeValue)n.nodeValue=v;});}catch(e){}
 try{r.querySelectorAll('h1,h2,h3,h4,p,a,button,li,span,div,footer *').forEach(function(e){
   if(e.closest&&e.closest('#gaia-seletor-unico'))return;
   var t=(e.textContent||'').replace(/\s+/g,' ').trim();
   if(!MAP[t])return;
   var kids=e.children,ok=true;
   for(var i=0;i<kids.length;i++){if(!/^(SPAN|STRONG|EM|I|B|BR|SMALL)$/.test(kids[i].tagName)){ok=false;break}}
   if(ok&&e.textContent.trim()!==MAP[t])e.textContent=MAP[t];});}catch(e){}
 try{r.querySelectorAll('[aria-label],[title],[placeholder],[alt]').forEach(function(e){
   ['aria-label','title','placeholder','alt'].forEach(function(a){var s=e.getAttribute(a);
    if(s){var v=tr(s);if(v!==s)e.setAttribute(a,v)}});});}catch(e){}
}
function selectorFix(){var s=document.getElementById('gaia-seletor-unico');if(!s)return;
 if(s.parentNode!==document.documentElement)document.documentElement.appendChild(s);
 var st=s.style;
 st.setProperty('position','fixed','important');
 st.setProperty('right','12px','important');
 st.setProperty('left','auto','important');
 st.setProperty('max-width','calc(100vw - 24px)','important');
 st.setProperty('width','auto','important');
 st.setProperty('min-width','104px','important');
 st.setProperty('box-sizing','border-box','important');
 st.setProperty('transform','none','important');
 st.setProperty('margin','0','important');
 st.setProperty('flex-wrap','nowrap','important');
 st.setProperty('white-space','nowrap','important');
 s.querySelectorAll('button').forEach(function(b){
  b.style.setProperty('flex','none','important');
  b.style.setProperty('white-space','nowrap','important');});
 if(/cliente/.test(location.pathname)){
  document.documentElement.style.setProperty('overflow-x','clip','important');
  if(document.body)document.body.style.setProperty('overflow-x','clip','important');}}

function priceFix(v){
 if(lang==='en'){
  v=v.replace(/R\$\s*0(?:[.,]00)?(?![\d.,])/g,'US$ 0.00')
     .replace(/US\$\s*0(?![\d.,])/g,'US$ 0.00')
     .replace(/US\$\s*7\.99/g,'US$ 9.90').replace(/US\$\s*15\.99/g,'US$ 29.90')
     .replace(/US\$\s*29\.99/g,'US$ 79.90').replace(/US\$\s*3\.99/g,'US$ 5.90')
     .replace(/Mercado Pago/g,'Stripe');
 }else{
  v=v.replace(/US\$\s*0(?:[.,]00)?(?![\d.,])/g,'R$ 0,00')
     .replace(/R\$\s*0(?![\d.,])/g,'R$ 0,00');
 }
 return v}
function titleFix(){
 var p=location.pathname,t=null;
 var PT={'/':'GAIA NEMISIS | Inteligência Corporativa 3D · TAX · Pandora One',
 '/planos':'Planos | GAIA NEMISIS','/assinaturas':'Assinaturas | GAIA NEMISIS',
 '/contratar':'Contratar | GAIA NEMISIS','/tax':'GAIA TAX | GAIA NEMISIS',
 '/cliente':'Portal do cliente | GAIA NEMISIS','/cadastro.html':'Cadastro | GAIA NEMISIS',
 '/login':'Entrar | GAIA NEMISIS','/termos.html':'Termos de Uso | GAIA NEMISIS',
 '/privacidade.html':'Privacidade (LGPD) | GAIA NEMISIS','/admin.html':'Admin | GAIA NEMISIS',
 '/pandora-one':'Pandora One | GAIA NEMISIS'};
 var EN={'/':'GAIA NEMISIS | 3D Corporate Intelligence · TAX · Pandora One',
 '/planos':'Plans | GAIA NEMISIS','/assinaturas':'Subscriptions | GAIA NEMISIS',
 '/contratar':'Subscribe | GAIA NEMISIS','/tax':'GAIA TAX | GAIA NEMISIS',
 '/cliente':'Client portal | GAIA NEMISIS','/cadastro.html':'Sign up | GAIA NEMISIS',
 '/login':'Sign in | GAIA NEMISIS','/termos.html':'Terms of Use | GAIA NEMISIS',
 '/privacidade.html':'Privacy (LGPD) | GAIA NEMISIS','/admin.html':'Admin | GAIA NEMISIS',
 '/pandora-one':'Pandora One | GAIA NEMISIS'};
 t=(lang==='en'?EN:PT)[p];
 if(t&&document.title!==t)document.title=t;}
function linksFix(){
 document.querySelectorAll('a[href]').forEach(function(a){
  var h=a.getAttribute('href')||'';
  if(!h||h.charAt(0)==='#'||/^(mailto:|tel:|javascript:)/i.test(h))return;
  if(lang==='pt'&&/buy\.stripe\.com/.test(h)){a.setAttribute('href','/planos?lang=pt');return}
  if(lang==='en'&&/mercadopago/i.test(h)){a.setAttribute('href','/planos?lang=en');return}
  var internal=/^\/(?!\/)/.test(h)||/^[\w-]+\.html(\?|#|$)/.test(h)||/^(planos|assinaturas|contratar|tax|cliente|pandora-one|cadastro|login|admin|termos|privacidade)(\?|#|\/|$)/.test(h);
  if(!internal||/^\/api\//.test(h))return;
  try{var u=new URL(h,location.origin);
   if(u.origin!==location.origin)return;
   u.searchParams.set('lang',lang);
   var nh=u.pathname+u.search+u.hash;
   if(nh!==h)a.setAttribute('href',nh);}catch(e){}});}
function rivalsFix(){
 document.querySelectorAll('#gaia-lang-toggle,#gaia-lang-static,.gx-lang-group,.gx-lang-btn,button[data-lang],a[data-lang]').forEach(function(e){
  if(e.closest&&e.closest('#gaia-seletor-unico'))return;
  e.style.setProperty('display','none','important');
  if(e.parentNode)e.parentNode.removeChild(e);});
 document.querySelectorAll('button,a,div,nav,span').forEach(function(e){
  if(e.id==='gaia-seletor-unico'||(e.closest&&e.closest('#gaia-seletor-unico')))return;
  var t=(e.textContent||'').replace(/\s+/g,' ').trim();
  if(t.length<=14&&/^(PT|EN|PT\s*[|/]\s*EN|EN\s*[|/]\s*PT|Language|Idioma|Language \/ Idioma)$/.test(t)&&e.querySelectorAll('button,a').length<=2)
   if(e.parentNode)e.parentNode.removeChild(e);});}
function lum(c){var m=(c||'').match(/[\d.]+/g);if(!m||m.length<3)return null;
 if(m.length>3&&+m[3]===0)return null;return (+m[0]*299+ +m[1]*587+ +m[2]*114)/1000}
function bgLum(e){var n=e;while(n&&n!==document.documentElement){
  var l=lum(getComputedStyle(n).backgroundColor);if(l!==null)return l;n=n.parentElement}
 return document.body?lum(getComputedStyle(document.body).backgroundColor):null}
function contrastFix(){
 document.querySelectorAll('h1,h2,h3,h4,p,li,a,label,td,th,small,span,button').forEach(function(e){
  if(e.closest&&e.closest('#gaia-seletor-unico'))return;
  if(!(e.textContent||'').trim())return;
  var fg=lum(getComputedStyle(e).color),bg=bgLum(e);
  if(fg===null||bg===null)return;
  if(Math.abs(fg-bg)<150)e.style.setProperty('color',bg>150?'#101828':'#f8fafc','important');});}


function taxFix(){if(!/tax/.test(location.pathname))return;
 if(!document.getElementById('gaia-tax-critical')){var st=document.createElement('style');st.id='gaia-tax-critical';
 st.textContent='html,body{background:#070b14!important;color:#e8eefc!important}header,nav{background:rgba(7,11,20,.95)!important;color:#e8eefc!important}header a,nav a{color:#cfe0ff!important}.gaia-brand,[class*=brand],[class*=logo]{color:#fff!important;opacity:1!important;visibility:visible!important}h1,h2,h3{color:#f4f7ff!important}section,h1,h2,[id]{scroll-margin-top:96px}';
 (document.head||document.documentElement).appendChild(st);}
 var hd=document.querySelector('header,nav');if(hd&&hd.offsetHeight)document.body.style.paddingTop=Math.max(0,hd.offsetHeight-8)+'px';
 cardPrices({'individual':[49.90,9.90],'contador':[99.90,19.90],'accountant':[99.90,19.90],'advocacia':[149.90,29.90],'law firm':[149.90,29.90],'firm':[149.90,29.90],'escritório':[299.90,59.90],'office':[299.90,59.90],'empresarial':[599.90,119.90],'enterprise':[599.90,119.90]});}
function cardPrices(map){document.querySelectorAll('section,article,div,tr').forEach(function(card){
 var h=card.querySelector('h2,h3,h4,td,th');if(!h)return;
 var key=(h.textContent||'').trim().toLowerCase().replace(/\s+/g,' ');
 var hit=null;Object.keys(map).forEach(function(k){if(key===k||key.indexOf(k)===0)hit=k});
 if(!hit||card.querySelectorAll('h2,h3,h4').length>1)return;
 var val=lang==='en'?map[hit][1]:map[hit][0],cur=lang==='en'?'US$ ':'R$ ';
 var fmt=lang==='en'?val.toFixed(2):val.toFixed(2).replace('.',',');
 card.querySelectorAll('*').forEach(function(el){if(el.children.length===0&&/(US\$|R\$)\s*[\d.,]+/.test(el.textContent))
  el.textContent=el.textContent.replace(/(US\$|R\$)\s*[\d.,]+/,cur+fmt);});});}
function planosFix(){if(!/planos|assinaturas|contratar/.test(location.pathname))return;
 cardPrices({'free':[0,0],'grátis':[0,0],'gratuito':[0,0],'starter':[39.90,9.90],'pro':[79.90,29.90],'studio':[149.90,79.90],
 'individual':[49.90,9.90],'contador':[99.90,19.90],'accountant':[99.90,19.90],'advocacia':[149.90,29.90],'law firm':[149.90,29.90],'firm':[149.90,29.90],'escritório':[299.90,59.90],'office':[299.90,59.90],'empresarial':[599.90,119.90],'enterprise':[599.90,119.90]});
 document.querySelectorAll('h1,h2').forEach(function(e){var t=e.textContent||'';
  if(/Plano{3,}|Planoos|Testarar/.test(t))e.textContent=lang==='en'?'Plans':'Planos';});}

function run(){try{selectorFix();rivalsFix();titleFix();linksFix();roots().forEach(fixRoot);taxFix();planosFix();contrastFix();}catch(e){}}
run();document.addEventListener('DOMContentLoaded',run);
// No polling loop: MutationObserver handles dynamic content changes.
try{new MutationObserver(function(){setTimeout(run,30)}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});}catch(e){}
}catch(e){}})();
/* gaia-canonical-v13 END */
/* gaia-fila-v1 START dashboards+mobile+voz */
(function(){try{if(window.__gaiaFila)return;window.__gaiaFila=1;
var lang=new URLSearchParams(location.search).get('lang')==='en'?'en':'pt';
window.__gaiaVoice={lang:lang,pt:'pf_dora',en:'af_heart',voice:lang==='en'?'af_heart':'pf_dora'};
var css=document.createElement('style');css.id='gaia-fila-v1-css';css.textContent=`
html[data-theme="light"] :is(.card,.panel,[class*=card],[class*=panel]){color:#141414}
html[data-theme="light"] :is(h1,h2,h3){color:#0b0b0b!important}
.card:empty,.panel:empty{min-height:0!important;height:auto!important}
section[id],main{scroll-margin-top:96px}
[class*=workspace]{position:static!important;max-width:100%}
[class*=suggest] :is(p,span,button){opacity:1}
#gaia-seletor-unico{white-space:nowrap;max-width:calc(100vw - 24px)}
#gaia-seletor-unico [aria-pressed="true"]{font-weight:800;text-decoration:underline}
@media (max-width:768px){html,body{overflow-x:hidden}
#gaia-lang-static,.gx-lang,#gaia-seletor-unico{position:fixed!important;top:10px;right:12px;left:auto;max-width:calc(100vw - 24px);white-space:nowrap;z-index:9999}
button,a.btn{min-height:44px;min-width:44px}
.dashboard-grid,.cliente-grid,.admin-grid{grid-template-columns:1fr!important;gap:12px}
table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}
h1{font-size:clamp(28px,8vw,40px);line-height:1.1}canvas{max-width:100vw}.hero-3d{height:100svh;min-height:520px}}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}`;
document.head.appendChild(css);
function apply(){
 document.querySelectorAll('a[href^="/"]').forEach(function(a){try{var u=new URL(a.href,location.origin);if(!u.searchParams.get('lang')){u.searchParams.set('lang',lang);a.href=u.pathname+u.search+u.hash}}catch(e){}});
 var lum=function(c){var m=(c||'').match(/\d+/g);if(!m)return 0;return .2126*m[0]+.7152*m[1]+.0722*m[2]};
 document.querySelectorAll('h1,h2,h3,h4,p,li,a,button,span').forEach(function(el){if(el.dataset.gfila||!el.textContent.trim())return;el.dataset.gfila=1;var s=getComputedStyle(el),bg=s.backgroundColor;if(bg&&bg!=='rgba(0, 0, 0, 0)'&&Math.abs(lum(s.color)-lum(bg))<60)el.style.color=lum(bg)>140?'#111':'#f5f5f5';});
 document.querySelectorAll('i,span').forEach(function(el){if(/^[\uE000-\uF8FF\uFFFD\s]+$/.test(el.textContent||'')&&el.children.length===0){el.setAttribute('aria-hidden','true');el.textContent='';}});
 var logged=/session|auth|token/i.test(document.cookie);try{logged=logged||!!localStorage.getItem('gaia_session')}catch(e){}
 if(!logged)document.querySelectorAll('button,a').forEach(function(el){if(/exportar|excluir.*dados|export|delete.*data/i.test(el.textContent))el.style.display='none';});
 document.querySelectorAll('button,[role=button]').forEach(function(el){var t=(el.textContent||'')+' '+(el.getAttribute('aria-label')||'');if(/microfone|microphone|🎤/i.test(t))el.setAttribute('aria-label',lang==='en'?'Microphone':'Microfone');});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);else apply();
setTimeout(apply,800);setTimeout(apply,2500);
}catch(e){}})();
/* gaia-fila-v1 END */