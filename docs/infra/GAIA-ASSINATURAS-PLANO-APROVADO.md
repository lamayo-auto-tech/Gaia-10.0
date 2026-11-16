# GAIA Windows — especificação aprovada de contas, assinaturas e dispositivos

**Decisão do proprietário em 16/11/2026:** seguir o plano completo de autenticação e assinaturas do GAIA, com **um computador autorizado por assinatura em TODOS os planos pagos**. Esta especificação tem precedência sobre sugestões anteriores de limites diferentes por plano.

## Jornada do cliente
1. Site GAIA apresenta o produto e oferece download do **arquivo executável real**; não publica chaves, dados de pagamento ou um link de repositório privado como download público.
2. Dentro do GAIA Windows, cliente cria conta com nome, e-mail e senha e confirma e-mail por código/link seguro; login, logout, recuperação e renovação de sessão via Supabase Auth do projeto dedicado do GAIA (sem alterar projetos Flower). Recursos de conta dependem de implementação e verificação.
3. Conta autenticada escolhe Free, Starter, Pro ou Studio na **interface desktop**. Catálogo e preços são definidos no servidor. Free mantém o acesso local previsto para essa versão.
4. Checkout do PicPay inicia apenas após confirmação da titularidade e da intenção financeira no backend seguro; credenciais ficam exclusivamente do lado servidor. O backend persiste a referência de cada tentativa antes de chamar o PicPay.
5. Callback recebido é autenticado e enfileirado; o backend consulta o banco e o PicPay e concilia referência, comprador, montante, moeda, período e transação. Não liberar licença por callback ou `status=paid` isolado.
6. A licença Ed25519 é vinculada ao usuário/empresa, assinatura e **único dispositivo autorizado**. Renovação ou upgrade conserva o dispositivo registrado; bloquear segundo computador. Uso offline limitado pelo token de até 72 horas, sem garantia de revogação imediata fora da rede.
7. Área **Minha assinatura** mostrará plano, vencimento, status, dispositivo registrado, opção de cancelar renovação (quando recorrência estiver disponível), histórico resumido e solicitação de troca de computador. Dados financeiros sensíveis não são expostos ao desktop.
8. Troca de máquina deve exigir nova autenticação e autorização do titular, auditoria do evento e revogação/revinculação atômica no backend. Não permitir que o cliente altere o identificador livremente nem que duas máquinas permaneçam autorizadas ao mesmo tempo. Definir política de frequência/antifraude antes da produção.
9. Não habilitar plano pago nem limitar funções locais existentes antes da migração e homologação, política de cancelamento/estorno e aprovação explícita da operação comercial.

## Política de dispositivos
- Starter: 1 computador.
- Pro: 1 computador.
- Studio: 1 computador.
- Free: sem licença comercial paga; manter comportamento local atual até definição e migração.
- Um registro `gaia_licensing.wallet_device_bindings` por `tenant_id` e vínculo de `wallet_orders.device_id` impedem substituição silenciosa ou ativação concorrente de novos computadores.
- Regra comercial: a assinatura de um espaço de trabalho dá direito a **um único computador** mesmo com renovação, upgrade ou múltiplos pedidos.

## Código já preparado
- `services/licensing/wallet-storage.mjs`: operação transacional de vínculo de dispositivo e bloqueio de troca automática.
- `services/licensing/wallet-license.mjs`: emissão Ed25519 somente para compra verificada e dispositivo vinculado.
- `services/licensing/wallet-checkout.mjs`: orquestração de compra bloqueada por padrão, com identidade autenticada exigida.
- `client/src/features/PlanBenefits.tsx`: divulgação da política no GAIA desktop; botões de compra ainda desabilitados.
- Banco Supabase `GAIA-Licensing-Sandbox`: tabela `gaia_licensing.wallet_device_bindings` criada, acesso público revogado e RLS ativado. Migração versionada em `services/licensing/wallet-schema.sql`.

## Dependências ainda pendentes
- Supabase Auth cadastrado/configurado com redirect/deep-link e verificação de e-mail; implementação completa de telas e recuperações do GAIA Windows.
- Middleware backend `verifyBuyer` com validação real de JWT/usuário e associação autorizada a tenant.
- Protocolo de dispositivo estável e privacidade, rotina de troca autorizada com auditoria.
- Conciliação financeira independente de valor/comprador PicPay para liberar `binding_verified_at`; nunca marcar pedido pago com base só em status.
- Gateway HTTPS público, revisão contratual das modalidades de pagamento e da recorrência, gerenciamento de segredos e monitoramento.
- UI Minha assinatura, recuperação, troca de plano e cancelamento.
- Testes locais/CI de autenticação, licenciamento, concorrência, migração, instalação e upgrade.
- Geração de novo instalador Windows assinado/validado e publicação pública do arquivo EXE no site.

**Situação comercial:** nenhuma licença paga ou cobrança real foi ativada; instalador estável 1.4.0 permanece preservado. Esta é a decisão de produto e não comprova homologação de produção.
