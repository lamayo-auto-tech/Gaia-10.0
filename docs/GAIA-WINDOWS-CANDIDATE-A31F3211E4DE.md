# GAIA Windows Candidate a31f3211e4de — verificação PicPay sem cobranças

Data 17/11/2026. Estado: **publicado para avaliação, NÃO homologado comercialmente**.

## Integridade e download

- Commit compilado: [a31f3211e4de6ebce3e6bbeb2023c109a7dae46e](https://github.com/keday49c/Gaia-10.0/commit/a31f3211e4de6ebce3e6bbeb2023c109a7dae46e).
- Executável: `gaia-1.4.0-candidate-a31f3211e4de-windows-x64.exe`.
- Tamanho: **156886870 bytes**.
- SHA-256 confirmado pelo Render: **804795cf74e931e75b433caaca0302bc72bfed948234dab155560c59bca8d19f**.
- [Download direto pelo Render](https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-a31f3211e4de-windows-x64.exe).
- [Site Wix atualizado](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/).
- Deploy Render: **dep-dbucp5vf3r2c73am7ohg**, status LIVE, saída NSIS com hash e tamanho conferidos pelo processo de publicação.
- Runtime Windows 11 **ainda precisa de teste nativo**. Sem assinatura digital Authenticode, ainda não anexado como asset binário do GitHub Releases.

## Diagnóstico novo

Na tela Conta de assinatura GAIA, o botão **Testar conexão PicPay (sem cobrança)** executa o endpoint autenticado `GET /v1/wallet/connection-test`. O backend Supabase **gaia-wallet-live-gateway v11** troca o OAuth usando as credenciais atuais, sem usar token antigo em cache, e depois realiza apenas dois GET de um pedido previamente existente que pertence ao mesmo comprador e tenant. Não cria outra cobrança, não altera pedidos, não ativa Premium, não devolve segredos nem dados pessoais. Atestação de hardware, webhook `x-seller-token` e liquidação real NÃO são testados aqui.

- `WALLET_API_READ_CONFIRMED`: OAuth e ambas as consultas GET obtiveram HTTP 200. Não significa pagamento aprovado.
- `WALLET_OAUTH_NOT_CONFIRMED`: OAuth falhou com as credenciais atuais.
- `WALLET_API_ACCESS_DENIED`: OAuth funcionou, mas o PicPay negou leitura (HTTP 401/403).
- `WALLET_OLD_REFERENCE_NOT_VISIBLE`: OAuth funcionou, mas pedido anterior não foi encontrado (404); **não** desbloqueia novas cobranças automaticamente.
- `WALLET_OAUTH_CONFIRMED_NO_ORDER`: OAuth funcionou, nenhum pedido antigo para verificar leitura.
- `DIAGNOSTIC_RATE_LIMIT`: repetir após 60 segundos.

[Guia detalhado e avaliação da rotação](infra/GAIA-WALLET-ROTATION-DIAGNOSTIC-20261117.md)

## Como testar com segurança no Windows

1. Fechar a instância antiga GAIA, baixar o Candidate e conferir SHA-256 com PowerShell:
   ```powershell
   $file=Join-Path $env:USERPROFILE "Downloads\gaia-1.4.0-candidate-a31f3211e4de-windows-x64.exe"
   (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
   ```
2. Instalar, entrar na conta comercial existente (e-mail confirmado) e abrir a tela de planos.
3. Clicar **uma vez** em **Testar conexão PicPay (sem cobrança)**.
4. Guardar apenas a mensagem/código retornado, sem capturar CPF, tokens ou dados bancários.
5. Não clicar em "Prosseguir para o PicPay" ou criar pedido enquanto existirem pedidos `uncertain`.
6. Corrigir a autenticação/permissão (se necessária) e reconciliar pedidos incertos **antes** da homologação do pagamento real.

## Pendências comerciais

- Credenciais trocadas no Supabase precisam de chamada real autorizada para comprovar OAuth e autorização da Carteira.
- Dois pedidos antigos continuam incertos. Pagamento, callback, repasse, estorno e assinatura não estão homologados.
- Licença vinculada a dispositivo TPM exige atestação de hardware confiável, inscrição, assinatura de desafio e testes em Windows real. **Nenhuma licença pode ser emitida ou acesso Premium liberado por simulação**.
- O teste automatizado de compilação/UX não substitui teste de integração PicPay real.
