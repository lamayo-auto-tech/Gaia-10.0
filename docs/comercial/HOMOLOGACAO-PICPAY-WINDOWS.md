# GAIA | Gates para cobrança real e distribuição comercial (16/11/2026)

## Estado efetivo

NÃO homologado para venda. Não foram feitos pagamentos reais, assinaturas
recorrentes, novas licenças pagas ou assinatura digital de instaladores.
O botão do instalador estável no site permanece desabilitado.

### PicPay: duas APIs distintas

- **Wallet Ecommerce** (`api.picpay.com`): pagamento individual, consulta, callback
  e licenciamento Wallet. O PicPay não oferece sandbox isolado para esse fluxo;
  nunca tratá-lo como API de recorrência por cartão.
- **Checkout Recorrência** (`ecommerce-api.svcp.ppay.me` na homologação):
  OAuth próprio `POST /oauth2/token`; plano
  `POST /recurrency/sandbox/v1/plans`; assinatura tokenizada
  `POST /recurrency/sandbox/v1/subscriptions`; consultas/cancelamentos.
  Documentação oficial:
  https://developers-business.picpay.com/checkout/docs/authentication
  https://developers-business.picpay.com/checkout/docs/api/recurrency
  https://developers-business.picpay.com/checkout/docs/webhook

As credenciais recebidas anteriormente em "Credenciais de contestações"
são para outra integração e NÃO comprovam habilitação do Checkout Recorrência.

## Implementação de homologação que existe

- Adaptador: `services/licensing/checkout-recurrence-sandbox.mjs`. Só usa
  host de homologação. A chave privada nunca sai do servidor. Tokens OAuth
  são cacheados com proteção de concorrência. Criação de plano/assinatura e
  cancelamento falham fechados por padrão (`sandboxWritesApproved=false`).
  Cadastro aceita somente token temporário do SDK, jamais PAN/CVV.
- Fluxo de inscrição: `services/licensing/checkout-recurrence-workflow.mjs`.
  Requer comprador autenticado, titularidade, consentimento expresso de
  recorrência, termos e privacidade aprovados, além de ID de plano do servidor.
  Persiste intenção antes de POST. Uma resposta incerta NÃO gera retry
  automático ou licença.
- Ledger privado: `services/licensing/migrations/20261116_checkout_recurrence_staging.sql`;
  tabelas `gaia_licensing.checkout_recurrence_subscriptions` e
  `gaia_licensing.checkout_recurrence_events`, com RLS habilitado e sem
  permissões para `anon` ou `authenticated`. Não guarda CPF, PAN, CVV,
  token temporário nem resposta crua do provedor.
- Store: `services/licensing/checkout-recurrence-storage.mjs` mantém
  estados por transações e evita submissões paralelas; não está conectado
  a um serviço público de checkout.
- Edge diagnóstica: `gaia-checkout-oauth-sandbox-probe` no projeto Supabase
  `GAIA-Licensing-Sandbox`. Requer os segredos do Checkout, um operador
  autorizado e `GAIA_COMMERCE_MODE=sandbox`. Responde somente sucesso/falha
  de autenticação; não cria planos, assinaturas ou cobranças.

### O que falta para OAuth REAL

Provisionar **somente pelo painel seguro** de Edge Functions > Secrets
do projeto GAIA (nunca enviar tokens em chat, GitHub ou navegador público):

- `GAIA_COMMERCE_MODE=sandbox`
- `GAIA_CHECKOUT_OAUTH_SANDBOX_PROBE_ENABLED=true`
- `GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_ID`
- `GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_SECRET`
- `GAIA_CHECKOUT_OAUTH_OPERATOR_KEY` (segredo aleatório de 43 a 128
  caracteres alfanuméricos/URL-safe, distinto das credenciais do PicPay)

Essas são credenciais da integração **Checkout**, não de Wallet,
Chargeback ou Pix. Depois, operador autenticado pode chamar a função
com `x-gaia-probe-key` e corpo `{}`. Resultado `AUTH_CONFIRMED`
confirma SOMENTE OAuth, sem validar cobrança. Em falha, manter tudo desligado.

### O que falta para cobrar/renovar automaticamente

1. Conta PicPay habilitada para **Checkout Recorrência** e termos
   aceitos/consentimento explícito; mapear plano e quantidade de ciclos
   aprovados. Planos e preços da aplicação continuam propostas.
2. Teste real no **sandbox do Checkout** com token criado via SDK/hosted
   UI do próprio PicPay. Registrar ID e inspecionar retorno, sem tratar
   resposta inicial como pagamento liquidado.
3. Webhook do Checkout validado, consulta autenticada e comprovante
   financeiro de charge. Conciliar charge, moeda, valor, titular, período,
   reversão, disputa e reconciliação após falha de rede.
4. A política de renovação automática pertence ao provedor;
   GAIA deve refletir o estado financeiro, fornecer cancelamento seguro,
   evitar duplicidade, limitar dispositivos e emitir licenças apenas com
   pagamento independente e devidamente confirmado.
5. Testar estornos, chargeback, troca de plano, expiração, falha de cartão,
   isolamento de tenants, restituição e devolução de dados. Só então
   habilitar servidor HTTPS e UI do executável, sem pagamento pelo site.

## Windows e assinatura digital

- O GitHub Actions da branch encerra jobs com `runner_id=0`, sem passos e
  com tempo faturável Windows zero: o executor não foi alocado. Não é
  possível declarar o Windows homologado com base nesses runs. Revisar
  faturamento/cotas/permissões da conta GitHub ou conectar runner Windows
  confiável. Repetir somente depois de resolver o impedimento externo.
- Assinatura Authenticode exige um certificado de editor válido, por
  exemplo OV de autoridade certificadora confiável. Não existe certificado
  comercial configurado neste repositório/runner confirmado nesta sessão.
- `desktop/commercial-release-gate.ps1` exige assinatura válida e timestamp
  no instalador e em GAIA.exe instalado, mesmo certificado/editor esperado,
  SHA-256 integral, Microsoft Defender disponível e sem detecções registradas.
  Esse gate **não** substitui smoke de instalação/reabertura/upgrade,
  testes de preservação do PostgreSQL/DPAPI e da ativação real da licença.
- Não assinar com certificado autoassinado nem falsificar um manifesto de
  homologação; não expor chave PFX privada no repo, log ou chat.
- A atualização comercial deverá ter novo número de versão após
  empacotamento, assinatura, teste em Windows 10/11 e conferência do
  binário distribuído via HTTPS no site.

## Regra de substituição do EXE público

Manter `website/release.json` com `publicDownloadAvailable:false` e
`downloadUrl:null` enquanto faltar QUALQUER gate. A página Candidate
Render é experimental, sem cobrança ou licença paga e não substitui o
instalador estável. Somente promover o binário final, assinado e
validado byte a byte, após aprovação documentada de publicação.
