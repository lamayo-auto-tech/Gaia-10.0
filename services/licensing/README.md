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
