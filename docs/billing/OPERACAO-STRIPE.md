# Operação da assinatura web GAIA

O modelo confirmado pelo usuário é **R$79,90 mensais**, incluindo ferramentas de gestão/publicação de anúncios, inicialmente apenas na web. O Checkout informa que a unidade comercial desta implementação é um espaço de trabalho. Mídia é paga diretamente às redes; não há carteira, repasse ou segunda assinatura de anunciante. Windows mantém uso local e não recebe chaves Stripe.

## Configuração do servidor

A integração usa `stripe23.1.0`, API `2026-10-28.endive`. As fontes e hashes estão em [FONTES-STRIPE.json](FONTES-STRIPE.json). Nessa API o pedido usa `allowed_payment_method_types: [card]` e `ui_mode: hosted_page`; `payment_method_types` é um campo da resposta. Adaptive Pricing, promoções e cálculo automático de impostos ficam desativados neste fluxo. Não presumir que um exemplo de API antiga continua válido.

| Variável                           | Valor/uso                                                                                                        |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `GAIA_BILLING_MODE`                | `disabled`, `test` ou `live`; padrão `disabled`                                                                  |
| `STRIPE_SECRET_KEY`                | Chave secreta/restrita do mesmo ambiente, injetada pelo Secrets Manager                                          |
| `STRIPE_WEBHOOK_SECRET`            | Segredo do endpoint desse ambiente, injetado pelo Secrets Manager                                                |
| `STRIPE_ACCESS_PRICE_ID`           | Price BRL ativo,7990 centavos, mensal, intervalo1, quantidade1/licensed/per_unit; Product ativo                  |
| `STRIPE_PORTAL_CONFIGURATION_ID`   | Configuração ativa com formas de pagamento, histórico e cancelamento habilitados; troca de assinatura desativada |
| `STRIPE_ACCESS_INTERVAL`           | `month`, decisão comercial confirmada                                                                            |
| `GAIA_ACCESS_INCLUDES_ADVERTISING` | `true`, decisão comercial confirmada                                                                             |
| `STRIPE_API_VERSION`               | `2026-10-28.endive`; versões diferentes exigem revisão do adaptador/SDK                                          |
| `STRIPE_ENTITLEMENT_FRESH_SECONDS` | 60..900; padrão300s, reconciliação periódica antes do vencimento                                                 |
| `GAIA_PUBLIC_ORIGIN`               | Origem HTTPS exata do produto, sem caminho/query/credenciais                                                     |
| `GAIA_BILLING_LIVE_APPROVED`       | Só `true` após aprovação explícita de ativação real; não foi autorizado/ativado nesta tarefa                     |

Web sem cobrança configurada permite cadastro/configuração/consulta, mas bloqueia novas campanhas e os recursos pagos. Desktop usa modo local sem assinatura. O valor comercial não vem do navegador: o adaptador verifica Price e resposta do Checkout, moeda, total e quantidade antes de devolver o link.

Entitlements de teste só liberam a instalação configurada em `test`; não se misturam ao modo `live`. Não anunciar essa instalação como faturamento real.

## AWS e segredo

Usar primeiro o deploy descrito em [operations-aws.md](../operations-aws.md), sem habilitar cobrança, para obter a origem HTTPS. Depois configurar o catálogo e o webhook **em modo Stripe test**. Chaves/segredo do endpoint ficam em um segredo existente no AWS Secrets Manager, com JSON contendo `secretKey` e `webhookSecret`. Usar a chave gerenciada padrão do Secrets Manager; KMS própria precisa de política adicional explícita e o script recusa presumir essa permissão.

O deploy aceita `--billing-mode test`, `--stripe-secret-arn`, `--stripe-price-id` e `--stripe-portal-configuration-id`, junto de `--region` e `--stack`. Esses argumentos são referências, nunca valores secretos. A identidade AWS é verificada antes de qualquer mutação; o segredo deve pertencer à mesma conta/região, estar ativo e ter o ARN esperado. O deploy chama `DescribeSecret`, não imprime nem baixa seu conteúdo.

O template recebe apenas o nome de recurso e sufixo extraídos do ARN validado, constrói o ARN exato com conta/região da stack e concede `GetSecretValue` somente a esse segredo. ECS injeta os dois campos. A tarefa de migração não recebe Stripe nem permissão para esse segredo. Atualizar sem opções de cobrança preserva parâmetros já existentes; `--billing-mode disabled` é uma alteração explícita. Desabilitar Stripe na web bloqueia recursos pagos, não cria acesso gratuito.

A arquitetura atual usa HTTPS entre cliente e CloudFront; o trecho CloudFront→ALB utiliza HTTP restrito à rede de origem/segredo, conforme [operations-aws.md](../operations-aws.md). Não declarar TLS de ponta a ponta. O desenho e as condições de lançamento precisam ser revistos antes da ativação comercial.

Nenhum recurso foi criado nesta sessão: AWS Core/Stripe foram indicados, mas não expuseram ferramentas nem uma identidade conectada. Não enviar credenciais pelo chat ou colocá-las no repositório.

## Webhook e autorização

Endpoint: `POST /api/v1/webhooks/stripe`, corpo JSON **bruto** até256KiB, header `Stripe-Signature`, assinatura HMAC verificada pelo SDK oficial, tolerância300s, ambiente correto e sem Connect. O caminho está antes do parser JSON e da exigência de Origin do navegador. Na AWS, CloudFront encaminha headers/corpo e acrescenta a autenticação do origin. Não permitir acesso direto ao ALB.

Eventos tratados: `checkout.session.completed/async_payment_succeeded/async_payment_failed`; `customer.created/updated/deleted`; `customer.subscription.created/updated/deleted/paused/resumed`; `invoice.paid/payment_succeeded/payment_failed/payment_action_required/finalization_failed`; `invoice_payment.paid`; `charge.refunded`; `refund.created/updated/failed`; `charge.dispute.created/updated/closed`. Tipos sem uso são reconhecidos sem conceder acesso. Eventos conhecidos só recebem200 após persistência durável.

O inbox guarda ID/tipo/referências/fingerprint, sem payload bruto. O histórico imutável registra confirmação de intenção, mudança de perfil, abertura do Portal e alterações/erros de reconciliação, sem URL de sessão, corpo de evento ou dados pessoais de cobrança. ID repetido é idempotente e não rebaixa novamente uma conta já reconciliada; reutilização contraditória é rejeitada. O evento serve para localizar a conta e invalidar o cache. Nenhum status financeiro do corpo concede acesso. Worker consulta Customer, todas as assinaturas relevantes, fatura atual, linhas do período e InvoicePayments/PaymentIntent/Charge. Uma notificação antiga não sobrepõe o estado atual do Stripe.

A assinatura precisa estar ativa, com Price aprovado, período ainda válido e pagamento capturado/líquido suficiente para7990. Faturas de outro período, marcação offline como paga, valores/quantidades inesperados, testes/trial sem pagamento, plano desconhecido e múltiplas assinaturas em andamento não concedem acesso. SCA fica pendente até confirmação. Cancelamento no fim do período preserva o acesso até a expiração do período pago; cancelamento imediato revoga novas ações. Não há tolerância/trial comercial aprovado. Reembolso que reduza os fundos confirmados abaixo do valor de acesso revoga; contestação aberta/perdida bloqueia até resolução. Uma contestação encerrada favoravelmente pode restaurar o direito após reconciliação, sem retomar anúncios automaticamente.

Um pagamento pendente de atualização pode preservar apenas o período anterior efetivamente pago, cuja fatura é novamente consultada. Novos planos/upgrade/downgrade não são vendidos: preços futuros continuam em rascunho. Uma troca externa para Price desconhecido bloqueia o direito até voltar a um Price aprovado e confirmado; nunca cria outra assinatura automaticamente.

## Idempotência, falhas e restauração

Migration0017 adiciona instalação/contas/operações/inbox/histórico imutável, com RLS forçado e acesso financeiro pelo backend `gaia_auth`. `gaia_app` não pode alterar tabelas financeiras e só lê uma projeção vinculada ao tenant. Checkout, Portal, perfil e faturas exigem proprietário e sessão ativa; demais membros podem consultar apenas o estado do acesso. APIs autenticadas de mutação exigem a origem exata. Operações que acessam o Stripe e pedidos de reconciliação têm limite por usuário/espaço; leituras de estado não fazem chamadas ao provedor.

Customer e Checkout persistem intenção, hash de parâmetros, chave, lease e recibo antes das leituras posteriores. ACK perdido não provoca criação substituta: repetir usa exatamente a mesma chave/corpo dentro de23h (margem abaixo das24h mínimas de retenção Stripe). Passado esse prazo sem recibo, exigir conferência. A reconciliação pode recuperar Customer por metadados exatos que correspondam à intenção persistida. Não correlacionar clientes por e-mail.

Antes de criar Customer, consultar listagens atuais pelos IDs opacos da instalação/workspace. Um snapshot restaurado que tenha perdido a intenção, mas tenha Customer remoto, bloqueia nova contratação para conferência. A consulta tem limite de1000 Customers e falha explicitamente se a listagem não estiver completa; não usar Search eventualmente consistente para provar ausência. O mesmo cuidado se aplica a listas de assinaturas/pagamentos. Evoluir essa estratégia antes de ultrapassar a capacidade documentada.

Reinício web muda epoch e invalida o cache até nova reconciliação. Geração e lease impedem que uma leitura iniciada antes de um evento aplique uma visão antiga. Frescor expirado ou Stripe indisponível bloqueia novas ações pagas. Pausa, consulta e redução manual de orçamento continuam disponíveis; publicação, retomada, aumentos, novas campanhas e novas solicitações de IA exigem direito. Nenhuma alteração de cobrança libera os limites financeiros ou aprova publicação.

Backups portáteis aceitam ledger exato atual e prefixes7..16 reconhecidos; restauração invalida snapshots financeiros e sessões, preserva recibos/intenções e não substitui a base original. Não restaurar um backup antigo como mecanismo de reativação de pagamento. Para uma recuperação web/RDS, reconciliar a conta Stripe e conferir intenções antes de permitir contratação; não apagar registros incertos. Rollback de código anterior a0017 não reconhece o schema novo: preservar snapshot pré-migração e usar procedimento de recuperação isolado, sem remover tabelas/dados para mascarar drift.

## Endpoints do painel

Todos sob `/api/v1/workspaces/{workspaceId}/billing`: `GET /` (estado), `POST /checkout`, `POST /portal`, `POST /sync`, `GET /invoices`, `GET /profile`, `PUT /profile`. Checkout/Portal usam `Idempotency-Key` UUID. Checkout/Portal/Sync recebem objeto vazio; não aceitam Price, Customer ou Subscription do cliente. Perfil só aceita `personType: individual|company`, autodeclarado e sem verificação legal. Histórico retorna no máximo20 faturas desse Customer autorizado, com link HTTPS hospedado; histórico completo no Portal. URLs de retorno nunca concedem direitos.

## Verificação e roteiro manual pendente

Os testes automáticos exercitam o SDK/assinatura oficiais com transporte controlado, PostgreSQL real, servidor compilado e Chromium. Isso **não equivale** a um pagamento numa conta Stripe test ou a staging AWS.

| Cenário obrigatório                                                  | Evidência automatizada                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Não pagante tenta recurso pago; pausa/redução preservadas            | `billing.test.mjs`: guard de criação/revisão/execução nativa        |
| Checkout Price/mês/7990 corretos e retorno antes/depois do webhook   | `billing.test.mjs`, `billing-ui.test.mjs`                           |
| Assinatura inválida, payload alterado, evento repetido/fora de ordem | `stripe-gateway.test.mjs`, `billing.test.mjs`                       |
| Pago, atraso/falha/pendência/SCA e indisponibilidade                 | `stripe-gateway.test.mjs`, `billing.test.mjs`                       |
| Cancelamento imediato/fim do período e Price desconhecido            | `billing.test.mjs`, `stripe-gateway.test.mjs`                       |
| Isolamento/owner, input malicioso, erro sem vazar mensagem/PII       | `billing-ui.test.mjs`, `stripe-gateway.test.mjs`                    |
| Cálculos inteiros, período/frescor/epoch e recuperação               | `billing.test.mjs`, `native-recovery.test.mjs`, `recovery.test.mjs` |
| Desktop/mobile, acessibilidade e links hospedados                    | `billing-ui.test.mjs`                                               |

Para o ensaio real, usar **exclusivamente sandbox/test mode** da conta Stripe conectada e implantação AWS de staging. Criar Product/Price mensal BRL7990 e configuração de Portal compatível; configurar o webhook acima com API2026-10-28.endive e os eventos listados. Completar Checkout com cartão oficial de teste4242424242424242, validade futura e CVC de teste, somente na página Stripe; depois exercitar recusa/3DS com os cartões oficiais da [documentação de testes](https://docs.stripe.com/testing). Nunca usar cartão real. Testar retorno antes do webhook, reenvio, renovação, cancelamentos, reembolso e disputa em teste. Conferir o estado persistido e tentativa de publicação sem executar gasto real de anúncio. Registrar IDs/estado/códigos de erro, não dados de cartão, chaves ou payload completo.

Esse roteiro de sandbox e staging **ainda não foi executado** por falta das conexões. Antes de live, revisar condições de cancelamento, limites econômicos/capacidade, impostos/emissão fiscal, termos, privacidade/LGPD e moderação; a integração não substitui essas decisões. O PDF pede explicitamente: “não criar nem ativar preços comerciais em produção sem aprovação explícita”. Nenhuma ativação live está sendo solicitada ou feita antes desse ensaio.
