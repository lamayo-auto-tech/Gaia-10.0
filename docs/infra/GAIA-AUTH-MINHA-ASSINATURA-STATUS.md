# GAIA: autenticação de compradores + Minha assinatura (checkpoint 16/11/2026)

## Implementado nesta etapa
- Preservado o sistema atual de login local do GAIA. A autenticação comercial via Supabase Auth é distinta e opt-in.
- No Supabase dedicado `GAIA-Licensing-Sandbox`, criada `gaia_licensing.account_memberships` (user_id, tenant_id, role, state) com RLS e nenhum acesso de Data API público. Nenhuma associação de usuário foi inserida automaticamente.
- `services/licensing/commerce-auth.mjs`: valida token no endpoint oficial Supabase Auth GET `/auth/v1/user`, exige e-mail confirmado, não-anônimo, e vínculo único com perfil owner ou billing_admin no banco privado; não confia em user_metadata, nem em tenant do JSON do cliente.
- `services/licensing/start.mjs`: autoverificação de compras opt-in por `GAIA_COMMERCE_IDENTITY_ENABLED=true`, somente com `GAIA_SUPABASE_AUTH_URL` e `GAIA_SUPABASE_PUBLISHABLE_KEY` do projeto dedicado. Desligado por padrão.
- `services/licensing/wallet-storage.mjs`: leitura restrita de visão de assinatura para user_id/tenant_id autenticados, com limite de um dispositivo e histórico restrito do comprador.
- `services/licensing/service.mjs`: `GET /v1/wallet/my-subscription` autenticado, devolve `503` até configuração dos serviços remotos. Checkout e licenças pagas continuam desabilitados.
- `client/src/features/PlanBenefits.tsx`: seção de prévia Minha assinatura no GAIA Windows, sem fingir status real ou efetuar cobrança.
- `tests/functional/commerce-auth.test.mjs`: cenários de confirmação por e-mail, usuário sem vínculo, multi-tenant ambíguo e token inválido.
- Tabelas `account_memberships`, `wallet_orders`, `wallet_device_bindings` confirmadas por consulta de esquema, RLS ativada.

## Limitações e bloqueios críticos
- O GAIA Windows ainda não tem fluxo de cadastro, confirmação e recuperação de senha integrado ao Supabase Auth. O login local existente NÃO é uma conta Supabase.
- O verificador e o endpoint de visão de assinatura estão versionados no GitHub, mas o serviço Node não está implantado em HTTPS público.
- O estado comercial é deliberadamente inativo; não usar client_id/client_secret do PicPay no cliente Windows.
- Não vincular membros por e-mail ou metadados declarados pelo usuário; associação deve ser originada por processo seguro após prova de titularidade/migração.
- Precisamos configurar Supabase Auth (confirm-email, URL allowlist, SMTP), definir estratégia de deep-link/redirect para app Windows, integrar as telas e realizar testes fim a fim.
- A listagem de pagamentos da Carteira não inclui cobranças Stripe já existentes no GAIA WEB; evitar atribuir falsamente um status consolidado a ambas.
- Não existem ainda testes de execução confirmados para novos módulos nem novo instalador compilado.

## Configuração segura antes da ativação
1. Abrir Supabase Auth do projeto dedicado e revisar Sign In/Providers, confirmação por e-mail, URL Configuration e SMTP.
2. Configurar vínculo de usuários ao tenant mediante rotina administrativa autenticada e auditada.
3. Usar publishable key na verificação de token. Não usar `service_role` no executável Windows nem compartilhar refresh tokens por chat.
4. Integrar os recursos à interface Windows com navegador/redirect seguro e coleta mínima de dados.
5. Depois finalizar reconciliação financeira, licenciamento, testes e empacotamento do EXE.

Documentação oficial: https://supabase.com/docs/guides/auth/passwords
