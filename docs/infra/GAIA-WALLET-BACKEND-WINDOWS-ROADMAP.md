# GAIA Wallet: backend e empacotamento Windows

Estado: desenvolvimento, sem homologação; checkpoints técnicos de 16/11/2026.

## Backend implementado, inativo
- `wallet-provider.mjs`: OAuth e consulta autenticada `GET /ecommerce/v2/payments/{referenceId}/status`; nunca cria uma compra, captura, estorna ou renova.
- `wallet-guard.mjs`: autenticação `x-seller-token` e validação estrita de `referenceId` e `authorizationId`; callback NÃO é prova de pagamento.
- `wallet-storage.mjs`: fila persistente no PostgreSQL, deduplicação, reabertura de eventos repetidos, bloqueio concorrente, retries, recuperação após reinício, tratamento de estornos e chargebacks.
- `wallet-workflow.mjs`: caminho de callback -> fila -> leitura bancária -> estado interno. Nunca emite licenças diretamente.
- `service.mjs`: rota `POST /v1/webhooks/picpay-wallet`, responde `503` quando desabilitada. HTTPS e endereço público não foram implantados.
- `start.mjs`: carregamento de credenciais do ambiente servidor e worker (15 s), somente se os dois bloqueios explícitos permitirem. O modo padrão não executa o worker.
- `wallet-schema.sql`: migração de pedidos e eventos. Duas tabelas já provisionadas no banco exclusivo Supabase `GAIA-Licensing-Sandbox`, não nos projetos Flower; RLS e revogação de acesso público habilitados.

## Bloqueios comerciais intencionais
- `GAIA_WALLET_CALLBACK_ENABLED=false` e `GAIA_WALLET_LIVE_APPROVED=false` por padrão.
- Os segredos PicPay cadastrados pelo usuário em Supabase **não são automaticamente passados** para um processo Node executado fora do Supabase. O serviço Node exige injeção pelo gerenciador de segredos da sua hospedagem; não copiar valores para arquivos versionados.
- A Carteira E-commerce utiliza endpoint de produção para autenticação/status. Nenhuma autenticação real foi confirmada. A documentação não apresenta sandbox transacional isolado nessa modalidade.
- Falta registro backend de pedido associado a comprador autenticado, criação de pagamento Wallet, vinculação da titularidade da licença, emissão de licença Wallet, interface de checkout e plano de cancelamento/reembolso. Não permitir compra real antes disso.
- Callback real requer HTTPS público com URL provisionada no pedido, logging minimizado, rate limits, deploy, acesso protegido ao banco, worker e monitoramento.

## Caminho de empacotamento
1. Manter `client/src/features/PlanBenefits.tsx` com Free/Starter/Pro/Studio **apenas no GAIA desktop** e botões de pagamento desabilitados. Valores mensais propostos, não venda ativa.
2. Concluir vínculo de licenças ao usuário/dispositivo e a migração do banco sem quebrar o instalador 1.4.0 existente.
3. Integrar contrato cliente-licenças no executável com permissões, atualização segura e tratamento offline.
4. Por último: testes unitários, integração, autenticação real, callback duplicado/atrasado, reversões, migração, Windows e instalador. Não avançar para venda se falharem.
5. Gerar **novo instalador com número de versão novo** somente após testes, assinar digitalmente se possível, validar o hash SHA-256 e testar instalação/upgrade/desinstalação.
6. Publicar **arquivo instalador real** em hospedagem pública adequada e ligar o botão de download do site Wix ao binário. Nunca expor link de repositório privado como download público.

## Estado de entrega
- Código e banco preparados: SIM.
- Protocolo integrado ao servidor Node atrás de flags: SIM.
- Endpoint publicamente implantado: NÃO.
- Pagamento confirmado por API PicPay: NÃO.
- Compra, ativação de licença paga e renovação automática: NÃO.
- Pacote Windows novo compilado: NÃO.
- Testes de execução da implementação recente: PENDENTES (fase final solicitada pelo usuário).

Fontes:
- https://developers-business.picpay.com/wallet/checkout/authentication
- https://developers-business.picpay.com/wallet/checkout/guides/notifications
- https://developers-business.picpay.com/wallet/checkout/guides/order-status

## Checkpoint 2026-11-16 (etapa seguinte, testes reservados para o fim)
- Corrigido erro de texto literal de quebra de linha em `services/licensing/start.mjs`, que impediria o parsing do Node.
- Foi encontrado um risco de liberação indevida: a API de status Wallet traz status, sem dados de pagador/valor. A conciliação agora classifica `paid` como **needs_review**, nunca como `paid` interno. O storage recusa a transição `verify_order_binding` até existir verificador independente de valor/comprador e registro de intenção vinculada. Nenhuma licença Wallet é emitida.
- Adicionado `wallet-order-intent.mjs`: criação de intenção (SEM POST financeiro) somente a partir de usuário e tenant previamente autenticados pelo backend, preço fixo no catálogo, referência aleatória, período mensal com correção de fim de mês e persistência antes de eventual integração real.
- Novo campo `buyer_id` na tabela privada `gaia_licensing.wallet_orders` por migração Supabase isolada, e fonte `wallet-schema.sql` espelhada. O servidor recusa ordens sem comprador identificado e montantes divergentes do catálogo.
- **Não executados testes de fluxo ou integração**, conforme solicitação do proprietário. As migrações aplicadas foram apenas conferidas estruturalmente. O próximo `.exe` depende de conclusão do contrato de checkout + autenticação do comprador + validação de titular/valor e então de testes de ponta a ponta.
- Observação: `buyer_id` ainda pode ser nulo no esquema por compatibilidade com registros antigos; a API privada `registerOrder` exige buyerId. Endurecer NOT NULL após migração de dados/homologação.
- Estado do comércio continua bloqueado por padrão, sem webhook público e sem cobrança real. Não anunciar pagamento ou licença concluídos.

## Checkpoint de implementação: checkout, ativação e controles (16/11/2026)
- Criados `wallet-create-payment.mjs` e `wallet-checkout.mjs`: adaptador de criação de intenção PicPay em backend privado, persistência antes do POST e sem repetição automática em resultado ambíguo. A modalidade utiliza endpoint de produção; **nenhuma requisição externa foi disparada por estes commits**.
- Estado de criação persistido em `wallet_orders`: `creating`, `uncertain`, `pending`, `create_attempted_at`, `provider_intent_created_at`, `payment_url`.
- Adicionado `wallet-license.mjs` com assinatura Ed25519 do GAIA Windows e vínculo por `tenant_id`, `buyer_id`, `device_id`. Somente entra em ação se o registro estiver `paid` e tiver `binding_verified_at`, campo que permanece nulo até conciliação financeira independente.
- O status da API Wallet, isoladamente, **não contém valor/identidade do comprador**. A regra atual conserva `paid` externo como `needs_review`, sem marcar o pedido internamente pago ou emitir licença. A emissão **ainda não está operacional**, aguardando implementação e homologação do vínculo financeiro com a intenção gerada pelo servidor.
- Rotas inativas no serviço Node: `POST /v1/wallet/checkout` e `POST /v1/wallet/license`, exigem módulos de negócio e função `verifyBuyer` previamente configurados, que **ainda não foram conectados**; retorno padrão 503. Nunca aceitar identidade de usuário fornecida diretamente no JSON.
- Três conjuntos de testes JS adicionados no branch (`wallet-guard`, `wallet-checkout`, `wallet-license`). **Não há confirmação de execução automática destes novos testes no GitHub Actions nem artefato instalador novo**. A conferência do banco via SQL constatou duas tabelas da Carteira com RLS habilitado.
- Pré-requisitos finais para versão comercial: verificador real de usuário/tenant, transações de pagamento ligadas ao pedido, conciliação independente de valor e titular, webhook HTTPS, credenciais no runtime, testes funcionais e assinatura/empacotamento Windows.
