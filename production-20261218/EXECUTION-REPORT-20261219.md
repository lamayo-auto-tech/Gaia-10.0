# GAIA — relatório de execução pós-deploy (2026-12-19)

## Resumo executivo

Foi aplicada uma primeira correção cirúrgica da interface do cliente e do tema do Gaia Tax em quatro arquivos estáticos, seguida por uma correção cirúrgica na Lambda Customer Portal para retirar a resposta legada do seletor de idioma. Ambos os deploys foram protegidos por backup e smoke; a Lambda foi atualizada com `RevisionId` condicional e rollback automático. Nenhum serviço foi reiniciado, nenhuma rota do API Gateway foi alterada e nenhum preço, quota, provedor, checkout ou pagamento foi modificado.

**Deploy:** GitHub Actions `aws-ops` run `50441114879`, resultado `success`, em 2026-12-19 04:04:26 UTC.

**Branch fonte:** `fix/finalization-20261219`, baseada em `sync/pandora-production-20261218`. Não houve merge em `master`. O branch de correção tem 13 commits à frente e 0 atrás da branch sync, com alterações limitadas a quatro fontes estáticas e um script de deploy.

## O que foi corrigido

1. **Seletor duplicado:** o Nexus deixou de criar os próprios botões PT/EN (`.nx-lang-wrap`), deixando o seletor global como controle único.
2. **Seletor muito grande:** o CSS limita `#gaia-seletor-unico` a uma pílula compacta e cobre os atributos legados `data-l` e `data-lang` usados pela resposta Lambda. No Chrome headless, foi medido 55,47 px em viewport de 390 px, dentro da tela.
3. **Tema do cliente:** o Nexus agora sincroniza `data-gaia-theme`, `data-theme` e a classe `.dark` no elemento raiz e no body.
4. **CSS dark/light:** regras contraditórias que aplicavam tokens escuros também ao estado claro foram limitadas ao tema escuro explícito. Regras de acessibilidade, reduced-motion, responsividade legal e impressão do release ativo foram preservadas.
5. **Gaia Tax:** `theme.js` sincroniza `data-gaia-theme`, `data-theme` e `.dark`; no Chrome headless, o clique no botão Tax alternou de dark para light e os atributos/classes acompanharam.

## Arquivos implantados

| Arquivo | SHA-256 ativo após deploy |
|---|---|
| `gaia-nexus.js` | `a7d49fa14daeca616cc9dea9f7592784ad27aacc0db99f1b30b2676125f93d61` |
| `gaia-nexus.css` | `b2599f1380ec9610733546a877f27321dbcb3c2f8b54c4e294cd58d5f00bda2c` |
| `gaia-lang-pref.js` local | `68abe85b4daaca12d29e66e884aa9f264b99562481a739baeece1df4e580e1dd` |
| `tax/theme.js` | `fa2d9373d8ed2ce0a7348d264a693cda0d1df6dd1301641608c43df9cc309a16` |

A cópia local de `gaia-lang-pref.js` foi restaurada ao script canônico (7.910 bytes). Na primeira auditoria da Lambda, a rota pública ainda devolvia 43.589 bytes por causa da constante `_GAIA_V28_LANGPREF`. **Esse gap foi corrigido depois, em 2026-12-19 às 04:43 UTC**, por patch de uma única interceptação V28 sobre o ZIP efetivamente implantado. V29, V30 e o handler HEAD foram preservados; a correção não substituiu a função por um snapshot antigo da branch.

## Backup, rollback e smoke

**Backup:** `/opt/backups-gaia/ui-finalization-20261219-20261219T040420Z`.

O manifesto de checksums foi verificado após a promoção: os quatro arquivos originais retornaram `OK`. O script está versionado em `production-20261218/DEPLOY-UI-FINALIZATION-20261219.sh`, com lock `flock`, backup, instalação atômica e rollback automático se o smoke falhar. Não foi necessário rollback.

Rotas testadas após a promoção:

- `/cliente.html?lang=pt`: HTTP 200
- `/cliente.html?lang=en`: HTTP 200
- `/admin.html?lang=pt`: HTTP 200
- `/tax`: HTTP 200

Assets públicos Nexus JS/CSS e Tax theme responderam HTTP 200. Os hashes públicos de CSS e Tax theme coincidiram com os arquivos ativos.

## Limites da homologação

- Os itens 014 (seletor concorrente), 016 (tema do cliente) e 021 (tema Tax) continuam **parciais** até inspeção visual humana em todos os viewports e estados.
- O Chrome headless confirmou um seletor no cliente PT e EN, sem `.nx-lang-wrap`; mediu 55,47 px em 390 px. No desktop, mediu 110,75 px, ainda maior que no mobile.
- O teste headless de tema do cliente clicou no botão “Baixar App”, não no botão de tema, portanto não prova essa transição. O teste Tax dark→light foi observado com atributos/classes sincronizados.
- A execução do diagnóstico headless terminou com erro na limpeza do perfil temporário após imprimir o DOM. Tratar os valores DOM como evidência parcial, não aceite visual completo.
- A referência Emergent não pôde ser aberta pelo navegador por restrição de permissão do host preview; não foram inventadas características visuais.
- Não houve teste autenticado de 20 mensagens consecutivas do chat.
- SES `ProductionAccessEnabled=false`; nenhum e-mail foi enviado.
- O segredo removido de `LOGIN_CREDENTIALS.md` foi retirado dos arquivos atuais em `master` e na branch sync, mas permanece em commits históricos. Rotação e limpeza controlada do histórico ainda são necessárias.
- OpenHands, Mautic e analíticos com dados reais não foram concluídos. Nenhuma dependência foi instalada para cumprir uma lista de bibliotecas sem validação de licença, bundle e dados.

## Não alterado

Preços, quotas, provedores, checkout, Stripe, Mercado Pago, webhooks, rotas/integrações do API Gateway, demais Lambdas, Bedrock/Astra, Home 3D, fundo/identidade Pandora One e serviços systemd. A única Lambda alterada nesta atualização foi a Customer Portal indicada abaixo. Pandora 3 permaneceu ligada; nenhum restart foi executado.

## Próximo passo prioritário

Prioridade seguinte: homologar visualmente cliente, admin e Gaia Tax em PT/EN, dark/light e todos os viewports, usando o alternador de tema correto e sessão de teste autorizada. Em paralelo, continuar a reconciliação semântica da origem completa da Lambda, sem substituir wrappers ativos por snapshots; o patch V28 agora está versionado e implantado, mas a origem integral ainda precisa ser reconciliada com a branch de produção.

## Atualização posterior — Lambda Customer Portal V28 (2026-12-19 04:43 UTC)

**Resultado: publicado e verificado em produção.** A rota pública agora serve o asset canônico de idioma em vez da cópia V28 embutida.

| Evidência | Valor |
|---|---|
| Função | `gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ` |
| Estado final | `Active`, `LastUpdateStatus=Successful` |
| RevisionId final | `0b2fe38d-1541-4af6-8b71-f78132480b49` |
| Lambda CodeSha256 | `bWqL5rybYtH6+9f7IzyP2DjSjJPu0tbjCKT0PdAddEU=` |
| ZIP candidato SHA-256 | `6d6a8be6bc9b62d1fafbd7fb233c8fd838d28c93eed2d6e308a4f43dd01d7445` |
| `index.py` candidato SHA-256 | `7bf643ee56270fbcbd283d062bb27d91964877bbc1134fe609fee775353141a8` |
| ZIP original preservado SHA-256 | `c46fb44ad5fae611fcbe765bd38e557293612e7ced0efcadcf7a468d48400743` |
| Asset canônico | 7.910 bytes · SHA-256 `68abe85b4daaca12d29e66e884aa9f264b99562481a739baeece1df4e580e1dd` |
| Aliases Lambda | nenhum; API Gateway continua invocando a função não qualificada |

O patch `patch_v28_langpref_proxy.py` está em `production-20261218/lambdas/gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ/`; o script de deploy e rollback está em `production-20261218/DEPLOY-LAMBDA-V28-LANGPREF-20261219.sh`. O patch parte do hash do código ativo, muda apenas a interceptação V28 e encaminha o asset para o proxy V6 existente; se a origem privada falhar, a resposta legada embutida continua como fallback. V29, V30 e o handler HEAD permanecem intactos.

**Smoke direto na Lambda:**
- `GET /gaia-lang-pref.js`: 200, 7.910 bytes, SHA canônico.
- `HEAD /gaia-lang-pref.js`: 200, corpo vazio e `Content-Length: 7910`.
- `/cliente.html?lang=pt` e `?lang=en`: 200, com estilos V30 presentes.

**Smoke público pelo API Gateway/domínio:**
- `GET /gaia-lang-pref.js`: 200, 7.910 bytes e SHA canônico.
- `HEAD /gaia-lang-pref.js`: 200, resposta sem corpo. O API Gateway apresenta `Content-Length: 0` no framing público de HEAD; a semântica e o comprimento 7.910 foram validados diretamente na Lambda.
- Cliente PT: 200, 31.342 bytes.
- Cliente EN: 200, 30.991 bytes.
- Admin PT: 200, 39.440 bytes.
- Resultado final do comando: `PUBLIC_FINAL_SMOKE=PASS`.

Uma tentativa anterior de promoção foi revertida automaticamente após um teste público exigir um `Content-Length` que o API Gateway remove no HEAD. O ZIP original e o respectivo `CodeSha256` foram confirmados no rollback. A promoção subsequente foi feita com lock, `RevisionId` atualizado após rollback, backup íntegro e smoke ajustado à semântica real do API Gateway. **Não houve rollback na promoção final.**

A atualização corrige a distribuição do asset legado, mas **não** constitui aceite visual da interface: itens 014 (seletor concorrente), 016 (tema do cliente) e 021 (tema Tax) continuam parciais até teste visual completo. Nenhum preço, quota, provedor, checkout, pagamento, webhook ou rota do API Gateway foi alterado.


## 2026-12-19 — Workspace GAIA TAX: chat sem resposta vazia falsa

**Causa frontend confirmada:** no asset público `/tax/app.js`, o polling podia terminar após 120 s e seguir para a validação vazia; o código também descartava `fullRep` acumulado durante o streaming e dependia apenas de `res.reply` no último pacote. Isso podia exibir `Resposta vazia.` mesmo após receber conteúdo parcial, ou mascarar um job que não concluiu como resposta vazia.

**Patch aplicado:** somente `/opt/gaia-tax/app/tax/http/app.js`, com script guardado em `production-20261218/PATCH-TAX-CHAT-EMPTY-RESPONSE-20261219.py` (SHA-256 do script: `b149cd8eed551651952a15cc8a4e8280ddd7e2f50bf7ee23d14a71a4e11a0f91`). O script exige o SHA de baseline, usa lock, cria backup, aplica substituição única, executa `node --check` e restaura automaticamente se a validação falhar.

| Evidência | Resultado |
|---|---|
| SHA-256 antes | `df9eb2a4e38fc1ee8e79e6a323bd5b33dc066a1c1543f313dcdbb35d3a3577b8` |
| Backup SHA-256 | Igual ao original, verificado |
| SHA-256 local depois | `4980953fad65f35f1345e9bf8cb12677448eefc9c15369332981c0179f68998d` |
| `node --check` | PASS |
| Asset público `/tax/app.js` | 200, 81.057 bytes, SHA-256 `cea6b22b858221fcbc4b2250b8d7be46e86164be5c6cc5b38863381ce3722554` |
| Workspace PT | 200, 31.293 bytes |
| Workspace EN | 200, 30.934 bytes |
| Reinício de serviço | Não realizado |

A API sem sessão respondeu `401 MISSING_AUTH_TOKEN`, esperado. Não houve alteração no backend, Lambda, auth, preços, quotas, pagamentos ou webhooks. O teste autenticado final do chat ainda está pendente; os access logs disponíveis não expõem o conteúdo final da resposta. Não declarar o chat plenamente homologado antes desse teste.


## 2026-12-19 — correção do tema claro/escuro no Workspace Tax

**Causa raiz:** o HTML do Workspace recebe uma regra inline legada que fixa `body.tx-fintech-ui` em fundo escuro e texto claro com `!important`. O botão já alternava corretamente `data-theme` e `data-gaia-theme`, mas essa regra posterior bloqueava as cores do modo claro.

**Correção:** bloco de cascade de maior especificidade no final de `/opt/gaia-tax/app/tax/http/styles.css`, cobrindo body, links, cabeçalho e cartões em modo claro, com transições suaves. O script `theme.js` não foi alterado.

| Evidência | Resultado |
|---|---|
| SHA-256 antes | `26c1456af851a81943033e7fdc49235b8d68d51015f7f80602688dd329f0bbd8` |
| Backup SHA-256 | Igual ao original, verificado |
| SHA-256 depois | `31d0ab6d36329f858bf8553898a100ba65a8b2f1e874f049d8afe8376b6b1eb1` |
| CSS público/local | 32.250 bytes; hashes idênticos |
| PT / EN | HTTP 200 / HTTP 200 |
| Desktop | dark → light → dark: PASS |
| Mobile 390×844 | dark → light → dark: PASS; sem overflow; seletor 76×32 px |
| Restart | Não realizado |

A visualização pública não autenticada de `/cliente.html` não apresentou controle de tema visível; a homologação autenticada dessa superfície continua pendente. A Home 3D é independente e seus CTAs seguem em correção.


## 2026-12-19 — Home 3D: correção de CTAs brancos

**Causa raiz:** o bundle Vite da Home 3D define `.cta-primary` com fundo branco; a regra global V28 injetada no HTML força texto branco dentro de `.story-copy` com `!important`. O override V30 anterior tinha especificidade insuficiente, gerando branco sobre branco. O antigo `gaia-nexus.css` não é a folha principal dessa página.

**Correção:** dois deploys cirúrgicos na Lambda de portal, ambos alterando apenas `index.py` no pacote e mantendo backup integral:
1. CTA principal, CTAs das seções e CTA do drawer móvel passam a gradiente ciano `#00e5ff → #38bdf8`, texto escuro e hover compatível.
2. CTA do modal PWA `#pwa-trigger-install-btn` recebe o mesmo tratamento.

| Evidência | Resultado |
|---|---|
| CodeSha antes do primeiro deploy | `bWqL5rybYtH6+9f7IzyP2DjSjJPu0tbjCKT0PdAddEU=` |
| CodeSha após primeiro deploy | `Lat4je+EQoLZhb2FZJ25d/kTAlgsHSWdIc5K7vaF0Wc=` |
| CodeSha final | `Z2pzBiydx2utvNDRQfySqC8Isza8YYnYS/lNaTa70dI=` |
| RevisionId final | `72db9b74-e70f-4008-a383-1d2a300ee86f` |
| Direct Lambda Home / lang / cliente PT-EN | PASS |
| API Gateway e domínio público | HTTP 200 / PASS |
| Headless desktop | CTAs ciano, texto escuro, sem CTAs primários brancos |
| Headless mobile 390×844 | CTAs dentro da tela; selector 76×32; sem overflow |
| Drawer e modal PWA | CTA ciano, texto escuro, modal testado |
| Restart / aliases / publish | Nenhum restart; zero aliases; sem publicação de versão |

Não houve alteração em API Gateway, backend, auth, preços, quotas, checkout, pagamentos, webhooks ou provedores. A homologação autenticada do tema da área do cliente continua pendente.
