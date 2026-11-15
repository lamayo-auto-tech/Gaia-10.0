# GAIA: validar os segredos de Contestações após configuração

Este teste é exclusivo do projeto Supabase **GAIA-Licensing-Sandbox**. Ele não cria cobranças, assinaturas, defesas nem estornos.

1. No painel Supabase GAIA > Edge Functions > Secrets, altere **somente** o campo GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED de false para true e salve. Os outros quatro campos já foram informados como configurados pelo usuário.
2. Em Settings > API Keys, copie a chave anon LEGADA, que é um JWT, e não a nova chave sb_publishable_.
3. Tenha a chave GAIA_CHARGEBACK_SANDBOX_PROBE_KEY disponível no seu cofre local. Nunca envie essa chave para o chat.
4. Em um PowerShell Windows confiável, execute o arquivo scripts/verificar-contestacoes-edge-windows.ps1 com -Acao auth. O programa pede ambas as chaves ocultas. Confirme OAUTH_CONFIRMED.
5. Se a primeira validação passar, execute novamente com -Acao read, para validar somente GET /v2/chargebacks. Confirme READ_ONLY_CONFIRMED.
6. Envie ao assistente apenas o resultado (sucesso/erro), nunca o token, chaves, cabeçalhos ou telas do cofre.
7. Desative novamente GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED (false) ao terminar.

Status remoto verificado em 15/11/2026: função gaia-chargeback-sandbox-probe ACTIVE, verify_jwt=true; tabelas orders, webhook_events, chargeback_reviews privadas e vazias. A autenticação real do PicPay não foi validada nesta sessão, pois a execução local não dispõe de DNS externo e o conector Supabase não permite invocar a função com os valores que estão no cofre.

Observação: a função remota exige duas autorizações: JWT legado válido do projeto GAIA e segredo operacional distinto. Só as credenciais do PicPay não bastam para invocar a função.

Fontes: https://supabase.com/docs/guides/functions/secrets ; https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys ; https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/authentication/
