# GAIA: checkout PicPay sem cadastro comercial separado

**17/11/2026 · implementação técnica em desenvolvimento, bloqueada para cobrança pública.**

## Experiência solicitada

O cliente já usa o GAIA Free. Na seção de planos, escolhe Starter (R$ 39,90), Pro (R$ 79,90) ou Studio (R$ 159,90), informa apenas dados do comprador que a API PicPay exige (nome, sobrenome, CPF), aceita os termos e clica **Prosseguir para o PicPay**. Não há senha nem conta comercial a criar. O PicPay abre em navegador externo, oferecendo as modalidades efetivamente habilitadas pelo provedor. O GAIA só libera o Premium quando receber e validar o pagamento e o vínculo/licença do dispositivo.

## Implementado no branch feature/gaia-0.7-reconstrucao

- `client/src/features/PlanBenefits.tsx` substitui a antiga tela de cadastro por `GuestWalletCheckout`, selecionando diretamente o plano escolhido.
- `client/src/features/GuestWalletCheckout.tsx` exibe somente plano, dados de comprador, aceitação dos termos e link PicPay; bloqueia nova cobrança com pedido aberto.
- `client/src/features/guestWalletSession.ts` solicita sessão anônima autenticada do Supabase somente ao iniciar compra, **sem e-mail comercial nem senha**; mantém token de acesso em memória e refresh token cifrado por IPC.
- `desktop/guest-wallet-session.mjs`, `desktop/main.mjs`, `desktop/preload.cjs` gravam refresh token em arquivo binário protegido por Electron safeStorage/DPAPI no perfil do Windows. Não usa localStorage para tokens.
- `supabase/functions/gaia-wallet-live-gateway/index.ts` expõe rotas `guest-enroll`, `guest-subscription`, `guest-checkout`, `guest-reconcile`, `guest-pending-checkout` com identidade Supabase assinada, membership verificada e controle de ordem já existente, idempotência e verificação independente do PicPay. Não foram criadas rotas públicas que aceitam pagamentos sem identidade.
- Feature flag **`GAIA_WALLET_GUEST_CHECKOUT_ENABLED`**: precisa ser explicitamente `true` no servidor; o padrão é DESATIVADO. A página verifica `/health` antes de criar um usuário anônimo ou pagamento.
- O cliente mantém a possibilidade de consultar o pedido sem repetir POST de cobrança.

## Não realizar limpeza financeira indiscriminada

A consulta de auditoria encontrou **3 pedidos `uncertain` sem observação de provedor e 1 `expired` com observações autenticadas**. Apagar esses pedidos diretamente do Supabase NÃO os cancela no PicPay e pode ocultar cobrança, fraude, reembolso ou disputa.

Procedimento permitido:
1. Consultar GET status e detalhes de cada referência pelo PicPay com credenciais atuais.
2. Comparar referência, quantia e estado em ambas as consultas; guardar status de reconciliação.
3. Se o provedor confirmar expiração, executar transição auditável existente `reconcile`; se 404 ou situação não conclusiva, manter `uncertain` e abrir análise com PicPay.
4. O aplicativo não deve gerar uma segunda cobrança para a mesma identidade e um pedido aberto.
5. Não alterar para `paid` nem liberar entitlement por SQL manual.

## Bloqueios para ativação de cobrança sem cadastro

1. **Supabase Auth → Providers → Anonymous** precisa estar habilitado pelo responsável. Ainda não foi confirmado e não foi alterado por esta implementação.
2. Configurar proteção antiabuso de cadastro anônimo, preferencialmente CAPTCHA (Turnstile ou hCaptcha) e limites de requisições por comprador, IP e dispositivo. A flag deve continuar desligada até isso ser comprovado.
3. **Recuperação após reinstalação**: DPAPI guarda a sessão no mesmo perfil Windows, mas não resolve a perda do perfil ou troca de máquina. É necessário concluir recuperação com prova de posse de chave TPM atestada ou e-mail OTP verificado, sem criar senha comercial.
4. Homologar fluxo real de consentimento → PicPay → webhook autenticado com x-seller-token → confirmação independente do valor/status → entitlement → inscrição de dispositivo → licença assinada, com teste de pagamento/reversão autorizado.
5. Validar funcionalmente em Windows 11, antivírus/SmartScreen e sem credenciais privadas incorporadas ao executável.
6. Testar que as contas comerciais antigas permanecem recuperáveis, sem perder direitos por migração.

**Não publicar este branch como checkout comercial homologado até atender a todos os bloqueios.** A versão anterior do site fica publicamente disponível enquanto esta implementação é testada.
