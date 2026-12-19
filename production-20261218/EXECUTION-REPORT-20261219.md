# GAIA — relatório de execução pós-deploy (2026-12-19)

## Resumo executivo

Foi aplicada uma correção cirúrgica da interface do cliente e do tema do Gaia Tax na produção, em quatro arquivos estáticos. O deploy foi concluído com backup verificável, substituições atômicas e smoke HTTP. Nenhum serviço foi reiniciado e nenhuma Lambda, API Gateway, pagamento, preço, quota ou provedor foi alterado.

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

A cópia local de `gaia-lang-pref.js` foi restaurada ao script canônico, de cerca de 7,9 KB. **A rota pública ainda devolve 43.589 bytes**, pois a Lambda implantada injeta uma constante legada `_GAIA_V28_LANGPREF`. A Lambda ativa contém handlers posteriores que não estão no snapshot Git; não foi sobrescrita com código antigo.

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

Preços, quotas, provedores, checkout, Stripe, Mercado Pago, webhooks, API Gateway, Lambdas, Bedrock/Astra, Home 3D, fundo/identidade Pandora One, e serviços systemd. Pandora 3 permaneceu ligada; nenhum restart foi executado.

## Próximo passo prioritário

Reconciliar o código da Lambda customer portal realmente implantada com a fonte Git, retirar a substituição legacy do seletor de idioma sem descartar handlers V29/V30, versionar essa fonte reconciliada e só então aplicar um deploy Lambda separado com backup ZIP/CodeSha256, teste de contrato e rollback. Depois disso, homologar visualmente cliente e Tax em PT/EN, dark/light e todos os viewports.
