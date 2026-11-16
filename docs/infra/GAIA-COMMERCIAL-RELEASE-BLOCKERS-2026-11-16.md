# GAIA Commercial — impedimentos verificados em 16/11/2026

**Status: NÃO HOMOLOGADO (NO-GO).** Não ativar cobranças reais, licença paga, download falso ou substituir versão estável 1.4.0.

## 1. Vercel: substituição preparada, dependência de autorização do Render
- Vercel informou `build-rate-limit` em verificações anteriores.
- Site estático está em `website/`, com configuração `render.yaml` (`runtime: static`, branch de desenvolvimento, `publishPath: ./website`).
- `tests/functional/site-download.test.mjs` e workflow `.github/workflows/site-portability.yml` validam os arquivos e proíbem oferecer a URL de fonte privada como download do executável.
- Tentativa real do conector Render: `create_static_site` recusada com HTTP 400, porque o repositório GitHub privado `keday49c/Gaia-10.0` **não é acessível à instalação do Render**. Workspace encontrado: `My Workspace`.
- Ação do proprietário: conferir no GitHub App Render o acesso ao repositório privado, na página `https://github.com/apps/render/installations/new`, ou Render Account Settings > Git Deployment Credentials. É uma concessão de permissão externa que o conector não pode contornar. Não trocar DNS até novo serviço READY.

## 2. Backend HTTPS / Supabase: implantação parcial
- Edge Function `gaia-commerce-sandbox-gateway` v2 status ACTIVE; aceita saúde, matrícula e visão da assinatura; cobrança/licença 503.
- Criado `GET /ready` com query real `SELECT 1` no PostgreSQL privado e resposta não sensível. CI de segurança agora exige esta prontidão.
- Não houve confirmação HTTP de `/ready` neste ambiente: o contêiner tem DNS inacessível para este endpoint, e o GitHub Actions não executou o probe.
- Não há backend financeiro Node público homologado. O gateway de homologação **não** oferece cobrança real.

## 3. PicPay OAuth
- Código do cliente PicPay Carteira e Edge Function diagnóstica `gaia-wallet-oauth-probe` existentes.
- Não há autenticação OAuth comprovada com segredos válidos. Operador precisa configurar credenciais secretas no runtime e executar o probe administrativo autorizado, nunca colocar chaves no GitHub ou no Windows.

## 4. Pagamentos
- Conciliação, estorno, idempotência e anti-duplicidade implementados em código/banco; não houve transação real verificada com o PicPay.
- Cobrança avulsa não equivale a recorrência mensal automática. Política de renovação ainda a definir e testar. Controle de estorno precisa de prova ponta a ponta.

## 5. Supabase Auth
- Cadastro e recuperação por código preparados. Correção no cliente: recuperar senha agora recebe a variável definida `publicKey` corretamente.
- SMTP, template OTP, entrega de e-mail e recuperação de sessão não foram testados com uma conta de teste.
- Nenhum segredo de SMTP foi solicitado ou armazenado em código.

## 6. Licença / dispositivo
- Banco impõe um dispositivo por tenant e token Ed25519 de curta duração, com regras de permissão.
- Ainda falta vínculo criptográfico com chave não exportável no equipamento e fluxo auditável para troca autorizada.

## 7. CI GitHub
- PR draft de validação isolada: `https://github.com/keday49c/Gaia-10.0/pull/1`, com base na branch feature, **não na master**.
- Jobs GitHub Actions reais retornaram `failure`: execução `43818766867` (foundation e functional) e `43818766667` (web-image).
- Connector `fetch_workflow_job_steps` retornou **0 passos** e `fetch_workflow_job_logs` retornou BlobNotFound para estes jobs. Logo, causa exata **não confirmada**; não atribuir automaticamente a falha ao código. Verificar conta GitHub Actions/billing/cotas e a aba Actions no navegador. Não afirmamos CI aprovado.

## 8. Windows
- Workflows preparados, candidato isolado do 1.4.0 e verificações estáticas realizadas anteriormente.
- Sem execução confirmada do Windows runner nem artefato real `.exe` do candidato, instalação/remoção, assinatura digital e SHA-256 final.

## 9. Publicação
- Site não aponta para código do GitHub como botão de instalação. O botão só será habilitado se `website/release.json` incluir `publicDownloadAvailable=true`, hash válido e URL HTTPS pública do executável real em storage/CDN.
- `website/release.json` não tem URL de download público no momento. O `.exe` estável documentado possui cerca de 150 MiB; storage gratuito Supabase de até 50 MB por arquivo não atende.
- Minuta jurídica preliminar disponível em `docs/commercial/GAIA-TERMOS-PRIVACIDADE-CHECKLIST-MINUTA.md`, mas fornecedor, contatos, política de cancelamento, proteção de dados e termos ainda dependem de revisão.

## Bloqueios externos acionáveis
1. **Render/GitHub**: conceder à instalação do Render acesso ao repositório `keday49c/Gaia-10.0`. Só então criar o site estático na branch `feature/gaia-0.7-reconstrucao`.
2. **GitHub Actions**: verificar na interface da PR #1 por que os jobs encerraram sem passos/logs; resolver permissões, cotas ou billing se forem a causa.
3. **Supabase**: ativar SMTP e template e validar `/ready` por conexão real.
4. **PicPay**: validar credenciais sob HTTPS em servidor controlado, sem lançar cobrança antes da aprovação.
5. **Windows**: CI real, código assinado, dispositivo não clonável, EXE testado e storage público.
6. **Comercial/jurídico**: completar dados do fornecedor, política contratual e suporte.

Sem comprovação dos critérios acima, manter o lançamento comercial bloqueado.


## Atualização: autorização Render e implantação confirmada

- O proprietário concedeu à instalação do Render acesso ao GitHub privado.
- Site estático Render criado: gaia-site-staging, serviço srv-dbtajfm1egvs73ftpuu0.
- Branch: feature/gaia-0.7-reconstrucao; publicação automática desativada.
- Origem: keday49c/Gaia-10.0; diretório ./website; build node --test tests/functional/site-download.test.mjs.
- Deploy inicial dep-dbtajfu1egvs73ftq4e0: **live**, verificado no Render em 16/11/2026.
- Nova URL: https://gaia-site-staging.onrender.com
- O impedimento Render/GitHub foi resolvido e a hospedagem de homologação do site não depende mais de novos builds da Vercel.
- A tentativa de acesso HTTP a partir do ambiente desta ferramenta falhou por DNS; por isso ainda falta conferir navegador, imagens e arquivos na URL pública.
- A versão 1.4.0 e o domínio original não foram alterados; o site não oferece checkout nem download público sem um EXE real verificado.
- Permanecem pendentes: backend financeiro, conexão privada e readiness, validação OAuth/PicPay, Supabase SMTP, antifraude por dispositivo, CI Windows e conformidade comercial.


## Checkpoint posterior à conferência do site pelo proprietário

- O proprietário informou que conferiu visualmente o site GAIA no Render.
- Supabase gateway `gaia-commerce-sandbox-gateway` atualizado para versão **3**, status `ACTIVE`, agora com allowlist explícita `https://gaia-site-staging.onrender.com` além da origem previamente autorizada.
- O teste HTTP de `/ready` ainda não foi obtido deste ambiente por falha de resolução DNS; portanto, o caminho público da API e a conexão Postgres por Edge Function não estão homologados.
- Reforço financeiro aplicado em banco, backend e esquema SQL: ordens `needs_review` também impedem novas intenções de checkout para o mesmo tenant, evitando duplicar compras enquanto um pagamento exige análise manual.
- Teste SQL transacional com dois pedidos fictícios para o mesmo tenant confirmou bloqueio `unique_violation` e terminou com `ROLLBACK`, sem criar compras reais.
- Consulta de banco após o teste: zero ordens, zero callbacks, zero memberships e zero dispositivos.
- Adicionado teste regressivo de bloqueio de pedidos sob análise manual em `tests/functional/wallet-storage.test.mjs`; ainda depende de execução completa de CI.
- Segundo deploy manual de staging Render: `dep-dbtaoku1egvs73fu9ki0`, commit `43601aa43fb89915c994832f7afdbbcfd1a9631b`, estado **live**. AutoDeploy permanece desligado.
- Nenhuma configuração de PicPay, SMTP, assinatura ou cobrança foi habilitada e nenhum instalador foi publicado.

### Próxima evidência decisiva
Testar com HTTP real o gateway `/ready`, validar identidade de usuário de teste e os emails de confirmação, verificar OAuth PicPay seguro sob credenciais de servidor, obter CI Windows aprovado e um executável gerado/instalado com hash e assinatura.


## Checkpoint: manual review reconciliation and HTTPS diagnosis

- Corrected `services/licensing/wallet-storage.mjs`: authenticated, price-verified `needs_review` orders can now settle to `paid`; payment updates must affect one row or abort, and `needs_review` orders are re-queued in periodic provider reconciliation.
- Authenticated provider expiry can close unpaid `needs_review` orders; states `paid/refunded/chargeback` cannot be expired through that path.
- Added regression tests in `tests/functional/wallet-storage.test.mjs` for these transitions and zero-row settlement failures.
- Executed isolated JavaScript model checks: confirmed valid review->paid, prevented zero-row paid transition and verified periodic sweep includes review orders.
- Executed a Postgres transaction containing a synthetic review->paid update and rolled it back after checking the result; no test customer record was retained.
- Post-test Supabase query confirmed `orders=0`, `callbacks=0`, `accounts=0`, `devices=0`; unique checkout index still includes `needs_review`.
- Created read-only `website/diagnostico.html` + `website/diagnostico.js` to check `/health` and `/ready` from the browser, without auth/payment credentials.
- Simulated diagnostic-browser outcomes in JavaScript: healthy gateway+DB yields two green results; 503 database yields health green/database red.
- Updated `.github/workflows/site-portability.yml` to verify the new diagnostic assets and JS syntax.
- Render staging deployment `dep-dbtaut9srm7s73aonrl0` reached **live** using commit `cb691fb1857be6a3348c5bb961bb2fd0ff097191`.
- Diagnostic URL: `https://gaia-site-staging.onrender.com/diagnostico.html`. The page is deployed; **its response to `/ready` still needs real browser evidence** because the execution container cannot resolve the API host.
- No authorization to charge real customers or publish an unverified Windows installer. Commercial status remains NO-GO.


## Checkpoint adicional: prontidão HTTPS comprovada e OAuth Carteira isolado

### Backend Supabase: teste real confirmado
- Consulta dos logs unificados do próprio projeto Supabase encontrou em **2026-11-16T07:28:37Z**:
  - `GET /functions/v1/gaia-commerce-sandbox-gateway/health` → **200**
  - `GET /functions/v1/gaia-commerce-sandbox-gateway/ready` → **200**
- Na função implantada, `/ready` só devolve HTTP 200 se estabelecer conexão privada e executar `SELECT 1::int AS ok`; portanto, isso prova disponibilidade do PostgreSQL **naquele instante**.
- A confirmação não equivale a homologação do servidor financeiro Node, nem dos fluxos de Auth, webhook e checkout.

### PicPay: separação de autenticação e diagnóstico
- Os logs de `gaia-chargeback-sandbox-probe` incluíram `GAIA_PICPAY_PROVIDER_STAGE:OAUTH_HTTP_401`, com respostas HTTP 502 nas tentativas daquela API de **chargeback**. Isso não prova falha na API de **Carteira** ou na API de Checkout/Pix, que usam integrações distintas.
- Função `gaia-wallet-oauth-probe` corrigida e implantada como **versão 2 ACTIVE**.
- O teste de OAuth Carteira exige `GAIA_WALLET_OAUTH_PROBE_ENABLED=true`, `GAIA_COMMERCE_MODE=sandbox`, credenciais privadas de Carteira e uma chave de operador exclusiva `GAIA_WALLET_OAUTH_PROBE_KEY`.
- A função não depende mais de `GAIA_CHARGEBACK_SANDBOX_PROBE_KEY` nem exige o token de vendedor para simplesmente verificar OAuth.
- A configuração segura por padrão é **desativada**, não implica confirmação de OAuth nem cria pagamento. Credenciais e chave de operador devem ser configuradas por pessoa autorizada apenas nos Edge Secrets do Supabase.
- Referência oficial da Carteira: https://developers-business.picpay.com/wallet/checkout/authentication

### Restante do bloqueio
- E-mail Supabase e recuperação de conta reais;
- OAuth Carteira credenciado e testes de pagamento/reembolso controlados;
- segurança criptográfica do dispositivo e fluxo de transferência;
- testes GitHub Actions e instalador Windows comprovados;
- EXE público real, contrato, privacidade e suporte homologados.

Não habilitar flags financeiras nem declarar produção pronta com base somente nos testes de saúde.


## Checkpoint: proteção de login comercial e reexecução do CI

- O serviço `services/licensing/commerce-account.mjs` recebeu uma checagem autenticada independente `GET /auth/v1/user` após o Supabase emitir o token de login.
- Agora só devolve o token comercial quando o identificador do usuário é válido, o e-mail está confirmado e a conta não é anônima. Caso contrário falha fechado (`COMMERCE_AUTH_EMAIL_NOT_VERIFIED`).
- A correção preserva as chaves e tokens em memória, não concede membership e não interfere no login local estável 1.4.0.
- `tests/functional/commerce-account.test.mjs` atualizado com casos de e-mail não confirmado e usuário anônimo. Duas simulações isoladas executadas: conta confirmada aceita, conta não confirmada rejeitada. A aprovação integral da suíte ainda depende do CI.
- A PR #1 de validação continua isolada da branch `master`.
- Reexecução solicitada e aceita para os jobs falhos da execução GitHub Actions `43818766867`.
- Jobs da nova tentativa: `133159293788` (foundation) e `133159294027` (functional), ambos concluídos com falha sem passos visíveis.
- Busca dos logs dos dois jobs respondeu `BlobNotFound` (HTTP 404). Isso **não demonstra uma falha do teste de código**. É necessário inspecionar no GitHub Actions interface o possível impedimento de quota/billing/permissões/runner para obter uma causa concreta.
- Nenhum checkout, pagamento real, emissão de licença nem novo instalador Windows foram ativados; lançamento comercial permanece NO-GO.


## Checkpoint final desta rodada: segurança do Windows, dispositivo, termos e Render CI

**Evidência de build real:** site Render staging publicado como LIVE pelo deploy `dep-dbtbggvf3r2c73cgk88g` no commit `0cd88737336202471cb49c43a54e0da7e94758a7`. Logs da própria plataforma mostram **35 testes, 35 aprovados, 0 falhas** (`node --test tests/functional/site-download.test.mjs`, que importa testes portáteis de pagamentos, cadastro, licenças e instalador). Este teste é Linux, sem emulação de PicPay real nem execução de instalador no Windows.

### Installer
- NSIS agora verifica `gaia-install.id` **dentro da seção de instalação**, inclusive `/S`, antes de copiar arquivos. A desinstalação verifica o marcador **antes** de apagar arquivos, atalhos e registros.
- `tests/desktop/candidate-isolation.test.mjs` passou em 5 verificações estáticas, e o workflow Windows reforçado prepara um diretório estável simulado e confere seus arquivos por SHA-256 antes e depois de instalar/remover o candidato. Não houve Windows CI real, pois GitHub Actions permanece bloqueado.

### Emissão de licença paga
- `createWalletLicenseIssuer` agora exige `verifyDevicePossession` confiável, assíncrono. Se ausente ou rejeitar a prova, nenhuma vinculação nem assinatura de licença é emitida. Testes isolados e suíte Render validaram o fail-closed.
- **A criptografia do dispositivo ainda não foi entregue:** dependem de chave não exportável no Windows, desafio de servidor, nonce antirreplay persistido, migração e testes de cópia/clonagem. O sistema de licenças pagas continua desligado; não declarar antifraude concluído.

### Aceite jurídico do checkout
- Nova verificação no backend de versões `GAIA_APPROVED_TERMS_VERSION` e `GAIA_APPROVED_PRIVACY_VERSION`, que devem vir de revisão humana. Se não aprovadas ou não aceitas pelo cliente, nenhuma ordem financeira é criada.
- GAIA Windows apresenta aceite antes do PicPay, apenas se configuração de checkout, versões e URL pública dos documentos aprovados estiverem disponíveis.
- Supabase licensing DB recebeu colunas `terms_version`, `privacy_version`, `accepted_policies_at` e constraint de consistência. SQL replayável salvo em `services/licensing/migrations/20261116_policy_acceptance.sql`.
- INSERT transacional de auditoria passou; versão inválida foi rejeitada; ROLLBACK concluiu o teste sem ordens fictícias persistentes.
- Documentos em `website/legal.html` são **minutas**, não estão aprovados. Os campos de ambiente para aprovação continuam vazios por segurança.

### Download público
- `website/release.json` agora declara `windowsExecutionValidated:false`. O botão de download só é habilitado quando o manifesto aponta para URL HTTPS pública do executável real, com SHA-256 válido, `signed:true`, `windowsExecutionValidated:true` e `publisherApprovalPending:false`.
- Sem instalador candidato efetivamente gerado/instalado/assinado e sem storage público. O site não entrega um link para código do GitHub disfarçado de download.

### Bloqueios externos restantes (NO-GO)
1. [GitHub Actions](https://github.com/keday49c/Gaia-10.0/actions/runs/43818766867): jobs falham antes de produzir passos/logs (BlobNotFound). Proprietário precisa verificar limites, faturamento e permissões de runners, inclusive Windows.
2. [Supabase SMTP](https://supabase.com/dashboard/project/mcyazcafcjefpqawepcy/auth/providers): configurar serviço SMTP, templates Confirm signup/Reset password, confirmação obrigatória e testar entrega com conta real. Não há ferramenta autorizada para cadastrar segredos SMTP automaticamente.
3. PicPay Carteira: chaves do merchant e operador de probe ainda não confirmadas. Não invocar cobrança, estorno, OAuth pago nem webhook com dados inventados.
4. Windows antifraude: chave física não exportável e transferência de licença auditada ainda ausentes.
5. EXE: compilação Windows, instalação/desinstalação, Authenticode, SHA-256, hospedagem HTTPS e download público ainda não comprovados.
6. Jurídico: fornecedor, termos e privacidade finais, cancelamento, suporte, direito de arrependimento e retenção de dados precisam de aprovação.

**Regra de segurança:** manter pagamentos reais, checkout e emissão paga desativados, preservar GAIA estável 1.4.0, não efetuar merge automático de feature com master.


## Checkpoint de integração externa real: Render + Supabase Auth + PostgreSQL

**Em 16/11/2026**, a hospedagem de homologação `gaia-site-staging` no Render foi usada para executar uma suíte de **testes HTTPS reais**, sem pagamentos nem criação de dados pessoais:

- Serviço Supabase `gaia-commerce-sandbox-gateway`: GET `/health` HTTP 200 e GET `/ready` HTTP 200, com SELECT 1 no banco privado.
- POST `/v1/wallet/checkout` e POST `/v1/wallet/license`: HTTP **503**, sinalizando bloqueio de vendas e licenças.
- POST `/v1/account/enroll` e GET `/v1/wallet/my-subscription` sem identidade: HTTP **401**.
- Origin HTTPS `gaia-site-staging.onrender.com` permitido, origin externo arbitrário rejeitado com HTTP **403**, preflight válido HTTP 204.
- `GET /auth/v1/health` sem apikey: HTTP **401**, conforme configuração da API. Com chave `sb_publishable_...` válida do próprio projeto, injetada no build do Render sem gravar a chave no site: HTTP **200**.
- `GET /auth/v1/settings` com chave pública de projeto confirmou `mailer_autoconfirm=false`: a confirmação de e-mail está **obrigatória na configuração atual** do Auth.
- `POST /functions/v1/gaia-wallet-oauth-probe` sem chave administrativa: recusado, sem acesso anônimo ao diagnóstico OAuth e sem criar pagamentos.
- Primeira tentativa de health do Auth sem apikey esperava incorretamente 200; o build falhou, foi corrigido e revalidado. Comportamento da segurança confirmado com autenticação adequada.
- **Deploy final LIVE:** `dep-dbtbp1hsrm7s73aqro2g`, commit `01edfee8dd58552d12c172f476cda00385a4dbac`.
- **Logs do Render:** 44 testes executados, **44 aprovados, 0 falhas**, cobrindo testes isolados e integração externa com o Supabase.

### Ainda NÃO validado
- Entrega de mensagens por SMTP, template OTP, cadastro e recuperação usando uma pessoa de teste.
- OAuth de comerciante no PicPay Carteira com credenciais reais, ordem financeira, webhook, estorno, conciliação e recorrência.
- Prova criptográfica em chave Windows não exportável, transferência de dispositivo e revogação segura.
- GitHub Actions Windows e build/assinatura/execução de instalador real `.exe`, upload público e SHA-256.
- Termos e privacidade finais, suporte, atendimento e aprovação de venda.

**NO-GO** comercial mantido; `GAIA_WALLET_LIVE_APPROVED`, checkout, callback e licenças permanecem desativados. O build do Render verifica o gateway; não substitui homologação real de cobrança e Windows.


## Continuação do desenvolvimento: base criptográfica de dispositivo (16/11/2026)

### SQL corrigido e conferido
- Identificado arquivo `services/licensing/wallet-schema.sql` com restrição incompleta e blocos SQL duplicados; reconstruído como **uma transação e seis tabelas**.
- Script completo de criação de esquema executado na conexão PostgreSQL de homologação com `ROLLBACK`, sem alterações permanentes.
- Teste `tests/functional/wallet-schema.test.mjs` impede repetição dessa corrupção.
- Migração `services/licensing/migrations/20261116_device_challenge_v1.sql` aplicada com sucesso ao projeto `mcyazcafcjefpqawepcy`.

### Prova criptográfica do dispositivo
- Criado `services/licensing/device-proof.mjs` com chave pública ECDSA P-256 previamente atestada e desafio com nonce de 256 bits, válido por 3 minutos.
- A assinatura exige estrutura IEEE-P1363 de 64 bytes (base64url sem padding, 86 caracteres), sobre contexto de tenant, pedido, dispositivo, nonce e expiração.
- O desafio só é criado para pedido pago e confirmado associado ao comprador/tenant correto e a chave não revogada já atestada.
- Verificação de assinatura com chave pública SPKI DER, domínio separado e consumo transacional exclusivo do desafio (`SELECT ... FOR UPDATE` e `UPDATE ... WHERE consumed_at IS NULL`).
- Emissor de licença pago agora recebe `deviceProof` e recusa assinatura sem verificação de posse. Rota Node repassa prova; fluxo de emissão permanece desabilitado.
- As tabelas `gaia_licensing.wallet_device_keys` e `gaia_licensing.wallet_device_challenges` têm RLS ativo, sem privilégios diretos de leitura de `anon` ou `authenticated`.
- Teste PostgreSQL de nonce de uso único passou: primeira atualização afetou 1 linha, repetição afetou 0 linhas; transação foi revertida.
- Guia específico: `docs/infra/GAIA-TPM-DEVICE-PROOF-V1.md`, com integração necessária ao Microsoft Platform Crypto Provider e comprovação de hardware.

### Evidência de execução
- Render site staging: **LIVE** deploy `dep-dbtma7mk1f9s73b3q93g`, executando 51 testes, **51 aprovados e 0 falhas**.
- Banco financeiro após testes: 0 ordens, 0 callbacks, 0 chaves inscritas, 0 desafios, 0 dispositivos vinculados.
- Security Advisor registra 9 avisos informativos de RLS sem policy, configuração intencional no esquema privado sem acesso público. Verificar novamente quando existirem fluxos de acesso restrito.

### Dependências ainda não homologadas
- **Windows/TPM:** não há implementação nativa CNG de chave privada não exportável nem verificação de atestação, inscrição confiável de chave pública ou transferência auditada entre computadores. Não afirmar anticlonagem pronta.
- **PicPay:** falta credencial OAuth de Carteira e transações reais controladas.
- **SMTP:** falta servidor autorizado, template de recuperação e teste de entrega real.
- **CI e EXE:** GitHub Actions Windows continua com jobs falhos sem logs; instalador de candidato não foi comprovado em equipamento Windows.
- **Comercial:** documentos jurídicos e suporte sem aprovação; botão público de instalador continua desativado.

**Estado final:** NÃO HOMOLOGADO PARA VENDAS. Sem emissão de licença paga, cobranças, exportação de chaves ou instalação que substitua GAIA 1.4.0.


## Checkpoint adicional: adaptador nativo TPM do GAIA Windows Candidate

- `desktop/tpm-signer.ps1` criado: operações `ensure`, `public` e `sign` sobre `Microsoft Platform Crypto Provider` e chave ECDSA-P256 nomeada `GAIA.DeviceProof.v1`; política sem exportação privada; exporta somente SPKI DER público; formato de assinatura SHA-256/IEEE-P1363. Não há fallback para Software KSP.
- `desktop/tpm-device.mjs` criado: invoca PowerShell com execução limitada, sem registrar erros de CNG, e confere fornecedor, algoritmo, hash SHA256(SPKI) e mensagem canonical de sete linhas compatível com o backend.
- `services/licensing/device-proof.mjs` reforçado para exigir que o identificador do dispositivo seja exatamente SHA256 da chave pública SPKI registrada, bloqueando a substituição de uma chave distinta sob identificador copiado.
- `desktop/build.mjs` copia esses componentes **somente para GAIA Candidate**; não modifica o GAIA 1.4.0 estável.
- `tests/desktop/tpm-device.test.mjs` adiciona verificações de igualdade do payload entre Windows/backend, assinatura P1363 simulada, rejeição de outro provedor, atestação falsa e ausência de fallback de software.
- `tests/desktop/tpm-hardware-smoke.mjs` oferece prova local em máquina Windows com TPM **somente com opt-in explícito** `GAIA_TPM_SMOKE_APPROVED=true`; nenhuma cobrança, pedido, inscrição remota ou emissão paga. **Não foi executado em hardware real neste ambiente**.
- Atualizado o workflow de candidato Windows para incluir os novos arquivos e testes estáticos; a execução Windows continua pendente por falha prévia no GitHub Actions.
- Documentação e instruções em `docs/infra/GAIA-TPM-DEVICE-PROOF-V1.md`.

### Segurança / GO-NO-GO
- A execução Linux do Render com mocks demonstra consistência de protocolo, não atestação TPM. A criação do par de chaves por Platform KSP **não basta** como prova de atestação remota confiável.
- Ainda faltam mecanismo de validação de atestação, inscrição autenticada de chave pública, endpoint HTTPS de desafio, vinculação de verificador ao emissor, teste físico Windows e transferência auditada entre computadores.
- Continuar bloqueando `GAIA_WALLET_LICENSE_ENABLED`, PicPay real, checkout e publicação de instalador comercial.


## Checkpoint: desafio HTTP autenticado e proteção contra revogação de chave

- **API Node de homologação:** `POST /v1/wallet/device/challenge` acrescentada com autenticação comercial validada por `verifyBuyer`, entrada restrita UUID/hash e mensagem HTTP genérica para qualquer chave/assinatura sem matrícula ou pagamento. Desativada sem serviço `walletDeviceProof` injetado.
- **Ambiente privado:** `start.mjs` só configura `createWalletDeviceProof` quando `GAIA_WALLET_DEVICE_CHALLENGE_ENABLED=true` **e** as proteções existentes de sandbox/identidade/operador já são satisfeitas. A licença paga não inicializa se o verificador não estiver disponível, e sempre consome um desafio assinado de uso único.
- **Revogação:** o verificador bloqueia transacionalmente nonce, chave e pedido financeiro (`FOR UPDATE OF c,k,o`). A rotina de vinculação de dispositivo reconsulta e bloqueia chave **atestada e não revogada** junto com o pedido antes de vincular. Uma revogação entre o desafio e a concessão não é ignorada.
- **Testes unitários/HTTP Node:** adicionados 5 testes de autenticação, indisponibilidade, identidade, validação da entrada e bloqueio de cadastro não autorizado, além de teste de chave revogada.
- **Testes PostgreSQL reais de homologação:** transação com pedido fictício, chave fictícia e revogação comprovou bloqueio sem chave e após revogação, com habilitação somente para chave de teste ainda ativa. Transação inteira foi revertida (ROLLBACK).
- **Render staging:** deploy `dep-dbtmovou01pc73cffn3g` terminou LIVE; logs confirmam **63 testes, 63 aprovados, 0 falhas**, incluindo HTTP Node local e chamadas HTTPS reais ao Supabase (somente leitura/rotas bloqueadas).
- **Estado do Supabase após os testes:** zero pedidos, zero chaves atestadas, zero desafios, zero dispositivos vinculados e zero callbacks de pagamento.

**Não homologado para vendas:** o backend financeiro permanece local/privado; ainda não há inscrição com evidência verificável de atestação TPM, aprovação de transferência, SMTP comercial validado, PicPay OAuth/estornos reais, build/instalação Windows validada ou EXE publicável. Não alterar GAIA 1.4.0 nem ligar pagamentos.


## Checkpoint 16/11/2026: solicitações de transferência com MFA e auditoria

- Migração privada `services/licensing/migrations/20261116_device_transfer_requests.sql` aplicada no Supabase, com tabela de pedidos, trilha de auditoria, índice único por tenant, RLS e grants de cliente negados.
- `services/licensing/transfer-request.mjs` implementa **somente solicitação/cancelamento** após prova de MFA TOTP recente e proprietário em membership ativo; verifica pedido pago, vínculo original e chave não revogada. Não altera dispositivos ou licenças.
- `services/licensing/commerce-mfa.mjs` confirma JWT Supabase AAL2 TOTP e assinatura pela JWKS assimétrica pública. HS256 legado, tokens adulterados, TOTP antigo e usuários sem membership proprietário falham fechados.
- Rotas de POST request/cancel adicionadas somente com injeção explícita de `walletTransferRequests` e `verifyTransferOwner`. Flag `GAIA_WALLET_TRANSFER_REQUEST_ENABLED=false` no exemplo de ambiente; não ativada em nenhum deployment.
- Teste SQL na própria base validou bloqueio de pedidos simultâneos por tenant, cancelamento e auditoria, sem qualquer troca de equipamento. Finalizado por ROLLBACK.
- Primeiro build desta etapa no Render foi bloqueado por erro de cópia de SQL em `wallet-schema.sql` e regex de teste; ambos **corrigidos**, snapshot SQL reexecutado com ROLLBACK.
- Último build validado: Render `dep-dbtoko2fngtc739opblg`, `LIVE`, **84 testes aprovados, zero falhas**, incluindo testes unitários criptográficos e HTTP local.
- Consulta final no Supabase: **0 solicitações, 0 eventos de auditoria, 0 chaves registradas, 0 vínculos e 0 ordens**.
- Guia: `docs/infra/GAIA-TRANSFERENCIA-LICENCA-SEGURA.md`.

**Ainda pendente:** MFA TOTP real no aplicativo e em conta Supabase; chave JWT assimétrica confirmada em produção; atestação remota TPM; cadastro de chave confiável; aprovação do operador; revogação e transferência atômica; impedir uso offline após revogação (JWT atual até 72 h); PicPay, SMTP, Windows CI/EXE e jurídico. Sem qualquer liberação comercial, token de licença ou cobrança real. Preservado GAIA 1.4.0.


## Checkpoint final: instalador Windows Candidate compilado e disponibilizado no site

### Artefato REAL gerado no Render (não homologado para uso comercial)
- Compilei em Linux o pacote GAIA Candidate com `GAIA_WINDOWS_BUILD_CHANNEL=candidate`, NSIS/Electron e todos os recursos fixados por SHA-256.
- O build `dep-dbtovaou01pc73clpr70` do novo serviço `gaia-candidate-installer-preview` terminou **LIVE**.
- Arquivo: `gaia-1.4.0-candidate-34170e9c9e06-windows-x64.exe`
- Bytes: **156867867**
- SHA-256 confirmado no pipeline: `2b5165de399707c242aea977ef8580e805a935d9ebad83f185fa40fbef27548c`
- Commit de origem: `34170e9c9e0619347c40e7efe98f896c24cb8364`.
- Página de testes: https://gaia-candidate-installer-preview.onrender.com/
- URL HTTPS direta do instalador: https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-34170e9c9e06-windows-x64.exe
- Manifesto versionado no repositório: `website/candidate-release.json`. O arquivo `.exe` é servido pela hospedagem Render Preview, **não foi incorporado aos blobs/Git LFS do GitHub**.
- O acesso HTTP externo direto ao arquivo **não pôde ser testado pela ferramenta de navegação desta sessão**, apesar do `LIVE` do Render e do log de upload do pacote.

### Site GAIA atualizado
- Página principal https://gaia-site-staging.onrender.com agora inclui um botão de download do **Candidate de testes**, com aviso sobre ausência de assinatura, validação Windows e cobrança.
- Deploy do site `dep-dbtp4fg8v5cc73auhbl0` terminou **LIVE**.
- 85 testes executados, **85 aprovados e 0 falhas**, incluindo as integrações Supabase HTTPS/DB e a verificação que a prévia Candidate não desbloqueia a edição comercial.
- `website/release.json` da edição estável permanece bloqueado (`publicDownloadAvailable=false`, `signed=false` e URL pública estável ainda ausente).

### Instalação anterior recuperada
- GitHub Actions run `43573288518` conservava artefato `gaia-1.4.0-windows-x64` sem expiração, baixado e validado localmente (156732334 bytes, SHA-256 `38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11`).
- É o executável antigo, não tem funcionalidades de licenciamento desenvolvidas depois, e não está assinado. Não o divulgar como versão Candidate comercial.

### Segurança e pontos de bloqueio reais
- `services/licensing/start.mjs` rejeita modo comercial de produção com `COMMERCIAL_PRODUCTION_NOT_IMPLEMENTED`. Não removi esse bloqueio.
- Serviço financeiro HTTPS de produção, credenciais PicPay OAuth Carteira, confirmações de cobranças, webhook, conciliação, estorno, renovação e licenças pagas não foram homologados.
- Supabase Auth SMTP comercial, templates de confirmação/recuperação e teste com usuário real continuam pendentes.
- Chaves TPM com atestação real, transferência auditada aprovada e licença contra cópia offline continuam pendentes.
- GAIA Candidate compilado em Linux precisa de **execução/instalação/desinstalação Windows real**, Authenticode e revisão antes de marketing comercial; a prévia tem flags de pagamentos/licenças desativadas.
- GitHub Actions Windows de desenvolvimento ainda não comprovou execução; workflow foi atualizado para incluir fontes de licenciamento e gerar `candidate-windows-validation.json` somente após teste Windows aprovado.
- Contratos finais de uso, privacidade, suporte, direito do consumidor e política de cancelamentos devem ser aprovados.
- Nenhum pagamento efetuado nem ativação real do GAIA foi iniciada. Permanecer NO-GO para cobranças, ainda que o download experimental já exista no site.


## Auditoria de homologação solicitada: comprovado versus impedimentos externos

### Evidências objetivas desta nova rodada
- Artifact GAIA Candidate: `gaia-1.4.0-candidate-34170e9c9e06-windows-x64.exe` publicado no Render no deploy `dep-dbtovaou01pc73clpr70`, commit `34170e9c9e0619347c40e7efe98f896c24cb8364`, 156.867.867 bytes.
- **Teste externo independente:** pipeline do site principal `dep-dbtpd7lckfvc73944thg` realizou GET HTTPS completo da URL do Candidate, transferiu **156.867.867 bytes**, validou o SHA-256 `2b5165de399707c242aea977ef8580e805a935d9ebad83f185fa40fbef27548c` byte a byte. O log confirmou `GAIA_CANDIDATE_PUBLIC_DOWNLOAD_VERIFIED`. **86 testes / 86 pass / 0 fail; LIVE**.
- Manifesto `website/candidate-release.json` passou a declarar `externalDownloadIndependentlyConfirmed: true`, mantendo `windowsExecutionValidated:false`, `signed:false` e `commercialReleaseApproved:false`.
- **GitHub Windows CI ainda falha antes dos passos.** Executei uma nova tentativa do workflow `43979945677`: tentativa **2**, `failure`; job `windows-candidate` sem etapas. Download de logs `133693523235` retornou `BlobNotFound`. Não há evidência de compilação, execução ou desinstalação Windows da versão Candidate.
- **Credenciais PicPay e cobrança:** Supabase `gaia-wallet-oauth-probe` ACTIVE v3, mas logs recentes mostram `POST 503`, sem OAuth credenciado; gateway de checkout e licença responde `503` por segurança. `services/licensing/start.mjs` explicitamente rejeita `production` com `COMMERCIAL_PRODUCTION_NOT_IMPLEMENTED`. Não há teste de transação/estorno real nem autorização de produção.
- Banco Supabase licensing: **0 pedidos financeiros, 0 registros de chaves TPM, 0 dispositivos vinculados**.
- Arquivo antigo `gaia-1.4.0-windows-x64.exe` recuperado de artefato GitHub Actions 43573288518 com SHA-256 próprio, mas é uma versão estável anterior, não a Candidate. Não substituí nem alterei a versão 1.4.0.
- Código, workflow e ponteiro/manifesto do novo binário constam do repositório GitHub. O próprio binário Candidate **ainda não foi distribuído em Git LFS ou anexado a Release**; ele está hospedado na URL direta do Render.

### Portões que ainda impedem o GO comercial
1. **Windows:** desbloquear GitHub Actions (jobs sem passos/logs) ou fornecer runner Windows, instalar e desinstalar a Candidate, validar isolamento, execução e componentes reais; obter certificado Authenticode confiável.
2. **PicPay:** configurar credenciais da modalidade correta Carteira E-commerce em cofre do servidor, executar OAuth autorizado, validar test payment, webhooks/autenticidade, reembolso, reconciliação; implantar serviço financeiro HTTPS de produção com segredos.
3. **Licença:** atestação de chave TPM realmente validada em hardware, matrícula segura, resgate/transferência, revogação e disciplina de uso offline. Não liberar licença por hash/copiar arquivos.
4. **SMTP/Auth:** configurar SMTP do domínio comercial, templates e flows de email real, recuperação/MFA TOTP com conta de teste.
5. **Jurídico/negócio:** aprovação final dos termos e privacidade, política de cancelamento/reembolso, identidade e atendimento, valores e direitos dos assinantes.

**GO: NÃO.** Download HTTPS do Candidate está comprovado, mas não qualifica o software para cobrança. Nunca alterar `website/release.json` para `publicDownloadAvailable:true`, nunca ativar `GAIA_WALLET_LIVE_APPROVED`, nem afirmar que cobranças comerciais estão ocorrendo sem essas evidências.
