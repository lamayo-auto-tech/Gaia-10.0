# Variáveis e segredos — somente nomes

Nunca gravar valores reais neste repositório público.

## Lambdas

- Portal: `PINNED_CERT`, `ROUTES`, `TARGET_IP`.
- Tax edge: `PINNED_CERT`, `TARGET_IP`, `TARGET_PORT`.
- Mercado Pago ingress: `LIVE_QUEUE`, `TEST_QUEUE`, `WEBHOOK_LIVE_PARAMETER`, `WEBHOOK_TEST_PARAMETER`.
- Stripe live: `STRIPE_INTL_ENABLED`, `STRIPE_LIVE_PARAMETER`, `STRIPE_LIVE_QUEUE`, `STRIPE_MODE`.
- Stripe test: `STRIPE_INTL_ENABLED`, `STRIPE_MODE`, `STRIPE_TEST_PARAMETER`, `STRIPE_TEST_QUEUE`.
- WhatsApp: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_GRAPH_VERSION`, `WHATSAPP_INBOX_QUEUE_URL`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_WABA_ID`.

Observação: variáveis WhatsApp atuais incluem token/verify token na configuração da Lambda. Em restauração, preferir SSM/Secrets Manager e rotacionar se houver exposição.

## Mercado Pago Tax

- `GAIA_MP_ENV_FILE`
- `GAIA_TAX_MP_APP_ID`
- `GAIA_TAX_MP_COLLECTOR_ID`
- `GAIA_TAX_MP_WEBHOOK_SECRET`
- `GAIA_TAX_MP_WEBHOOK_SECRET_TEST`
- `MERCADO_PAGO_ACCESS_TOKEN`
- `MERCADO_PAGO_USER_ID`

Arquivo esperado: `/etc/gaia/secrets/mercadopago.env`, fora do Git, permissão restrita.

## Arquivos de ambiente conhecidos na Pandora 3

Recriar a partir de cofre/painel oficial, sem copiar do Git:

- `/etc/gaia-nemisis-auth.env`
- `/etc/gaia-stripe-intl.env`
- `/etc/gaia-stripe-intl-live.env`
- `/etc/pandora-one/azure.env`
- `/etc/gaia-mautic/smtp.env`
- `/opt/gaia-mautic/web/config/local.php`
- diretórios `/etc/gaia*`, `/etc/pandora-one`, `/etc/credstore` conforme serviço.

## Categorias de segredo a recriar

- Banco PostgreSQL/MariaDB: usuários, senhas e strings de conexão.
- Mercado Pago/Stripe: tokens, webhook secrets, collector/conta.
- Google OAuth: client secret e service account.
- Azure OpenAI/Email: chave ou identidade gerenciada, connection string SMTP/API.
- Mautic: banco, secret key, SMTP/API.
- WhatsApp/Meta/Telegram: tokens e verify tokens.
- TLS: chave privada/certificado ou reemissão ACM/Let's Encrypt.
- GitHub/AWS/Azure: credenciais de deploy e OIDC, sem chave longa no repo.
- Sessões/JWT/criptografia da aplicação: gerar novos invalida sessões antigas; planejar comunicação.

## Template

Ver `config-templates/ambiente-restauracao.example`. Preencher somente no servidor/cofre, nunca commitar preenchido.

## Nomes encontrados no código versionado

`AWS_REGION`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `CACHE_DIRECTORY`, `CORS_ORIGIN`, `CREDENTIALS_DIRECTORY`, `DATABASE_URL`, `GAIA_ASTRA_DAILY_REQUEST_CAP`, `GAIA_ASTRA_DAILY_USD_CAP`, `GAIA_ASTRA_ENABLED`, `GAIA_ASTRA_MAX_INPUT_CHARS`, `GAIA_ASTRA_MAX_OUTPUT_TOKENS`, `GAIA_ASTRA_MODEL`, `GAIA_ASTRA_REGION`, `GAIA_ASTRA_USAGE_PATH`, `GAIA_ASTRA_USER_HOURLY_CAP`, `GAIA_AUTH_ME_URL`, `GAIA_AZURE_DAILY_SPEND_CAP_USD`, `GAIA_AZURE_ENABLED`, `GAIA_CLIENT_CHAT_MODEL`, `GAIA_ENABLE_SPOT_OLLAMA`, `GAIA_MAILER_SOCKET`, `GAIA_MODEL_USAGE_DB`, `GAIA_MP_ENV_FILE`, `GAIA_OLLAMA_CHAT_URL`, `GAIA_SPOT_OLLAMA_HOST`, `GAIA_SPOT_OLLAMA_MODEL`, `GAIA_SPOT_OLLAMA_URL`, `GAIA_TAX_AUDIT_LOG`, `GAIA_TAX_BASELINE`, `GAIA_TAX_BIND`, `GAIA_TAX_DANFSE_URL`, `GAIA_TAX_MANIFEST`, `GAIA_TAX_MP_APP_ID`, `GAIA_TAX_MP_COLLECTOR_ID`, `GAIA_TAX_MP_WEBHOOK_SECRET`, `GAIA_TAX_MP_WEBHOOK_SECRET_TEST`, `GAIA_TAX_OUTREACH_STATUS_FILE`, `GAIA_TAX_PG_DSN`, `GAIA_TAX_PORT`, `GAIA_TAX_RTC_URL`, `GAIA_TAX_SIMPLES_URL`, `GAIA_TAX_STORAGE_ROOT`, `GAIA_TAX_TLS_BIND`, `GAIA_TAX_TLS_PORT`, `GAIA_TAX_WA_BRIDGE_URL`, `GAIA_TAX_WA_DATA_DIR`, `GAIA_TAX_WA_ENV_FILE`, `GAIA_TAX_WA_LEADS_FILE`, `GAIA_TEST_LOG`, `GAIA_TG_SELFTEST`, `GAIA_TRANSACTIONAL_MAILER_SOCK`, `GAIA_VOICE_MODEL`, `JWT_SECRET`, `MERCADO_PAGO_ACCESS_TOKEN`, `PANDORA_DB`, `PANDORA_SECRET`, `PANDORA_TTS_VOICE`, `PINNED_CERT`, `PORT`, `QA_DATABASE_URL`, `ROUTES`, `STATE_DIRECTORY`, `STRIPE_ENROLL_TOKEN_FILE`, `STRIPE_INTL_ENABLED`, `STRIPE_LIVE_PARAMETER`, `STRIPE_LIVE_QUEUE`, `STRIPE_STATE_DB`, `STRIPE_TEST_PARAMETER`, `STRIPE_TEST_QUEUE`, `STRIPE_TEST_QUEUE_URL`, `STRIPE_WEBHOOK_HOST`, `STRIPE_WEBHOOK_PORT`, `STRIPE_WEBHOOK_SECRET_FILE`, `TARGET_IP`, `TARGET_PORT`, `TAX_FLAGS_FILE`, `TAX_OUTREACH_DAILY_CAP`, `TAX_PILOT_ORGS`, `WEBHOOK_BASE`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_GRAPH_VERSION`, `WHATSAPP_INBOX_QUEUE_URL`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`.
