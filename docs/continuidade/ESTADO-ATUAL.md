# GAIA | Inicialização Windows falhou: diagnóstico por etapas (17/11/2026)

- Usuário anexou captura do GAIA Candidate abrindo janela escura e mostrando "Não foi possível abrir o GAIA", com diagnóstico enviado integralmente: `{format:"gaia-startup-diagnostic-1",version:"1.4.0",platform:"win32",architecture:"x64",code:"DESKTOP_START_FAILED",command:null,hints:[]}`. **Não é prova de corrupção de dados nem erro de pagamento.** Instalação concluiu, mas a inicialização do aplicativo falhou.
- Causa da falta de detalhes: `desktop/service.mjs` converte exceções de serviço não reconhecidas em `DESKTOP_START_FAILED` e `desktop/native-process.mjs` não trazia a etapa do erro; sem logs do Windows não é possível determinar qual falha real ocorreu. Não corrigir banco/esquema sem evidência, não apagar DPAPI/PG.
- Melhorias: `desktop/native-process.mjs` agora permite somente fases fixas da inicialização e categorias seguras de erro; não copia texto de exceção, SQL, caminhos, tokens, credenciais, stack. `desktop/main.mjs` transmite a etapa ao diagnóstico e o erro visível indica a fase; `desktop/service.mjs` marca: credenciais, initdb, verificação versão, PostgreSQL, conexão, migrações, serviços e HTTP. Categorias seguras para ENOENT, EPERM, ECONNREFUSED, SQLSTATE selecionados etc.; falhas não classificadas continuam sem expor detalhes privados.
- Novos testes `tests/desktop/startup-phase-diagnostics.test.mjs` adicionados ao pipeline; Render staging `dep-dbu26p8u01pc73deurj0`: 208 passaram, 1 ignorado, zero falhas.
- NSIS Candidate `dep-dbu27j08v5cc73bna7u0` **LIVE**, origem `60f0eae1be057da2fadee492754fe894f7504b31`, exe `gaia-1.4.0-candidate-60f0eae1be05-windows-x64.exe`, **156884957 bytes**, SHA-256 `4b7df9fe0b1cb082903c49507d6d636d8e70be1f1727f5a63b8efb7baadb178b`.
- Render staging `dep-dbu2b9m7bikc7383eb70`: download HTTPS integral 156884957 bytes, SHA-256 igual, **209/209 testes aprovados**. Wix publicou e reler confirmou link direto https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-60f0eae1be05-windows-x64.exe com avisos e planos preservados.
- **Status verdadeiro:** novo instalador é diagnóstico, NÃO uma correção comprovada para o erro `DESKTOP_START_FAILED` no Windows do usuário. Não houve Windows native execution/smoke test; ainda é Candidate não assinado. Solicitar que o usuário instale a revisão diagnóstica sem remover dados e copie o novo JSON caso a falha persista; usar `stage`, `failureKind`, `code` para a correção focalizada seguinte. Preservar o perfil `%APPDATA%\\GAIA Candidate` e o banco.
- Gate comercial permanece pendente (assinatura digital, primeira compra paga/ativação Premium, conciliação PicPay, redirect Supabase, integrações Ads). Não alterar licenças, preços ou histórico financeiro nesta operação.

---

# GAIA | Correção botão Instalar desabilitado (17/11/2026)

- Usuário enviou captura da tela NSIS `Instalação do GAIA Candidate → Escolha o Local da Instalação`; botão **Instalar** estava desabilitado, com espaço suficiente (629,2 MB necessário, 306,4 GB livre). Não há evidência de problema de disco.
- Causa encontrada no `desktop/installer.nsi`: `.onVerifyInstDir` chama `Abort` em destinos existentes não vazios sem marcador `gaia-install.id` válido da mesma instalação, deixando o botão cinza e sem explicação. A ausência ou divergência do marcador **na pasta específica do usuário** foi inferida, não inspecionada remotamente.
- Correção: `MUI_DIRECTORYPAGE_VERIFYONLEAVE` + `GaiaDirectoryPageLeave` mostram erros em português após o clique; falta de espaço separada de destino protegido. Na inicialização do Candidate, `GaiaChooseSafeCandidateDirectory` preserva pastas existentes e escolhe automaticamente a primeira pasta vazia `$LOCALAPPDATA\\Programs\\GAIA Candidate - Nova N` (até 19 opções), quando a configuração do Registro aponta para uma pasta ocupada sem marcador válido. Pasta Candidate com marcador correto continua utilizável para atualização no mesmo local. NÃO remove nem reescreve instalações desconhecidas; bloqueio no `Section "GAIA"` permanece, inclusive em modo silencioso. Estável não alterado pela nova rotina Candidate.
- Novo teste `tests/desktop/installer-directory-recovery.test.mjs` foi incluído no pipeline Render, verificando verificações da página, fallback, e isolamento Candidate/estável.
- Render staging `dep-dbu1php42hec73bas0o0` **LIVE**, 204 testes aprovados, 1 ignorado, zero falhas.
- Windows Candidate NSIS compilado por Render `dep-dbu1q22fngtc73ai17qg` **LIVE**; source commit `1b744e86435ed8a9ab81a35d797960588b18bded`, artefato `gaia-1.4.0-candidate-1b744e86435e-windows-x64.exe`, 156884474 bytes, SHA-256 `88ac1823a343353831bac0ffbd624df811d2541c5ce5f169b9e339af21eaff9c`, `WALLET_UI true`.
- Render staging `dep-dbu1tvpsrm7s73eccbe0` **LIVE**, full GET HTTPS de 156884474 bytes com SHA-256 idêntico e **205/205 testes aprovados**.
- Wix site GAIA publicado e readback confirmado, download direto aponta para https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-1b744e86435e-windows-x64.exe . Termos, quatro planos e aviso de candidato sem assinatura preservados.
- **Ainda não validado:** clique nativo do botão Instalar e instalação completa no computador Windows do usuário; não houve execução gráfica Windows via conector. Também continuam pendentes assinatura Authenticode, homologação comercial de pagamento real/ativação Premium, redirecionamento Supabase e pedido PicPay incerto descritos anteriormente. Não promover candidato para stable.

---

# GAIA | Catálogo detalhado de planos e ferramentas (17/11/2026)

- Feedback de capturas: Inventário externo e Operações unificadas estavam sem descrição clara, e os cards Free/Starter/Pro/Studio tinham só um resumo genérico dentro do GAIA e no site.
- `client/src/features/Inventory.tsx`: card explicativo sobre leitura de campanhas Meta, Google, Pinterest, sincronização, cobertura, histórico e ausência de poderes de publicação/alteração; Pro/Studio, até 50 páginas de 100 campanhas por consulta.
- `client/src/features/Operations.tsx`: card explicativo sobre execução de lote aprovada pelo usuário, até 20 planos por revisão, destinos Meta/Google vinculados, pausa, retomada, orçamento, métricas, falhas e estado incerto; Studio.
- `client/src/App.tsx`: as telas bloqueadas Free mostram agora as especificações dessas duas ferramentas **antes de contratar**, sem retirar os gates comerciais do backend ou liberar operações premium.
- `client/src/features/PlanBenefits.tsx`: os quatro planos exibem lista de benefícios, limitações, valores reais Free R$ 0, Starter R$ 39,90, Pro R$ 79,90, Studio R$ 159,90; Premium pré-pago por 30 dias sem recorrência automática, preços de mídia/API excluídos.
- `website/index.html` e `website/assets/customer-site.css`: site Wix atualizado para comparação detalhada responsiva dos quatro planos e duas fichas de ferramentas. Links de WhatsApp profissional e proposta foram preservados. Link direto ao EXE atualizado e SHA corrigido. Publicação e leitura posterior Wix confirmadas.
- Render staging `dep-dbu1c9uk1f9s73a1jko0` aprovou **201 testes, 1 ignorado, 0 falhas**. Render Windows NSIS Candidate `dep-dbu1cnqvtthc73esr5vg` **LIVE**, source `96e9f8682de89bd16428e595fb386a8809253f98`, pacote `gaia-1.4.0-candidate-96e9f8682de8-windows-x64.exe`, 156883284 bytes, SHA-256 `d02b6474e7ea2608b8d39d38b6f22edecc7e9b0ff7b15303c26128963a618fde`. `WALLET_UI true`.
- Render staging `dep-dbu1im0n74is73f5j4eg` validou **GET HTTPS integral e SHA-256 exato do novo EXE**, com **202/202 testes aprovados**. Wix publicou novo link direto e leu novamente a página, preservando fichas de planos/termos e aviso de Candidate não assinado.
- Download: https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-96e9f8682de8-windows-x64.exe . Site: https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/#planos .
- **Não homologado comercialmente:** candidato não tem Authenticode nem teste nativo Windows demonstrado nesta sessão; integrações Ads dependem de credenciais, permissões e testes reais por provedor. O pedido PicPay anterior permanece a reconciliar, não presumir pagamento nem ativação premium. Pendência histórica do redirect allowlist Supabase não foi tratada nesta rodada. Não promover para stable.

---

# GAIA | Retorno de e-mail, termos, checkout e Central de campanhas (17/11/2026)

- Print do usuário mostrou `localhost ERR_CONNECTION_REFUSED` após confirmar cadastro. Supabase Auth tinha **1 usuário com e-mail confirmado** na inspeção; problema é redirecionamento padrão da instalação do provedor, não ausência de confirmação. O site Wix agora publica `confirmacao-email.html` (tokens de fragmento descartados por `history.replaceState`). O cliente pede novo destino HTTPS via `redirect_to` no signup. **Pendente de configuração no painel Supabase Auth > URL Configuration**: Site URL para o site oficial HTTPS e inclusão exata da página no allowlist Redirect URLs; não foi possível alterar esta configuração com as ações de conector disponíveis. Emails antigos com link localhost não são reescritos.
- Link dos termos existente no site Wix `termos-contratacao.html` mas Electron bloqueava seu endereço externo. Correção `shared/external-help.mjs` autoriza **somente o URL exato HTTPS** da página jurídica, mantendo outras URLs e tokens externos bloqueados. Confirmado na publicação Wix que a página de termos permanece publicada.
- PicPay: a tentativa Starter R$39,90 criou no servidor **1 ordem de estado `uncertain`**, sem `payment_url` e sem `paid_at`; não há licença emitida, não concluir que o pagamento foi efetivado ou recusado. **Não apagar nem repetir o pedido sem conciliação com o PicPay**. UI atualizada para exibir orientação por código seguro do backend, detectar pedidos abertos em `my-subscription`, impedir checkout duplicado quando falta link válido e disponibilizar consulta do status. O backend permanece com gate de idempotência e autorização em cada emissão.
- Nova área `Central de campanhas` no menu principal: reúne dashboard existente, indicadores de conexões por plataforma, rascunhos, publicadores nativos, operações em lote e gestão de conexões no mesmo aplicativo. Gating Free/Pro/Studio respeitado na interface; operações remotas continuam sujeitas à autorização real no backend. **Não houve publicação real de anúncios, gasto, nem homologação com contas Ads externas nesta rodada.**
- Render staging `dep-dbu10cqfngtc73aft8jg` LIVE: **196 testes aprovados, 1 ignorado, 0 falhas**. Build Candidate NSIS `dep-dbu110942hec73b8o3m0` **LIVE**, origem `718dccb3ab9c49a94bcddfb90b1a3430c7d5c9cd`: `gaia-1.4.0-candidate-718dccb3ab9c-windows-x64.exe` **156881702 bytes**, SHA-256 `854b20aab9d4e4714bbcb9b8c83bab028e6bec9232a7256ced3230310b4f63c6`, `WALLET_UI true`.
- Render staging `dep-dbu14o6k1f9s73a12e30`: **197/197 testes aprovados**, incluindo full GET HTTPS do .exe e SHA-256 igual à compilação. Wix publicado com novo download e leitura posterior confirmada, preservando termos, página de confirmação e avisos de instalador não assinado/com possível cobrança real voluntária.
- Direct EXE: https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-718dccb3ab9c-windows-x64.exe . Site: https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/ .
- **Ainda pendentes**: redirect URL allowlist do Supabase; conciliação documental do pedido incerto diretamente com o PicPay; validação nativa em Windows; assinatura digital; confirmação de primeira cobrança de produção com acesso Premium liberado; homologação de contas/publicações Ads externas. Não promover para stable.

---

# GAIA | Login comercial inválido e clareza do cadastro (17/11/2026)

- Print do usuário: login na tela Assinatura e cobrança exibia "Não foi possível confirmar a solicitação. Confira os dados e tente novamente"; ocorrência distinta do antigo bloqueio de CSP "Failed to fetch".
- Diagnóstico confirmado via Supabase conectado: `auth.users` do projeto comercial tinha **zero contas**; os logs `auth_logs` de 17/11, entre 07:20 e 08:10 UTC, registraram **2 POST HTTP 400 `invalid_credentials`**. Não foi tentativa de pagamento. Não ler ou solicitar senhas do usuário.
- UI Windows já diferencia conta local da conta comercial, porém o antigo `accountRequest()` ocultava o erro de autenticação com resposta genérica. Adicionado `client/src/features/commercialAuthErrors.ts` com mapeamento em português para códigos `invalid_credentials`, `email_not_confirmed`, `email_address_not_authorized`, excesso de tentativas, serviço indisponível, etc., sem mostrar respostas brutas do provedor. Alterado `CommerceAccount.tsx` com orientação de primeiro acesso usando botão "Criar conta"; **não** criar contas automaticamente, nem burlar confirmação de e-mail.
- Dependência operacional ainda não validada: envio SMTP customizado para confirmar novos cadastros externos. Supabase padrão só envia para endereços autorizados da equipe. Não afirmar capacidade geral de cadastro comercial até homologar confirmação real de e-mail, sem desabilitar verificações.
- Render staging `dep-dbu0fqu7bikc73fuhb2g` foi LIVE com **192 testes aprovados / 0 falhas e 1 ignorado**. O novo candidato passou depois por **193/193** testes, incluindo download HTTPS integral de arquivo de 156880978 bytes.
- NSIS Candidate `dep-dbu0g23m8hqs73dol1n0` LIVE, fonte `1c1078d4a1831eea29d92336807cdcd225492d6e`, artefato `gaia-1.4.0-candidate-1c1078d4a183-windows-x64.exe`, SHA-256 `474baf4c33da2bd689ed36a0958904dde7efe459f7bcde4e1509958164ba9b82`, `WALLET_UI true`.
- Render staging de download `dep-dbu0jsgu01pc73dan4gg` confirmou **HTTPS GET completo + SHA-256** e 193 testes. Link Wix foi substituído, publicado e relido: https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-1c1078d4a183-windows-x64.exe. Avisos de instalador sem assinatura e risco de cobrança real voluntária permanecem.
- Banco comercial continua com **0 orders, 0 entitlements, 0 usuários** no momento da consulta, `charges_enabled=true`. **Ainda não comprovado pagamento real liquidado ou ativação Premium na instalação Windows**, nem assinatura Authenticode ou teste nativo. Não promover para stable nem afirmar homologação completa.

---

# GAIA | Correção de 'Failed to fetch' no login comercial (17/11/2026)

- Captura do usuário: tela **Assinatura e cobrança > Conta de assinatura GAIA** apresentava `Failed to fetch` ao tentar entrar.
- Causa concreta em código Windows: `server/src/http/app.ts` fornecia Content-Security-Policy com `connect-src 'self'`, barrando o `fetch()` HTTPS a `https://mcyazcafcjefpqawepcy.supabase.co` (Auth e Gateway Wallet). Corrigido adicionando **somente** esse origin HTTPS na CSP local; deployment web conserva `connect-src 'self'`, sem permissões coringa. A mensagem no login agora distingue `TypeError` de erro de credenciais.
- Testes: novo teste estático `tests/functional/commerce-desktop-csp.test.mjs` para impedir regressão de CSP; testes de preflight real OPTIONS `tests/integration/gaia-wallet-browser-cors.test.mjs` verificam Auth e Gateway Wallet para origin loopback Windows. Render staging `dep-dbu03o0n74is73f1hs6g` **LIVE**, 186 aprovados, 1 ignorado; teste integral do candidato depois **187/187** aprovados.
- Compilação NSIS `dep-dbu0473m8hqs73dnmol0` **LIVE**, origem `c300c50ba19a01fc1855577f7b67b003fa941c18`; arquivo `gaia-1.4.0-candidate-c300c50ba19a-windows-x64.exe`, **156880642 bytes**, SHA-256 `096c610048c8332a5197f698ae11a24fc3c5bfe8be6d41417642b420ab9194f4`, `WALLET_UI true`.
- Render staging `dep-dbu0802fngtc73adr5l0` fez download HTTPS integral do EXE e confirmou tamanho e SHA-256, **187/187 testes aprovados**.
- Wix (site existente GAIA) atualizado com link direto ao novo arquivo e leitura posterior confirmada: https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-c300c50ba19a-windows-x64.exe . Avisos de possível cobrança real voluntária e instalador não assinado permanecem publicados.
- Supabase verificado: `charges_enabled=true`, `wallet_orders=0`, `wallet_entitlements=0`. O erro apareceu na tentativa de autenticação, não é evidência de cobrança, recusa PicPay ou falha de pagamento.
- Limite pendente: **ainda não houve teste nativo do instalador Windows nesta sessão nem transação financeira real liquidada com ativação de Premium comprovada**. Candidate continua não assinado, não homologado para vendas finais; preservado manifesto stable de atualizações.

---

# GAIA | Cadastro local livre, checkout Wallet e EXE publicado (17/11/2026)

- Pedido: remover obrigatoriedade de convite no cadastro LOCAL do Windows; preservar convites válidos para entrar em espaço existente.
- Corrigidos `client/src/App.tsx`, `server/src/modules/auth/application.ts` e `server/src/http/product.ts`. Sem código, o cadastro local cria **um espaço próprio** com permissão de proprietário; com convite válido, ingressa no workspace convidado. Instalações web continuam fechadas a cadastramento administrativo sem convite após o primeiro bootstrap. O primeiro proprietário da instalação local mantém a proteção interna de bootstrap automaticamente injetada pelo Electron.
- Adicionados três testes de regressão `tests/functional/local-signup-without-invite.test.mjs` ao conjunto de validação Render. Execução final completa: **183 testes aprovados, zero falhas**.
- Executável Candidate gerado por Render: `dep-dbtvnpafngtc73aci6cg`, origem `ca5ac9c2e3a1ba29320e03dac5778b4d028fb694`, nome `gaia-1.4.0-candidate-ca5ac9c2e3a1-windows-x64.exe`, **156879716 bytes**, SHA256 `ae1890026cea35bab3d9452ba65487a38393894262289360d933014ab845f2b9`, `WALLET_UI true`.
- Render staging `dep-dbtvrfsipgvc73aabur0`: **full GET HTTPS**, tamanho e SHA-256 do EXE conferidos, 183 testes aprovados.
- Site Wix GAIA **publicado e confirmado**, botão apontando diretamente para https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-ca5ac9c2e3a1-windows-x64.exe. Mantidos avisos de avaliação não assinada/sem homologação nativa e possibilidade de cobrança real voluntária.
- Cobranças PicPay Wallet: controles do Supabase `charges_enabled=true`, `prices_approved=true`, `wallet_oauth_state=confirmed`; Edge de produção `gaia-wallet-live-gateway` ACTIVE v5. Gateway oferece checkout pré-pago por 30 dias, sem recorrência automática, somente a usuário autenticado com aceite. Última verificação encontrou **zero pedidos, zero compradores comerciais e zero entitlements**. A saúde do serviço comprova a habilitação do checkout, não uma compra real liquidada ou ativação paga homologada.
- **Não homologado para venda comercial final:** Candidate segue sem assinatura digital Authenticode, sem execução em Windows nativo demonstrada nesta sessão e sem emissão de licença offline vinculada a TPM. Não modificar `website/release.json` stable até os gates exigidos. Continuar exclusivamente na branch de desenvolvimento.

---

# Checkpoint GAIA — retomada Free/Premium e PicPay (17/11/2026)

- Branch de desenvolvimento: `feature/gaia-0.7-reconstrucao`, sem merge
  ou publicação de instalador estável.
- Supabase `GAIA-Licensing-Sandbox`: `wallet_live_payment_controls`
  contém `charges_enabled=true`, `prices_approved=true`, termos
  `gaia-wallet-2026.11.17`, privacidade `gaia-privacy-2026.11.17`;
  `wallet_oauth_state=confirmed` por verificação anterior.
  A existência dessas flags **não comprova** cobrança bem-sucedida.
- Leitura pós-deploy confirmou **0 pedidos** em `wallet_orders`,
  **0 entitlements** em `wallet_entitlements` e nenhuma compra real
  observada nesta retomada. Não simular pagamento de comprador.
- Correção em `gaia-wallet-live-gateway`: na reconciliação PicPay,
  `status.referenceId` e `authorizationId` são comparados somente
  quando enviados pelo provedor; ainda se exige referência de
  `details`, estado coerente das duas consultas HTTPS, total exato,
  nenhuma devolução e comprovante auditável. Edge `gaia-wallet-live-gateway`
  **ACTIVE v5**, lida novamente e comparada ao código do repositório.
- Teste adicional `tests/functional/wallet-live-receipt-compat.test.mjs`
  (8 casos), exercitando o validador real com provedor simulado;
  Render staging `dep-dbtvce0u01pc73d7ff1g` terminou LIVE com
  **180 testes aprovados / 0 falhas**.
- UI Windows `CommerceAccount.tsx`: iniciou consulta de pedido
  pendente a cada 30 segundos durante até 15 minutos por referência;
  consulta de status não gera uma nova cobrança, a consulta manual
  continua, e resultados pendentes não exibem alertas repetitivos.
  Fonte das alterações: commit `1bedc01efeb111437ff47e1a04dfb48145bb01a6`.
- Candidate Render `dep-dbtvcep42hec73b47dmg` **LIVE**:
  `gaia-1.4.0-candidate-1bedc01efeb1-windows-x64.exe`,
  **156.879.299 bytes**, SHA-256
  `c13a2213f77879135f001fefb2a4d00fc92dac99be0cdb8704f3e97ac0b12148`.
  O manifesto `candidate.json` foi gerado com `WALLET_UI true`,
  `licenseIssuanceEnabled:false` e avisos explícitos de cobrança real
  voluntária e ausência de homologação nativa.
- Render staging `dep-dbtvgapsrm7s73e5q05g` validou o novo EXE
  por **download HTTPS integral de 156.879.299 bytes**, correspondência
  SHA-256 e **180 testes aprovados**.
- Wix publicado e confirmado, preservando os avisos de segurança;
  link direto atual:
  https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-1bedc01efeb1-windows-x64.exe
  O Candidate não é assinado nem foi executado em Windows nesta sessão.
- **Sem homologação comercial completa**: não há pagamento real de
  comprador com liberação comprovada, assinatura digital Authenticode,
  testes Windows nativos ou emissão de token TPM/Ed25519 por dispositivo.
  A aplicação suporta acesso Premium **online** via entitlement no servidor,
  diferente de licença offline assinada para um dispositivo.
- Modelo comercial ativo é pré-pago de 30 dias: Starter R$39,90,
  Pro R$79,90, Studio R$159,90, sem renovação automática. Os dados
  fiscais e identificação do fornecedor nos termos dependem do titular.

---

# Checkpoint GAIA — Wallet pré-pago, termos e EXE no Wix (17/11/2026)

- SITE WIX EXISTENTE atualizado e publicado:
  https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/#download
  com link **direto para o arquivo .exe**, sem redirecionar ao repositório:
  https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-d51e2e6c6883-windows-x64.exe
  O arquivo é Candidate 1.4.0, sem assinatura digital e sem execução
  nativa homologada. A página informa isso explicitamente.
- Render Candidate `dep-dbtts7t6e07s73b7amh0` LIVE, compilação
  `d51e2e6c68833ece16532f24bf5fa22fd9af9f37`, NSIS gerou
  156876661 bytes, sha256
  `856024045ec1a13ed7f5f805fed8a3e9d72160c0923e7c670932ff1a4064adc1`,
  `CANDIDATE_PREVIEW_CHECKSUM_VERIFIED`. Compilação passou 38 testes
  internos do projeto e Typescript. Configuração pública de Supabase
  (publishable key) adicionada ao Render Candidate, com
  `GAIA_CANDIDATE_COMMERCE_PREVIEW=true`; a UI comercial aparece,
  mas cobranças reais são negadas pelo backend por padrão.
- Wix publicou `website/termos-contratacao.html` para uso pré-pago
  de 30 dias (Starter R$39,90, Pro R$79,90, Studio R$159,90),
  sem renovação automática, privacidade/estorno/direito de arrependimento.
  A identificação comercial/fiscal do responsável ainda precisa de
  confirmação antes de qualquer comercialização definitiva.
- Banco Supabase `GAIA-Licensing-Sandbox` recebeu
  `wallet_entitlements` e `wallet_provider_status_observations`.
  `wallet_live_payment_controls` está com
  `prices_approved=true`, versões de termos e privacidade preenchidas
  e **`charges_enabled=false`**. Migração corrigiu um CHECK regex
  inválido que impedia configurar `terms_url`.
- `gaia-wallet-live-gateway` ACTIVE v3 (produção Wallet OAuth antes
  validada), implementa conta comercial, pedido com aceite e
  idempotência, leitura independente de status/detalhes PicPay, registro
  de valores/estornos e entitlement de 30 dias com revogação por
  reembolso/chargeback. Callback `gaia-wallet-live-callback` ACTIVE
  v3 valida Seller Token e solicita conciliação interna.
- Render staging `dep-dbtu041srm7s73e1m4g0` LIVE: **171/171
  testes**, incluindo requisições HTTPS reais de saúde e negação de
  cobrança anônima, mas **nenhuma cobrança real**, conta comercial ou
  token de licença de dispositivo foi emitido.
- Uma correção posterior `4c7eef5b7cd471469c9cb66d6307dee2b9c88459`
  passou a respeitar campos opcionais do status PicPay e outra
  `d13d90b3ffbe3668354474275a48070d9f1ba32b` aceita
  callbacks sem `authorizationId`. Essas correções foram
  commitadas, mas o conector **bloqueou a tentativa de novo deploy
  das funções financeiras por configurações de segurança**. Tratar
  código e funções ativas como versões DIFERENTES até deploy verificado.
  Um novo Render staging foi solicitado para o último commit:
  `dep-dbtu1pcipgvc73a5f2ug`; consultar o resultado antes de
  reportar esse conjunto como testado.
- Não existe checkout recorrente automático: Wallet atual oferece
  pedido pré-pago pontual, renovado somente por novo clique.
  A integração específica PicPay Checkout Recorrência segue separada.
- **PENDÊNCIAS COMERCIAIS CRÍTICAS**: identificar fornecedor e informações
  fiscais nos termos; autenticar uma conta comercial real e testar uma
  compra voluntária sem duplicidade; provar callback, status pago e
  estorno com retorno real PicPay; emitir JWT de licença Ed25519 vinculado
  ao dispositivo com prova de hardware (o helper TPM Candidate retorna
  `hardwareAttested:false`); homologar Windows; usuário fará assinatura
  digital do EXE. Não habilitar `charges_enabled` antes de garantir
  entrega do acesso licenciado. O manifesto stable `website/release.json`
  permanece fechado. Nenhuma venda iniciou.
- Guia: `docs/comercial/GAIA-WALLET-REAL-PREPAID-20261117.md`.
  Trabalhar somente na branch, sem merge em main ou produção fictícia.

---

# Checkpoint adicional — PicPay Link webhook HTTPS (17/11/2026)

- Supabase `GAIA-Licensing-Sandbox`: migração
  `gaia_picpay_link_webhook_inbox` aplicada; tabela privada
  `gaia_licensing.picpay_link_webhook_inbox` com RLS e acesso
  anon/authenticated revogado.
- Função `gaia-picpay-link-webhook` **ACTIVE v1**, separada do
  webhook da API Checkout Recorrência. Exige token PicPay próprio
  no cabeçalho Authorization, `TransactionPaymentMessage` e
  status `PAYED/REFUNDED/PARTREFUNDED`. Deduplicação, vínculo de
  pedido e nenhuma licença liberada por evento externo.
- Em produção: segredos `GAIA_PICPAY_LINK_WEBHOOK_TOKEN`,
  `GAIA_PICPAY_LINK_WEBHOOK_ENABLED=true` e
  `GAIA_PICPAY_LINK_PAYMENT_MODE=production` ainda precisam ser
  validados **com webhook real**. **Não ativados** nesta entrega.
- Render staging `dep-dbtt9qgu01pc73d204tg`: testes HTTPS do
  endpoint desarmado e verificações do novo ledger adicionados;
  consultar resultado final antes de declarar homologação concluída.
- Candidate do GAIA Windows `dep-dbtt7se7bikc73flvec0`
  compilou TypeScript e 38 testes, mas etapa NSIS ainda estava
  em andamento na última consulta. Não assinou exe nem promoveu
  download público. A URL comercial continua bloqueada.
- Nenhuma cobrança de produção, autenticação OAuth real com chave do
  Link de Pagamento, pagamento liquidado, renovação ou concessão
  de licença foi confirmada nesta sessão.

---

# Checkpoint GAIA — preparação de cobranças reais via PicPay Link (17/11/2026)

- O usuário autorizou avançar até o processamento de cobranças reais;
  a execução externa segue condicionada a pedido individual do comprador
  no GAIA, termos publicados e autenticação validada pelo PicPay.
- Identificada diferença de produto: credencial `Link de Pagamento - API`
  exibida no painel PicPay é distinta de `Checkout Recorrência` e
  `Wallet Ecommerce`. Host OAuth e criação Link produção:
  `ecommerce-api.svc.picpay.com`. A API de Recorrência exige outro
  host/produto e permanece NO-GO.
- Implementado `services/licensing/picpay-payment-link.mjs`:
  OAuth de produção/sandbox segregado, preços fixados no catálogo
  GAIA, criação de link de pagamento avulso após consentimento,
  endpoint HTTPS fixo, validação estrita da URL/domínio, status,
  valor, pedido e **limite de um pagamento por link** na resposta.
  Não trata checkout avulso como assinatura recorrente.
- Implementada migração privada de `picpay_link_orders` no Supabase
  GAIA-Licensing-Sandbox: RLS, nenhuma política pública, idempotência
  por usuário/tenant e bloqueio de pedidos simultâneos.
  Após a migração: **0 pedidos**, 0 assinaturas recorrentes e acesso
  direto anon/authenticated revogado.
- Função HTTPS Supabase `gaia-picpay-link-gateway` implantada
  **v3 ACTIVE**; `verify_jwt=false` somente porque o código
  verifica diretamente o JWT Supabase e o e-mail confirmado na
  Auth API, mais vínculo de tenant. Rotas:
  `GET /health`, `POST /v1/account/enroll`,
  `GET /v1/wallet/my-subscription`,
  `POST /v1/paymentlink/verify-oauth` (autenticação real somente
  após flag independente) e `POST /v1/paymentlink/checkout`.
  O endpoint de criação exige chave de idempotência,
  preço/plano fixo, consentimento avulso, legal aceito,
  sessão de comprador confirmada, credenciais de **produção**
  e flags expressas; grava intento antes de contatar o PicPay,
  nunca repete pedido ambíguo e não libera licença.
- `client/src/features/CommerceAccount.tsx` preparado para
  reconhecer `oneTimePayments`, obter link `link.picpay.com`,
  não pedir CPF desnecessário para Link, exigir consentimento
  avulso e preservar idempotência entre tentativas.
  O executável comercial ainda não foi recompilado e
  homologado com esse backend de produção.
- Testes Render `dep-dbtt7nivtthc73epti5g`: **156/156 verdes**,
  incluindo verificação HTTPS real de `/health` e bloqueio
  401 sem JWT. O teste de produção usa OAuth/provider
  **simulados**; não se efetuou autenticação de produção,
  assinatura real ou cobrança real neste checkpoint.
- O PicPay pode permitir múltiplos pagamentos por link; embora o
  código envie `max_payment_quantity=1`, só entrega link se a
  resposta do provedor declarar `maxPaymentQuantity===1`.
  Este parâmetro de requisição precisa ser validado com o
  fornecedor antes de habilitar produção.
- Chaves operacionais específicas permanecem em modo desligado:
  `GAIA_PICPAY_LINK_PAYMENT_MODE=production`,
  `GAIA_PICPAY_LINK_PRODUCTION_CHARGES_ENABLED=true`,
  `GAIA_PICPAY_LINK_PRICES_APPROVED=true`.
  Além disso são indispensáveis credenciais de
  Link de Pagamento **produção**, aceite legal, reconciliação
  por transação independente, webhook `TransactionPaymentMessage`,
  restituição/chargeback e emissão/expiração de licença.
  **Não alterar essas flags** sem validação operacional.
- Detalhes e referências:
  `docs/comercial/PICPAY-LINK-PRODUCAO-GAIA.md`.
  A interface pública do site e `website/release.json` permanecem
  sem download comercial ou cobranças ativas.

---

# Checkpoint GAIA — Checkout PicPay: webhook e recibos em sandbox (17/11/2026)

- Supabase `GAIA-Licensing-Sandbox` (`mcyazcafcjefpqawepcy`):
  migradas três tabelas privadas aditivas,
  `checkout_recurrence_webhook_inbox`,
  `checkout_recurrence_charge_observations` e
  `checkout_recurrence_charge_receipts`.
  RLS ativo, sem políticas públicas, sem acesso anon/authenticated.
  Não foi criada conta, assinatura ou cobrança: as tabelas estão vazias.
- Supabase Edge Function `gaia-checkout-webhook-sandbox` publicada
  (v1; `verify_jwt=false` porque PicPay envia token de webhook próprio;
  valida `Authorization` em tempo constante). Recebe somente
  `TransactionUpdateMessage` com `PAYMENT`, rejeita payload inválido,
  deduplica por hash e persiste somente dados operacionais. O código
  exige `GAIA_COMMERCE_MODE=sandbox` e
  `GAIA_CHECKOUT_WEBHOOK_ENABLED=true`; sem segredos continua
  respondendo 503. Nenhum evento de PicPay foi validado nesta sessão.
- Novo cliente de leitura PicPay Checkout:
  `getSubscriptionForReconciliation` sanitiza a lista de cobranças;
  `getChargeReceipt` consulta via OAuth
  `GET /sandbox/v1/charge/:merchantChargeId`, confirma identidade
  da cobrança e diferencia pagamento integral de reembolso/chargeback.
  Nenhum dado de cartão/nome/CPF passa ao frontend/ledger.
- Reconciliação privada valida planId, assinatura, valor do servidor
  e charge id antes de gravar evidências do PicPay. **Não ativa
  automaticamente licenças**, pois resta homologar estados financeiros,
  vigência, reconciliação periódica e revogações. O PicPay gerencia a
  recorrência, e o GAIA não repete POST ambíguos.
- Render staging `dep-dbtsldm7bikc73fkapug` **LIVE**,
  **148 testes automatizados aprovados, zero falhas**.
  Esse resultado cobre mocks de provider e regras de segurança, não
  prova uma transação real no PicPay ou um webhook ativo.
- Pendente: credenciais específicas de **PicPay Checkout Sandbox**,
  autenticação OAuth real, token do webhook gerado no painel e
  habilitação controlada do recebimento, teste real de assinatura
  de sandbox, recibos/reembolsos e licenciamento GAIA Windows.
  Produção e cobrança real continuam desativadas.
- Guia operacional:
  `docs/comercial/PICPAY-CHECKOUT-STAGING-20261117.md`.
  Não publicar documentação de engenharia no site do cliente.

---

# Checkpoint GAIA — recuperação, atualizações e assinatura Windows (16/11/2026)

- **Recuperação da senha local com chave pré-cadastrada:** migração aditiva
  `0018_password_recovery.sql` na branch, endpoints
  `/auth/recovery/key` e `/auth/recovery/reset`, Argon2id, HMAC de 256 bits,
  expiração de 180 dias, CSRF, rate limiting, consumo único atômico e
  revogação de sessões. Configurações permite criar/guardar a chave, e
  o login exibe formulário de redefinição. Não permite reset só por e-mail.
  A migração foi commitada, mas **não aplicada nem testada em um Windows
  com banco real existente** nesta sessão.
- **Verificação de versões:** `desktop/update-checker.mjs` consulta
  `release.json` público da Wix, sem seguir redirecionamentos, e só
  notifica versões estáveis assinadas, testadas e aprovadas; comparador
  semver, hash, editor, tamanho e nome de arquivo. `desktop/main.mjs`
  consulta no início e a cada 6 h enquanto aberto, notifica no Windows
  e via evento IPC limitado pelo preload; Configurações mostra
  `Verificar atualizações` e a aplicação exibe aviso interno.
  Não baixa/instala EXE automaticamente e não anuncia o Candidate.
  Como o manifesto público ainda está bloqueado, não há nova versão
  comercial para notificar no momento.
- Suíte portátil Render `dep-dbts2a6k1f9s739jcm50`: **137 testes
  aprovados, 0 falhas** (recovery estrutural, atualizado e segurança).
- Compilação `dep-dbts2vcipgvc73a06mig` falhou em dois testes antigos
  mal tipados; corrigido o import sem extensão e `sample.transactions[0]!`.
  A compilação seguinte `dep-dbts3pg8v5cc73b6nppg` concluiu
  `contracts:check`, `type-check` e compilação React/server, chegou
  à etapa NSIS. Foi corrigido em seguida o reconhecimento de versão no
  preload. Nova versão de teste final `dep-dbts5nsastbc73913fk0`
  foi solicitada e está **na fila**; inclui teste unitário real de
  Argon2id/HMAC e `npm test` como pré-condição do build.
  **Ainda sem confirmação de EXE dessa revisão**.
- Assinatura digital Authenticode, certificado válido, teste nativo
  Windows 10/11, testes de instalação/upgrades e publicação comercial
  continuam pendentes; não existem evidências para declarar esses gates
  concluídos. O script `scripts/windows/homologar-gaia-sem-actions.ps1`
  e o verificador de editor `desktop/commercial-release-gate.ps1`
  evitam depender do GitHub Actions, mas exigem execução nativa.
- Guia da entrega: `docs/comercial/RECUPERACAO-ATUALIZACOES-WINDOWS.md`.
  O `website/release.json` estável continua `publicDownloadAvailable=false`.
  Não substituir a distribuição pública nem ativar pagamentos/licenças
  sem homologação e aprovação documental.

---

# Checkpoint GAIA — site para clientes e entrada de recuperação de acesso (16/11/2026)

- **Site Wix EXISTENTE atualizado e publicado**, sem criar domínio/site novo:
  https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/
  MetaSiteId `f53fc134-ba63-4896-abaf-8b407d0b18fc`.
- A homepage (`website/index.html`) foi inteiramente reorganizada para
  público final: hero de produto, integrações, casos de uso, soluções,
  contato e dúvidas. Saíram da vitrine os avisos de preparação, mock de
  checkout, planos não homologados, Candidate experimental e detalhes
  de implementação. O botão fixo e o CTA principal abrem diretamente
  `https://wa.me/5521975867586` com opção de mensagem contextual.
- `website/assets/customer-site.css` adiciona layout responsivo,
  WhatsApp flutuante, acessibilidade por teclado e redução de movimento.
  `pagamentos.html` virou página simples de atendimento comercial, sem
  apresentar pagamentos inexistentes como ativos. `legal.html` agora
  apresenta informações factuais do site e privacidade sem textos de
  minuta em construção. `robots.txt` permite indexação do conteúdo público.
- `website/release.json` e sua validação continuam **fail closed**.
  A homepage não divulga instalador Candidate não assinado; o download
  estável futuro só pode aparecer após assinatura, testes reais Windows,
  autorização e distribuição HTTPS. **Nenhum instalador comercial foi
  liberado** por esta alteração.
- Login do GAIA Desktop (`client/src/App.tsx`) contém agora botão
  `Esqueci minha senha`, com orientações para preservar dados e pedir
  apoio via WhatsApp. URL de suporte fixada na allowlist do Electron
  `shared/external-help.mjs`. **Este botão é assistência, NÃO redefine
  senhas locais**; mecanismo de recuperação autônoma com prova de
  titularidade/segundo fator ainda deve ser implementado e homologado.
  A versão EXE anterior não foi alterada retroativamente.
- Render staging publicou versão `33c9e3d666b9fb2c8fdfac899e0fb94e507f19d2`
  com **127 testes aprovados** e 0 falhas. Compilação Candidate a partir
  de `543bc1eca5d8086b596f4da18e463578f0070a67` iniciada no
  Render `gaia-candidate-installer-preview`, deploy
  `dep-dbtrg1bl550s7394rgr0`; confirmação do build e
  validação nativa Windows ainda precisam ser verificadas.
- **Commercial NO-GO** mantido: pagamentos e licenças PicPay não
  homologados, executável assinado e testes nativos Windows pendentes.

---

# Checkpoint GAIA — alternativa ao GitHub Actions e OAuth PicPay (16/11/2026)

- **GitHub Actions** segue sem alocar runner Windows (`runner_id=0`, zero ms de execução); a falta de runner é comprovada, mas a causa exata no faturamento/assinatura do usuário requer verificação da própria conta GitHub.
- Criado `scripts/windows/homologar-gaia-sem-actions.ps1`. Permite baixar Candidate pelo Render e validar SHA-256, ou compilar Candidate a partir de um HEAD limpo e checado, **diretamente numa máquina Windows 10/11**, com isolamento de `GAIA Candidate` e perfil de teste, smoke via Playwright, preservação do estável e relatório após sucesso. Inclui opt-in explícito para binário de desenvolvimento não assinado. **Ainda não executado no Windows real**.
- Criado `scripts/picpay/validar-oauth-checkout-sandbox.ps1`. Valida diretamente OAuth `client_credentials` na API de **PicPay Checkout Sandbox** com Client Secret digitado de forma oculta e sem registrar token/segredo; apenas autenticação, sem cobranças. **Não foi executado com as credenciais reais da conta**. Os documentos anteriormente enviados denominam-se "Credenciais de contestações"; não provam habilitação Checkout.
- Guia de uso: `docs/comercial/ALTERNATIVA-WINDOWS-E-AUTENTICACAO-PICPAY.md`.
- Render `gaia-site-staging`: publicação `dep-dbtqovqfngtc739uplv0` LIVE, revisão `350929f10c6b8fc84ee334aca9224161e29be74a`, com **125 testes, todos aprovados, zero falhas**; esse número cobre a verificação estática dos novos scripts, não a execução de PowerShell em Windows nem OAuth com credenciais de lojista.
- **Commercial NO-GO** mantido: assinatura digital do editor e timestamp ausentes; OAuth da conta e transações de Recorrência não homologados, Windows nativo não testado, nova licença paga não emitida, instalador comercial não substituído. O site estável segue com download comercial desativado.

---

# Checkpoint comercial GAIA — 16/11/2026 — PicPay Checkout Recorrência e Windows

- Implementados na feature os módulos de **PicPay Checkout Recorrência SANDBOX** (separado de Wallet), com OAuth/cache, leitura de planos, criação e cancelamento de assinaturas tokenizadas, fluxo de persistência antes de solicitar assinatura, tratamento explícito de resposta incerta, MFA para cancelamento e store PostgreSQL transacional com auditoria sem dados de cartão. Os módulos ainda não estão ligados ao desktop público e as operações que movimentariam dinheiro permanecem desarmadas por padrão.
- Supabase exclusivo `GAIA-Licensing-Sandbox` (`mcyazcafcjefpqawepcy`) recebeu as tabelas privadas `checkout_recurrence_subscriptions` e `checkout_recurrence_events`, RLS ativa sem concessões a `anon`/`authenticated`, sem assinaturas/cobranças registradas. Schema aplicado e verificado via SQL.
- Nova função Supabase `gaia-checkout-oauth-sandbox-probe` publicada ACTIVE (v1, `verify_jwt=false` mas com autenticação própria e desabilitada por padrão). A homologação HTTPS confirmou que a chamada anônima é negada, sem criar assinatura. OAuth **real com credenciais de Checkout** não executado por ausência de segredos dedicados/configuração autorizada.
- Render `gaia-site-staging` publicou o build `dep-dbtq9q08v5cc73b1o9f0` da revisão `88519655b11c3a2185bb9fa158cf2ec586c7b31f` como LIVE: **119 testes, 119 passaram, zero falhas**, incluindo mocks financeiros e HTTPS real de Supabase, acesso negado do probe e download Candidate. Não homologam cobrança real nem instalação Windows.
- Verificação Windows: novas execuções do GitHub Actions falharam sem alocar runner (`runner_id=0`, sem etapas, Windows 0 ms faturáveis). Não há prova de instalação Windows do novo Candidate. Um script independente `desktop/commercial-release-gate.ps1` foi criado para exigir Authenticode válido, editor/timestamp, Defender e hash do instalador e do app. A assinatura em si NÃO ocorreu: certificado comercial/runner Windows assinador ausentes.
- Site estável segue com `publicDownloadAvailable=false`, sem novo instalador liberado. Candidate experimental da Render não inclui cobranças/licenças nem certificado. Não trocar o instalador comercial nem ativar checkout até prova de OAuth, pagamento/estorno/assinatura, emissão de licença, aceite legal, Windows/signer e revisão de publicação.
- Manual operacional: `docs/comercial/HOMOLOGACAO-PICPAY-WINDOWS.md`. Os bloqueios externos são credenciais **PicPay Checkout** no cofre do Supabase, autorização e testes de transações no sandbox Checkout, certificado de código confiável e runner nativo Windows funcional. Não expor segredos em GitHub ou chat.

---

# Checkpoint GAIA — 16/11/2026 — testes financeiros sem cobrança

- Branch: `feature/gaia-0.7-reconstrucao`. Contrato PicPay Carteira V2 coberto por quatro novos testes offline em `tests/functional/wallet-provider-contract.test.mjs`, incorporados à suíte portátil em `tests/functional/site-download.test.mjs`. Nenhuma credencial real ou cobrança foi utilizada.
- Commits de código: `44a88165ce038577e57391221eb869826adeca54` e `46e9f4ba357025253f874fdbc42e031b416a9dc1`. Deploy Render `dep-dbtps3kipgvc739q84mg` do serviço `gaia-site-staging`, **LIVE**. Relatórios do build: **90 testes, 90 aprovados, 0 falhas, 0 pulos**. Apenas o site de homologação foi atualizado, sem publicação comercial.
- Integração Supabase `GAIA-Licensing-Sandbox` (`mcyazcafcjefpqawepcy`): leitura SQL confirmou 0 pedidos Wallet/legados, 0 callbacks, 0 webhooks e 0 dispositivos. Os papéis `anon` e `authenticated` não possuem USAGE no schema `gaia_licensing` nem SELECT na tabela de pedidos Wallet.
- Download Candidate experimental de 156867867 bytes confirmado pelo teste remoto com SHA-256 `2b5165de399707c242aea977ef8580e805a935d9ebad83f185fa40fbef27548c`, em `https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-34170e9c9e06-windows-x64.exe`. Este **não** é o instalador comercial estável; sem assinatura Authenticode e sem execução física Windows validada.
- A Carteira PicPay não disponibiliza sandbox isolado para Ecommerce; o endpoint OAuth é real. `GAIA_WALLET_CHECKOUT_ENABLED` e ativação de licenças permanecem **false**. OAuth com credenciais reais, callback autenticado, estorno, recorrência por cartão, SMTP, termos e privacidade aprovados e Windows de produção exigem homologação própria. Não declarar venda ativa.
- GitHub Actions da branch (incluindo `Windows desktop installer` e `GAIA checks`) continua falhando antes de executar etapas e sem logs recuperáveis nos runs mais recentes, portanto não usar o pipeline Windows como evidência de aprovação do Candidate.
- Próximo desbloqueio: recuperar runner Windows confiável, homologar Credenciais OAuth PicPay sem criar cobrança e verificar política legal/recorrência antes de habilitar qualquer venda. Não alterar Flower, não criar recurso pago não autorizado e não substituir release estável até aprovação.

---

# Voz ao vivo e três idiomas — código ligado, validação pendente

- Usuário acrescentou assistente pessoal de voz ao vivo básico, configurado intuitivamente com a conta do próprio usuário. Implementado fluxo OpenAI WebRTC unificado em /v1/realtime/calls, modelos gpt-realtime-2.1-mini/gpt-realtime-2.1 e vozes Marin/Cedar, com chave somente no servidor, áudio direto ao provedor, consentimento, controles de microfone/encerramento e transcrição temporária. Sem ferramentas de anúncios ou outras ações externas. Texto do assistente também recebe idioma opcional PT/EN/ES.
- Reuso da integração OpenAI, cofre, RLS por usuário/espaço, billing e quotas de IA. Intenção/recibo criptografados em ai_calls, sem SDP/transcrição/instruções no audit. Replays conhecidos reutilizam resposta; estado incerto não refaz a criação. Encerramento remoto usa call ID fixo autorizado, e timers locais/fechamento do produto encerram chamadas conhecidas; esses timers não são garantia financeira persistente após crash.
- Catálogos inglês/espanhol preenchidos com mais de 1.300 mensagens e preferência nativa/browser, seleção antes/depois do login, Intl e entrada decimal exata. Ainda concluir cobertura das mensagens novas, testes de navegação/formulários/WebRTC real entre peers de teste, contratos/permissões/quotas, empacotamento e Windows real. Não entregar pacote ampliado enquanto estiver incompleto. A release 1.4.0 permanece imutável e disponível no link já enviado.
- Referências oficiais obtidas em /workspace/gaia-env/openai-realtime-webrtc.html, openai-realtime-types.ts e openai-realtime-calls.ts; registrar URLs/hashes no manual da entrega. Não houve chamada paga OpenAI nem deploy AWS: conectores ainda não expostos e identidade ausente. Preservar configuração publicada do ambiente.

# Idiomas e links de ajuda — implementação em andamento

- Novo pedido: corrigir “Como obter acesso no serviço” nas demais plataformas e disponibilizar português, inglês e espanhol. Causa encontrada no desktop: lista de abertura externa só incluía seis hosts antigos. URLs oficiais agora têm catálogo compartilhado e verificação exata, sem credenciais/query/fragments; falta concluir testes e empacotamento do ajuste.
- Seleção de idioma adicionada ao login/cabeçalho, com atualização do HTML lang, armazenamento local e ponte nativa restrita ao frame autorizado. Catálogos inglês/espanhol ainda em preenchimento; não anunciar tradução concluída nem substituir o instalador 1.4.0 validado antes de regressão e novo pacote Windows. Extração/tradução em andamento preservada fora do checkout em /workspace/gaia-env/ui-strings.json e ui-translations.tsv.
- Reconferidos AWS Core/Data Analytics/Stripe após reconexão: nenhum expõe ferramentas ao executor; runtime sem identidade AWS vinculada. Deploy e validação real Stripe continuam bloqueados. A configuração publicada do ambiente foi preservada. Prioridade AWS → Stripe permanece conforme usuário; tarefas de interface avançam independentemente.

# AWS — executor recuperado e cliente instalado; identidade ainda ausente

- Em 14/11/2026, após o novo pedido de implantação com AWS Core, comandos locais voltaram a funcionar. Status do ambiente: running, rede unrestricted/enforced, nenhuma identidade de saída ou segredo vinculado. Não reconfigurar nem publicar o ambiente; o usuário já pediu preservação da configuração publicada.
- AWS Core continua sem ferramentas expostas ao executor. As variáveis AWS_PROFILE/AWS_CONFIG_FILE/AWS_SHARED_CREDENTIALS_FILE estão presentes, mas os arquivos selecionados não contêm perfis. O manifesto OIC versão 1 existe e não contém conexão AWS. Não confundir os arquivos vazios ou a conta conectada na interface com uma identidade operacional.
- Instalado o AWS CLI oficial 2.40.3 somente em /workspace/gaia-env/aws-cli, com executável /workspace/gaia-env/aws-bin/aws. Teste somente de leitura sts:GetCallerIdentity retornou 255/AWS_CONFIGURED_PROFILE_MISSING, antes de qualquer mutação. Evidência sanitizada em /workspace/gaia-env/aws-current-identity-check.json. A região us-east-1 foi usada apenas para esse diagnóstico; nenhum destino de implantação foi definido.
- Pendência externa: disponibilizar as ferramentas AWS Core nesta sessão ou vincular uma identidade AWS ao executor. Depois confirmar a identidade/conta e retomar o orquestrador existente, migração, health público e publicação do instalador validado. Nenhum recurso AWS foi criado; não anunciar deploy concluído nem inventar URL. Stripe test/staging também continua pendente, conforme registro anterior.
- O instalador Windows 1.4.0 já foi entregue por link GitHub validado. Código na feature e README da master e3d97195ba15e9e0f10bc642bda969ee803423df estão salvos remotamente. Nesta retomada, somente documentação operacional foi alterada; não repetir regressão de aplicação sem mudança ou falha nova.

# Release1.4.0 publicada — entregar link Windows validado

- Executável foi salvo/pushLFS na distribuição45afff821f573a7b9b52b2b24a29d6460af78336, novamente baixado em armazenamento vazio e conferido integralmente. Link permanente: https://github.com/keday49c/Gaia-10.0/blob/45afff821f573a7b9b52b2b24a29d6460af78336/gaia-1.4.0-windows-x64.exe .156732334B/sha38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11. Repositório privado: login GitHub e Download. Sem assinatura digital; CI Windows completo/Defender/NSIS/PE/migraçõesRawLF passaram.
- Releasev1.4.0/id445138779 publicada via API em https://github.com/keday49c/Gaia-10.0/releases/tag/v1.4.0, target/tag45afff8, com link para arquivo LFS. Upload de assets em uploads.github.com recusou401, então release não tem.exe como asset; não inventar URL /releases/download/... . O link válido é /blob/45aff.../gaia-1.4.0-windows-x64.exe . Não houve mudança de privacidade ou força de tag/branch.
- Código/pacote/README/manifestos atualizados na feature; atualizar master somente README agora e retornar à feature com arquivos.exe reais preservados (skip-smudge exige restaurar1.3.1 e1.4.0 dos arquivos fora do repo e atualizar índice LFS sem mudança). Depois responder ao usuário com link.exe e confirmação do repo atualizado; não segurar a entrega Windows por AWS/Stripe, pois o pedido específico mais recente foi direto pelo1.4.0.
- Seguem pendentes deploy web/downloadAWS e sandboxStripe real/homologaçãoAds. Apps apareciam conectados para usuário, mas nenhum toolAWS/Stripe foi exposto nesta sessão. Não declarar essas etapas feitas. Continuar quando houver tools autenticados; não pedir chaves em chat ou republicar ambienteCodex.

# Windows1.4.0 disponível — distribuição45afff8 conferida

- Download validado em https://github.com/keday49c/Gaia-10.0/blob/45afff821f573a7b9b52b2b24a29d6460af78336/gaia-1.4.0-windows-x64.exe. Repo PRIVADO: usuário deve entrar no GitHub e clicar Download. Binário156732334B/sha38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11. Git LFS subiu100% e foi baixado novamente em /workspace/gaia-env/lf985-fresh-download, armazenamento inicialmente vazio; tamanho/hash completos conferidos. Source9853718, distribuição45afff821f573a7b9b52b2b24a29d6460af78336. Novo manifesto válido docs/installer-gaia-1.4.0-windows-validated.json atende o gate de publicação.
- Usuário pediu diretamente link1.4.0; entregar esse Windows agora, com informação clara de login GitHub/repositório atualizado. Não dizer que AWS/Stripe foram concluídos. Web não foi hospedada, sandboxStripe real não executado, plugins conectados na interface não expõem tools nesta sessão. Sem anúncios reais/live/segredos em chat. Ambiente Codex publicado foi preservado.
- Release draftv1.4/id445138779 será publicada com link Git LFS (assets upload recusado401 em uploads.github.com, enquanto API/write e LFS funcionam). Não tentar login/credenciais do usuário para contornar. Atualizar master só README após registrar a release; manter1.3.1 e1.4.0 reais ao voltar da master/skip-smudge.

# Windows985 validado — enviar1.4.0 conforme pedido explícito mais recente

- Usuário pediu agora diretamente “ME DA O LINK DESSE EXECUTÁVEL:1.4.0”. Entregar Windows validado mesmo com tarefas web AWS/Stripe pendentes, deixando essa distinção explícita; não segurar mais o Windows por falta de tools AWS após essa solicitação específica.
- Windows985 run43573288518/job132382048118 terminou success:18 unit,15 desktop,221 funcionais, build, Defender completed-with-no-recorded-detection/NotSigned, instalação/reabertura/desinstalação preservando dados. Artefato fora do repo /workspace/gaia-env/windows-9853718-installer, sha38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11,156732334B. Inspector /workspace/gaia-env/inspect-windows-9853718.py passou CRC NSIS,45 payloads,18 comparações EXATAS SQL+manifest (17 SQL) e5 PE x64;20 módulos/scripts comparados após normalizar apenas texto JS. Nova build corrige problema CRLF; referência1.3.1 congelada permaneceu idêntica.
- Release draft criada v1.4.0/id445138779, mas endpoint uploads.github.com recusou credencial401 (API comum/write repo funcionam). Usar Git LFS, canal já comprovado, para distribuir arquivo na raiz sem alterações. Copiado.exe/sha na raiz; validar JSON docs/installer-gaia-1.4.0-windows-validated.json. Fazer commit/pushLFS, BAIXAR em armazenamento LFS VAZIO e conferir hash antes de dar link. Depois publicar draft como release com link para arquivo GitHub, sem asset.exe (upload indisponível). Repositório PRIVADO: instruir login e Download. Não afirmar download anônimo público.
- Code/publisher anterior7f46606; master READMEaf81b6f. Publicar novo checkpoint de distribuição/manifesto, atualizar README nas duas branches (master só README) e confirmar SHA remoto. Não modificar executável1.3.1 preservado. Fonte do binário9853718 é ancestral; script publicador exige manifestoverificado/17hashes e aceita ancestral.
- AWS/Stripe seguem sem ferramentas nesta sessão apesar de usuário confirmar contas conectadas. Nenhum deploy, preço live, pagamento em conta test ou anúncio real executado. Não pedir login/tags/chaves novamente; retomar numa sessão com tools autenticados. Ambiente publicado preservado.

# Correção9853718 em CI — publicador também recusa pacote sem prova

-9853718321508ed539070581be705cc6c9191774 é o source do pacote corrigido. Windows run43573288518/job132382048118 passou18 unit/contrato, preflight e15 desktop; está nos funcionais221. Foundation43573288491 em andamento; web-image43573288470 passou com o teste ampliado (label/cadastro/entitlement). Timeout45 já aplicado. Não reconstruir/trocar arquivos usados por testes locais; atualmente nenhum teste local em execução.

- Publicador AWS endurecido após o defeito real: exige windowsExecutionValidated/migrationBytesVerified verdadeiros, não retirado e os17 hashes SQL exatamente iguais à fonte.8 testes focados (orquestrador+publicação) passaram; comando real com o candidato be2 foi bloqueado INSTALLER_NOT_VALIDATED antes de qualquer AWS. Operação agora pede manifesto VALIDADO, não .build.json sem evidência. Esta mudança é somente ferramenta de distribuição, testes e docs; não altera payload985 em CI. Registrar por commit/push, sem disparar outra reconstrução Windows idêntica desnecessariamente.
- Aguardar Windows985 completo, baixar artifact gaia-1.4.0-windows-x64 fora do repo e adaptar inspector para seu source/caminho. Raw bytes SQL/manifest devem ser idênticos a Git/LF; não basta normalizar. Se passar, preparar manifesto validado com hashes SHA de cada SQL, sem publicar/enviar antes de concluir todos os pedidos. Plugins AWS/Stripe conectados na interface segundo usuário, mas totalmente ausentes de ALL_TOOLS; catálogo limita-se a Cloud Environment/exec. Deploy/testStripe real ainda impossível nesta sessão, sem pedir chaves em chat ou publicar ambiente.

# Correção de byte protocol validada localmente — novo CI obrigatório

- .gitattributes fixa LF no manifesto/SQL. desktop/migration-bytes.mjs verifica os bytes reais do source e stage contra Git antes de gerar NSIS, sem normalizar/reescrever banco. Unit novo comprovou bloqueio de stage CRLF; o guard rejeitou também o candidato be2 real baixado.18 unidade/contrato/tipos/lint passaram e upgrade real15→17 com backup/login/campanha preservados passou. SQL histórico e código de runtime permanecem inalterados.
- Próximo commit sem skip-ci dispara Windows completo com timeout45. Baixar somente esse novo candidato e conferir todas17 migrations+manifesto exatamente; não comparar texto normalizado para esses arquivos. JSON de referência1.3.1 derivado dos bytes do binário publicado; não inventar/consertar seus hashes. Helper/inspeção em /workspace/gaia-env/inspect-windows-be2ebf0.py precisará receber caminho/source do novo artefato.

# CRÍTICO: candidato Windows be2 retirado por checksums CRLF; correção LF pronta para novo CI

- Windows be2 run43569804869/job132371503087 terminou success:16 unidade/contrato,15 desktop,220 funcionais, build, Defender sem detecção registrada, instalação/reabertura/desinstalação. Artefato recebido fora do repo /workspace/gaia-env/windows-be2ebf0-installer, sha2834faf65f9771a26f8fcb0d9dcec4cf815f83c9ef97d4e10e6c0e6bd4c44cb3/156732243B. NÃO ENTREGAR: inspeção independente NSIS passou CRC/PE, mas migrações do arquivo têm CRLF e checksums diferentes dos LF publicados na1.3.1. Isso quebraria upgrade e restore cross-platform. O pacote não foi disponibilizado ao usuário nem na raiz do repo.
  -1.3.1c7001be4 é build Linux/schema15. Suas15 migrações foram extraídas do executável preservado e são byte a byte iguais ao SQL LF atual. Fixture de hashes congelados em tests/fixtures/released-1.3.1-migrations.json. Não alterar SQL histórico nem reescrever checksums em bases existentes para contornar o problema.
- Correção .gitattributes força text/eol=lf apenas SQL e manifesto. Novo unit testa bytes vs Git e hashes do instalador publicado;17 unidade/contrato passaram. Novo teste real PostgreSQL criou schema15 com os hashes publicados, dados de proprietário/campanha, fez backup criptografado antes de migrar15→17, autenticou proprietário e conferiu campanha/orçamento/notas preservados; passou3s. Tipos passaram. Arquivos da aplicação/SQL não mudaram; próximo commit deve disparar CI Windows de45min com protocolo corrigido. Depois baixar/inspecionar novo artefato; migrações devem ser idênticas em bytes, não somente normalizadas.
- Usuário confirmou que ambos apps aparecem conectados. ALL_TOOLS continua sem AWS/Stripe, só Cloud Environment/Onboarding/exec; não é falta de login relatada. Não pedir tags/login outra vez nem chaves no chat. Runtime saudável e sem identidade/secrets. Novas mensagens pedem exe somente se versão final pronta e confirmação do repo atualizado; manter retenção até concluir tudo e explicar estado real. Feature anterior b3745a2 e README master66fef5b salvos; agora salvar correção/checkpoint antes do novo CI.

# Código/README salvos — Windows passou funcionais, gerando pacote

- Feature844844eb38a0f5683aeb85e00a66e0a0000b43f0 contém relatório/README/teste de imagem vinculado ao commit; source da aplicação continua be2ebf0, com diff zero em server/client/desktop/scripts/db/infraAWS. Checkpoint seguinte só docs/CI. Master README atualizado isoladamente em66fef5b6492d3eab28c4903ac9734a9f8ea7aacb, nenhum outro arquivo modificado/merge de código. Retornado à feature;1.3.1 hash c7001be4 reconferido e índice LFS atualizado sem mudança de conteúdo.
- Windows be2 run43569804869/job132371503087 concluiu a etapa funcional com sucesso e entrou desktop:build. Ainda verificar Defender/instalação/smoke/desinstalação e retirar artefatos para inspeção; não entregar. Timeout do workflow futuro aumentado30→45min porque a etapa funcional ampliada consumiu mais tempo real no Windows, sem remover testes; não muda o job já em andamento.
- Local220/16/15 e imagem atual+gates passaram; remoto foundation43569804820 e web-image43569804938 também passaram. Fonte de aplicação/segredos/ambiente inalterados. Pergunta de autenticação apps pendente; ferramentas/identidade AWS/Stripe continuam ausentes apesar das tags reenviadas. Executável retido até concluir tudo, conforme usuário.

# Regressão web mensal completa —220 funcionais e15 desktop passaram

- Aplicação be2ebf0188c15b38a8fef0ea845d021079f1994d/schema0017 passou check central16 unidade/contrato/tipos/lint/build/scanner/formato,220 funcionais sob c8 (95,90% linhas/84,39% ramos),15 desktop Linux e audit de dependências de produção0 vulnerabilidades. Nenhuma falha/pulo/cancelamento nos testes. Fonte da aplicação não mudou desde a regressão.
- Imagem antiga local foi detectada ao ampliar o teste; reconstruída de be2ebf0. Imagem atual f150af36546c64a2c486bd9deb17c2903becaed058cee7601d201a6c3510bbdb passou PostgreSQL TLS/nonroot/readonly, cadastro/login reais, estado de assinatura web unconfigured e bloqueio de nova campanha sem Stripe, preservação de mídia no reinício. Teste/CI agora exigem label do commit para impedir reutilização silenciosa de imagem velha. Modificações posteriores somente teste/CI/docs; não repetir suíte inteira sem nova aplicação/falha.
- Relatório atual em docs/VALIDACAO-1.4.0.json; ads/VALIDACAO antigo marcado histórico/suplantado. Instalador antigo retirado continua preservado como histórico; não confundir com novo candidato. Windows be2ebf0 run43569804869/job132371503087 passou15 desktop e está na suíte220 funcional (última consulta); baseline eb8f061 completo passou anteriormente.
- Usuário reenviou tags Stripe e AWS Core. ALL_TOOLS só contém Cloud Environment/Onboarding/exec, sem qualquer ferramenta Stripe/AWS, e catálogo completo de skills também não tem esses conectores. Runtime saudável/unrestricted, outbound_identities/runtime_variables/secrets vazios, nenhuma configuração do ambiente publicada/alterada. Pergunta assíncrona pendente: os apps mostram conta conectada ou ainda pedem autenticação? Continuar tarefas independentes; não pedir chaves/cartões em chat, não simular deploy/pagamento e não entregar executável até concluir, conforme usuário.

# Stripe — painel/preço/referências em testes; regressão ampliada a seguir

- Cinco testes focados de gateway/HTTP/UI passaram: preço ativo mensal7990BRL, formas de cartão/URLs hospedadas, período da fatura/fundos capturados/SCA/reembolso/disputa, assinatura HMAC e roteamento das referências. UI compilada exercitada em desktop/mobile com Axe, owner/tenant/Origin e retorno após login corrigido. Sete outros cenários billing/nativo passaram; restauração financeira/prefix16 e histórico imutável foram acrescentados depois e ainda precisam do ensaio.
- Check central16 unidade/contrato+tipos/lint/build/scanner e format passaram antes das últimas mudanças financeiras. SDK/contrato versão2026-10-28 confirmados por referência oficial versionada (allowed_payment_method_types/hosted_page); desativadas conversão Adaptive Pricing/promoções/impostos automáticos, resposta do Checkout validada em BRL7990 e cartão. Chaves/live nunca usados.
- Template AWS/registro passou cfn-lint1.60.1 sem avisos e sem supressões; segredo restrito ao ARN exato por conta/região, campos via ECS, migrador excluído. Sete testes do orquestrador passaram, incluindo preservação do configtest nas duas fases do deploy e rejeição cross-account. Manual/limites/roteiro em docs/billing/OPERACAO-STRIPE.md. Nenhuma conexão real AWS/Stripe, nenhuma cobrança/deploy. Ambiente publicado preservado, instalador retido conforme usuário.

# Stripe — primeiros9 testes financeiros/recuperação passaram

- Nove testes focados passaram: Checkout server-priced/card-only sem acesso por retorno, evento repetido/fora de ordem, cancelamento no fim do período, reembolso/contestação, isolamento, ACK perdido/replay seguro, indisponibilidade/frescor/epoch e restauração atual/prefixes7/8/14/15. Log /workspace/gaia-env/billing-and-recovery.log. São transportes controlados com SDK/assinatura oficial; não houve pagamento em conta Stripe test real.
- Após esse ensaio, adicionados validação de período/linha da fatura, ações SCA pendentes, proteção contra Customer duplicado após snapshot antigo, lease financeiro e gates de criação/IA/automação. Testes adicionais/preço/HTTP/UI e regressão ainda pendentes.16 unidade/contrato passaram com configuração mensal/web+Ads e separação test/live.
- Template AWS recebe segredos Stripe existentes pelo ECS/Secrets Manager, sem segredo no instalador ou tarefa de migração; live exige aprovação explícita. Deploy preserva parâmetros de cobrança ao atualizar sem novas opções. Validação e documentação desses parâmetros em andamento. Ferramentas/conexões AWS/Stripe continuam ausentes mesmo após nova procura; nada foi implantado/cobrado. Ambiente publicado preservado.

# Stripe — fluxo ligado, testes financeiros/recuperação em preparação

- Configuração web exige plano mensal/inclusão de Ads confirmados; web sem Stripe bloqueia escritas pagas, desktop local permanece sem assinatura. Migration0017 já aplicada em banco PostgreSQL real; roles/projeção e preservação do acesso nativo passaram ensaio inicial. Contratos gerados/tipos/lint passaram antes dos últimos ajustes de duplicidade.
- Serviço durável de Customer/Checkout com intenção+recibo, leases, limite seguro de23h para repetir chave; webhook bruto/inbox mínimo e reconciliação canônica com geração/epoch/frescor. Guards comuns dos motores impedem publish/resume/aumentos sem direito; pausa e redução manual não exigem pagamento. UI cobrança/Portal/faturas/PF-PJ adicionada. Ainda faltam testes completos, validação financeira adicional e configuração opcional dos segredos AWS.
- Backups portáteis passam a aceitar prefixes7..16 e invalidar cache financeiro; fixtures históricas atualizadas. Compatibilidade/restauração ainda não reensaiada neste checkpoint. Não anunciar integração testada nem entregar pacote ampliado até concluir.

# Stripe web mensal — implementação em andamento; Windows base aprovado

- Usuário confirmou: assinatura apenas da web nesta etapa, R$79,90 mensais incluindo ferramentas de gestão/publicação de anúncios. Verba de mídia paga diretamente aos provedores. Windows local preservado, sem chaves Stripe. Ativação live/conta test/AWS ainda dependem de conexão, nenhuma cobrança/preço live criado.
- SDK oficial stripe23.1.0/API2026-10-28.endive; fontes em docs/billing. Adaptador hospedado/validação financeira, configuração fail closed e migration0017 em implementação; ainda sem validação da integração completa. Não entregar instalador parcial.
- Windows eb8f061 passou run43549354854/job132307967207 completo:15 desktop,205 funcionais, build, Defender e instalação/reabertura/desinstalação real. Retirar artefatos para inspeção de hashes/proveniência antes de anunciar pacote. Esse baseline não inclui Stripe, novo pacote somente após integração/regressão.
- Ponta remota deb12d2 contém SDK/documentos. AWS Core/Data Analytics/Stripe não expõem ferramentas; runtime sem identidade/segredos. Não alterar/publicar configurações do ambiente já publicado pelo usuário.

# Windows — loader corrigido, identidade da pasta em validação

-98105cf: preflight Windows executou initdb/pg_ctl/postgres/pg_dump/pg_restore --version e criou cluster temporário com status0. A causa do0xC0000135 era acesso às bibliotecas após PostgreSQL descartar privilégios dos grupos Administrators/Power Users. Extração agora concede RX somente ao SID do usuário atual, preservando token restrito; identidade do cache inclui revisão de ACL/SID. Ferramentas Windows também recebem os três CRTs fixados e licenças. Não foi usado PG_RESTRICT_EXEC para contornar a proteção.

- Desktop Windows avançou além do loader e apontou DESKTOP_DATABASE_VERSION_OR_OWNER_MISMATCH.7cc1c73414a64375344398a66b2482e397dd0c1f substitui comparação textual/lowercase por realpath+identidade dev/ino de diretórios, reconhecendo aliases/8.3/junctions e recusando outro diretório/arquivo.15 desktop Linux e lint passaram; teste novo exercita alias e diretórios realmente distintos/case-sensitive. Suíte Windows/funcional do novo checkpoint ainda em andamento; consultar run43547876211 e checks43547876265.
- Logs de diagnóstico: /workspace/gaia-env/windows-restricted-diagnosis-304db46.log e windows-acl-validation-98105cf.log. A extração Windows tools anterior foi movida para /workspace/gaia-env/pgtools-win-before-CRT-c11fb77 e a nova foi criada/verificada com testes parados; DLLs CRT iguais byte a byte às fontes fixadas, licenças presentes. Não remover bases do usuário.
- Candidato1.4.0 continua retirado da ponta da branch; não gerar/entregar substituto antes de passar Windows real. Master README31f1d7b aponta para o estado atual da branch, sem merge de código. AWS sem ferramenta/identidade/conexão; pergunta pendente, ambiente publicado preservado.

# Windows real — candidato retirado, diagnóstico em andamento

- CI6b6ec20: build Windows passou após corrigir separadores NSIS e charset. Defender do candidato nativo retornou completed-with-no-recorded-detection, assinatura NotSigned. Desktop Windows terminou11/14: initdb falhou0xC0000135 em duas fixtures, e um teste assumia herança de pipes POSIX. Não houve instalação/smoke do produto; não anunciar validação Windows.
- Candidato Linux154629702B/hash760ab052 retirado do tip da branch e preservado no histórico6b6ec20 e em /workspace/gaia-env/withdrawn-linux-140. LFS remoto havia sido enviado/baixado em armazenamento vazio e conferido. Nunca entregue como executável final.1.3.1 preservado/hash c7001be4 reconferido. README master atualizado isoladamente em31f1d7bc90e8b7a6a4e5c6e746cbc7c4f0e5d182; nenhum merge de código.
- c11fb77 adiciona runtimes CRT também a postgres-tools-windows (faltavam) e preflight Windows antes do build. O runtime principal já contém VC140, libpq, intl/iconv/pthread e demais imports transitivos x64 segundo objdump local; causa do0xC0000135 principal ainda não comprovada. Nova etapa verify-windows-runtime.py executa --version e imprime somente nomes/hashes/status de bibliotecas públicas para localizar a dependência no runner Windows. Consultar o run mais recente de c11fb77 via gh api; logs anteriores em /workspace/gaia-env/remote-windows-desktop-6b6ec20.log.
- Workflow agora testa runtimes/desktop/funcionais antes de gastar tempo compactando NSIS. Expectativa de pipe ajustada por plataforma sem relaxar nativeCommand. Ainda falta confirmar preflight, corrigir o loader se necessário e repetir Windows completo/instalação/reabertura/desinstalação antes de recolocar instalador.
- CI Linux6b6ec20 foundation e205 sob cobertura95,84/84,37 passaram; imagem web/templates passou. Último check/formatação local passaram. Não reexecutar tudo sem mudança de aplicação ou falha relevante. Após mudar a identidade de inputs do extrator de ferramentas Windows, a extração local antiga deve ser preservada/movida somente com testes parados; prepare rejeita drift por projeto. Não sobrescrever bibliotecas em uso.
- AWS continua sem ferramentas/identidade, pergunta de conexão pendente; CLI invocado confirmou AWS_CLI_UNAVAILABLE antes de qualquer mutação. Nenhum recurso AWS criado, nenhum ambiente reconfigurado/publicado. Entregar instalador somente depois de concluir tudo, conforme usuário.

# Regressão1.4.0 aprovada — revisão do pacote/CI

-205 funcionais na suíte completa sob c8,14 desktop Linux e15 unidade/contrato passaram, nenhum falho/pulado/cancelado. Cobertura95,84% linhas/84,37% ramos; check central passou. Arquivos de aplicação inalterados após a regressão, ajustes seguintes restritos a CI/empacotamento/documentação.

- CI remoto consultável via REST GitHub: imagem web/templates passou também no runner novo, run43543502416. Windows workflow não criava jobs por usar runner.temp em env de job; movido para etapa PowerShell. Foundation falhava no build Compose/Bake por fs.read=/dev/null; CA pública opcional agora é materializada em arquivo dentro do workspace, sem desativar TLS nem incluir CA nas camadas. Credenciais/dados existentes não são substituídos.
- Empacotamento agora inclui migration-database.mjs/cloud-privileges.mjs, dependências novas dos migradores, e importa service.mjs a partir do stage para impedir instalador com módulo ausente. CI Windows passa a executar a suíte funcional completa. Validação do pacote será feita de checkpoint limpo; nenhuma URL nova entregue.

# Imagem web1.4.0 — TLS e persistência ensaiados

- Check central1.4.0 passou com contratos/tipos/lint/15 unidade-contrato/build/scanner; regressão completa sob cobertura está em execução. Testes desktop serão iniciados somente após seu término.
- Imagem de produção web compilada e exercitada em rede Docker isolada: PostgreSQL real com certificado emitido por CA de teste confiada explicitamente, migração completa, produto/health/bootstrap, cookies Secure, usuário1000 e filesystem read-only. Runtime não recebe segredo master. Mídia em volume separado preservada após reiniciar o container. Um teste passou; não é execução AWS/EFS real.
- CI da imagem/templates adicionado, cfn-lint1.60.1 sem avisos e testes de navegador novos com fallback ao Chromium Playwright em CI. Dossiês e relatório de escopo atualizados: CONNECT403 histórico resolvido, sete formatos iniciais/limitações atuais separados dos registros antigos.
- Runtime rechecado: unrestricted/enforced e saudável, outbound_identities/secrets/conexões AWS ausentes; nenhuma ferramenta AWS Core/AWS Data Analytics exposta. Pergunta de habilitação da conexão enviada enquanto os testes continuam. Nenhuma configuração do ambiente alterada; nenhum deploy ou executável novo disponibilizado.

# Preparação1.4.0 — privilégios cloud e rollout testados

- PostgreSQL real com gaia_migrator sem superuser/BYPASSRLS passou cadastro, campanha isolada por RLS, função de claim restrita a gaia_auth e rejeição de SET ROLE pelos dois usuários de runtime. Privilégio adicional do RDS é uma política explícita somente para a identidade de migração; drift falha fechado. Não foi removido FORCE RLS nem concedido administrador ao runtime.
- Seis testes do rollout/template passaram: identidade, checkpoint limpo, snapshot disponível e exit0 são exigidos antes de iniciar o serviço. Fonte das falhas intermediárias do teste de privilégio foi corrigida: fixture usava método inexistente e role errada para claim; as proteções de produção foram mantidas.
- Versão convencional1.4.0 preparada em pacotes/contrato/NSIS/CI, sem gerar pacote. Publicador S3/CloudFront verifica hash/proveniência local, criação condicional, metadados/checksum remoto e download público integral; ainda não executado. Operação documentada em operations-aws.md. Check central em andamento; regressão ampla/desktop a seguir.
- Bloqueio externo permanece: ferramentas AWS Core/AWS Data Analytics não expostas e nenhuma identidade AWS. Nenhum deploy/installer novo entregue; usuário reiterou prosseguir e entregar executável somente ao concluir tudo. Ambiente já publicado não foi alterado.

# Infraestrutura AWS preparada — sem aplicação remota

- Template CloudFormation com40 recursos: CloudFront HTTPS, ALB restrito à prefix list CloudFront, ECS Fargate, PostgreSQL RDS privado/encriptado, EFS persistente com backup, Secrets Manager e S3 privado/OAC para downloads. Aplicação não recebe credencial administrativa. Template e registro ECR passaram cfn-lint1.60.1 sem avisos após trocar versão major inválida por minor15 disponível resolvida na região.
- Imagem web compilada e inspecionada como usuário1000/read-only: produto, UI e migração presentes. Cadastro proprietário/edge/cookies/Chromium passou em dois testes;15 unidade/contrato passaram. O primeiro ensaio HTTP usava fetch que não preservou Host; corrigido o transporte da fixture para node:http, sem relaxar guard de produção.
- Orquestrador em preparação: verifica identidade, exige checkpoint limpo, usa imagem por digest, drena serviço, cria/confere snapshot, migra em tarefa separada e só inicia serviço após exit0. Ainda faltam ensaio do orquestrador e compatibilidade de privilégios RDS sem superuser. Nenhuma conta AWS foi acessada, nenhuma infraestrutura criada e nenhum instalador entregue.

# Produto web — composição em validação

- Inicialização web real adicionada, com produto completo, workers, mídia persistente, pools gaia_app/gaia_auth e TLS RDS com CA pública verificada. Configuração M0/desktop permanece local por padrão. Seed da instalação deriva chaves e senhas com propósitos separados; identidade administrativa pertence somente à migração.
- Perfil HTTP web exige Host público e segredo do origin/CloudFront antes das rotas, cookies Secure e origem HTTPS exata. Cadastro inicial continua exigindo segredo privado, informado pelo proprietário; API nunca devolve esse segredo. UI distingue dados web dos locais e não oferece recuperação desktop na web.
- Migração RDS separada aceita somente endpoint AWS e TLS verificado; checksums/advisory locks preservados. CA pública global AWS baixada via HTTPS, SHA-25690a6f1a7978a1b1b096dca6c57511ca48d3b8cf052f8e704baf358f34ea2f21b. Build e tipos passaram antes dos novos testes de perfil; testes de segurança/primeiro cadastro/Chromium em andamento.
- Infraestrutura/deploy AWS ainda em preparação. Sem ferramentas/identidade AWS, nenhuma infraestrutura foi criada. Nenhum instalador novo gerado; ambiente publicado pelo usuário preservado.

# Interface guiada — validação funcional aprovada

- Quatro cenários HTTP/PostgreSQL/Chromium dos novos formatos passaram, incluindo Spotify sem JSON, descoberta de recursos da conta, revisão/aprovação/publicação pausada, orçamento exato em moeda, métricas estruturadas, Axe e tela móvel. Os20 testes focados anteriores também passaram; seleções se sobrepõem e não devem ser somadas como regressão completa.
- O check central passou antes destes últimos ajustes visuais; tipos passaram novamente. Regressão completa, cobertura e desktop ainda pendentes. Não houve homologação em conta Ads real.
- Próxima frente: composição web do produto real e infraestrutura AWS revisável. O Docker M0 existente não equivale ao produto hospedado. Ferramentas/identidade AWS continuam ausentes; não houve deploy nem novo instalador. Preservar a configuração do ambiente já publicada pelo usuário.

# Sete formatos nativos — integração e UI em validação

- Microsoft/Pinterest preservados; Spotify áudio, LinkedIn post patrocinado, Snapchat WEB_VIEW e TikTok vídeo manual TRAFFIC implementados. TikTok inicial suporta USD/BRL e orçamento diário mínimo50, sem habilitar o Smart+ antigo. Doze testes compilados de adaptadores passaram. Catálogo passa a anunciar somente os formatos implementados; as rotas legadas permanecem protegidas.
- Amazon passa a solicitar SPv3 por campanha com currencyCode explícito, validar/somar cost decimal e preservar o fuso do perfil selecionado. Código usa somente groupBy campaign para não misturar granularidades. Relatórios conhecidos são reutilizados mesmo se a implementação/hash de request mudar após upgrade; nunca submeter outro pedido implicitamente.
- Endpoint autenticado de recursos com isolamento/rotação, seletores e editor guiado na UI; orçamento em moeda visível convertido exatamente, incluindo moedas sem centavos. JSON permanece opção avançada. Check central passou antes dos últimos ajustes; testes reais PostgreSQL/API e Chromium desta integração estão em andamento. Ainda não é release nem autorização para anunciar tudo concluído.
- Usuário pediu AWS Core e AWS Data Analytics para deploy. Os apps não expuseram ferramentas nesta conversa; runtime sem outbound identity, manifesto sem conexões e AWS config vazio. Não simular implantação nem pedir chaves em chat. User pediu entregar executável somente após concluir tudo; nenhum instalador parcial foi gerado ou enviado nesta retomada.

# LinkedIn — hierarquia nativa e reserva financeira testadas

LinkedIn sponsored_existing_post implementado com Campaign Group → Campaign → Creative, conta/organização/post/público verificados, criação PAUSED, ACKs batch e confirmação após escrita, controles Rest.li204 e reporting em moeda local/UTC. Reserva diária cobre até150% conforme regra do provedor. Nove testes compilados de adaptadores LinkedIn/Spotify/Snapchat passaram. Ainda falta habilitar catálogo/worker/UI e concluir TikTok/Amazon antes da regressão e pacote. O checkpoint9ece566 foi enviado e SHA remoto conferido; não é release final.

# Spotify/Snapchat — adaptadores implementados, integração em andamento

- Spotify áudio com assets existentes READY; campanha vazia é pausada antes de criar ad set/anúncio OFF. Snapchat WEB_VIEW com criativo/mídia reais da conta; campanha/squad/ad PAUSED. Ambos têm controle financeiro/estado e relatórios exatos. Seis testes compilados de transporte controlado passaram; não são homologação real.
- Gateway passou a oferecer ACK204 explícito para Rest.li e leitura lexical de números para relatórios; não aceita HTTP200 como ACK204. Integração de catálogo, alteração de orçamento, descoberta de recursos, UI e testes reais do worker ainda em andamento; não anunciar as redes habilitadas neste checkpoint.
- Próximos: LinkedIn e TikTok, normalização Amazon, recursos/UI e regressão completa. Rede atual funciona; manter histórico dos bloqueios antigos apenas como histórico. Nenhum ambiente foi publicado novamente.

# Retomada após publicação do ambiente — contratos acessíveis

O ambiente publicado foi recuperado no checkpoint725dd1c. A política atual é unrestricted/enforced; os seis portais responderam HTTP200. OpenAPI Spotify v3 completo e referências Snapchat/LinkedIn obtidos com hashes em providers/CONTRACTS-ACCESS-2026-11-13.json. Amazon/TikTok exigem leitura dos portais dinâmicos. Nenhuma configuração anterior foi reaplicada e o ambiente não foi publicado novamente. Implementação das quatro redes e normalização Amazon em andamento; não anunciar conclusão nem novo instalador neste checkpoint.

# Relatórios nativos — checkpoint de código validado, 13/11/2026

- Checkpoint documental45052261d8953bc0ba04f026f0cfa3e4b04e18e3 enviado e confirmado. README da master atualizado isoladamente em e88677db6caa54f97b92bd994fb13306493469db; apenas README.md mudou, sem merge de código. Checkout devolvido à branch de trabalho; instalador1.3.1 preservado e SHA-256 c7001be4ed892c2bdd0b02cace771a42b10c57a14d1914cbaceb017457761714 reconferido.
- Fonte9149b4d18aed9fe509ebdb701399c6b5fedc3f6f:182 funcionais na segunda regressão completa sob c8,14 desktop Linux,13 unidade/contrato e11 focados passaram, sem falhos/pulados/cancelados. Cobertura e hashes em [VALIDACAO-REPORTING-NATIVO](../ads/VALIDACAO-REPORTING-NATIVO.json). O primeiro desktop apontou readiness hardcoded0015, corrigido para derivar do manifesto0016; não foram removidas asserções.
- [Escopo consolidado](../ads/REPORTING-NATIVO.md): Microsoft Reporting v13 integrado; Amazon SPv3 com contadores, custo/fuso indisponíveis. Catálogo/API/UI, ticket durável, Retry-After, prioridade de pausa e restoreprefix15 validados. Download HTTPS real via proxy de documento oficial Microsoft confirmou SHA-256, sem Ads real. Esta continuação não está no instalador1.3.1.
- Seis portais oficiais rechecados: CONNECT403/HTTP000. Runtime continua revisão1 com política restrita sem domínios documentais. As fontes GitHub acessíveis não completam as quatro publicações nem unidade/fuso Amazon. Não inventar payload/escala para habilitar capability. Aplicar/salvar/publicar configuração pela plataforma é o bloqueio externo; a ferramenta disponível só salva rascunho.
- Publicação TikTok/Spotify/LinkedIn/Snapchat, mídia/públicos ampliados, reconciliação completa e campos financeiros Amazon permanecem pendentes. Nenhuma conta real foi usada, nenhum anúncio foi enviado, não houve novo instalador ou deploy público. Homologação requer recursos/limites explícitos e conta autorizada no produto, sem tokens em chat.
- Instalação continua npm ci com cache gravável, functional:prepare e build; testes são sequenciais e reiniciam dependências em diretórios próprios. Salvar o rascunho com o HEAD atual e schema0016 não aplica a rede nem publica o snapshot; restauração em nova tarefa continua sem verificação independente.

# Correções da regressão de relatórios — validação em andamento

-182 funcionais completos passaram sob cobertura. Desktop encontrou readiness0015 apesar do ledger0016: resposta agora deriva do manifesto conferido e contrato inclui0016. Reteste14 desktop e11 funcionais focados (incluindo Chromium) passaram. Check central passou com13 unidade/contrato; regressão completa posterior às correções em seguida.

- Download real na nuvem encontrou DNS local indisponível (EAI_AGAIN). Adicionado opt-in administrativo de host exato via `GAIA_REPORT_DOWNLOAD_HOSTS`, somente com proxy herdado que assume resolução e filtragem; padrão continua IP público fixado. DNS limitado a5s. ADR012 explica a fronteira. Download HTTPS real de documento oficial Microsoft via proxy confirmado (1662 bytes, SHA-256 b236051e2df42d26204404914d90e98d15db7070cacbec2449df21539f7b4cd7), sem chamada Ads. Os11 focados e14 desktop posteriores passaram.
- Não há homologação Ads real nem instalador novo; as quatro publicações e custo/fuso Amazon continuam bloqueados por contratos incompletos nas fontes acessíveis.

# Catálogo nativo e tratamento de relatórios — histórico do checkpoint

- Catálogo das conexões agora informa formatos nativos reais do mesmo registro de publicadores; os guards das rotas legadas continuam negando escritas para essas redes. Teste verifica catálogo sem acesso a provedor e separação entre capacidade nativa e legada.
- Microsoft Error encerra a coleta sem nova submissão; Pending agenda leitura;429/503 respeitam Retry-After e prazo local. Revisão mostra fuso do relatório separado do fuso da conta. Amazon conserva custo/fuso não comprovados como null, sem assumir micros/UTC.
- Check central mais recente passou (contratos/tipos/lint/13 unidade-contrato/build/scanner);12 casos focados anteriores passaram, incluindo UI, restore, formatos e falhas. Regressão completa/cobertura e14 desktop serão executados sequencialmente. Não declarar sete publicadores concluídos.
- Domínios do rascunho: advertising.amazon.com, developer.spotify.com, developers.pinterest.com, developers.snap.com, learn.microsoft.com, business-api.tiktok.com. A política ativa segue revisão1 sem eles; é necessário aplicar/salvar/publicar pela plataforma. Não há ferramenta para aplicar a política nesta sessão. Não pedir segredo pessoal nem inventar payload para contornar a falta do contrato.

# Relatórios Microsoft/Amazon — fluxo nativo e UI integrados

- Check central passou com contratos/tipos/lint/13 unidade-contrato/build/scanner. Seleções focadas14,15 e11 passaram (há sobreposição; não somar). UI Chromium mostra relatório pendente, permite pausa financeira/cancelamento local e sinaliza custo/fuso Amazon indisponíveis; Axe/390px passaram. Restore inclui prefix15 e defaults0016.
- Microsoft Reporting v13 coleta impressões, cliques e Spend exato em micros/UTC, com ticket durável e CSV/ZIP completo validado. Amazon SPv3 solicita/polla/baixa GZIP_JSON regional por perfil e coleta contadores exatos por campanha, sem duplicar pedidos automaticamente.
- Fontes acessíveis Amazon não comprovam unidade de cost nem timezone de buckets: costMicros/timeZone ficam null e complete=false, com indicação de indisponibilidade. Não é reporting financeiro completo. Coleta incerta pode ser encerrada localmente e outra exige nova aprovação; isso não cancela pedido remoto.
- Bloqueio externo permanece: runtime revisão1 não aplicou domínios documentais do rascunho; portal TikTok também403. GitHub oficial TikTok/Spotify continua nos mesmos commits com lacunas de schemas, LinkedIn só forneceu clientes genéricos e não foram localizados contratos completos Snap. Não ampliar payload por inferência. Domínio business-api.tiktok.com adicionado ao rascunho junto dos cinco anteriores.
- Regressão completa/cobertura e catálogos de capacidades ainda em validação. Não foi criado executável novo;1.3.1 mantém o escopo anterior. As quatro publicações e normalização financeira Amazon permanecem pendentes de fontes completas.

# Reporting nativo Microsoft — implementação em validação

- Retomada autorizada a partir de bb1e952. Migration0016, ADR012, agendamento durável, ticket no journal, polling sem repetir submissão, downloads HTTPS com IP público fixado/sem credenciais e parser ZIP/CSV limitado integrados ao motor/API/UI.
- Microsoft Reporting v13 solicita CampaignPerformanceReportRequest Summary/CSV2.0 com ReturnOnlyCompleteData e janela histórica; valida conta/campanha/moeda, preserva inteiros e Spend decimal em micros, dados UTC. Não confundir coleta completa com faturamento final.
  -14 testes focados passaram (adaptador Microsoft, formatos/SSRF/ZIP/CSV e worker real PostgreSQL). Cobrem retomada de ticket por executor novo, expiração da confirmação, lease, cancelamento, pausa financeira enquanto relatório aguarda, resposta perdida, leitura falha e rotação. Tipos/build passaram. Lint ajustado; regressão ampla/restoreprefix15 ainda pendentes.
- Amazon/SPv3 tem contrato request/poll/GZIP_JSON na coleção oficial, mas unidade de cost não foi comprovada pelas fontes acessíveis. Não inferir a unidade do orçamento nem do Streaming. Fontes completas de Spotify/LinkedIn/Snapchat/TikTok ainda dependem de documentação; política ativa não aplicou os domínios do rascunho. Não habilitar payloads supostos.
- Não foi gerado outro instalador:1.3.1 continua sendo a distribuição anterior. Checkpoint de código não equivale a conclusão das sete integrações nem a homologação real.

# Encerramento da atualização1.3.1

README principal atualizado em4ae3deba0e1ee0850ac1331402abc9efd412bab5, alterando somente README.md na master. Não houve merge de código nem force push. Checkout devolvido à branch obrigatória. Fonte ddaf6f8 e distribuição4d09ece conferidas no remoto; manifesto inclui origem, hash e download LFS novo verificado. Todos os arquivos de aplicação/testes/contratos/checksums foram preservados depois do build.

Configuração reutilizável foi corrigida do snapshot histórico master para o workflow nativo com npm ci congelado, preparação verificada e testes sequenciais. Os processos de teste não precisam sobreviver ao snapshot. A ferramenta salva o rascunho, mas não aciona Publicar; publicação/restauração nova continuam sem confirmação. Deploy não executado por ausência de destino/acesso e composição hospedável. Não há segredo Ads ou identidade cloud solicitada no chat.

Próxima implementação: schema/report lifecycle assíncrono, download e parsing seguro para reporting Microsoft/Amazon; completar dossiês e fluxos de assets/recursos TikTok/Spotify/LinkedIn/Snapchat; reconciliação de escrita incerta sem reenvio. Não apresentar essas pendências como concluídas pela1.3.1. Ver ADR011 e dossiês por rede.

# GAIA1.3.1 — pacote salvo e download remoto verificado

- [Executável Windows x64](https://github.com/keday49c/Gaia-10.0/blob/4d09ece3f6435de9ae4ab0d383c8f3f9d8978f07/gaia-1.3.1-windows-x64.exe), distribuição4d09ece3f6435de9ae4ab0d383c8f3f9d8978f07, fonte limpa ddaf6f8f256a504cabcc7b962d55cc5770535b9f, schema0015.154537249 bytes; SHA-256 `c7001be4ed892c2bdd0b02cace771a42b10c57a14d1914cbaceb017457761714`. Upload e download LFS em armazenamento novo/vazio confirmados. [Manifesto](../installer-gaia-1.3.1.json).
- Check final/formatação passaram;171 funcionais completos sob cobertura,14 desktop Linux e13 unidade/contrato aprovados, nenhum falho/pulado/cancelado. Cobertura96,59% linhas/84,90% ramos. NSIS, versão do instalador, PE x64, schema0015 e módulos exatos de execução/finanças/recuperação conferidos; caminhos privados selecionados ausentes.
- Esta atualização corrige o checkpoint nativo, mas NÃO conclui sete publicadores. Reporting Microsoft/Amazon e publicação TikTok/Spotify/LinkedIn/Snapchat ainda pendentes. Não houve homologação em conta real, assinatura ou execução Windows. [Escopo](../ads/ENTREGA-1.3.1.md).
- Deploy público não executado: destino/acesso não fornecidos e composição hospedável do produto ainda necessária; DockerM0 é laboratório. Instalação/startup/branch salvos no rascunho da nuvem; a publicação do snapshot só está nos controles da plataforma. Não há ferramenta para acionar Publish nesta sessão. Cinco portais documentais ainda CONNECT403; GitHub oficial Microsoft forneceu os contratos de reporting, não sua integração.

# GAIA1.3.1 — regressão nativa aprovada, empacotamento em seguida

- Base de aplicação56d395d:171 funcionais na suíte completa sob cobertura,14 desktop Linux,13 unidade/contrato aprovados, zero falhos/pulados/cancelados. Cobertura96,59% linhas/84,90% ramos. [Registro](../ads/VALIDACAO-1.3.1.json).
- Primeira rodada171 teve4 falhas de expectativas antigas de schema0014; corrigidas para0015. Reteste16 e segunda rodada completa171 passaram. Nenhuma asserção financeira/de recuperação foi removida.
- Fixes: ACKs conhecidos persistidos antes de consultas falhas; preflight contextual e orçamento canônico aprovado; restore0015 com revisões invalidadas, queued cancelado e running incerto; IDs numéricos Pinterest fora de contrato recusados; limites por conta das sete redes na UI.
- Próximo passo: build serial de checkpoint limpo, inspeção do NSIS/payload e verificação de upload/download LFS1.3.1. Ainda não há novo executável confirmado neste checkpoint.
- Sete publicadores completos continuam pendentes conforme [escopo](../ads/ENTREGA-1.3.1.md). Contas Ads reais/Windows não homologados. Deploy sem destino/acesso; produto hospedável não equivale ao DockerM0. Configuração da nuvem salva, publicação por controles da plataforma ainda pendente.

# GAIA1.3.1 — correções nativas em validação

- ACKs duráveis, preflight por ação e draft canônico corrigidos; check central passou. A seleção inicial53 terminou50 aprovados/3 falhos; causas isoladas em duas fixtures e coerção indevida de IDs Pinterest; correções aplicadas.
- Novos testes: restauração nativa atual e prefix14, envelope adulterado, ACK conhecido antes de consulta falha, UI compilada com conta real da fixture, perda de resposta/idempotência de criação e aprovação, cancelamento, analista, Axe e390px. Restore e UI passaram nos ensaios específicos; regressão completa ainda pendente.
- Limites por conta na interface agora incluem as sete redes, mantendo os guards do backend.
- Preparação de pacote1.3.1 registra a versão convencional; ainda não existe executável1.3.1 confirmado. Não representa conclusão dos sete publicadores. Sem nova operação Ads real ou deploy.
- Todos os cinco portais documentais continuam bloqueados pelo proxy (CONNECT403) em13/11/2026. Identidades cloud configuradas: nenhuma no manifesto; destino do deploy ainda não informado. Publicação do snapshot depende dos controles da plataforma, indisponíveis como ferramenta nesta sessão.

# Retomada de 13/11/2026 — validação do motor nativo

- Recuperado exatamente o checkpoint remoto `3b01913b965cec7c90bcd925c18ba2eeb61531fe` na branch obrigatória. Não havia alterações locais posteriores neste executor; dados legados fora do checkout preservados.
- Corrigido preflight do worker por ação e uso do draft canônico aprovado em controles/observações; resumo de orçamento agora usa o novo valor.
- ACKs Microsoft/Amazon passam por persistência durável antes das leituras posteriores. IDs conhecidos sobrevivem a falhas de leitura ou perda de autoridade; isso não confirma configuração nem autoriza retry.
- Restore schema0015 verifica envelopes nativos, invalida revisões, cancela queued, converte running/sending em incertos e preserva reservas/recibos. Fixtures de prefixes atualizadas para retirar estruturas0015 corretamente.
- `npm ci` congelado e `functional:prepare` passaram. Check central (contratos, tipos, lint, 13 unidade/contrato, build e scanner) passou após correções de lint. Suítes funcionais nativas/restore ainda em execução; não declarar validação completa.
- Domínios documentais salvos no rascunho: developer.spotify.com, advertising.amazon.com, learn.microsoft.com, developers.snap.com, developers.pinterest.com. A máquina ainda nega CONNECT Spotify403; salvar proposta não aplica/publica. Não há ferramenta de publicação do ambiente nesta sessão.
- Deploy depende de destino e acesso; pergunta enviada ao usuário. Nenhuma operação Ads real ou implantação pública executada. Último instalador permanece1.3.0, anterior às alterações nativas.

# Publicadores nativos — integração em andamento

- Retomada autorizada pelo usuário na base281ce88. Adaptadores nativos e testes escritos para Pinterest/Microsoft/Amazon; TikTok mantém publicação bloqueada até contratos de assets/relatórios, Spotify/LinkedIn/Snap bloqueiam envio por contratos incompletos. Nenhuma capacidade foi habilitada apenas por enum.
- ADR011/migration0015: destinos nativos, revisões cifradas, jobs/etapas/receipts/observações e reserva incluída nos limites legados. Root integrando API, worker e UI; build e testes centrais ainda pendentes. Não anunciar publicadores completos ou novo instalador neste checkpoint.
- Checkpoints salvos mesmo incompletos; as validações1.3.0 são históricas e não validam este código novo.

# GAIA 1.3.0 — executável publicado e download conferido

- [Executável Windows x64](https://github.com/keday49c/Gaia-10.0/blob/d9544fa17c4421103c3ab780f3126e6eda6c39a1/gaia-1.3.0-windows-x64.exe), distribuição `d9544fa17c4421103c3ab780f3126e6eda6c39a1`, fonte limpa `159d2b6edba3fb5ae37736f7bfbc3ffbe3ad2af7`, schema0014. 154469819 bytes; SHA-256 `bec04a2eb860ad526a94240186d6f5dd3c9de7a239cb67bd5f6d28ced113aea7`. Upload LFS e download em armazenamento novo/vazio confirmados. [Manifesto](../installer-gaia-1.3.0.json).
- Check completo/13 unidade-contrato,120 funcionais,14 desktop Linux e117 na seleção de cobertura passaram, sem falhas/pulos;97,83% linhas/84,10% ramos. Oito casos relacionados repetidos após corrigir portabilidade dos runners também passaram. [Validação](../ads/VALIDACAO-1.3.0.json).
- Versão real do instalador, integridade NSIS, arquivos PE x64 extraídos, migrations0001..0014 e módulos/telas foram conferidos; caminhos privados/projeto de testes selecionados ausentes. Pacote sem assinatura; execução Windows e contas Ads reais não validadas.
- Novidades: inventário de leitura Meta/Google/Pinterest e lote de até20 planos Meta/Google com revisão/consumo único/resultados/cancelamento. Sete publicadores completos, inventário das demais redes, adoção e execução independente por destino continuam pendentes. Não ampliar capacidades apenas por helpers offline.
- Build usa `npm_config_cache=/workspace/.npm-cache npm run desktop:build` em cada shell, sem testes concorrentes. Primeira tentativa falhou por cache padrão inacessível; montagem recriada e build repetido com integridade npm/TLS preservadas. Não houve alteração de checksum para contornar o erro.

- README principal atualizado em `665488b1ca4180e208e2d064792b582d93a0b55e`, somente README.md; branch de código e master conferidas no remoto. O checkout permanece na branch obrigatória, sem merge/force push. Metadados/origem/download e pendências foram atualizados.

# GAIA 1.3.0 — validação concluída, empacotamento em seguida

- Check completo/13 unidade-contrato,120 funcionais e14 desktop Linux passaram;117 na seleção de cobertura,97,83% linhas/84,10% ramos, nenhum falho/pulado. [Registro](../ads/VALIDACAO-1.3.0.json).
- Corrigidos dois runners novos que fixavam o caminho Linux do Chromium: agora usam o navegador disponível por host. Lint e8 casos relacionados passaram novamente no Linux; isso não comprova execução Windows.
- Próximo passo: checkpoint limpo, build serial NSIS1.3.0, inspeção do payload e upload/download LFS em armazenamento vazio. Os sete publicadores completos continuam pendentes; o pacote traz inventário de três redes e operação-pai inicial Meta/Google.

# GAIA 1.3.0 — preparação do executável atualizado

- Usuário pediu prosseguir, atualizar o repositório e entregar executável atualizado. Base limpa `ec119da56db40ca0ea12a22cda857e93d927a14b`, remoto conferido; master preservada.
- Preparação de versão convencional1.3.0: manifests/lock, API Live, instalador/build/Windows workflow/trust e regra LFS própria. Schema0014, inventário de três redes e operação-pai inicial entram neste pacote. Não habilita os sete publicadores completos.
- Política observada continua revisão1 sem os domínios documentais propostos. Isso não impede empacotar as funções prontas. Check/13 unidade-contrato, formatação,120 funcionais e14 desktop Linux passaram na1.3.0. Cobertura em execução; arquivo de escopo preparado. Fonte limpa, inspeção NSIS e upload/download LFS serão exigidos antes de divulgar o link.

# Checkpoint validado — inventário e operação-pai inicial

- Regressão:120 funcionais e14 desktop Linux aprovados; seleção de cobertura117 aprovada,97,83% linhas/84,10% ramos. Check13 unidade/contrato/tipos/lint/build/scanner e formatação passaram. Ajuste textual final de falhas recompilado e teste Chromium específico repetido com sucesso (inclui Axe/mobile). [Registro verificável](../ads/VALIDACAO-INVENTARIO-OPERACOES.json).
- README da master atualizado apenas em README.md: `fc4c10d192abf1c087a69305f4cf0f2279f09ba9`, remoto confirmado. Código permanece na branch de desenvolvimento; nenhum merge.
- Novos recursos ainda fora do instalador1.2.0: inventário Meta/Google/Pinterest e operação-pai de até20 planos Meta/Google. Sete publicadores completos, inventário das demais redes, adoção e execução nativa independente por destino continuam pendentes. Não anunciar essas frentes como concluídas.
- Bloqueio documental atual: política observada revisão1 não aplica os domínios já salvos no rascunho. É necessário salvar/publicar nas configurações do ambiente. Isso só libera a consulta; os codecs, motor nativo e integrações restantes ainda precisam ser implementados. Não pedir conta pessoal/token do mantenedor, nem inventar payload para contornar a ausência do contrato.
- Próximo trabalho: aplicar a política documental e completar fontes/versionamento por operação; implementar DB-02/SPEC-01/EXEC-01..03 e ledger/outbox nativos por destino antes de habilitar novas escritas. Reaproveitar inventário e operação-pai inicial sem retirar guardas do motor legado.

# Regressão da operação-pai aprovada — distribuição ainda1.2.0

- Fonte validada `d5d6c57a1daf97214d1ce74e14cce433301c2a75`:120 testes funcionais e14 desktop Linux passaram, sem falhas/pulos; check completo13 unidade/contrato, tipos/lint/build/scanner e formatação passaram. Cobertura da seleção ampliada em execução.
- Revisão editorial posterior remove mensagem que sugeria ausência de efeitos em qualquer job falho: agora a tela informa falha registrada e orienta conferir etapas já executadas. UI específica será repetida após a cobertura, sem builds concorrentes.
- README e progresso distinguem inventário de três redes, lote Meta/Google por plano, execução nativa por destino e sete publicadores completos ainda pendentes. Nenhum novo instalador criado.

# Operação-pai — validação específica aprovada

- Cinco testes específicos PostgreSQL/HTTP/Chromium passaram: lote misto, replay idempotente, confirmação/sessão/expiração, mudanças de versão/credencial, exposição financeira acumulada, cancelamento antes do envio versus iniciado/incerto, upgrade prefix13 e restore atual. A interface preservou a chave de aprovação após resposta perdida, sem job duplicado; Axe e viewport390px passaram.
- Pequenos ajustes finais: incerteza tem prioridade no estado agregado, mensagem correta de cancelamento, seleção com espaçamento e testes ampliados de RLS/all-blocked. Regressão completa em seguida.
- Suporte inicial da operação-pai: planos gerenciados Meta/Google com destinos explícitos; filhos por plano, sem prometer independência entre destinos internos. Os sete publicadores, inventário das demais redes e operação nativa por destino continuam pendentes. Não há novo executável.

# Operação-pai — interface e testes em progresso

- API, revisão cifrada e interface com seleção explícita por destino integradas. Consulta de planos e destinos em lote evita dezenas de requisições concorrentes.
- Primeira rodada específica: dois de quatro testes passaram; os outros expuseram configurações inválidas das fixtures (limite de campanha acima do workspace e remoção do último owner), corrigidas sem relaxar validações. Restore atual/prefix13 e replay já passaram. Regressão e UI real ainda em andamento; não declarar entrega nem novo executável.

# Operação-pai — integração em andamento

- Inventário0013 validado: 115 funcionais e 14 desktop Linux passaram. Fonte oficial MicrosoftDocs acessível, dossiê atualizado com hashes/URLs reais; o portal continua bloqueado, mas não é mais a única fonte desses contratos.
- Migração aditiva0014 e contrato/API da operação-pai escritos; cifragem das confirmações de filhos, consumo único da revisão-pai, savepoints por filho, estados derivados e cancelamento por job existente. Tipos/lint passaram; interface e testes específicos em implementação.
- Escopo inicial explícito: planos gerenciados distintos com jobs legados. Ainda não promete independência entre os destinos internos de um job legado e não habilita sete novos publicadores. O executável publicado permanece1.2.0.
- Restore14 preserva operações/filhos, invalida revisões e inicia estruturas ausentes apenas para prefixes verificados. Essa alteração ainda requer execução dos runners específicos e regressões antes de entrega.

# Retomada — inventário externo durável em implementação

- Base limpa/remota `86325f015c4361fa361682f544cefadaf1b33261`; usuário reiterou as pendências de publicadores, inventário e operação unificada. O executável publicado 1.2.0 permanece inalterado.
- Migração aditiva 0013 reservada após confirmar manifest0012; ADR009, contas/grants canônicos explícitos para Meta/Google/Pinterest, campanhas externas sem planos fictícios e fila de leitura paginada com checkpoints/lease. Nenhuma nova escrita Ads habilitada.
- Contrato/API, worker e interface do inventário integrados. Seis testes iniciais PostgreSQL/HTTP/Chromium passaram, cobrindo paginação, deduplicação entre grants, fencing, rotação, identidade incompatível, parcialidade e upgrade/restore. Check completo e formatação passaram. Seleção ampliada e suíte completa passaram: 115 funcionais e 14 desktop Linux, sem falhas/pulos; check de unidade/contrato (13), tipos/lint/build e formatação passaram. O inventário está no código da branch, ainda fora do instalador 1.2.0. Próxima frente: operação-pai com aprovação e resultados independentes, preservando o motor de limites.
- A política observada da máquina continua revisão1, sem os cinco domínios de documentação adicionais; a proposta salva precisa ser aplicada nas configurações. O desenvolvimento independente continua sem solicitar credenciais pessoais.

# GAIA 1.2.0 — pacote publicado e download verificado

- [Executável Windows x64](https://github.com/keday49c/Gaia-10.0/blob/f59dc336a492efa055c1e81cca25b22e4ebad617/gaia-1.2.0-windows-x64.exe), distribuição `f59dc336a492efa055c1e81cca25b22e4ebad617`, fonte exata `c11994fdfd9a1df80653164908ca34bdd5a4b453`, schema 0012. Arquivo de 154446842 bytes; SHA-256 `6bc28f9cd1735b9c3fa0d405cc742f629abf46343ef4b1e75de7917c885e2e03`. Pointer LFS, upload e download com armazenamento novo/vazio confirmados. [Manifesto](../installer-gaia-1.2.0.json).
- Check completo/formatação, 13 testes unidade/contrato, 108 funcionais e 14 desktop Linux aprovados, nenhum falho/pulado. Cobertura da seleção de 105 testes: 97,60% linhas e 84,23% ramos. Carga curta padrão incluída na suíte funcional. [Evidência](../ads/VALIDACAO-1.2.0.json).
- Conteúdo NSIS inspecionado com 7-Zip25.01 baixado da fonte oficial e digest verificado; versão, x64, migrations e módulos compilados conferidos, sem os caminhos privados/projeto de testes procurados. Pacote sem assinatura; execução Windows, Docker M0/HTTPS e provedores reais não validados nesta fatia.
- [Escopo entregue e pendências](../ads/ENTREGA-1.2.0.md). O objetivo completo ainda não terminou: identidade canônica/operação-pai, inventário externo, SSE, mídia e sete publicadores completos seguem pendentes. Compiladores/parsers nativos limitados não habilitam publicação.
- Domínios de documentação bloqueados foram salvos no rascunho da nuvem; precisam ser aplicados nas configurações para nova consulta. Não foram solicitados tokens pessoais. Configuração salva não comprova publicação/restauração em outra tarefa.

- README principal atualizado na master em `4f12f708bf98bbfc3eef5effb523eca3d43d6e6b`, alterando somente README.md; SHA remoto confirmado. Código do produto permanece na branch de desenvolvimento, sem merge/force push.

# GAIA 1.2.0 — validação concluída, pacote em preparação

- Código validado no checkpoint `4b26b203e948ad8a67334b551b94389b3cb3f0c8`: check completo e formatação passaram, 13 testes de unidade/contrato, 108 funcionais e 14 desktop Linux aprovados, nenhum falho/pulado. Repetição integral resolveu as falhas iniciais registradas no histórico. Seleção de cobertura: 105 testes aprovados, 97,60% das linhas e 84,23% dos ramos. Docker M0/HTTPS, Windows e provedores reais não revalidados.
- [Escopo implementado e limites](../ads/ENTREGA-1.2.0.md): dashboard financeiro local com proveniência, journal 0012, deduplicação conservadora, backup/restore e visual técnico/acessível. Nenhum novo publicador completo habilitado.
- Próxima ação desta execução: checkpoint limpo, empacotar 1.2.0, inspecionar payload e confirmar upload/download LFS em armazenamento vazio antes de divulgar o executável. Não confundir este checkpoint com pacote distribuído.

# GAIA 1.2.0 — implementação em andamento (12/11/2026)

- Continuação autorizada pelo usuário até as pendências e novo executável, seguida de upgrade visual técnico/intuitivo. Base `32da51e9e382b55b714ea028928ddd7fa69ce50e` conferida limpa e no remoto.
- Preparados identificadores 1.2.0, arquivo LFS próprio e seleções de empacotamento. Ajustadas expectativas dos runners UI/Windows para a página Início atual. Pacote novo ainda não gerado nem validado.
- Em implementação paralela: migration aditiva 0012 e snapshots de métricas com contexto de coleta; projeção financeira com janela/moeda/fuso/deduplicação; contratos nativos limitados de novos provedores; aparência acessível. Nenhuma capability de publicação nova habilitada por esse trabalho parcial.
- Documentação oficial bloqueada por CONNECT 403 em developer.spotify.com, advertising.amazon.com, learn.microsoft.com e developers.snap.com. Acréscimos desses domínios salvos no rascunho, preservando presets; aplicação depende das configurações do ambiente. Fontes oficiais GitHub acessíveis; sem tokens pessoais solicitados.
- Checkpoint funcional em validação: journal completo 0012, coleta revalida contexto de conta, projeção separa moeda/fuso/janela e invalida snapshots antigos sobrepostos por coletas mais recentes. Backup/restore/readiness atualizados sem alterar migrations antigas. Build servidor/interface passou; check inicial identificou inconsistência da versão de liveness e regras de lint nos testes, corrigidas antes da reexecução.
- Contratos locais limitados Pinterest/TikTok/Microsoft têm 9 testes de contrato aprovados; são preparadores/parsers sem transporte e não publicadores integrados. Dossiês dos sete provedores registram fontes e bloqueios, sem ativar capacidades inexistentes. Campo time_zone do Pinterest corrigido segundo OpenAPI oficial.
- Aparência de cockpit aplicada com tokens de contraste, teclado, responsividade e movimento reduzido; validação UI/Axe ainda pendente neste checkpoint.
- Check completo e formatação passaram após as correções. Seleção funcional de dashboard/comercial/destinos/restore: 22 aprovados; journal/contexto/concorrência/upgrade/restore: 3 aprovados. A primeira UI detectou expectativa antiga após reload (o Início agora é dashboard); runner corrigido para navegar ao Studio explicitamente, sem reduzir asserções de acessibilidade.
- Testes dos três contratos nativos movidos para runners funcionais sobre o JavaScript compilado, incluídos na seleção de cobertura e CI Windows; não duplicam os testes unitários anteriores. Painel ganhou resumos operacionais reais e detalhes de proveniência expansíveis.
- Primeira suíte completa: 106 passagens e três falhas registradas (incluindo falha de arquivo por evento assíncrono, não 109 testes distintos aprovados). O teste de comando ainda esperava Studio após login/reload; atualizado para navegar Campanhas. Axe identificou contraste transitório durante interpolação de cores ao trocar tema; removida animação de background, preservando microefeitos de borda/sombra. O erro de término de conexão no arquivo destinations não reapareceu na seleção isolada (6/6), e segue sob diagnóstico de lifecycle na repetição completa. Não considerar o novo trabalho finalizado até registrar resultados e a origem do pacote abaixo. Nenhuma build/extração ocorre em paralelo com suites nativas.

- Retomada da validação: regressões de comando/destinos/UI passaram 8/8 após correções, com instrumentação de origem de pools sem novos eventos. O encerramento da fixture comercial agora aguarda os eventos `remove` dos clientes: pg-pool pode resolver `end()` antes do callback de fechamento de cada socket; o PostgreSQL temporário só para após a drenagem. Erros inesperados não são silenciados. Nova suíte completa funcional+desktop em execução; resultados finais ainda pendentes neste checkpoint.

# Dashboard local inicial — fatia validada (12/11/2026)

- Ambiente novo, checkout inicialmente limpo; base remota `37035c352fe47d493b78df4b60c8299fdad5843d` confirmada. Nenhum workspace anterior foi recuperado; os rascunhos citados pelo usuário não estavam neste checkout.
- Dashboard inicial de leitura local na página Início, contrato HTTP e abertura do plano no Studio. Destinos consultados em lote; sem consultas aos provedores, publicação ou enqueue no GET.
- Escopo explícito `gaia_managed`, limite de 100 planos e aviso de truncamento; catálogo das nove redes e operações recentes. Métricas/dinheiro permanecem desconhecidos: proveniência persistente ainda pendente, sem inferir moeda/fuso históricos ou preencher ausência com zero.
- Não há migration 0012 nesta fatia, agregação financeira, inventário externo, SSE nem novos publicadores. O schema publicado 0011 e o instalador 1.1.1 permanecem preservados.
- Node 24.22.1/npm 11.9.0; npm ci com cache em `/workspace/.npm-cache` e preparação de runtimes com checksums concluídos. Check final completo passou: contratos/tipos/lint, 13 testes de unidade/contrato, build e scanner. Formatação passou.
- Seleção funcional: 29 testes aprovados, nenhum pulado/falho, incluindo dashboard com PostgreSQL/HTTP/Chromium, destinos/upgrade/restore, fluxo comercial Google/Meta, métricas e sete conexões. Após acrescentar os rótulos finais do painel, check completo e teste dashboard repetidos com sucesso. A repetição não representa teste adicional distinto. Não houve nova suíte completa, cobertura, desktop, Docker/HTTPS, Windows ou conta real.
- Teste dashboard incluído nas seleções de cobertura e CI Windows; essas seleções não foram executadas nesta fatia. Nenhuma confirmação de Windows ou homologação externa.
- Rascunho do ambiente: `install_script` e `start_skill` salvos com confirmação. Preparado workflow nativo por runners com serviços temporários; laboratório M0 opcional não preparado. Revisar/salvar e publicar nas configurações para reutilização; publicação/restauração em nova tarefa não verificadas.
- README da master atualizado em `0a66f0f834345de8f8693024334e858dbc4dc6a5`, somente README.md, SHA remoto confirmado. O instalador 1.1.1 permanece inalterado; o dashboard existe somente na branch de desenvolvimento.
- Próxima fatia: projetar e testar observações de métricas com identidade/moeda/fuso/janela, início lógico de coleta e completude, confirmar disponibilidade de 0012 e revisar upgrade/restore/readiness antes de SQL. Depois agregar/deduplicar observações compatíveis e ampliar o contrato (janela, moedas/subtotais/totais), sem atribuir contexto atual a fatos legados. UI-01 é parcial; MET/INV e sete publicadores continuam pendentes.

# GAIA 1.1.1 — primeira etapa do plano entregue

- Retomada autorizada a partir de `8f908ea980db735acf70344f6718e23f832913c7`; repositório limpo e referência remota conferidos.
- Implementado registro compartilhado de capacidades de Ads usado pelo catálogo e pelos adaptadores existentes. Plataformas sem publicador são recusadas antes de normalizar contas, executar etapas ou chamar rede. Credenciais e entidades de outra plataforma são recusadas antes de qualquer efeito.
- Teste das sete novas conexões preparado para PostgreSQL/Chromium em Linux e Windows, incluído na cobertura e workflow Windows, junto das regressões de roteamento.
- Validação Linux: check completo/formatação, 13 testes de unidade/contrato, 93 funcionais (90 na seleção de cobertura e três adicionais) e 14 desktop passaram, nenhum pulado. Cobertura da seleção: 97,42% linhas e 82,57% ramos. Carga curta padrão passou. Docker M0/HTTPS não reexecutados nesta fatia. [Evidência sanitizada](../ads/VALIDACAO-1.1.1.json). Pacote 1.1.1 publicado após essa validação.
- Instalador atual: [GAIA 1.1.1 Windows x64](https://github.com/keday49c/Gaia-10.0/blob/5a96fb20b897d4f57f93416b08f8b56ce23934a3/gaia-1.1.1-windows-x64.exe), distribuição `5a96fb20b897d4f57f93416b08f8b56ce23934a3`, fonte `681bd8a94af96ae8463a16812ff3b25db7d05f17`. Upload LFS e download em armazenamento vazio confirmados: 154426563 bytes, SHA-256 `b947707b700d920ebc075d4989846ca5e95c61ea9bb62d915595c06c9e9e14d0`. Conteúdo do arquivo inspecionado: versão, x64, migrações e guardas; nenhum dos arquivos privados procurados encontrado. [Manifesto](../installer-gaia-1.1.1.json). Pacote sem assinatura, execução Windows não validada.
- README principal atualizado na master em `80d0bbd0c9b1beb1b14bda971fa14329497c7d5f`, alterando somente README.md; referência remota confirmada. A branch de código continua `feature/gaia-0.7-reconstrucao`; código histórico da master preservado. Links/âncoras locais da entrega conferidos, formatação válida e nenhum segredo/dado local incluído nos commits selecionados.
- [Progresso por item e próximos passos](../planejamento/PROGRESSO-OPERACAO-ADS.md). Não foram implementados o dashboard unificado, a nova identidade de contas ou publicadores das sete redes adicionais. Não houve homologação com conta real nem execução Windows.

# Histórico — planejamento de campanhas e dashboard unificado (11/11/2026)

- Solicitação: criar e operar campanhas reais em todas as integrações suportadas, com dashboard dedicado que unifique contas, campanhas, ações, métricas e controles de gastos. Nenhuma conexão, estatística ou confirmação simulada no produto.
- Entrega desta etapa: [plano técnico detalhado](../planejamento/PLANO-OPERACAO-UNIFICADA-ADS.md), com inventário do código, lacunas por plataforma, arquitetura proposta, contratos, migrações, execução/reconciliação por destino, métricas com proveniência, dashboard/eventos, controles financeiros, backlog, fases e 39 cenários obrigatórios de teste.
- [Roteiro e prompt para outro chat](RETOMAR-OPERACAO-ADS.md). Continuar na branch `feature/gaia-0.7-reconstrucao`; baseline examinado `bd17bafb7273c82aff2c39fe41f6a4d108640277`. Revalidar o HEAD antes de implementar.
- Revisão técnica confrontou as propostas com execução, chaves do banco, conexões, métricas, worker, Studio e workflows existentes. Consulta de conta não equivale a publicação; orçamento configurado não é gasto observado. Atualização local rápida não elimina atraso do provedor nem garante ausência de excedentes.
- Verificações documentais: 32 links/âncoras locais válidos, sequência dos 39 cenários conferida e origem do instalador comparada ao manifesto e pointer LFS. Formatação e ausência de erros de whitespace verificadas; nenhuma suíte da aplicação reexecutada para esta alteração documental.
- Esta etapa altera somente documentação. Nenhuma alteração de código, banco ou binário; os publicadores novos e o dashboard proposto continuam pendentes. Os 127 testes da entrega 1.1.0 são evidência histórica, não uma nova execução nesta etapa.
- Plano completo e README da branch de código publicados no commit `b087a48e716e6755b3860851a29be3832d1b2156`. Página principal atualizada no commit `7353c98796fa5c7bc705f437e602b7f21038e621`, alterando somente README.md na master; ambos os SHAs conferidos no remoto. Recursos entregues e futuros continuam separados. O código histórico da master foi preservado; usar a branch de desenvolvimento para continuar.
- Naquela etapa, o instalador disponível era [GAIA 1.1.0 para Windows x64](https://github.com/keday49c/Gaia-10.0/blob/e93ccebb5a9835813b97e0df063834e3e5c1c56a/gaia-1.1.0-windows-x64.exe). Origem, hash e limites estão no registro abaixo; não contém as funcionalidades futuras apenas por estarem documentadas.

# Histórico — entrega GAIA 1.1.0

- Instalador publicado: [gaia-1.1.0-windows-x64.exe](https://github.com/keday49c/Gaia-10.0/blob/e93ccebb5a9835813b97e0df063834e3e5c1c56a/gaia-1.1.0-windows-x64.exe), commit de distribuição `e93ccebb5a9835813b97e0df063834e3e5c1c56a`; código de origem `429d4aba6803f1d71a9b74d4572ef9a4b5ceb85b`.
- Git/LFS confirmou upload e download com armazenamento novo/vazio: 154.425.109 bytes, SHA-256 `36a3f3333a3a7f0ecce8c896de55a34b5e4b186139e8043ccf97dc933a02f7c0`.
- Sete novas conexões por usuário: TikTok, Spotify, Pinterest, Microsoft Advertising, LinkedIn, Snapchat e Amazon. Escopo: cofre, substituição, desconexão e consulta autenticada de contas; publicação/controle/métricas dessas redes ainda futuros. Google/Meta preservados.
- Instalador e interface usam GAIA, sem o rótulo Versão Final. Mensagens técnicas recebidas não são reproduzidas; falhas de página exibem HTML de orientação. Detalhes ficam no suporte.
- Validação final passou: check completo, formatação, 13 testes de contrato/unidade, 89 funcionais, 14 desktop Linux, 8 de integração da imagem e 3 E2E HTTPS; nenhum pulado. A execução final ocorreu sem recompilação concorrente do host.
- Migração aditiva 0011; restauração e atualização dos ledgers antigos testadas. O payload foi inspecionado para versão, arquitetura x64, migração e ausência de dados/credenciais locais.
- Nenhuma conta pessoal do mantenedor foi solicitada ou usada. Fixtures só nos testes; não houve homologação autenticada de contas reais dos provedores. O usuário fará a verificação do instalador no Windows; pacote sem assinatura digital.
- README reorganizado com versão, download, novidades, serviços e roadmap separados. A página principal da master foi atualizada no commit `083b7b348caaf9a1bdbe79d7574edf6f5d3c6d80`, alterando somente README.md. Código da aplicação permanece na branch de desenvolvimento; não houve merge para master.
- [Metadados da entrega](../installer-gaia-1.1.0.json) · [Escopo das conexões](../ads/CONEXOES-1.1.0.md).

# Histórico de preparação — conexões e experiência

- Solicitação: credenciais configuradas por cada usuário; sem exigir conta pessoal do mantenedor.
- Em implementação: conexões verificáveis TikTok, Spotify, Pinterest, Microsoft Advertising, LinkedIn, Snapchat e Amazon Ads, preservando Google/Meta e o cofre existente.
- Escopo das novas conexões: salvar/substituir/desconectar credenciais e consultar contas reais autorizadas. Publicação e automação só serão anunciadas por provedor quando implementadas; esta etapa não inventará resultados.
- Produto: retirar rótulos de teste/Versão Final do instalador e interface; mensagens compreensíveis com detalhes técnicos apenas em diagnóstico de suporte.
- README será reorganizado com versão/download atuais, recursos entregues e roadmap separados, preservando o histórico em documentação.
- Checkpoint de implementação: contratos gerados, cofre e migração aditiva 0011 para as sete novas conexões; leitura de contas por endpoints oficiais; publicação das novas redes segue indisponível. Versão interna 1.1.0 e instalador GAIA sem rótulo experimental na interface. Testes e novo pacote ainda em validação.
- Validação incremental: 10 testes dos novos conectores passaram, incluindo os sete formulários no Chromium, HTTP/PostgreSQL, isolamento entre espaços e desconexão. Sete regressões de catálogo, atualização/restore e interface passaram. Check completo e formatação passaram; repetição da suíte completa e novo instalador ainda pendentes.

# Histórico — GAIA Versão Final 1 (1.0.0-final.1)

- Solicitação atual: salvar no GitHub a configuração e os resultados da nuvem e gerar `executavel-versao-final-1.exe`, com o nome **Versão Final 1**.
- Branch de trabalho: `feature/gaia-0.7-reconstrucao`; baseline confirmado no remoto: `bb0a21f71710b7c8247d5fa23b50b4221b116b32`.
- Configuração reproduzível registrada em `scripts/cloud-install.sh`, `scripts/cloud-start.sh` e [guia da nuvem](../cloud-environment.md). Dados privados, certificados e relatórios brutos permanecem fora do Git.
- No baseline Linux, passaram o check completo (12 testes), formatação, 78 testes funcionais, 14 testes desktop, 8 testes de integração da imagem Docker e 3 E2E HTTPS. Nenhum teste dessas suítes foi pulado. O teste de carga desta configuração usou a duração padrão curta de 30 segundos.
- O check completo também passou após a atualização dos identificadores para `1.0.0-final.1`; o empacotamento NSIS concluiu com sucesso e o payload x64 foi inspecionado.
- O usuário autorizou a CA local de teste `GAIA M0 test`. O E2E passou com acesso normal de leitura/escrita à loja NSS fora do sandbox de arquivos somente leitura, sem desativar TLS. Containers de teste foram parados, preservando volumes.
- O salvamento do rascunho da plataforma continua sem confirmação por `INVALID_ARGUMENT`. Os scripts versionados preservam as instruções independentemente da plataforma; publicação e restauração do ambiente em nova tarefa não foram confirmadas.
- Instalador **Versão Final 1** publicado: [`executavel-versao-final-1.exe`](https://github.com/keday49c/Gaia-10.0/blob/5968f91f4e14804ced7ae9c8525194d6546445c9/executavel-versao-final-1.exe), versão interna `1.0.0-final.1`, commit de distribuição `5968f91f4e14804ced7ae9c8525194d6546445c9`; origem `8569e4fa460d49cb9360b84d3a684e2deb7cc15f`. Upload LFS, referência Git remota e download em cache vazio confirmados. Arquivo de 154.416.944 bytes; SHA-256 `f1b60f1c9b8bb63576ca1982637e86e74bafdd82565dd8e35bc43ed5b4d00a00`. [Metadados e verificação](../installer-versao-final-1.json).
- O usuário fará os testes no Windows. Execução/instalação/atualização e assinatura no Windows continuam pendentes de validação própria. Provedores reais e requisitos internos da matriz também seguem pendentes. O nome solicitado não conclui os requisitos funcionais da reconstrução.

## Base histórica — reconstrução GAIA 0.7.0-dev.1

- Branch: feature/gaia-0.7-reconstrucao; base remota 0.6.0:
  fdae461b1de1bf205c0ecc133eac3d276c176667.
- **Entrega experimental incompleta.** Nenhum arquivo perdido da 0.7 foi recuperado.
- Implementados nesta tarefa: controle de tentativas/propostas vinculadas ao plano,
  limites e reservas por workspace/conta/moeda, migração 0010, seleção de destinos
  para controle, cancelamento antes do envio, métricas separadas por plataforma,
  preservação de resultado incerto e preparação/empacotamento seguro do runtime.
- Validações atuais: 75 testes de cobertura passaram (97,24% linhas / 82,12%
  branches), 15 regressões focadas passaram, check completo passou, 14 testes
  desktop Linux e 8 integração Docker + 3 UI HTTPS passaram nas revisões registradas.
- Carga de 1800,52s passou no checkpoint 800d3bf, com integridade final e três
  renovações reais de sessão. Relatório: docs/retomada/CARGA-0.7-dev.1.json.
- Pacote experimental publicado na preview/gaia-0.7.0-dev.1, commit d0473e4,
  a partir de 82eeae1; unsigned, sem validação Windows.
  O instalador histórico 0.5 na gaia-windows-installer não foi substituído.
- Pendências: publicação isolada e coordenação durável por plataforma, reconciliação
  conclusiva, proveniência completa das métricas, OAuth Google e homologação real
  dos provedores, execução Windows/assinatura. TikTok/Spotify seguem indisponíveis.
- Próximas ações: concluir os requisitos pendentes da matriz e homologação externa,
  mantendo os limites e a prévia separados de uma futura release estável.
- Estado consolidado: docs/retomada/MATRIZ-0.7.md.

## Histórico dos checkpoints

## Checkpoint de correções em validação

- Revisão de comando só aparece para o plano citado na proposta.
- useAction adquire trava síncrona, além do estado visual de carregamento.
- API preserva Retry-After seguro; comando aguarda prazo antes de nova tentativa.
- Build servidor limpa apenas dist, evitando empacotar saídas de branches antigas.
- Build passou; baseline: contratos, tipos, lint, 12 testes e build passaram;
  guard no-simulation detectou arquivos compilados antigos da master. Correção de
  limpeza em validação. UI de regressão ainda executando; não é release.

- Teste UI novo expôs contagem esperada desatualizada após duas solicitações
  adicionadas ao cenário; ajustada para cinco chamadas reais. Incluído ensaio de
  espera Retry-After com relógio controlado e preservação do pedido.
- Teste de carga agora dimensiona timeout pela duração solicitada (antes 180s
  impediam executar GAIA_SOAK_SECONDS=1800) e registra commit e CPU.
- Reprodução de carga: GAIA_SOAK_SECONDS=1800 GAIA_TEST_COMMIT=$(git rev-parse HEAD)
  node --test tests/functional/load.test.mjs; somente dados locais artificiais.

## Controles financeiros — correção incremental

- Exposição por plano/moeda inclui recursos ativos/desconhecidos e jobs
  queued/running/uncertain de ativação e orçamento; máximo entre recursos e jobs
  evita dupla contagem. Redução de limites e alteração de moeda usam essa mesma
  exposição sob lock do workspace. A própria reserva não desaparece na revisão.
- Refresh de status não cancela mais jobs incertos por um único snapshot.
  Reconciliação conclusiva ainda requer evidência por operação; a interface pode
  continuar mostrando atenção mesmo com configuração remota observada.
- Quatro testes funcionais passaram (exposição, revogação em voo, rotação e
  confirmação inválida, leases/claims). Nenhuma chamada real a anúncios.
- Ainda faltam limites por conta e seleção de execução por destino; esta correção
  não conclui os requisitos financeiros completos da versão 0.7.

## Métricas e validações

- Filtro de plataforma em relatório, comparação e CSV. Conversões/receita/CPA/ROAS
  não são somados entre plataformas sem equivalência comprovada. Dados legados
  continuam com contexto histórico desconhecido, sem reconstrução pela conta atual.
- CSV mantém moeda, intervalo, filtro e comparabilidade; fórmulas com espaços
  iniciais também são neutralizadas. Teste funcional de banco passou.
- Proveniência completa persistente por coleta/destino ainda pendente; nenhuma
  migração nova adicionada neste checkpoint.
- Versão de desenvolvimento 0.7.0-dev.1; não é a 0.7 concluída nem release estável.
- CI Windows inclui a branch de reconstrução e novas regressões. Consulta à API
  GitHub Actions foi negada (Forbidden); não há resultado Windows confirmado.
- Documentação oficial Google/Meta/TikTok/Spotify bloqueada por proxy 403.
  Tentativa de salvar domínios no rascunho falhou; persistência não confirmada.
- Audit de dependências de produção: zero vulnerabilidades reportadas.
- Desktop Linux: 13 testes passaram. Suíte funcional inicial: 69/71 passaram;
  dois arquivos falharam por rebuild concorrente feito nesta tarefa. A execução
  será repetida sem rebuild durante a suíte; não é defeito atribuído ao produto.

- Metadados NSIS identificam 0.7.0-dev.1 (versão PE 0.7.0.1). Build Windows
  será ensaio de empacotamento, sem substituir o instalador histórico enquanto
  validação de execução/atualização Windows não estiver confirmada.
- Antes de empacotar: histórico LFS do instalador 0.5 preservado no commit
  18639219d2a735ecd8a97b7fa37b3caf5cfe5a44; objeto SHA-256
  68583dee86db16abcbe2b066795200694d6a7dda71a96f12c64a784fc8722c9d,
  154242639 bytes. Nenhum binário existente no checkout de implementação.

- Corrigidos avisos de lint novos (escape redundante e referência explícita a
  globalThis no teste). Não houve relaxamento de regra, asserção ou cobertura.

## Cancelamento antes de envio — em validação

- Endpoint idempotente POST /workspaces/{workspaceId}/jobs/{id}/cancel e botão
  para trabalho queued sem tentativas. Trava da linha serializa com claim.
- Running, uncertain, tentativas anteriores e etapas enviadas não são canceláveis.
  Nenhuma promessa de desfazer ação externa. A aprovação consumida não é reutilizada.
- Proprietário pode cancelar trabalho da equipe; editor somente o próprio trabalho;
  isolamento do workspace permanece aplicado. Auditoria preservada.
- Não há nova migração; usa os estados e a fila persistente existentes.

## Interferência no ensaio sustentado

- Ensaio solicitado de 1800s falhou após cerca de 420s: PostgreSQL encerrou
  conexões. Não há resultado de 30 minutos aprovado. cgroup não reportou OOM.
- Coincidiu com build chamando extract-assets.py: o script sobrescrevia binários
  e bibliotecas PostgreSQL em uso e apagava o diretório de ferramentas.
  É uma causa plausível de interferência, não prova de bug comercial sob carga.
- Preparação agora verifica arquivos, reutiliza runtimes íntegros e nunca
  sobrescreve arquivos existentes. Sem cache anterior, adota somente conteúdo
  idêntico ao extraído em staging; divergência falha preservando o diretório.
- Extração direta valida SHA-256 dos arquivos de origem. Lock evita extrações
  simultâneas. Teste cobre arquivo mapeado, cache, legado e rejeição de alteração.
- Novo ensaio deve usar runtime preservado e evitar rebuild/extract concorrente.

- Teste sustentado passa a drenar workers antes do cleanup em caso de falha e
  emitir amostra de progresso a cada minuto (operações/status, CPU e memória),
  evitando atividade assíncrona após o fim do teste.
- Aprovação automática recusou a inclusão persistente da CA local de teste no
  NSS do Chromium. Autorização explícita foi solicitada; não foi contornada.
  E2E HTTPS depende dessa decisão; testes nativos continuam independentes.

- Suíte funcional detectou regressão real do contrato: resumo de relatório por
  comando herdava os novos campos de comparabilidade/filtro, mas o schema do
  resumo ainda os recusava. Contrato do resumo atualizado, mantendo os dados
  explícitos. O cenário existente será repetido; não foi removida a asserção.
- CA local autorizada pelo usuário foi adicionada com sucesso. Integração Docker:
  oito testes passaram. E2E: um passou e dois falharam com autoridade de certificado
  no Chromium; investigação continua sem desligar validação TLS.

## Limites por conta — checkpoint de implementação incompleta

- Nova migração 0010 adiciona limites explícitos por plataforma/conta/moeda às
  políticas. Contas legadas permanecem sem limite configurado e novas ações
  financeiras devem ser recusadas até configuração pelo proprietário.
- Exposição considera recursos ativos/desconhecidos e jobs persistentes, incluindo
  publicação. Alteração/remoção de limites não ignora exposição existente.
- Contratos, UI, compatibilidade de backup e regressões ainda em adaptação.
  Este checkpoint NÃO é release; suites existentes ainda precisam ser ajustadas
  à nova exigência de configuração explícita em seus dados artificiais.
- Ensaio sustentado em andamento se refere ao commit 82c5035, anterior a essa
  mudança; não atribuir seu resultado à implementação de limites por conta.

- UI de limites por conta adicionada; valores só surgem por configuração explícita
  do proprietário. Fixture de testes financeiros passa a definir seus limites
  artificiais, sem adicionar defaults de produção.
- Publicação pendente também participa da reserva global. Pausa e leitura de
  métricas continuam disponíveis sem exigir nova autorização financeira.
- Fixture de upgrade/backup adaptada para esquema anterior exato e migração 0010;
  restauração 0007/0008/0009 preserva dados e inicia limites por conta vazios.

- Teste de conta aprovou concorrência (somente uma reserva de duas), bloqueio
  de conta/moeda ausente e recusa de remoção/redução com resultado incerto.
- Verificação de parada global/local mantém precedência sobre configuração de
  conta ausente. Ambas são aplicadas antes de qualquer chamada financeira.
- Asserções da versão de schema atual atualizadas para 0010; migrações históricas
  0001–0009 não foram modificadas.

- Gerado instalador intermediário 0.7.0-dev.1 em Linux, 154253459 bytes; não foi
  publicado nem substituiu o 0.5 histórico, pois não inclui os checkpoints mais
  recentes. Preservado fora do checkout antes de novo build.
- Build passa a exigir checkpoint limpo e gera .build.json com commit de origem,
  versão, hash, plataforma e situação real de assinatura/Windows.
- Parada de segurança pode ser aplicada mesmo em instalação legada sem limites
  por conta, desde que não altere limites financeiros. Remover limites com
  exposição continua bloqueado. Teste inclui o caso.

- Fixtures de recuperação agora recortam explicitamente o ledger 0008/0007, em
  vez de presumir que remover uma entrada sempre produza 0008. Mantidas validações
  de checksum, autenticação, preservação de IDs e referências.
- Fixture de rotação/revogação usa teto artificial explícito que comporta seus
  vários planos, para testar segurança de credenciais sem esbarrar antes no novo
  teto agregado de publicação. Teste concorrente de limite permanece separado.
- CI Windows e comando de cobertura incluem os novos testes de contas/cancelamento.

## Segundo ensaio sustentado

- Runtime preservado permaneceu estável; ensaio parou aos ~608s por
  SESSION_EXPIRED: o cliente do teste mantinha um access token fixo de dez minutos.
  É falha do harness para ensaio prolongado, não evidência de indisponibilidade.
- Teste agora usa o fluxo real de renovação (cookie + prova CSRF), com single-flight
  entre workers e contador de renovações. Tempo de sessão e segurança não foram
  ampliados ou desativados. Repetição completa ainda necessária.

- Adicionado caso explícito de backup portátil 0009 (sem a nova coluna): a
  restauração preserva os IDs de destinos e deixa limites de conta vazios. Os
  casos 0008/0007, schema atual e corrupção permanecem na suíte.

## Documento consolidado de entrega incremental

Consulte docs/retomada/MATRIZ-0.7.md para distinguir implementação, preservação,
validação, bloqueios externos e requisitos internos ainda não concluídos. A
missão integral 0.7 não deve ser marcada como finalizada neste checkpoint.

- Cobertura mais recente: 74 testes funcionais passaram, 97,22% de linhas e
  81,94% de branches, mantendo os limites globais de 80%. Sem fixtures no produto.
- Adicionado cenário Chromium de configuração/persistência de limites por conta,
  verificando a resposta real da API e os campos após recarregar a aplicação.

## Escopo de controle por destino — em validação

- ActionRequest aceita IDs estáveis de destinos, resolvidos no workspace/plano.
  Pausa, ativação, alteração de orçamento e coleta usam somente os destinos
  selecionados. Orçamentos e cooldown de outros destinos não são alterados.
- Planos com várias plataformas exigem seleção explícita; chamada antiga sem
  escopo não executa silenciosamente todas. Automação legada multicanal também
  falha fechada até receber escopo explícito.
- A revisão enumera plataforma, conta, moeda e orçamento. O payload aprovado
  persiste a seleção. A trava por versão/ator/sessão permanece aplicada.
- Publicação parcial e orquestração durável independente ainda não foram alteradas.
  Não apresentar esse checkpoint como conclusão de toda a camada de destinos.

- Teste de escopo cobre seleção de Google em plano Google/Meta, orçamento Meta
  intacto, rejeição de destino inválido, exigência de escopo em API antiga,
  variação por destino, revisão explícita e rejeição de plano arquivado.

- Cenário UI agora exige marcar destino antes da revisão e inspeciona a requisição
  enviada para o plano citado, sem executar ação financeira. Cobertura/CI incluem
  as regressões de escopo de destino. Publicação isolada continua pendente.

- Interface permite revisar ativação de destinos pausados mesmo quando o plano
  tem estados mistos. O campo de orçamento identifica explicitamente os destinos
  selecionados; arquivados e resultados desconhecidos não ganham autorização.

## Validação mais recente antes do pacote final experimental

- Código de aplicação: 678c15df1a7809a551e723741d126f9a1de5d00d.
- Check completo passou; 15 regressões focadas de controle passaram.
- Cobertura: 75 testes passaram, 97,24% linhas e 82,12% branches (teto mínimo 80%).
- Evidência consolidada: docs/retomada/VALIDACAO-0.7-dev.1.json.
- Instalador histórico 0.5 baixado pelo Git LFS e SHA-256 verificado; objeto real
  de 154242639 bytes preservado. Não foi substituído.
- A retomada transitória do ambiente não interrompeu os logs/processos do terceiro
  ensaio: verificados novamente após status ready, sem presumir continuidade.

## Ensaio sustentado concluído

- 745.403 operações em 1800,52s; 708.165 respostas 200 e 37.238 conflitos
  otimistas 409 no trecho sustentado. P95 56,03ms / P99 105,70ms.
- Pico: 220 solicitações, 194 respostas 200 e 26 rejeições controladas 503.
- 37.383 gravações confirmadas no total; versão final 37.384, sem perda de
  integridade. Três renovações reais de sessão. Pico RSS do Node ~361MiB.
- CPU do Node, hardware e contexto de concorrência registrados no relatório;
  não é medição de usuários comerciais ou de implantação AWS.

## Publicação experimental confirmada

- Branch de prévia: preview/gaia-0.7.0-dev.1, d0473e4db13e4baf4dc6d2f75785a9a2e757a10f.
- Objeto real de 154417573 bytes enviado ao LFS e baixado novamente em cache vazio.
  SHA-256 dd79f948931fb176c440319bf844f98d0647083a10ea8118bb443f5af0508c47.
- Inspeção confirmou PE, ausência de assinatura, migração 0010 e módulos esperados;
  conteúdo compilado do pacote corresponde ao código de origem 82eeae1.
- HTTP sem autenticação retornou 404 tanto por branch quanto por commit; não
  afirmar que há download público verificado. Git/LFS autenticado funciona.
- Distribuição estável gaia-windows-installer permanece 18639219d2a735ecd8a97b7fa37b3caf5cfe5a44.
- PR não aberto: API GraphQL negou acesso. Use comparação com a branch-base.

- Tentativa adicional de testar o instalador como arquivo com 7za não foi
  concluída: a lista de formatos desse executável não inclui NSIS. Não foi
  registrada como validação aprovada. Permanecem confirmados build NSIS/CRC,
  estrutura PE, recursos de origem e hash do download remoto; execução Windows
  e extração independente continuam não validadas.

## 2026-11-14 — Revisão de voz ao vivo e três idiomas

- A seleção do idioma de **conversa** (`pt-BR`, `en`, `es`) fica independente do seletor de idioma da interface. Mudar o idioma da interface não cancela a chamada em andamento nem substitui a preferência de fala.
- O encerramento client-side é idempotente: eventos de fechamento, expiração, desmontagem e clique não geram repetição simultânea do mesmo encerramento remoto. O microfone continua sendo desligado imediatamente.
- Desconexões WebRTC transitórias recebem até oito segundos de recuperação antes do encerramento; falhas definitivas encerram imediatamente. A interface comunica o problema sem expor detalhes do provedor.
- Nova normalização explícita de eventos Realtime filtra erros privados, IDs e texto da transcrição, aceita parciais e finais e indica falha de transcrição sem fingir que o serviço foi concluído.
- Foram adicionados testes unitários das opções dos três idiomas, SDP, transporte autenticado usando fixture e parsing dos eventos. Isto **não equivale** a uma chamada real OpenAI com microfone e crédito de API.
- Nenhum serviço AWS, Stripe, PicPay ou publicação de anúncios foi acionado nesta frente.

## 2026-11-15 — Site público 0.3 e animações hero neon (Wix)
- Site Wix único atualizado: https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com (metaSiteId f53fc134-ba63-4896-abaf-8b407d0b18fc).
- Código-fonte completo da vitrine em `website/` (HTML, CSS, JS, 9 logomarcas SVG, termos, manifesto, documentação). Sempre sincronizar site Wix + branch feature, sem misturar o site de marketing com o app React.
- Hero: texto e gradiente animados, painel com iluminação e microparallax condicionado a mouse, 3 atalhos neon e feedback nos CTAs. `prefers-reduced-motion` desativa movimento, e botões preservam foco de teclado.
- Site exibe conexões por API sem alegar homologação de integrações em contas reais, nem resultados ou parceria oficial. Sem checkout ativo.
- PicPay Empresas é o meio pretendido para Pix direto e cartão na futura venda; adaptadores de sandbox e webhook já existem, mas **não** criam cobrança nem habilitam assinaturas. Não guardar CPF/CNPJ, tokens ou segredo no site.

## 2026-11-15 — Pix sandbox charge creation (sem cobrança real)
- PicPay escolhido para Pix e cartão; Stripe não é parte do novo fluxo comercial. A documentação do PicPay confirma cobrança Pix avulsa via QR Code e recorrência por cartão no Checkout (dependente da habilitação da conta).
- Adapter de sandbox ganhou criação de cobrança via POST /sandbox/v1/charge/pix com `merchantChargeId` único, valor em centavos, consumidor e IP fornecidos por backend, validação de resposta e **sem retry de POST** em resultado ambíguo.
- Nenhuma rota pública, entitlement, API web em produção, licenciamento ou processamento de cartão foi ativado. Falta ledger remoto, HTTPS para webhook, confirmação e homologação com credenciais do PicPay Empresas em gestor de segredos.
- Documentação: `docs/picpay-empresas-sandbox.md`. Novos testes unitários com respostas simuladas. Site Wix atualizado em website/ versão 0.3.

## 2026-11-15 — Serviço remoto de assinaturas local (checkpoint)

- Foram criados `services/licensing/{crypto,catalog,storage,service,start}.mjs`, esquema SQL privado e .env.example sem segredos reais. O serviço usa Node/pg e exige PG TLS e variáveis secretas, com rotas de **sandbox** e bloqueio explícito de produção.
- Fluxo de teste: persistir id e hash da ativação; POST de Pix com preço exclusivamente de catálogo; webhook token validado; consultar PicPay; após confirmação, gravar `paid_until` e gerar licença Ed25519 vinculada ao primeiro dispositivo por até 72h. O Free não requer licença. Sem operador/admin token não existe endpoint de criação de cobranças.
- UI da versão Windows na branch apresenta Free/Starter/Pro/Studio como propostas, sem ativar recursos pagos. O antigo instalador estável Windows 1.4.0 permanece inalterado, não contém novas licenças.
- Instalação original Windows 1.4.0 recuperada de artifact workflow 43573288518 e hash SHA256 confirmado localmente 38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11. Arquivo existente no container da sessão; ainda sem URL pública permanente.
- Os 6 testes locais de lógica de licença/HTTP mockados passaram (não é teste de banco/PSP real). GitHub Actions permanece bloqueado por faturamento ou spending limit na conta.
- Pendências não omitidas: backend público HTTPS + banco/segredos autorizados e backup; autenticação comprador; PicPay cartão recorrente; reconciliação de estorno/cancelamento; quotas validadas; camada Electron IPC para cache criptografado e renovação; novo executável Windows assinado/validado; CDN do .exe; homologação de sandbox real. Proíbe disponibilizar checkout ou alegar venda ativa.

## 2026-11-15 — Segurança de credenciais fornecidas pelo usuário e reversão de pagamentos
- Client ID/Secret do PicPay chegaram por DOCX fora do GitHub. Verificação apenas sintática neste ambiente, sem validação online devido ao bloqueio de DNS externo; não armazenados em código ou site.
- Testador local `scripts/gaia-picpay-auth-docx.py` autentica somente contra sandbox, sem produzir cobrança. Token de webhook separado e ainda ausente.
- Reconciliação passa a recusar novas licenças após estorno/chargeback confirmado em consulta autenticada ao PicPay; o token offline já emitido pode permanecer válido pelo TTL de até 72h.
- Nenhuma infraestrutura com custo, domínio, segredo de nuvem ou pagamento real foi provisionado.

## 2026-11-15 — PicPay Contestações (novo anexo, desenvolvimento protegido)
- Dois anexos DOCX com o mesmo tipo de documento de credenciais de **contestações** (Client ID e Client Secret) foram consultados sem publicar os valores. Verificação sintática local aprovada; ambiente das credenciais (sandbox/produção) não identificado no documento. Autenticação oficial **não realizada**, DNS do host de testes indisponível nesta sessão.
- Documentação oficial diferente da API Pix: PicPay Chargeback usa `acquirer-platform.svc.ppay.me/oauth2/token` em sandbox e `GET /v2/chargebacks` para consultar. Contestações por cartão não devem ser confundidas com devoluções Pix (MED).
- `services/licensing/chargeback-sandbox.mjs`: sandbox fixo, OAuth cache limitado, GET somente, sem retorno de payload sensível ou ação de aceitação/reapresentação. `tests/licensing/picpay-chargeback-sandbox.test.mjs`: 5 testes simulados passaram localmente; sem API real.
- `scripts/check-picpay-chargeback-docx.py`: valida DOCX e, apenas com `--sandbox-auth` e credenciais reconhecidamente de teste, tenta autenticação. Sem segredos versionados, sem auto-login remoto.
- Supabase dedicado **GAIA-Licensing-Sandbox**, ref `mcyazcafcjefpqawepcy`: aplicada migration `gaia_chargeback_review_queue_private_sandbox`. Tabela `gaia_licensing.chargeback_reviews` vazia, RLS ativado e papéis `anon` / `authenticated` sem SELECT/USAGE. Nenhum banco Flower tocado.
- A documentação do PicPay assinala certificação PCI DSS para esta API e o manual alerta sobre custo adicional opcional. Não usar produção nem habilitar recurso pago sem verificar requisitos e obter autorização.
- Continua pendente: backend HTTPS próprio, cofre remoto de segredos, confirmação de credenciais/scope, mapeamento seguro entre contestação de cartão e transação, tratamento de risco e revisão manual, implementações do desktop, testes Windows e hospedagem do instalador.

- Comando operacional `services/licensing/check-chargeback-sandbox.mjs` criado, desativado por padrão. Não publica rota, não inclui segredo, não cria cobranças. Verificação local do bloqueio sem `GAIA_PICPAY_CHARGEBACK_SANDBOX_READ_ENABLED=true` aprovada. O teste real com a conta segue pendente, assim como confirmação de que as credenciais são de sandbox.

## 2026-11-15 — PicPay Contestações: verificador remoto protegido e testes offline
- Confirmação expressa: as credenciais de contestações recebidas são de SANDBOX. Permanecem fora do GitHub, site, banco, instalador e segredos de cloud.
- Aplicada Edge Function `gaia-chargeback-sandbox-probe` no projeto GAIA-Licensing-Sandbox, `verify_jwt=true`; está implantada porém fail-closed por padrão, aguardando credenciais e chave operacional em `Edge Functions > Secrets`, após confirmação de custo zero da API de testes.
- Implementados os verificadores `scripts/validar-contestacoes-windows.ps1` e versão Python atualizada com `--sandbox-read` (GET somente de consulta). Windows não executado nesta sessão Linux.
- Testes localmente: 5 casos Node de cliente de chargebacks + 5 casos Python com mocks aprovados. O OAuth real não foi executado pois DNS externo é indisponível nesta sessão. Não fingir homologação.
- Fonte oficial confirma host `acquirer-platform.svc.ppay.me`, OAuth `client_credentials` e GET `/v2/chargebacks`. Nenhuma defesa, Pix ou cartão foram processados. Sem cobrança, mudança de plano ou compra de recursos.
- Próximo gate: provisionamento privado dos segredos no Dashboard Supabase (a ferramenta deste chat não oferece escrita segura de Edge Function secrets); validar token real sem expô-lo; verificar custo opcional/PCI antes de operar API comercial.

## 2026-11-15 — PicPay sandbox: hardening pós-autorização de custos
- Responsável aceita custos adicionais, mas nenhum gasto com API, domínio, plano ou Chargeback foi contratado sem cotação. A API de contestações em produção exige PCI DSS segundo PicPay; GET de homologação não é envio de defesa.
- Função `gaia-chargeback-sandbox-probe` endurecida e republicada no Supabase versão **2**: processamento de respostas HTTP por streaming com teto de bytes e rejeição de corpo em solicitações externas. Permanece `verify_jwt=true` e **fail-closed** sem segredos. Não autentica no PicPay até configuração segura dos segredos pela interface do Supabase.
- Cliente Node `services/licensing/chargeback-sandbox.mjs` também ganhou leitura limitada por streaming para impedir consumo excessivo de memória. Testes locais Node passaram **7/7**, com novo teste de payload sem Content-Length e de JSON inválido. Nenhuma credencial real enviada ao GitHub.
- Ferramentas MCP disponíveis nesta conversa **não oferecem operação de escrita segura nos Edge Function Secrets**. Não substituir por valores em SQL, commits, arquivos ou código da função. A inserção deve ser no Painel Supabase do projeto GAIA ou por ferramenta oficial administrada pelo usuário. O DNS local do host PicPay permanece indisponível.

## 2026-11-15 — Segredos de sandbox informados como cadastrados; validação OAuth pendente
- Responsável informou ter cadastrado os cinco Edge Secrets em `GAIA-Licensing-Sandbox`. Os valores não foram lidos, registrados nem divulgados por ferramentas. A função `gaia-chargeback-sandbox-probe` está ACTIVE, versão **9** em Supabase, com `verify_jwt=true`; fonte exatamente igual à branch de desenvolvimento na última verificação.
- O campo `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED` foi anteriormente orientado a ficar `false`; **a ativação real não foi observada** e nenhuma autenticação na API do PicPay foi comprovada.
- Teste recomendado, no Supabase Dashboard: mudar apenas flag para `true`; função > Test > POST sem body, JWT legado anon/user válido, headers privados `x-gaia-probe-key` e `x-gaia-probe-action: auth`. Esperado HTTP 200 `OAUTH_CONFIRMED`, depois opcional `read` com `READ_ONLY_CONFIRMED`. Desabilitar flag após a validação.
- O ambiente local desta conversa continua incapaz de resolver DNS externo do sandbox; o MCP Supabase não fornece escrita/inspeção de segredos ou invocação HTTP com headers privados. Não confundir 9 implantações com nove testes.
- Guia completo: `docs/infra/PICPAY-SANDBOX-SEGREDOS-PASSO-A-PASSO.md`. Sem cobranças, serviços pagos, acesso a bancos Flower nem licenças comerciais liberadas.

## 2026-11-15 — Verificação remota PicPay e segredo configurado pelo operador
- Operador informou que cadastrou os cinco segredos no Supabase GAIA, mantendo `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED=false` conforme orientação anterior. O conteúdo dos segredos não foi lido nem copiado.
- Projeto GAIA Supabase confirmou estado ACTIVE_HEALTHY; Edge Function gaia-chargeback-sandbox-probe ACTIVE (versão indicada pelo Supabase: 9), `verify_jwt=true` e 3 tabelas privadas vazias com RLS.
- Criado `scripts/verificar-contestacoes-edge-windows.ps1`, com entrada oculta da JWT anon legada e chave operacional para autenticação e GET controlados. Testes estáticos locais: URL esperada, corpo ausente, sem credenciais embutidas e ZIP íntegro. Não foi executado em Windows.
- DNS externo deste container continua indisponível, portanto OAuth verdadeiro PicPay ainda não foi confirmado. A etapa operacional é alterar temporariamente o flag no Supabase para true, executar teste com credenciais da conta sem compartilhá-las, depois voltar o flag a false.

## Checkpoint de diagnóstico (15/11/2026, após usuário informar "feito")

- A função no projeto GAIA está **ACTIVE, versão 12, verify_jwt=true**, com código revisado e sincronizado com GitHub. **O número da versão não confirma sucesso de autenticação**.
- Os últimos logs acessíveis pelo conector mostraram **11 eventos edge_logs**, mas **nenhum registro identificável de `OAUTH_CONFIRMED` ou `READ_ONLY_CONFIRMED`**; esses eventos podem não ser persistidos no formato anterior. Não considerar homologado sem resposta de teste.
- Agora a função emite exclusivamente `GAIA_CHARGEBACK_SAFE_RESULT:OAUTH_CONFIRMED`, `GAIA_CHARGEBACK_SAFE_RESULT:READ_ONLY_CONFIRMED`, `GAIA_CHARGEBACK_SAFE_RESULT:OAUTH_NOT_CONFIRMED` ou `GAIA_CHARGEBACK_SAFE_RESULT:PROVIDER_NOT_CONFIRMED` após autenticar a chave operacional. Não registra tokens, credenciais, cabeçalhos HTTP, payload de chargeback ou dados pessoais.
- Para produzir evidência verificável, rode o botão **Test** mais uma vez depois dessa atualização, primeiro `auth` e só se receber `OAUTH_CONFIRMED` teste `read`. Em seguida desative o probe no cofre (flag `false`). Uma consulta posterior aos logs do GAIA poderá identificar apenas a categoria do resultado.
- O serviço ainda não processa transações reais, não tem checkout público e não confere licenças pagas. Os projetos Flower não foram tocados; custo adicional não foi contratado.

## Correção do teste 400 BODY_NOT_ALLOWED (15/11/2026)

- A versão **14** de `gaia-chargeback-sandbox-probe` corrige a diferença entre `Request.body !== null` e um **corpo POST realmente vazio** no Test Dashboard. Agora aceita body sem bytes ou `{}`, até 16 bytes, e rejeita outros conteúdos. A verificação é feita somente **depois** de validar o segredo operacional. Não criou cobrança, defesa ou licença.
- **Na captura do operador**, `x-gaia-probe-action` estava em **Cabeçalhos**, mas `x-gaia-probe-key` estava em **Parâmetros de consulta**, que não são cabeçalhos HTTP. Remover totalmente o parâmetro e preencher a **segunda linha em Cabeçalhos**, com `x-gaia-probe-key` em Name e a nova chave operacional cadastrada no cofre em Value.
- Método `POST`; no corpo, apagar todo texto padrão como `{"name":"Functions"}`, deixar vazio ou `{}`. Selecionar JWT válido quando o painel solicitar. Resultado esperado: `200 OAUTH_CONFIRMED`, e somente depois teste de leitura `x-gaia-probe-action: read`.
- **A chave operacional apareceu em imagens na conversa. Deve ser rotacionada no Supabase** por uma string base64url nova e aleatória de **43 a 128 caracteres**, gerada localmente e mantida privada. Uma chave curta, mesmo que aceita pelo usuário, produzirá `503 DISABLED_NOT_CONFIGURED` porque o verificador rejeita a configuração fraca.
- Testes unitários da defesa de request body: **9/9**, incluindo POST sem stream, string vazia, `{}`, JSON de exemplo rejeitado, payload com token rejeitado, stream excessivo e várias mensagens vazias. Testes locais, não OAuth real.
- Código fonte e helper: `supabase/functions/gaia-chargeback-sandbox-probe/{index.ts,body-guard.mjs}` e `tests/security/gaia-probe-body.test.mjs`. Supabase versão 14 `ACTIVE`, `verify_jwt=true`.
- Se receber `403 ACCESS_DENIED`, rever a chave **sem a revelar**; se `503 DISABLED_NOT_CONFIGURED`, conferir o modo sandbox, flag e formato dos segredos; se `401`, conferir JWT do painel. Se `200 OAUTH_CONFIRMED`, o sandbox autenticou, sem pagamento.

## 2026-11-15 — Diagnóstico protegido do erro 503 (configurações)

Após múltiplos `503 DISABLED_NOT_CONFIGURED` no teste do Supabase, identificou-se que a função valida cinco condições conjuntamente, sem dizer qual falhou. Foi publicada a Edge Function **versão 21** no projeto exclusivo `GAIA-Licensing-Sandbox`, com `verify_jwt=true` e código sincronizado ao GitHub.

- `supabase/functions/gaia-chargeback-sandbox-probe/config-diagnostics.mjs` verifica apenas os formatos/flags dos cinco segredos e retorna seus **nomes**, nunca valores.
- Se alguma configuração falhar, a função mantém a mesma resposta pública `503 DISABLED_NOT_CONFIGURED`, mas grava uma mensagem administrativa `GAIA_PROBE_CONFIG_CHECK_FAIL:GAIA_...` nos Edge Function Logs. Não registra Client Secret, token, chave operacional, headers, payload ou identificadores de clientes.
- Se passar nas cinco verificações, continua exigindo JWT e `x-gaia-probe-key`, modo sandbox, `POST` sem corpo ou `{}`. Só então chama OAuth de sandbox.
- **Oito testes locais Node.js passaram** para valores corretos, flag desabilitada, modo inválido, chave curta, Client ID/Secret incorretos, falhas múltiplas e entrada malformada. Não houve autenticação real no PicPay.
- **Operação seguinte:** o proprietário deve executar **uma única vez** `POST` com `x-gaia-probe-action: auth` e chave longa no campo Headers (não Query Parameters), sem incluir segredos no chat. Depois consultar `Edge Functions > Logs` do GAIA ou pedir ao assistente para consultar o diagnóstico gerado. `503` significa configurações inválidas, `403` chave do header divergente, `502` falha OAuth/provedor, `200 OAUTH_CONFIRMED` sucesso.
- A chave operacional publicada em captura anterior foi exposta; **rotacioná-la no Supabase** e também no cabeçalho de teste. Ao terminar, retornar `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED=false`.
- Nenhum serviço pago, cobrança, emissão de licença ou modificação de Flower nesta mudança.

## 2026-11-15 22:37 BRT — diagnóstico do 503 obtido nos logs privados

O registro de função da versão 21 (2026-11-16T01:37:41.067Z) mostrou, **apenas com os nomes das variáveis e sem valores secretos**:

- `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED`: diferente de `true`, provavelmente ainda desativada.
- `GAIA_CHARGEBACK_SANDBOX_PROBE_KEY`: ausente ou fora do padrão base64url de 43–128 caracteres. A chave curta que apareceu em capturas anteriores deve ser descartada e substituída.
- `GAIA_COMMERCE_MODE`, `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID` e `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET`: passaram apenas na validação de *formato*, não na autenticação oficial.

**Ação do proprietário:** no Supabase do projeto GAIA, Edge Functions → Secrets, corrigir o flag para `true`, gerar e salvar uma nova chave operacional longa no mesmo nome, e usar a mesma chave em **Headers** (`x-gaia-probe-key`); `POST` sem corpo, `x-gaia-probe-action: auth`. Não passar valores pelo chat/GitHub. Após o teste, retornar flag para `false`.

Nenhum OAuth PicPay, chargeback real, transação, licença, contratação ou mudança nos projetos Flower foi confirmado nesta verificação.

## 2026-11-15 — Erro 403 ACCESS_DENIED no verificador de contestações
- A captura recebida mostrou `403 ACCESS_DENIED` em vez do erro anterior `503 DISABLED_NOT_CONFIGURED`. Isso prova apenas que o verificador passou pelas verificações locais de formato/configuração, **não** que fez OAuth contra o PicPay.
- No código em produção, o 403 decorre da ausência do header `x-gaia-probe-key`, de seu tamanho fora do intervalo de 43-128 caracteres, ou de diferença em relação ao valor de `GAIA_CHARGEBACK_SANDBOX_PROBE_KEY` do cofre.
- Função Supabase `gaia-chargeback-sandbox-probe` atualizada para **versão 24**, JWT obrigatório. Logs administrativos agora distinguem apenas `GAIA_PROBE_HEADER_CHECK:HEADER_MISSING`, `HEADER_LENGTH_INVALID` ou `HEADER_MISMATCH`; continuam sem registrar valor, hash, tamanho exato ou parte de qualquer chave.
- Repetir **uma única vez** o teste com `POST`, corpo vazio, `x-gaia-probe-action: auth` e `x-gaia-probe-key` em **Headers**, nunca em Query Parameters, e chave recém-rotacionada igual ao cofre. Consultar os novos logs para identificar o motivo exato caso persista 403. Não alterar o Client ID/Secret do PicPay nem inserir segredo neste repositório ou no chat.

## 2026-11-15 — PicPay Chargeback sandbox: autenticador chegou ao provedor, erro 502

- O usuário reportou `502 PROVIDER_NOT_CONFIRMED` após corrigir cabeçalhos e configurar Edge Secrets. Logs da Edge Function versão 24 registraram esse retorno em duas tentativas, sem confirmar token OAuth. Isso indica que o fluxo passou pelas barreiras locais de configuração, JWT e segredo de operador, **mas não comprova comunicação nem autenticação aceitas pelo PicPay**.
- Fonte PicPay conferida: sandbox `https://acquirer-platform.svc.ppay.me/oauth2/token`, método `POST`, corpo JSON `grant_type=client_credentials`, `client_id`, `client_secret`. A implementação já usa esse formato; não trocar credenciais sem evidência.
- A Edge Function foi publicada como **versão 25**, com diagnóstico exclusivamente nos logs privados: `GAIA_PICPAY_PROVIDER_STAGE:OAUTH_NETWORK_ERROR`, `OAUTH_HTTP_<status>` ou `OAUTH_RESPONSE_INVALID` (e equivalentes de `LIST_` quando a leitura for acionada). Resposta pública permanece genérica, sem vazamento de token, segredo, body do provedor ou informação pessoal.
- A ferramenta não pode confirmar o erro exato para as solicitações anteriores, pois a versão 24 não tinha os diagnósticos de etapa. Requer **um novo teste autenticado apenas de OAuth** com `x-gaia-probe-action: auth`, em método `POST` e corpo vazio, para produzir log interpretável.
- Classificador de erros verificado com Node 22: 8 de 8 testes locais passaram, sem autenticação real. Fonte do Supabase v25 e GitHub confirmadas iguais; `verify_jwt=true`.
- Não habilitar compra, assinatura, cartão ou ambiente produtivo antes da autenticação do sandbox. Chave operacional exposta em capturas anteriores precisa estar rotacionada. Após teste, desativar `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED`.

## 2026-11-15 23:34 BRT — PicPay Chargeback Sandbox respondeu OAuth 401

- Captura enviada pelo usuário: HTTP 502 `PROVIDER_NOT_CONFIRMED` no Supabase GAIA.
- Diagnóstico da Edge Function v25 confirmado pelos logs privados: `GAIA_PICPAY_PROVIDER_STAGE:OAUTH_HTTP_401` em 2026-11-16T02:34:22.662Z. O PicPay **respondeu HTTP 401 à solicitação OAuth**, após a função passar pelos testes locais de flag, modo sandbox e chave operacional. Isso NÃO confirma autenticação autorizada nem uma falha DNS.
- O código utiliza o endpoint oficial `POST https://acquirer-platform.svc.ppay.me/oauth2/token` com body JSON `grant_type=client_credentials`, `client_id`, `client_secret`, como documentado em https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/authentication/.
- Hipóteses a verificar diretamente no cofre Supabase: uso correto do par da seção **Credenciais de teste → Contestações**, Client Secret vigente não rotacionado, ausência de espaços extras/aspas na configuração e permissão/ativação do sandbox junto ao PicPay.
- **Não armazenar nem solicitar valores secretos no chat, logs, código ou documentos versionados.** Não repetir a solicitação até conferir esses pontos; após a correção, executar uma única validação de OAuth e desabilitar `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED` após o teste.
- Nenhuma transação, compra ou cobrança realizada. Chargeback sandbox é integração separada de Pix/Checkout; uma autenticação futura nessa API não significa que o pagamento do GAIA está homologado.
