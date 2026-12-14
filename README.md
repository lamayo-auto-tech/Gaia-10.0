# GAIA — estado atual (Pandora 3, 14/12/2026)

Sincronização do código de produção da Pandora 3 para a branch `sync/pandora3-20261214`, sem segredos, bancos, dados de clientes, backups, logs, `node_modules` ou venv.

## Arquitetura atual

- Site/portal repaginado servido pela Lambda do portal (`portal-lambda/`) na frente do gateway na Pandora 3 (`portal-gateway/`), com cliente web em `gaia-client/`.
- Pandora One (`pandora-one/`): backend e UI em `app.py`, chat em streaming com Ollama local.
- GAIA TAX / GAIA SUPPORT (`gaia-tax/`): API e suporte em Python (pacote `tax`), chat em streaming com Ollama local.
- Cliente web atual (`gaia-client/`): HTML/CSS/assets do cliente e do admin. O bundle `assets/index-DYuQTR4L.js` foi EXCLUÍDO desta sincronização por conter uma `apiKey` hardcoded detectada na varredura de segredos; ele precisa ser regenerado sem segredo embutido antes de versionar.
- Lambda do portal (`portal-lambda/index.py`): proxy do site com validação de query string.

## Correção fbclid e parâmetros de rastreamento

A Lambda do portal aceitava apenas `v=` em arquivos estáticos e retornava 400 para qualquer outra query. Agora `fbclid`, `gclid`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `ref`, `mc_cid` e `mc_eid` são removidos da query antes da validação; `v=` continua aceito e repassado nas mesmas condições, e qualquer outro parâmetro continua rejeitado com 400. Links de anúncios (ex.: `/?fbclid=...`) voltam a abrir o site.

## Aceleradora Spot com fallback local

Uma instância Spot externa (c7a.8xlarge, 32 vCPU, persistente com stop em interrupção, teto de preço US$ 0,60/h) roda Ollama com `qwen3:8b`, acessível somente pela rede privada a partir da Pandora 3 (security group liberando TCP 11434 apenas do security group da Pandora 3, sem SSH público). Pandora One e GAIA SUPPORT tentam a Spot primeiro (timeout de conexão de 2s, streaming, `num_thread=24`) e, em qualquer falha ou timeout, usam automaticamente o Ollama local atual, sem erro ao usuário. A Pandora 3 não depende da Spot. Host/modelo são configuráveis por `GAIA_SPOT_OLLAMA_HOST`, `GAIA_SPOT_OLLAMA_URL` e `GAIA_SPOT_OLLAMA_MODEL`.

## Amazon Bedrock

A role da Pandora 3 recebeu a inline policy `GaiaBedrockInvoke` (`bedrock:InvokeModel` e `bedrock:InvokeModelWithResponseStream` apenas nos modelos `amazon.nova-lite-v1:0`, `amazon.nova-micro-v1:0`, `mistral.mistral-small-2402-v1:0`, `deepseek.v3.2` e nos inference profiles `us.amazon.nova-lite-v1:0` e `us.amazon.nova-micro-v1:0`). Porém as invocações de teste retornaram `ThrottlingException` (Too many tokens per day) em Nova, Mistral, Qwen e DeepSeek: a cota diária está estourada nesta conta/região, então o Bedrock ainda não é usado em produção. As cotas de tokens/dia e on-demand não são ajustáveis via Service Quotas; a cota ajustável cross-region já tem padrão alto (8.000.000 tokens/min).

## Segurança desta sincronização

Varredura de segredos executada antes do commit (chaves AWS/GitHub/API, tokens, JWT, chaves privadas, URLs de banco com senha e atribuições de segredo): 1 arquivo excluído pelo hit acima e, após a exclusão, 0 hits em 93 arquivos varridos. `LOGIN_CREDENTIALS.md` foi removido nesta branch e não deve voltar ao repositório; ele ainda existe no histórico da master, então as credenciais nele devem ser rotacionadas. Nenhum `.env`, credencial, banco ou dado de cliente foi incluído.

## Pastas sincronizadas

- `pandora-one/` — Pandora One (backend + UI)
- `gaia-tax/` — GAIA TAX / GAIA SUPPORT (pacote `tax`)
- `gaia-client/` — cliente web atual (sem o bundle com apiKey)
- `portal-gateway/` — gateway/TLS do portal e API do portal
- `portal-lambda/` — Lambda do portal corrigida

O histórico e a documentação anteriores permanecem abaixo.

---

<p align="center"><img src="https://raw.githubusercontent.com/keday49c/Gaia-10.0/feature/gaia-0.7-reconstrucao/desktop/branding/gaia.png" alt="GAIA" width="120" /></p>

# GAIA

## GAIA Windows 1.5.0 | Download atualizado (19/11/2026)

**[BAIXAR GAIA 1.5.0 PARA WINDOWS 10/11 x64 (.exe)](https://xxd0pxdalras0ymh.public.blob.vercel-storage.com/gaia/windows/1.5.0/49abc33b7603ebbd/gaia-1.5.0-candidate-4acc0c40601c-windows-x64.exe?download=1)**

**[Site oficial GAIA: central de download permanente](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/baixar.html)**

O executável **1.5.0 foi realmente compilado e disponibilizado**, independentemente do serviço Render suspenso. Download integral de **156.887.334 bytes** confirmado por acesso HTTPS, com verificação de SHA-256 e reconhecimento como instalador Windows NSIS.

- **Arquivo:** `gaia-1.5.0-candidate-4acc0c40601c-windows-x64.exe`
- **SHA-256:** `49abc33b7603ebbd32c9eb0df15cd5b8020d06f74978a7f4d4962a1e42ab5e8c`
- **Commit exato do instalador:** [`4acc0c40601c`](https://github.com/keday49c/Gaia-10.0/commit/4acc0c40601c502d97b6a6a235f4e1301342e95d).
- **Código e manifesto da distribuição:** [PR #5](https://github.com/keday49c/Gaia-10.0/pull/5), branch `fix/gaia-windows-150-distribution-20261119`.
- **Atenção:** Candidate de **avaliação**, ainda **sem assinatura digital**, **sem validação de execução num Windows nativo** e **com pagamentos Premium desabilitados**. Não anunciar como lançamento comercial homologado nem substituir dados locais sem backup.

O binário completo está hospedado no **Vercel Blob**, não em um asset de **GitHub Releases**. A tag/release `v1.4.0` e os registros 1.4 abaixo são **históricos**; a `master` ainda não recebeu o merge do desenvolvimento 1.5. O código 1.5 permanece isolado nas branches de revisão para proteger o histórico e a segurança dos pagamentos.

---

Campanhas, conexões e inteligência para marketing digital. Criado por **David Cruner**.

## 15/11/2026 — Homologação PicPay Contestações com proteção de segredos

- **Projeto Supabase:** GAIA-Licensing-Sandbox, gratuito, sem alterações nos bancos Flower.
- **Edge Function:** `gaia-chargeback-sandbox-probe` implantada com `verify_jwt=true`, mas **desabilitada por falta de segredos configurados no Dashboard**. Não realizou chamadas ao PicPay; nenhuma transação ou contestação real.
- Endpoints fixos apenas para sandbox PicPay: OAuth `POST /oauth2/token` e consulta `GET /v2/chargebacks`. Nenhuma operação de cobrança, defesa, reembolso ou ativação de licença.
- **Testes:** 5 testes Node simulados e 5 testes Python com mocks passaram no ambiente local. Teste real da credencial PicPay **não confirmado** porque o ambiente não tem acesso DNS ao host do PicPay.
- **Validação Windows:** `scripts/validar-contestacoes-windows.ps1` lê o DOCX privado sem exibir valores, tenta autenticação no sandbox e opcionalmente consulta GET. Ainda precisa de execução em Windows.
- **Segurança:** credenciais de teste recebidas por documento, mas não colocadas no GitHub, no Supabase, no Wix, no instalador ou em logs. A API pode ter cobrança adicional e exige atenção a PCI DSS; produção desativada.

[Guia completo de validação](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/infra/PICPAY-CONTESTACOES-VALIDACAO-SEGURA.md).

## 15/11/2026 — PicPay Contestações (homologação, sem cobrança)

O GAIA recebeu uma integração inicial **somente de consulta** para a API de Chargeback do PicPay. As credenciais de contestações são **separadas** das credenciais Pix/Checkout; os dois valores secretos foram fornecidos via DOCX privado, mas não foram adicionados ao repositório ou à vitrine pública.

- Cliente protegido: [`services/licensing/chargeback-sandbox.mjs`](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/services/licensing/chargeback-sandbox.mjs), que só autentica no sandbox e faz GET de contestações. Não recebe defesa, não confirma pagamento e não modifica plano ou licença.
- Cinco testes locais com transporte simulado passaram. A checagem offline do DOCX passou, mas **não houve autenticação real com o PicPay**, porque o endpoint não está acessível por DNS neste ambiente e as credenciais não indicam se são sandbox ou produção.
- No projeto Supabase gratuito **GAIA-Licensing-Sandbox**, foi criada a tabela privada `gaia_licensing.chargeback_reviews` com 0 registros, RLS ativado e sem acesso direto para `anon` ou `authenticated`. Nenhuma tabela Flower foi alterada.
- A documentação oficial exige atenção à conformidade **PCI DSS** e o manual informa possível custo adicional da API de contestações. Não houve habilitação comercial, compras, cobranças reais ou contratação de serviços pagos.
- O executável Windows 1.4.0 permanece inalterado e **não inclui este módulo**. Nenhum checkout foi ativado.

[Documentação de integração e próximos bloqueios](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/picpay-chargeback-sandbox.md).

## Novidades de 15/11/2026: site GAIA e PicPay Empresas

**Site de apresentação publicado:** https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com

- O site estático **GAIA 0.3** tem primeira dobra animada, gradiente e CTAs neon, 3 atalhos, animações de cursor com `prefers-reduced-motion`, logomarcas de 9 redes publicitárias, apresentação do aplicativo Windows e **quatro planos apenas propostos**.
- O código HTML/CSS/JS que está publicado está versionado em [`website/`](https://github.com/keday49c/Gaia-10.0/tree/feature/gaia-0.7-reconstrucao/website). O site no Wix é uma **vitrine estática**, não a aplicação web hospedada com banco de dados.
- **PicPay Empresas é o provedor escolhido para a futura comercialização do desktop** nesta fase, sem usar Stripe no novo checkout. A API Pix tem OAuth, criação e consulta **somente no sandbox**, webhook que autentica a notificação sem acreditar em pagamento informado pelo navegador, e testes simulados. **Não há checkout público, cobrança real, renovação Pix automática ou licença paga ativa.**
- A API PicPay documenta recorrência mensal automática pelo **cartão de crédito** em Checkout (sujeita à habilitação na conta) e cobranças **Pix individuais**. O fluxo definitivo precisa de ledger remoto, segredos protegidos, conciliação e homologação.
- A versão estável **Windows 1.4.0** documentada abaixo permanece igual. Nenhum novo instalador foi homologado por estas alterações.
- Nesta rodada, os workflows automáticos ainda falham na conta GitHub, portanto não declarar novas versões verificadas.

[Escopo e segurança PicPay](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/picpay-empresas-sandbox.md) · [Histórico técnico da branch](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/continuidade/ESTADO-ATUAL.md).

## 15/11/2026 — Licenciamento do GAIA Local (em desenvolvimento)

O GAIA está preparando **planos Free, Starter, Pro e Studio na versão Windows**, com valores indicativos de R$ 0 / 39,90 / 79,90 / 159,90 por mês. Esta lista é uma **proposta**, ainda não uma assinatura disponível para compra ou uma cobrança ativa.

- Tela de planos na interface local: `client/src/features/PlanBenefits.tsx`. O botão de contratação fica desabilitado até homologação. O executável estável **Windows 1.4.0 não foi alterado** por esse desenvolvimento.
- Serviço remoto de pagamentos/licenças com PostgreSQL privado: [`services/licensing/`](https://github.com/keday49c/Gaia-10.0/tree/feature/gaia-0.7-reconstrucao/services/licensing). Código de sandbox para criar/consultar Pix, webhook autenticado, controle de estado e licença Ed25519 de até 72 horas de uso offline.
- A chave privada de assinatura, as credenciais PicPay e o token de webhook não são incluídos no código, site ou executável.
- **Não há servidor de licenciamento publicado, checkout público, licenças pagas ativas nem cartão recorrente implementado.** Faltam hospedagem autorizada, banco dedicado, canal seguro de segredos, teste sandbox real, cancelamentos/estornos, autenticação de compradores, revisão jurídica e novo instalador Windows homologado.
- Foi recuperado da execução Windows original o instalador **GAIA 1.4.0** (156.732.334 bytes), com SHA-256 `38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11`. Está disponível como arquivo anexo nesta conversa, **mas ainda não foi hospedado em CDN/download público estável**. Não substituir o link do site por um URL temporário.
- O site público do Wix é uma vitrine estática. Ele não pode funcionar como serviço remoto de confirmação bancária. Seu checkout continua inativo.
- Os workflows do GitHub Actions apresentam bloqueio antes da execução dos testes, exigindo regularização de faturamento/limites. Testes básicos do novo serviço foram executados localmente em sandbox controlado, não em uma instância pública ou conta PicPay real.

[Documentação do serviço de licenças](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/services/licensing/README.md).

## 15/11/2026 — Segurança PicPay e preparação para homologação

- Verificador remoto de contestações no Supabase exclusivo **GAIA-Licensing-Sandbox** atualizado para Edge Function **v2**, com autenticação JWT, segredo operacional separado, leitura limitada de respostas externas e modo **desabilitado na ausência de segredos**.
- A API de contestações é **separada** do Pix/Checkout, opera somente em sandbox e aceita apenas OAuth e consulta GET. Não ativa cobranças, pagamentos ou licenças.
- **12 testes locais simulados passaram:** 7 testes Node.js e 5 testes Python. O OAuth verdadeiro no PicPay **não foi confirmado** porque não há DNS externo neste runtime e as credenciais não estão instaladas no cofre do Supabase.
- O responsável autorizou assumir custos adicionais, mas o valor exato de eventual serviço pago deve ser cotado; nenhuma assinatura, domínio ou cobrança adicional foi contratada nesta mudança.
- Instruções para inserir os segredos de forma protegida: [configuração Supabase Edge Secrets](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/infra/PICPAY-SANDBOX-SEGREDOS-PASSO-A-PASSO.md). **Nunca** versionar DOCX, Client Secret, token ou chave privada.

**Validação PicPay após configurar segredos (15/11/2026):** operador informou cadastro dos cinco segredos no Supabase `GAIA-Licensing-Sandbox`. Verificador Edge versão 9, `verify_jwt=true` e tabelas privadas vazias. **OAuth verdadeiro ainda não foi confirmado**; deve-se ativar temporariamente `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED=true` e executar o botão **Test** da função com `POST` vazio, JWT válido e chave de operador, sem publicar credenciais. [Procedimento seguro](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/infra/PICPAY-SANDBOX-SEGREDOS-PASSO-A-PASSO.md).

## 15/11/2026 — Validação remota PicPay Contestações aguardando teste do operador

- O usuário confirmou o cadastro dos cinco segredos no Dashboard Supabase GAIA, **com o campo de habilitação inicialmente false**. O conector de leitura não consegue verificar os valores ou invocar a função com as credenciais.
- Supabase GAIA-Licensing-Sandbox consultado: função `gaia-chargeback-sandbox-probe` ACTIVE e `verify_jwt=true`; três tabelas financeiras vazias e com RLS habilitado.
- Foi criado o script seguro `scripts/verificar-contestacoes-edge-windows.ps1`, que pede ocultamente o JWT `anon` legado e a chave operacional. Ele apenas faz POST sem corpo à Edge Function, que pode executar OAuth (`auth`) e consulta somente leitura (`read`) no sandbox.
- **Antes do teste** é preciso alterar `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED` para `true` no Supabase; depois do teste retornar para `false`. Não enviar chaves ao chat.
- Não houve autenticação PicPay confirmada nesta sessão: ambiente de desenvolvimento sem DNS externo para PicPay e sem ferramenta para invocar a função usando segredos do cofre. O script foi verificado estaticamente e não executado em Windows.
- Sem pagamentos, compras, defesas, estornos ou nova infraestrutura paga.

[Guia de teste no Windows](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/infra/TESTE-REMOTO-PICPAY-CONTESTACOES.md).
## Estado atual

O código1.4.0 implementa um formato nativo inicial para cada uma das sete integrações adicionais, com revisão/aprovação, publicação pausada, controles e relatórios. As novas funções ainda não estão no instalador1.3.1. A aplicação web e a infraestrutura AWS estão preparadas; o deploy real aguarda uma conexão AWS habilitada nesta conversa. Publicar o ambiente de desenvolvimento não publica a aplicação na AWS.

A assinatura web está implementada no código: **R$79,90 por mês**, com ferramentas de gestão/publicação de anúncios, por espaço de trabalho apresentado antes da contratação. Windows mantém uso local sem assinatura; a verba de mídia é paga diretamente às redes. Checkout, Customer Portal, faturas e confirmação por webhook usam o SDK oficial Stripe.

As ferramentas AWS Core/AWS Data Analytics/Stripe não foram disponibilizadas ao executor e não há identidade AWS ou chave Stripe configurada. Nenhuma URL web ou download AWS será apresentada como existente antes da implantação e verificação. O usuário solicitou explicitamente o link1.4.0; o pacote Windows corrigido e validado está disponível no GitHub. As tarefas web AWS/Stripe continuam pendentes.

## Histórico: Windows 1.4.0

[Baixar GAIA1.4.0 para Windows x64 (.exe)](https://github.com/keday49c/Gaia-10.0/blob/45afff821f573a7b9b52b2b24a29d6460af78336/gaia-1.4.0-windows-x64.exe)

Repositório privado: entre na sua conta GitHub e clique em **Download** na página do arquivo. Windows10/11 x64, sem Docker/Node separados. Feche o GAIA e preserve uma cópia dos dados antes de atualizar. Instalador sem assinatura digital; a execução de instalação/reabertura/desinstalação passou no Windows e o Defender do CI não registrou detecções.

SHA-256: `38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11`. Upload LFS e download integral em armazenamento vazio conferidos por tamanho/hash. [Origem e validação do pacote](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/installer-gaia-1.4.0-windows-validated.json). Este instalador usa dados locais; deploy web AWS e ensaio Stripe em conta real permanecem pendentes.

## Histórico: validação do código 1.4.0

- 221 testes funcionais completos passaram com PostgreSQL real, API compilada, Chromium e transportes de provedor controlados. Cobertura95,90% de linhas e84,39% de ramos.
- 15 testes desktop Linux e18 de unidade/contrato passaram. Check central e formatação aprovados; auditoria de dependências de produção sem vulnerabilidades conhecidas.
- Imagem web de produção recompilada/conferida pelo commit: TLS verificado no PostgreSQL, primeiro cadastro protegido, bloqueio de ações pagas sem Stripe configurado e mídia preservada após reinício. Templates CloudFormation sem avisos no cfn-lint.
- O Windows corrigido passou18 unidade/contrato,15 desktop e221 funcionais, instalação/reabertura/desinstalação e inspeção independente do NSIS. As17 migrações e o manifesto são idênticos em bytes a Git/LF; o upgrade15→17 preserva backup, proprietário e campanha. O candidato anterior com CRLF foi retirado.

Os testes Stripe usam SDK/assinatura oficiais com transporte controlado. Ainda não houve pagamento numa conta Stripe test, staging AWS ou homologação em contas Ads reais. [Registro atual de validação1.4.0](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/VALIDACAO-1.4.0.json) · [Configuração e roteiro Stripe](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/billing/OPERACAO-STRIPE.md).

## Histórico: sete formatos nativos no código 1.4.0

| Rede                  | Formato inicial             | Recursos e limites                                                                                                  |
| --------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| TikTok                | TRAFFIC/SINGLE_VIDEO manual | Vídeo, capa e identidade existentes, regiões disponíveis; USD/BRL, mínimo diário50; Smart+ continua indisponível    |
| Spotify               | Áudio de até30s             | Áudio, imagem e logo READY existentes; relatórios UTC                                                               |
| LinkedIn              | Post patrocinado existente  | Post público da organização, geografia/idioma; reserva de até150% do orçamento diário; relatórios UTC               |
| Snapchat              | WEB_VIEW existente          | Criativo/mídia READY da conta; swipe-ups identificados na interface; relatórios UTC                                 |
| Pinterest             | CONSIDERATION               | Pin existente pertencente à conta e localização; relatórios UTC                                                     |
| Microsoft Advertising | Search RSA                  | Texto e segmentação nativos; Reporting v13 assíncrono, gasto exato em micros/UTC                                    |
| Amazon Ads            | Sponsored Products manual   | Perfil regional e produto já observado no perfil; Reporting SPv3 por campanha, custo decimal exato e fuso do perfil |

Cada formato acima cria a hierarquia em estado pausado/desabilitado, confirma os recursos recebidos e oferece pausa, retomada, alteração de orçamento e coleta de métricas. A interface tem editor guiado, consulta de recursos da conta e valores monetários exatos. Retomada e demais ações exigem revisão/aprovação separadas e respeitam limites configurados.

IDs recebidos são preservados antes de leituras posteriores. Resposta perdida ou contraditória permanece incerta e impede reenvio automático. Métricas mostram moeda, fuso e limitações de completude; ausência de dados não vira gasto zero. Relatórios conhecidos não são submetidos novamente após um upgrade.

Outros formatos/objetivos, uploads adicionais e públicos avançados continuam no roadmap. [Escopo atual e fontes oficiais](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/REPORTING-NATIVO.md) · [Operação AWS](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/operations-aws.md) · [Progresso técnico](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/planejamento/PROGRESSO-OPERACAO-ADS.md).

## Recursos preservados

- Google/Meta: campanhas nos formatos existentes, publicação pausada, controle, métricas, inventário externo e operações em lote de destinos selecionados.
- IA: Gemini, OpenAI e Anthropic com chave/modelo do usuário, revisão de envios, propostas e análises.
- WhatsApp Business: contatos, templates, fila e atualizações por webhook configurado.
- Contas/equipe/permissões, cofre criptografado, auditoria, limites financeiros e proteção de aprovações.
- Desktop Windows: PostgreSQL/Electron incluídos, dados separados do aplicativo, cópias automáticas e exportação/restauração portátil protegida por senha.

Cada usuário precisa ter acesso à API e às contas escolhidas. A conexão manual não inclui um assistente OAuth automático. Publicação e gastos dependem de recursos/credenciais verificados, limites definidos e aprovação no produto; esta atualização não executou anúncios reais.

## Instalação Windows anterior

**GAIA1.3.1** continua sendo o pacote anterior preservado. Ele contém somente os publicadores iniciais Pinterest/Microsoft/Amazon e não contém as novas funções1.4.0.

[Arquivo histórico1.3.1](https://github.com/keday49c/Gaia-10.0/blob/4d09ece3f6435de9ae4ab0d383c8f3f9d8978f07/gaia-1.3.1-windows-x64.exe) · [Origem/hash/limites](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/installer-gaia-1.3.1.json)

Windows10/11 x64, sem Docker/Node separados. O pacote anterior é sem assinatura; download LFS foi conferido por tamanho/SHA-256. Use sua conta GitHub e Download. Feche o GAIA antes de atualizar; preserve cópias dos seus dados. Não tratar esse arquivo histórico como o executável atualizado solicitado.

## Dados na web e no computador

Windows salva dados em `%APPDATA%\GAIA`, com chaves protegidas pelo Windows. A versão web usa RDS/EFS e segredos da mesma instalação na AWS. Bancos são separados e não há sincronização automática. Na web, cópias/restauração são administradas na infraestrutura; os controles de recuperação desktop não são apresentados como se fossem backups AWS.

[Operação desktop e recuperação](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/commercial/operations.md) · [Privacidade das credenciais](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/adr/005-credenciais.md) · [Operação AWS](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/operations-aws.md)

## Roadmap

- Homologar com contas Ads reais autorizadas e limites explícitos.
- Concluir o deploy AWS, o ensaio em Stripe test/staging e verificar o link web/download integral do instalador.
- Ampliar formatos, uploads, públicos e inventário das demais redes.
- Ampliar reconciliação de hierarquias parcialmente criadas e adoção explícita de campanhas externas.
- Evoluir fatos financeiros unificados, SSE/outbox e independência dos destinos legados conforme o plano técnico.
- Assinatura digital e validação de instalação/atualização Windows permanecem registradas por pacote, sem presumir aprovação.

[Plano de operação unificada](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/planejamento/PLANO-OPERACAO-UNIFICADA-ADS.md) · [Retomar em outro chat](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/continuidade/RETOMAR-OPERACAO-ADS.md)

## Desenvolvimento

React, TypeScript, Express, PostgreSQL e Electron. Node24/npm11; dependências fixadas no lockfile. Use o checkout isolado e a [branch de desenvolvimento](https://github.com/keday49c/Gaia-10.0/tree/feature/gaia-0.7-reconstrucao).

```sh
npm ci
npm run check
npm run format:check
npm run functional:prepare
npm run test:coverage
npm run desktop:test
```

Execute build/preparação/testes de forma sequencial, sem substituir runtimes ou dist durante testes ativos. A composição DockerM0 é laboratório; a imagem web inicia o produto completo. [Ambiente na nuvem](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/cloud-environment.md) · [Continuidade](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/continuidade/ESTADO-ATUAL.md) · [Changelog](CHANGELOG.md)
