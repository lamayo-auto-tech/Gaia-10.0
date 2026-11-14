# Monetização Gaia — implementação em andamento

O usuário acrescentou a integração Stripe à tarefa do Windows/AWS, seguindo `prompt_monetizacao_gaia_stripe.pdf`. O documento é uma especificação do produto, não uma autorização para lançar cobranças live. Valor de acesso: **7990 centavos BRL**. **Decisão confirmada pelo usuário:** R$79,90 por mês para a versão web, incluindo ferramentas de gestão/publicação de anúncios. Unidade proposta: workspace; exibir antes do Checkout. Windows mantém uso local, sem assinatura nesta etapa.

## Matriz de decisão

| Cenário                                         | Tratamento                                                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Acesso79,90 e plano de anunciante independentes | Domínios separados; segundo produto fica em rascunho; não cobrar duas assinaturas implicitamente             |
| Acesso79,90 inclui ferramentas de anúncios      | Confirmado: uma assinatura inclui ferramentas; proposta de unidade por workspace, visível antes de contratar |
| Acesso comum e assinatura própria de anunciante | Estrutura configurável, sem ativação antes da decisão comercial                                              |
| Cobrança de verba de mídia                      | Fora do escopo inicial: verba continua paga aos provedores; sem carteira, saldo pré-pago, CPM ou repasses    |

O GAIA atual gerencia anúncios nas APIs externas; não tem inventário próprio ou mecanismo para prometer alcance. Stripe Connect não será introduzido. Nesta etapa a assinatura aplica-se à web por decisão explícita; a instalação local Windows é preservada. Chaves Stripe e segredo de webhook nunca entram no instalador.

## Arquitetura proposta

- SDK oficial `stripe23.1.0`, API `2026-10-28.endive`, fixados e documentados; versão validada no servidor. Checkout hospedado, Billing e Customer Portal. Nenhum campo de cartão no GAIA.
- Customer único por workspace/ambiente, operações persistidas/idempotentes e respostas incertas preservadas. Não confiar em preço, Customer ou Subscription recebidos do navegador.
- Webhook com corpo bruto/assinatura oficial, event ID único, fila durável PostgreSQL, tentativas/lease e reconciliação por API atual para tolerar eventos fora de ordem. Guardar referências mínimas, não payloads de cartão ou PII desnecessária.
- Entitlements verificados no servidor e reavaliados antes das escritas premium. Pausa, consulta de dados existentes e redução de exposição financeira continuam disponíveis após inadimplência/cancelamento. Cobrança não ativa nem aprova anúncio automaticamente.
- Nova migration0017 aditiva; atualizar readiness/contratos e compatibilidade de cópias/restauração, preservando prefixes históricos. Não apagar/reinicializar bases para fazer testes passarem.
- Painel Assinatura e Cobrança com estado, plano, periodicidade real do Price, histórico de faturas do Customer autorizado, Checkout/Portal e mensagens de pagamento pendente. Retorno de URL não concede direitos.
- AWS existente permanece CloudFront/ALB/ECS/RDS/EFS. Segredos Stripe no Secrets Manager, privilégio mínimo e parâmetros test separados. A composição M0 não é produto hospedado. Deploy real continua dependendo da conexão AWS.

Mudanças previstas: `server/src/modules/billing`, adaptador Stripe, composição `server/src/bootstrap/product.ts`, rotas HTTP/corpo bruto, `shared/contracts/openapi.yaml`, tela de cobrança, guards dos motores de anúncios, migration0017 e operação AWS. Testes de restauração precisam cobrir esse novo schema; snapshots não podem reativar direitos financeiros obsoletos sem reconciliação.

## Benefícios do acesso79,90 — proposta

| Benefício                    | Problema/entrega existente                                       | Limites e dependências                                                                                   | Concessão/remoção                                                                       |
| ---------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Publicação guiada            | Preparar e enviar hierarquias nos formatos nativos implementados | Conta/recursos válidos, aprovação, limites por conta e workspace; outros formatos/uploads não incluídos  | Assinatura confirmada para novas publicações; pausa preservada                          |
| Gestão financeira            | Retomar e aumentar orçamento com revisão e recibos               | Regras de variação/cooldown/reserva já existentes; sem promessa de resultado ou pausa externa automática | Revalidar assinatura antes de cada escrita; redução de gasto e pausa preservadas        |
| Automação existente          | L2 conforme política do proprietário e amostra mínima            | Chave IA do usuário, cotas explícitas, serviços externos cobrados pelo provedor                          | Bloquear novas ações premium após fim do direito; não reativar campanha automaticamente |
| Organização/equipe/histórico | Workspace com permissões, auditoria, campanhas e observações     | Limites comerciais adicionais precisam de aprovação; não anunciar uso ilimitado                          | Dados e acesso de segurança preservados; controles pagos aplicados no servidor          |

Não oferecer suporte prioritário/SLA, alcance, aprovação publicitária, selo de identidade ou features futuras no Checkout. Limites comerciais quantitativos e custos de operação ainda devem ser definidos antes de lançamento live; o estágio de teste não aprova esses valores.

## Planos de anunciante — somente proposta de estrutura

| Rascunho         | Público/caso                                               | Preço/periodicidade                                       | Recursos e limites propostos                                                                 | Fora do escopo/condições                                                                |
| ---------------- | ---------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Entrada          | Pessoa ou pequena empresa usando as ferramentas existentes | Recomenda-se incorporar ao acesso79,90; mensal confirmado | Um espaço, anúncios nos formatos implementados e revisão humana; quotas adicionais pendentes | Verba de mídia, resultados garantidos e uploads adicionais                              |
| Crescimento      | Equipe com maior volume operacional                        | A definir após medir custo; nenhum Price criado           | Proposta futura de maiores quotas/capacidade; somente disponibilizar o que for implementado  | Sem cobrança acumulada automática com acesso; upgrade/downgrade precisa regra explícita |
| Operação/agência | Múltiplas operações/clientes                               | A definir; sem valor aprovado                             | Separação de workspaces já existe; pacote comercial e limites agregados em proposta          | Serviços personalizados/SLA não incluídos sem capacidade confirmada                     |

Não há base de custos suficiente para inventar preços ou quantidades como oferta aprovada. Os rascunhos não aparecem como opções compráveis. Upgrade/downgrade deve atualizar direitos pelo Price aprovado e assinatura verificada, sem dupla assinatura. Cancelamento e transições live aguardam aprovação; testes exercitarão cancelamento imediato/fim do período e troca de Price autorizado/não autorizado.

## Métodos Brasil e privacidade

Primeiro fluxo recorrente: cartão no Checkout hospedado. A documentação atual informa que Pix Automático oferece recorrência em contas elegíveis fora do Brasil e não está disponível a empresas domiciliadas no Brasil; não habilitar para uma conta BR por suposição. Boleto não será apresentado como renovação automática. Fontes e hashes estão em FONTES-STRIPE.json.

PF/PJ será autodeclaração de perfil, sem selo ou prova de identidade. Não coletar CPF/CNPJ no GAIA sem finalidade confirmada; dados de cartão ficam no Stripe. Metadata contém somente IDs opacos de instalação/workspace/operação, sem CPF, e-mail ou dados bancários. Histórico/Portal só acessíveis pelo proprietário do workspace correspondente.

Faturamento Stripe não substitui emissão fiscal, contabilidade, termos, política de privacidade/LGPD ou moderação. Validação fiscal/jurídica e condições de cancelamento são decisões de lançamento, não funcionalidades presumidas.

## Decisões pendentes e fronteiras

1. Unidade comercial por workspace apresentada antes da contratação; preço mensal e ferramentas incluídas confirmados.
2. Preços/limites futuros de anunciante continuam rascunho; não há segunda assinatura.
3. Web confirmada nesta etapa; nunca colocar segredo Stripe no consumidor desktop.
4. Quotas/limites econômicos, cancelamento, tolerância, testes/trial, impostos e condições legais.
5. Habilitar conexões AWS/Stripe para staging e validação em Stripe test mode. As tags de plugins ainda não expuseram ferramentas ou identidade ao executor. Nenhuma cobrança live, Price live ou conta real foi usada.

Os testes automáticos utilizarão transportes controlados e assinatura de webhook do SDK oficial; serão identificados como tais. Pagamento em uma conta Stripe test, cartão de teste no Checkout e staging AWS exigem conexões disponíveis e evidência própria. Nenhum instalador será entregue antes de concluir a versão ampliada solicitada.
