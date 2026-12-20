# Runbook de restauração Gaia

## Princípio

Restaurar em camadas e testar cada camada. Não apontar DNS/webhook live para ambiente não testado. Não fazer cobrança real sem autorização do proprietário.

## 0. Congelar e inventariar

1. Registrar horário, sintomas, conta AWS/Azure, DNS atual e último commit bom.
2. Preservar logs, snapshots, buckets e bancos existentes. Não apagar recurso para “começar limpo”.
3. Confirmar branch `feat/gaia-lote-execucao-20261220`, árvore `production-20261218/` e pacote `restore-20261220/`.
4. Separar segredos em cofre. Nada de segredo em Git/chat/log.

## 1. Rede, DNS e certificados

1. Recriar VPC/subnets/security groups com mínimo necessário.
2. Restaurar Route 53 conforme `INVENTARIO-AWS-AZURE.md`.
3. Emitir/validar certificado para `gaia.lamayoai.com`.
4. Manter portas internas fechadas. Público somente 80/443 e administração restrita.

## 2. Bancos e dados

1. Restaurar PostgreSQL e MariaDB a partir de backup externo/snapshot.
2. Restaurar DynamoDB `gaia-nemisis-ofertas-v1` e filas SQS.
3. Restaurar arquivos/uploads/modelos a partir de S3/backup externo.
4. Rodar migrações somente depois de backup do estado restaurado.
5. Conferir contagens agregadas, integridade e usuários administradores sem expor dados.

## 3. Pandora 3 / servidor de aplicação

1. Provisionar Ubuntu equivalente ou superior.
2. Instalar dependências: nginx, PostgreSQL client/server conforme desenho, MariaDB, PHP 8.3 FPM, Node, Python, Ollama, fail2ban e bibliotecas dos serviços.
3. Restaurar código de `production-20261218/` e conferir os arquivos atualizados em `production-20261218/`.
4. Restaurar units systemd/timers e drop-ins, redigindo/recriando Environment/EnvironmentFile a partir do cofre.
5. Recriar usuários/grupos/permissões e diretórios de dados.
6. Subir primeiro banco, depois auth/portal/Tax/Pandora One, depois workers/timers.
7. Conferir health local, logs e portas em loopback.

## 4. Lambdas e API Gateway

1. Publicar código de `production-20261218/lambdas/`; usar a Lambda do portal já sincronizada em `production-20261218/lambdas/`.
2. Recriar roles IAM mínimas, variáveis por nome e integrações.
3. Recriar rotas do API Gateway, incluindo Mercado Pago, Stripe, Tax, portal, admin e OpenHands.
4. Testar `$LATEST` e publicar versão/alias somente após smoke.
5. Conferir timeout/memória/runtime em `ARQUITETURA.md`.

## 5. Mercado Pago prioritário

Seguir `MERCADO-PAGO.md` integralmente:

1. Recriar DynamoDB, SQS live/test e SSM de assinatura.
2. Restaurar segredo Tax fora do Git.
3. Testar webhook test válido/inválido/duplicado.
4. Testar checkout PT, retorno, reconciliação, entitlement, cota e cancelamento.
5. Conferir SKUs/preços PT/BRL.
6. Só então apontar webhook live.

## 6. Stripe, Google, WhatsApp e e-mail

1. Stripe EN/USD: produtos/preços/links, webhook test/live, reconciliação e entitlement.
2. Google OAuth: origem/redirect `https://gaia.lamayoai.com/auth/google/callback`.
3. WhatsApp: webhook, verify token, WABA/phone ID e fila.
4. SES: identidade, DKIM, MAIL FROM `bounce.lamayoai.com`, SPF/DMARC.
5. Azure Email: domínio `mail.lamayoai.com`, SPF/DKIM/DMARC, vínculo e remetentes.
6. Mautic: banco, `local.php` recriado, cron, segmentos/templates e envio de teste interno.

## 7. Azure e modelos

1. Conferir Azure OpenAI, implantação, cota e identidade/chave.
2. Testar GPT-4o/GPT-5.4-mini sem disfarçar modelo.
3. Testar fallback Ollama.
4. VM A10 somente religar com decisão do proprietário por custo. Instalar worker autenticado antes de expor porta.
5. Provar imagem, voz, vídeo e OpenHands com tarefa real e cota.

## 8. Testes de aceite

- Home 3D, Tax, planos, assinaturas, cliente, admin e Pandora One em desktop/mobile, PT/EN, claro/escuro.
- Cadastro/login/Google/recuperação/LGPD com conta descartável.
- Chat 20 mensagens sem resposta vazia.
- Cotas Free/Starter/Pro/Studio/Tax e serviços avulsos.
- Mercado Pago test completo e reconciliação.
- Stripe test completo.
- Admin autenticado com dados reais e CSV.
- OpenHands pela interface com commit/log.
- Mautic envio interno, descadastro e supressão.
- Backup novo, restore de teste e rollback documentados.

## 9. Corte para produção

1. Baixar TTL antes, se houver tempo.
2. Apontar DNS/webhooks.
3. Monitorar erros, filas, pagamentos, entitlement, e-mail e custo.
4. Manter ambiente antigo preservado até aceite do proprietário.
5. Registrar commit, deploy, backup, testes e pendências.
