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

## Retomada após configurar os cinco segredos (15/11/2026)

**Verificação realizada:** o projeto `GAIA-Licensing-Sandbox` permanece `ACTIVE_HEALTHY`. A Edge Function `gaia-chargeback-sandbox-probe` encontra-se na versão **9**, com `verify_jwt=true`, e seu código corresponde à branch `feature/gaia-0.7-reconstrucao`. Não há forma autorizada, pelas ferramentas MCP disponíveis, de ler o valor dos Edge Secrets ou executar uma invocação assinada com a chave operacional fornecida pelo proprietário. Não afirmar autenticação PicPay bem-sucedida sem o resultado do teste.

**Os segredos foram cadastrados originalmente com `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED=false`. Isso é esperado e seguro, mas bloqueia QUALQUER tentativa de autenticação no provedor.** Agora, para o teste, abra [Edge Functions → Secrets](https://supabase.com/dashboard/project/mcyazcafcjefpqawepcy/functions/secrets) e altere SOMENTE essa variável para `true`. Mantenha `GAIA_COMMERCE_MODE=sandbox`. Não envie valores confidenciais pelo chat.

### Testar pela interface do Supabase (sem terminal)

1. Abra a função em [Edge Functions](https://supabase.com/dashboard/project/mcyazcafcjefpqawepcy/functions/gaia-chargeback-sandbox-probe) e clique **Test**.
2. Método HTTP: `POST`. Solicitação **sem corpo algum**; não use `{}`, `null` ou payload de exemplo. O código rejeita corpos de requisição, inclusive JSON vazio.
3. Na seção **Authorization**, use a opção **anon JWT** ou um token JWT de usuário autenticado válido no projeto. A função exige `verify_jwt=true` (a nova chave `sb_publishable_...` sozinha não é JWT e não satisfaz esta verificação).
4. Adicione os headers: `x-gaia-probe-action: auth` e `x-gaia-probe-key: [a chave secreta forte já cadastrada no Supabase]`. Nunca exponha a chave fora do painel.
5. Clique **Send Request**. Sucesso: HTTP `200`, campo `status: "OAUTH_CONFIRMED"`. Essa verificação faz somente OAuth `client_credentials`, sem cobrança, consulta de caso, PIX ou defesa.
6. Somente depois de OAuth bem-sucedido, repita mudando `x-gaia-probe-action` para `read` se quiser testar GET `/v2/chargebacks`. Sucesso: HTTP `200` e `status: "READ_ONLY_CONFIRMED"`. O sistema não retorna nem registra dados de contestações.
7. Encerrado o teste, recoloque `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED=false`. A função permanece instalada, mas inativa.

**Diagnóstico sem segredos:** `503 DISABLED_NOT_CONFIGURED` indica configuração incompleta ou chave de habilitação ainda `false`; `403 ACCESS_DENIED` indica chave operacional ausente/incorreta; `401` no gateway indica JWT inválido/ausente; `502 OAUTH_NOT_CONFIRMED` ou `502 PROVIDER_NOT_CONFIRMED` indica falha da API ou credencial/permissão não confirmada. Compartilhe com o assistente apenas o status HTTP e a palavra de status, jamais chaves, tokens, screenshots dos campos ou payloads privados.

**Observação:** a versão 9 não prova que os segredos foram configurados corretamente, apenas que houve novas implantações. O container de testes da conversa continua sem resolução DNS para `acquirer-platform.svc.ppay.me`. Ver [documentação oficial de teste pelo Dashboard](https://supabase.com/docs/guides/functions/quickstart-dashboard) e [autenticação PicPay](https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/authentication/).

## Checkpoint de diagnóstico (15/11/2026, após usuário informar "feito")

- A função no projeto GAIA está **ACTIVE, versão 12, verify_jwt=true**, com código revisado e sincronizado com GitHub. **O número da versão não confirma sucesso de autenticação**.
- Os últimos logs acessíveis pelo conector mostraram **11 eventos edge_logs**, mas **nenhum registro identificável de `OAUTH_CONFIRMED` ou `READ_ONLY_CONFIRMED`**; esses eventos podem não ser persistidos no formato anterior. Não considerar homologado sem resposta de teste.
- Agora a função emite exclusivamente `GAIA_CHARGEBACK_SAFE_RESULT:OAUTH_CONFIRMED`, `GAIA_CHARGEBACK_SAFE_RESULT:READ_ONLY_CONFIRMED`, `GAIA_CHARGEBACK_SAFE_RESULT:OAUTH_NOT_CONFIRMED` ou `GAIA_CHARGEBACK_SAFE_RESULT:PROVIDER_NOT_CONFIRMED` após autenticar a chave operacional. Não registra tokens, credenciais, cabeçalhos HTTP, payload de chargeback ou dados pessoais.
- Para produzir evidência verificável, rode o botão **Test** mais uma vez depois dessa atualização, primeiro `auth` e só se receber `OAUTH_CONFIRMED` teste `read`. Em seguida desative o probe no cofre (flag `false`). Uma consulta posterior aos logs do GAIA poderá identificar apenas a categoria do resultado.
- O serviço ainda não processa transações reais, não tem checkout público e não confere licenças pagas. Os projetos Flower não foram tocados; custo adicional não foi contratado.

## Correção do teste 400 BODY_NOT_ALLOWED (15/11/2026)

- A versão **14** de `gaia-chargeback-sandbox-probe` corrige a diferença entre `Request.body !== null` e um **corpo POST realmente vazio** no Test Dashboard. Agora aceita body sem bytes ou `{}`, até 16 bytes, e rejeita outros conteúdos. A verificação é feita somente **depois** de validar o segredo operacional. Não criou cobrança, defesa ou licença.
- **Na captura do operador**, `x-gaia-probe-action` estava em **Cabeçalhos**, mas `x-gaia-probe-key` estava em **Parâmetros de consulta**, que não são cabeçalhos HTTP. Remover totalmente o parâmetro e preencher a **segunda linha em Cabeçalhos**, com `x-gaia-probe-key` em Name e a nova chave operacional cadastrada no cofre em Value.
- Método `POST`; no corpo, apagar todo texto padrão como `{"name":"Functions"}`, deixar vazio ou `{}`. Selecionar JWT válido quando o painel solicitar. Resultado esperado: `200 OAUTH_CONFIRMED`, e somente depois teste de leitura `x-gaia-probe-action: read`.
- **A chave operacional apareceu em imagens na conversa. Deve ser rotacionada no Supabase** por uma string base64url nova e aleatória de **43 a 128 caracteres**, gerada localmente e mantida privada. Uma chave curta, mesmo que aceita pelo usuário, produzirá `503 DISABLED_NOT_CONFIGURED` porque o verificador rejeita a configuração fraca.
- Testes unitários da defesa de request body: **9/9**, incluindo POST sem stream, string vazia, `{}`, JSON de exemplo rejeitado, payload com token rejeitado, stream excessivo e várias mensagens vazias. Testes locais, não OAuth real.
- Código fonte e helper: `supabase/functions/gaia-chargeback-sandbox-probe/{index.ts,body-guard.mjs}` e `tests/security/gaia-probe-body.test.mjs`. Supabase versão 14 `ACTIVE`, `verify_jwt=true`.
- Se receber `403 ACCESS_DENIED`, rever a chave **sem a revelar**; se `503 DISABLED_NOT_CONFIGURED`, conferir o modo sandbox, flag e formato dos segredos; se `401`, conferir JWT do painel. Se `200 OAUTH_CONFIRMED`, o sandbox autenticou, sem pagamento.

## 2026-11-15 — Diagnóstico protegido do erro 503 (configurações)

Após múltiplos `503 DISABLED_NOT_CONFIGURED` no teste do Supabase, identificou-se que a função valida cinco condições conjuntamente, sem dizer qual falhou. Foi publicada a Edge Function **versão 21** no projeto exclusivo `GAIA-Licensing-Sandbox`, com `verify_jwt=true` e código sincronizado ao GitHub.

- `supabase/functions/gaia-chargeback-sandbox-probe/config-diagnostics.mjs` verifica apenas os formatos/flags dos cinco segredos e retorna seus **nomes**, nunca valores.
- Se alguma configuração falhar, a função mantém a mesma resposta pública `503 DISABLED_NOT_CONFIGURED`, mas grava uma mensagem administrativa `GAIA_PROBE_CONFIG_CHECK_FAIL:GAIA_...` nos Edge Function Logs. Não registra Client Secret, token, chave operacional, headers, payload ou identificadores de clientes.
- Se passar nas cinco verificações, continua exigindo JWT e `x-gaia-probe-key`, modo sandbox, `POST` sem corpo ou `{}`. Só então chama OAuth de sandbox.
- **Oito testes locais Node.js passaram** para valores corretos, flag desabilitada, modo inválido, chave curta, Client ID/Secret incorretos, falhas múltiplas e entrada malformada. Não houve autenticação real no PicPay.
- **Operação seguinte:** o proprietário deve executar **uma única vez** `POST` com `x-gaia-probe-action: auth` e chave longa no campo Headers (não Query Parameters), sem incluir segredos no chat. Depois consultar `Edge Functions > Logs` do GAIA ou pedir ao assistente para consultar o diagnóstico gerado. `503` significa configurações inválidas, `403` chave do header divergente, `502` falha OAuth/provedor, `200 OAUTH_CONFIRMED` sucesso.
- A chave operacional publicada em captura anterior foi exposta; **rotacioná-la no Supabase** e também no cabeçalho de teste. Ao terminar, retornar `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED=false`.
- Nenhum serviço pago, cobrança, emissão de licença ou modificação de Flower nesta mudança.

## 2026-11-15 22:37 BRT — diagnóstico do 503 obtido nos logs privados

O registro de função da versão 21 (2026-11-16T01:37:41.067Z) mostrou, **apenas com os nomes das variáveis e sem valores secretos**:

- `GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED`: diferente de `true`, provavelmente ainda desativada.
- `GAIA_CHARGEBACK_SANDBOX_PROBE_KEY`: ausente ou fora do padrão base64url de 43–128 caracteres. A chave curta que apareceu em capturas anteriores deve ser descartada e substituída.
- `GAIA_COMMERCE_MODE`, `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID` e `GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET`: passaram apenas na validação de *formato*, não na autenticação oficial.

**Ação do proprietário:** no Supabase do projeto GAIA, Edge Functions → Secrets, corrigir o flag para `true`, gerar e salvar uma nova chave operacional longa no mesmo nome, e usar a mesma chave em **Headers** (`x-gaia-probe-key`); `POST` sem corpo, `x-gaia-probe-action: auth`. Não passar valores pelo chat/GitHub. Após o teste, retornar flag para `false`.

Nenhum OAuth PicPay, chargeback real, transação, licença, contratação ou mudança nos projetos Flower foi confirmado nesta verificação.
