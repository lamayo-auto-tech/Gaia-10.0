# GAIA — fechamento de homologação comercial (checkpoint técnico 2026-11-16)

## Conclusão verificável

**Status: EM HOMOLOGAÇÃO. NÃO AUTORIZADO PARA VENDAS.** Esta é uma avaliação técnica das sete frentes, não um certificado legal, financeiro ou de segurança. O GAIA Windows 1.4.0 estável não foi modificado nem substituído.

### 1. Backend HTTPS — PARCIAL
- Criada e implantada no Supabase isolado `mcyazcafcjefpqawepcy` a Edge Function `gaia-commerce-sandbox-gateway`, versão 1, status **ACTIVE**, TLS gerenciado pelo Supabase.
- Código versionado: `supabase/functions/gaia-commerce-sandbox-gateway/index.ts`.
- Rotas: `GET /health`, `POST /v1/account/enroll`, `GET /v1/wallet/my-subscription`.
- O gateway verifica por conta própria o JWT junto ao Supabase Auth, exige e-mail confirmado e identifica o usuário no banco privado. `verify_jwt=false` na borda porque a função faz autenticação em cada rota sensível; saúde pública não aceita mutações.
- **Pagamento, callback financeiro e licença neste gateway**: desativados (503).
- Não foi possível invocar a URL em um cliente HTTP e confirmar a execução ponta a ponta. Status ACTIVE é comprovação de implantação, não de operação bancária completa.
- O serviço Node Wallet existente continua independente, sem deploy público HTTPS e sem segredos financeiros ativados.

### 2. Integração PicPay — PARCIAL
- OAuth Carteira, geração de referência, criação de intenção de pagamento, recebimento autenticado de callback, consulta de status e detalhes, comparação de valor, autorização, devolução parcial e chargeback: código versionado.
- Proteção contra nova compra simultânea: `wallet_orders_one_open_checkout_per_tenant` aplicado; registro de pedido no backend usa lock transacional por tenant e recusa nova compra se já houver pagamento ativo ou intenção aberta.
- Um pedido confirmado como expirado pelo provedor pode ser encerrado sem encerrar uma assinatura já paga.
- **Não houve OAuth autenticado com credenciais reais**, nem teste financeiro no PicPay. Chaves continuam protegidas e separadas da API Checkout/Pix.
- Fluxos de recorrência automática ainda não homologados. Não anunciar renovação automática.

### 3. Cadastro comercial e e-mail — PARCIAL
- `account_memberships` privado, matrícula segura e idempotente de compradores confirmados, consulta autenticada de assinatura, cadastro/login e recuperação por OTP (atrás de flag) criados.
- Integração com URL de Edge Function no desktop preparada.
- **Não verificados** SMTP, template de código, confirmação real de e-mail, redirecionamentos, expiração/renovação de sessão. Todas as flags comerciais seguem desligadas.

### 4. Licença por computador — PARCIAL
- Regra **1 computador por assinatura** em Starter, Pro e Studio. Banco bloqueia vinculação concorrente de dispositivo por tenant.
- Emissão Ed25519 apenas depois de pedido financeiramente verificado no backend e período vigente; janela offline máxima no código: 72 h.
- **Não homologados** prova contra clonagem do identificador/credencial, transferência aprovada de máquina, revogação imediata offline, assinatura recorrente e testes Windows completos.

### 5. Instalador Windows — PREPARADO, NÃO GERADO
- Workflow `.github/workflows/licensing-windows-candidate.yml` compila candidato isolado, valida SHA-256 e agora inclui smoke-test de instalação e desinstalação silenciosa em Windows CI.
- `desktop/installer.nsi` diferencia GAIA Candidate de GAIA estável: instalador, diretório, atalhos, registro e uninstaller.
- `desktop/main.mjs` usa perfil Electron e identificação de instância separados para candidato.
- `desktop/build.mjs` adiciona marcador e argumento NSIS para construir somente o candidato.
- Três verificações estáticas de isolamento do candidato foram executadas nesta sessão e **passaram**.
- **Nenhum novo instalador EXE foi recuperado, executado ou publicado**. O workflow precisa realmente completar em ambiente Windows.

### 6. Testes de homologação — PARCIAIS
- Execução nesta sessão: esquema SQL reconstituído e validado por transação que termina em ROLLBACK; simulação do storage confirmou aceite de pedido único e rejeição de pedido duplicado; três checagens estáticas de isolamento Windows passaram.
- Testes automatizados criados e versionados para callbacks, pagamento, autenticação, matrícula, token de licença, segurança do link, valor/estorno, recuperação por OTP e persistência.
- GitHub connector retorna checks Vercel, mas não fornece relatório positivo do workflow de testes por push. Status Vercel READY para previews não prova testes nem EXE Windows.
- Ainda faltam testes reais com Supabase Auth, PicPay, instalações Windows, failover, concorrência PostgreSQL e segurança de dispositivo.

### 7. Publicação e conformidade — PARCIAL
- Minuta de termos, privacidade, cancelamento, direito de arrependimento e retenção criada em `docs/commercial/GAIA-TERMOS-PRIVACIDADE-CHECKLIST-MINUTA.md`. Não publicar sem revisão jurídica e dados legais do fornecedor.
- **Nenhum botão do site foi apontado a um repositório como download**. O site só deve apontar ao **arquivo .exe real**, com HTTPS, checksum e assinatura, quando existir e estiver homologado.
- Faltam assinatura de código Windows, link de arquivo executável hospedado, teste ponta a ponta do download, identidade legal, suporte e políticas finais.
- Projeto Vercel `gaia-10-0` é Vite, com preview READY, mas não é o backend financeiro.
- A branch `feature/gaia-0.7-reconstrucao` diverge da `master` (322 commits à frente e 20 atrás no checkpoint). Não mesclar sem revisão; não foi criado PR gigante automaticamente.

## Evidências do Supabase e arquivos
- Projeto de licenciamento: `GAIA-Licensing-Sandbox`.
- `wallet-schema.sql` estava corrompido; foi totalmente reconstruído a partir do esquema real do banco e a SQL foi validada via transação revertida.
- Banco privado protegido com RLS e `REVOKE` para anon/authenticated. Não criar políticas públicas de acesso financeiro.
- Índice de checkout exclusivo por tenant aplicado, com os pedidos reais ainda vazios no último levantamento.
- Código de pagamento permanece desligado por padrão e sem cobrança efetuada pelo assistente.

## Bloqueios para GO/NO-GO
- [ ] E-mail Supabase Auth real: confirmação, recuperação por OTP, SMTP e redirect
- [ ] OAuth PicPay real, ambientes/contrato e reconciliação de valor em execução
- [ ] Hospedagem do backend financeiro com HTTPS, conexões ao DB, rate limiting, segredos e observabilidade
- [ ] Verificação de titular/beneficiário e renovação/cancelamento/estorno/chargeback em produção controlada
- [ ] Prova de posse do dispositivo e rotina auditável de troca, com prevenção de clonagem
- [ ] Suite CI realmente aprovada e relatório de testes Windows reais
- [ ] Instalador EXE novo realmente gerado, validado, assinado, hospedado e testado no site
- [ ] Termos e privacidade revisados, fornecedor identificado, canais de suporte e política de cobrança publicados
- [ ] Aprovação explícita do proprietário para habilitar cobrança real após as condições acima

## Política de execução
As funções remotas de conta na sandbox só devem ser usadas com credenciais e contas de teste. Não transportar segredos em commits, frontend, mensagens ou logs. Não publicar uma versão comercial ou ativar cobranças enquanto houver bloqueios acima.
