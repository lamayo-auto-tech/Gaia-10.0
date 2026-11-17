# GAIA Windows Candidate 33d7264853f3: checkout PicPay recuperável

**17/11/2026 · versão de avaliação · pagamentos e licenciamento ainda não homologados ponta a ponta.**

## Executável e integridade

- Código compilado: [33d7264853f31c21b54cbbac3e34257dc1ecd69d](https://github.com/keday49c/Gaia-10.0/commit/33d7264853f31c21b54cbbac3e34257dc1ecd69d)
- Arquivo: `gaia-1.4.0-candidate-33d7264853f3-windows-x64.exe`
- Tamanho: **156887099 bytes**
- SHA-256: **af97b11eb334601e7513b395054d50f010c9bd5eb678236ae276d59e635b7993**
- [Baixar arquivo de avaliação](https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-33d7264853f3-windows-x64.exe)
- [Site GAIA atualizado (Wix)](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/)
- Deploy Render: **dep-dbuda7gm7kps73c2norg**, status LIVE. Publicação e SHA-256 confirmados pelo log de build. Pacote NSIS montado em Linux para Windows x64.
- Testes do build: **17 testes funcionais específicos, 43 testes gerais**, sem falhas. Abertura no Windows e pagamento real **ainda não testados nesta compilação**.
- Executável hospedado no Render. O repositório GitHub contém o código, o registro e o link; o binário ainda não está anexado ao GitHub Releases. Sem assinatura Authenticode.

## Defeito corrigido

Foi observado em 17/11/2026 um pedido Starter com status `pending`, `payment_url` salvo e consulta PicPay sem erro de autorização. A inspeção segura da URL revelou hostname `app.picpay.com`, caminho `/checkout/...` e **parâmetros de consulta presentes**. A UI anterior rejeitava **todas as URLs com query string**, mostrando "O retorno do pagamento precisa de conferência" e impedindo que o navegador abrisse o checkout, apesar do pedido estar criado.

Correções:

1. O cliente aceita e preserva parâmetros de query na URL HTTPS oficial do PicPay, verificando domínio exato, caminho de checkout, ausência de credenciais de URL, porta alternativa e fragmento.
2. Depois de receber `paymentUrl` válido no `POST /v1/wallet/checkout`, tenta abrir o checkout no navegador do sistema. Se o navegador bloquear a abertura automática, mantém link clicável.
3. Novo `GET /v1/wallet/pending-checkout` no Supabase `gaia-wallet-live-gateway` versão **12**. A consulta exige usuário comercial confirmado, associação de cobrança e retorna **apenas URL de pedido `pending` do mesmo comprador e tenant**. Nunca gera pedido adicional.
4. Ao fazer login ou atualizar assinatura, a UI recupera automaticamente o link salvo para pedido pendente, e exibe "Continuar pagamento seguro no PicPay (pedido existente)". Também há "Recuperar link do pagamento existente" como alternativa.
5. O botão de nova cobrança fica bloqueado enquanto existir pedido aberto **ou** checkout já retornado, evitando duplicidades.
6. O processo de compilação agora exige que o teste `tests/functional/wallet-live-production.test.mjs` passe antes de gerar o instalador.

## Como validar com o comprador

1. Instalar o Candidate e entrar na **mesma conta comercial**.
2. Abrir a área de planos. Deve aparecer **Continuar pagamento seguro no PicPay (pedido existente)** caso exista pedido pendente com link salvo. Não criar outra cobrança.
3. Clicar no link. O navegador padrão deve abrir `https://app.picpay.com/checkout/...` com seus parâmetros, sem exibir URL/segredos em logs.
4. Verificar se o PicPay mostra as formas de pagamento **efetivamente habilitadas pela integração**. Pix/cartão não são garantidos por uma simples URL; dependem do produto e habilitação do provedor.
5. A abertura do checkout **não comprova pagamento recebido**. Depois de uma transação real autorizada, comprovar callback, consulta independente, valores, estado final, entitlement Premium e licença vinculada ao dispositivo.
6. Se a URL aparecer expirada ou inválida, não gerar uma nova cobrança antes de reconciliar o pedido; contatar suporte.

## Estado financeiro

Um pedido Starter recente encontra-se `pending`, com link salvo, sem `paid_at`; dois pedidos anteriores estavam `uncertain`. O gateway tem autorização OAuth/GET confirmada, mas **nenhum pagamento Premium e nenhuma licença de dispositivo foram homologados**. Não modificar manualmente o ledger nem emitir licença sem recibo real verificado.

O executável é de **avaliação**, não uma versão comercial certificada.
