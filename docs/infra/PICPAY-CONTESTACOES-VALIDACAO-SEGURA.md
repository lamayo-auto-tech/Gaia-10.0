# Homologação segura: PicPay Contestações (GAIA)

**Conta:** credenciais de TESTE confirmadas pelo responsável, diferentes de Pix/Checkout.
**Supabase:** projeto exclusivo GAIA-Licensing-Sandbox (mcyazcafcjefpqawepcy), plano Free, sem serviços extras.
**Host permitido:** https://acquirer-platform.svc.ppay.me
**Operações:** POST /oauth2/token para autenticação e GET /v2/chargebacks apenas para consulta. Não cria cobranças nem envia defesas.

## Estado verificado
- Cliente Node com cinco testes locais simulados aprovados.
- Verificador Python com cinco testes locais mockados aprovados.
- DOCX: formato validado; não imprime ID nem segredo.
- Edge Function `gaia-chargeback-sandbox-probe` implantada no Supabase, versão 1, `verify_jwt=true`, mas **desativada por padrão** até configurar segredos do lado do servidor. Nenhum segredo foi enviado ou versionado.
- Este ambiente não consegue resolver DNS do host PicPay; OAuth real e GET real permanecem **não confirmados**.
- Nenhum Pix, disputa, evidência, estorno, assinatura ou gasto foi criado.

## Validação Windows sem Python
Com o DOCX de teste e o script em pasta privada:

```powershell
powershell.exe -NoProfile -File ".\scripts\validar-contestacoes-windows.ps1" -DocxPath ".\Credenciais de contestações.docx"
```

Use `-Consultar` ao final somente se desejar validar também o GET sandbox, que não imprime a resposta. **Este script PowerShell ainda precisa ser testado em Windows**; a sessão de implementação usa Linux.

## Validação Python
```powershell
py -3 ".\scripts\check-picpay-chargeback-docx.py" ".\Credenciais de contestações.docx" --sandbox-auth
```
Troque `--sandbox-auth` por `--sandbox-read` para fazer OAuth + GET apenas em ambiente de teste.

## Função remota protegida, não habilitada
Configure somente no Dashboard do Supabase do GAIA, **Edge Functions > Secrets**, sem colar dados no chat nem no GitHub:
- `GAIA_COMMERCE_MODE=sandbox`
- `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED=true` **somente após verificar custo zero do acesso ao sandbox PicPay**
- `GAIA_CHARGEBACK_SANDBOX_PROBE_KEY`: segredo aleatório forte, 43 a 128 caracteres, gerado fora do repositório
- `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID` e `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET`: valores do documento de TESTE

A função exige JWT válido pela plataforma e o cabeçalho privado `x-gaia-probe-key`. `x-gaia-probe-action: auth` verifica somente token; `read` adiciona um GET de consulta. A função retorna apenas códigos sem token nem dados privados.

**Limite:** esta integração não confirma pagamentos nem pode ativar licenças do GAIA. Para produção, o PicPay documenta exigência PCI DSS e possível cobrança adicional; não ativar sem verificar esses requisitos.

Documentação oficial:
- https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/authentication/
- https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/api-reference-external/
- https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/security/
