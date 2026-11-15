# GAIA: habilitação segura do verificador PicPay Contestações

Atualizado: 15/11/2026. Ambiente exclusivo Supabase: `GAIA-Licensing-Sandbox`, ref `mcyazcafcjefpqawepcy`. A Edge Function `gaia-chargeback-sandbox-probe` foi implantada na versão **2**, com `verify_jwt=true`, limites de resposta e nenhuma operação financeira. Está **desativada por padrão** na ausência de segredos.

## Passo a passo do operador

1. Entre com sua própria conta no [cofre de segredos do projeto GAIA](https://supabase.com/dashboard/project/mcyazcafcjefpqawepcy/functions/secrets). Não modifique Flower.
2. Cadastre as variáveis abaixo diretamente em **Edge Functions > Secrets**. Não copie nem compartilhe os valores pelo chat, SQL, commit, Wix ou instalador.
3. Use SOMENTE os campos Client ID/Secret do documento privado de **Contestações de TESTE**. A API de Pix/Checkout usa outro par de credenciais.

| Key | Value |
|---|---|
| `GAIA_COMMERCE_MODE` | `sandbox` |
| `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED` | `false` até validação, então `true` |
| `GAIA_CHARGEBACK_SANDBOX_PROBE_KEY` | valor criptograficamente aleatório de 43-128 caracteres base64url, gerado e armazenado localmente |
| `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID` | Client ID do DOCX de contestações de teste |
| `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET` | Client Secret do DOCX de contestações de teste |

### Gerar chave localmente (PowerShell)

```powershell
$b = [byte[]]::new(48)
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($b) } finally { $rng.Dispose() }
[Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_')
```

Guarde o resultado em um gerenciador de senhas e cole como valor da variável `GAIA_CHARGEBACK_SANDBOX_PROBE_KEY`. Nunca envie o valor por mensagens.

## Homologação

Após configuração segura, a função exige JWT Supabase válido (gateway) **mais** `x-gaia-probe-key`. Execute uma solicitação `POST` **sem corpo** e cabeçalho `x-gaia-probe-action: auth` para confirmar somente OAuth; depois `read` para consultar apenas `GET /v2/chargebacks`. Os retornos são exclusivamente `OAUTH_CONFIRMED` ou `READ_ONLY_CONFIRMED` (ou códigos de falha), sem dados de pagamento. A função não tem endpoint de checkout, contestação, defesa, estorno ou emissão de licença.

Se não desejar configurar o Supabase agora, pode rodar no Windows `scripts/validar-contestacoes-windows.ps1` usando o DOCX privado; comando de leitura: `powershell.exe -NoProfile -File ".\\scripts\\validar-contestacoes-windows.ps1" -DocxPath ".\\Credenciais de contestações.docx" -Consultar`.

**Limitações:** a conta não foi autenticada nesta conversa: o runtime não resolve DNS do PicPay e a ferramenta disponível não suporta cadastrar Edge Secrets. Não inserir segredos em `deploy_edge_function` ou SQL. O usuário assumiu custos adicionais em geral, mas não houve cotação específica de uso comercial da API e não foi iniciada nenhuma cobrança. Manual PicPay prevê tarifas por ciclo de contestação e exige PCI DSS na integração de produção. Não automatizar defesas sem análise independente.

Documentação: [PicPay autenticação](https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/authentication/); [PicPay API](https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/api-reference-external/); [PicPay segurança](https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/security/); [Supabase segredos](https://supabase.com/docs/guides/functions/secrets).
