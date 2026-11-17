# GAIA Windows Candidate e15fe3a049e0 — diagnóstico PicPay 403

**Data:** 17/11/2026. **Status:** instalador publicado para avaliação; pagamentos e licença de dispositivo ainda não homologados.

- Source build commit: [e15fe3a049e0dd23955522ac64c8086e054d198f](https://github.com/keday49c/Gaia-10.0/commit/e15fe3a049e0dd23955522ac64c8086e054d198f).
- Arquivo: **gaia-1.4.0-candidate-e15fe3a049e0-windows-x64.exe**.
- Tamanho: **156886812 bytes**.
- SHA-256 confirmado no processo de publicação: **26ef7348bfbd9c207dcab20ef457c754b0d46c735e67ef5f82c33fc554bb23a6**.
- [Baixar instalador Candidate Windows x64](https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-e15fe3a049e0-windows-x64.exe).
- [Site Wix atualizado](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/).
- [Build Render](https://dashboard.render.com/static/srv-dbtorm15efls73cjp8dg): dep-dbubg0vf3r2c73aiifb0, estado LIVE, compilação cruzada Linux → Windows, hash verificado.
- [Incidente de cobrança PicPay 403 e caminhos de correção](docs/infra/GAIA-PICPAY-WALLET-403-20261117.md).
- O executável está hospedado no Render; o GitHub contém código, manifesto e link, **não** o asset binário no Releases.
- Sem Authenticode, sem homologação Windows 11 desta compilação e sem integração PicPay paga de ponta a ponta.

## Alteração

A função Supabase gaia-wallet-live-gateway v7 classifica uma resposta 401/403 da consulta autenticada do PicPay como PROVIDER_AUTHORIZATION_DENIED, sem promover pedidos incertos a pagos ou criar outra cobrança. A UI exibe a causa com uma orientação para suporte GAIA e mantém o botão de checkout bloqueado enquanto houver pedido pendente sem confirmação.

## Estado observado

- No GAIA, o cliente vê "Pedido em conferência", botão PicPay desativado e Free disponível.
- Banco do Supabase: dois pedidos Starter uncertain, sem link de pagamento; nenhum entitlement pago e nenhum dispositivo atestado.
- PicPay retornou HTTP 403 em ambas as consultas do pedido às 20:13-20:14 UTC.
- Isso **não** comprova erro do executável instalado nem pagamento realizado. Pode ser falta de acesso da conta comercial à API ou impossibilidade de consultar os pedidos dessa credencial.
- **Não** liberar o botão à força, apagar orders, reprocessar checkout ou emitir licenças sem reconciliação autenticada e validação humana.
- Conferir no Painel Lojista PicPay a ativação da modalidade Carteira PicPay Ecommerce (API direta) e a correspondência das credenciais do servidor. Se confirmado, escalar GET 403 ao suporte PicPay.

## Critérios de aceite ainda pendentes

1. API PicPay Wallet autorizar consulta segura de pedidos existentes; reconciliar referências incertas;
2. Pedido novo autorizado gerar paymentUrl real; pagamento consciente de teste com opção de reversão;
3. Callback validado com x-seller-token; status e detalhes do PicPay concordarem em referência, valor, estado e estornos;
4. Liberar entitlement pelo período contratado somente após pagamento verificado e garantir idempotência;
5. Atestar chave não exportável de hardware TPM, vincular dispositivo ao comprador, assinar licença e testar reinicialização/transferência/revogação em Windows real;
6. Homologar instalação nativa em Windows 11 limpo e assinatura Authenticode;
7. Validar publicação e métricas das contas de anúncios autorizadas, separadamente.

**O PicPay Wallet não oferece sandbox equivalente para testes completos; testes transacionais exigem planejamento em ambiente real com autorização do responsável.** Este pacote é apenas Candidate de avaliação.
