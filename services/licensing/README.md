# GAIA: serviço de pagamentos e licenças (desenvolvimento)

Esta pasta contém o serviço remoto de licenciamento em **sandbox**, sem compras públicas ou cobranças reais. Preserva a arquitetura PostgreSQL e Node.js do GAIA, sem modificar bancos de outros produtos.

- Serviço remoto: \`services/licensing/service.mjs\` e \`start.mjs\`, execução limitada a \`127.0.0.1\` atrás de proxy HTTPS a configurar.
- Dados: esquema privado PostgreSQL \`gaia_licensing\` em \`schema.sql\`, separado do PostgreSQL instalado no Windows.
- Segurança: assinatura Ed25519 (chave privada no servidor); chave pública no GAIA desktop. Validade offline de até 72 horas, vínculo ao identificador do dispositivo, expiração e recusa de licença não confirmada.
- Pagamentos: PicPay Empresas sandbox, referência única persistida antes da criação de Pix; webhook autenticado informa somente o que consultar. Reconciliar na API do PicPay é obrigatório. Nunca confiar em página de sucesso.
- Catálogo: Free, Starter, Pro, Studio com valores *propostos, ainda não aprovados*. Não ativar limites pagos nem restringir acesso local existente sem migração/homologação.
- Cartão recorrente: ainda não implementado. O PicPay documenta cobrança recorrente por cartão sob condições de habilitação. Pix é uma cobrança individual por QR Code, não renovação automática.
- Compra pública, hospedagem remota, checkout, refund/chargeback, política de cancelamento, confirmação de identidade, chave privada, servidor HTTPS, backup, documentação legal e novos instaladores Windows ainda são **pendentes**.
- Arquivo .exe estável 1.4.0 foi recuperado de um workflow GitHub com SHA256 \`38c93bc05512d785ffdce0a4f692cadf28886ed74907818c50da96fbbea32c11\` e tamanho 156732334; NÃO inclui licenças novas. O Wix estático não é um backend financeiro nem um canal de distribuição final de executáveis já homologado.

## Operação

1. Aprovar formalmente preços, cotas, renovação, período de graça, cancelamento, processamento Pix/cartão e despesas do serviço.
2. Escolher/autorizar infraestrutura remota segura com PostgreSQL, segredo, proxy HTTPS, monitoramento e storage do instalador. Não reutilizar um banco de outro app.
3. Executar o SQL somente na base de teste dedicada, com migrator separado do runtime. Configurar certificado CA de banco para verificação TLS.
4. Gerar chave Ed25519 em gestor de segredos; não commitar PEM privado nem credenciais. Configurar as variáveis do \`.env.example\` em mecanismo de segredos, nunca criar arquivo com segredo versionado.
5. Compilar o adaptador PicPay atual: \`npm run build --workspace=server\`; iniciar \`node services/licensing/start.mjs\` após instalação da dependência \`pg\` já existente no projeto.
6. Testar assinatura, webhook, replay, resposta perdida, refund, cancelamento, mudança de plano e falhas de rede com testes locais e PicPay sandbox autenticado.
7. Só criar endpoint público de checkout e disponibilizar licenças pagas após essas verificações e aprovação explícita. Não reutilizar a versão Windows 1.4.0 com um número de versão enganoso.


## Checkpoint 2026-11-15: credenciais PicPay e política de estorno

- O usuário forneceu **um DOCX contendo somente Client ID e Client Secret**. Os campos passaram na validação **offline de formato**. Este documento e seus segredos **não devem ser importados para este repositório, site público ou logs**.
- Nenhuma autenticação real no PicPay Sandbox foi concluída nesta sessão: o ambiente local de teste não tem resolução DNS/saída HTTP para `ecommerce-api.svcp.ppay.me`. Não declarar credenciais homologadas ou pagamentos validados até o retorno da API.
- Ferramenta local para validar OAuth sem salvar nem imprimir tokens: `scripts/gaia-picpay-auth-docx.py`. Executar com o documento no computador do operador, com acesso à Internet. Não faz cobrança.
- O **token do webhook não consta no anexo**; será gerado no Painel do Lojista quando a URL HTTPS for definida. Não simular que o token já existe.
- Adaptador passa a diferenciar pagamento estornado/chargeback; o serviço suspende novas licenças usando `store.revoke`, com testes locais de regressão. Licenças assinadas anteriormente permanecem válidas até o TTL offline de até 72h, uma limitação explícita que deve ser considerada na política comercial.
- O Supabase conectado é Free e já hospeda projetos Flower; não os alterar. Um projeto exclusivo do GAIA deverá ter custo verificado e aprovação antes de provisionamento se houver cobranças.
- URL provisório Wix Headless continua extenso; não inventar alias ou encurtador sem domínio próprio. Nome de domínio e preço devem ser aprovados antes da compra.

## 2026-11-15: ambiente GAIA-Licensing-Sandbox provisionado (somente Supabase)

- Organização: `keday49c's Org`; **cotação consultada diretamente no Supabase: US$ 0/mês para novo projeto**, aprovada de forma condicional pelo usuário. Nenhum plano pago foi contratado.
- **Projeto Supabase criado:** `GAIA-Licensing-Sandbox`, ref `mcyazcafcjefpqawepcy`, São Paulo (`sa-east-1`), status `ACTIVE_HEALTHY` na última leitura.
- [Painel Supabase do GAIA](https://supabase.com/dashboard/project/mcyazcafcjefpqawepcy).
- Apliquei migrations somente neste projeto: esquema interno `gaia_licensing`, tabelas `orders` e `webhook_events`, índice de busca por `order_id`; **0 registros** em ambas as tabelas após verificação.
- A estrutura foi conferida com `list_tables` e SQL: RLS ativado em ambas as tabelas; `anon` e `authenticated` **não têm USAGE no esquema nem SELECT nas tabelas**. RLS sem política é proposital para acesso exclusivo de backend privado. A recomendação de índice FK foi corrigida.
- Os três projetos Flower foram apenas listados e **não modificados**. Não foi publicado endpoint financeiro nem instalado segredo PicPay neste projeto.
- **Pendente:** serviço Node HTTPS dedicado (não criado); credenciais PicPay armazenadas em cofre externo confiável; banco SSL e menor privilégio; validar login OAuth e pagamentos via sandbox PicPay, webhook HTTPS, licenças e atualizações Windows. Não há checkout público nem cobrança real.
- O plano Free não deve ser tratado como garantia de disponibilidade comercial contínua ou backups automáticos. Reavaliar custo antes de upgrade, excedentes ou novos serviços.

## Chargebacks: etapa read-only (2026-11-15)
- Cliente sandbox de contestações implementado em `chargeback-sandbox.mjs`. Tokens expiram e são renovados; requisições permitidas: OAuth e GET `/v2/chargebacks`. Sem POST de defesa, reversão de pagamentos ou automatismo financeiro.
- Tabela privada `gaia_licensing.chargeback_reviews` criada no projeto Supabase **GAIA-Licensing-Sandbox**. Sem dados de cartão; 0 registros; RLS e revogação de acesso público conferidos.
- Credenciais recebidas via DOCX privado e validadas apenas quanto ao formato. Não foi realizado OAuth real: DNS da API PicPay inacessível neste ambiente e o documento não especifica se as chaves são de teste ou produção.
- A API de Chargeback PicPay exige PCI DSS conforme documentação e pode ter custo adicional. Não houve habilitação de produção ou aquisição de serviço pago.
- Testes com transporte simulado: 5 passaram. Executar o verificador local `scripts/check-picpay-chargeback-docx.py` somente com credenciais **de teste** se usar `--sandbox-auth`.
- Guia detalhado: `docs/picpay-chargeback-sandbox.md`.
