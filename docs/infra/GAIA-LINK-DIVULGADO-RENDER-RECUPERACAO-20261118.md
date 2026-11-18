# GAIA | Recuperação do link divulgado e canal permanente de downloads
Data: 18/11/2026. Branch: `fix/gaia-provider-foundation-20261118`.

## Endereços: preservar, não trocar

1. **Render original, já divulgado:** `https://gaia-candidate-installer-preview.onrender.com/`. Serviço `srv-dbtorm15efls73cjp8dg`. O endereço foi criado em 16/11/2026 e não deve ser excluído nem receber versão falsa. Quando o usuário confirma um endereço diferente por imagem, tratar o URL da imagem como referência prioritária.
2. **Render 1.5.0 separado:** `https://gaia-1-5-candidate-installer.onrender.com/`. Serviço `srv-dbul182jnfac73dj03j0`. Criado em 18/11/2026 apenas para gerar/entregar o Candidate; criar o serviço adicional modificou o link do arquivo, NÃO o link que o usuário havia divulgado.
3. **Site oficial em Wix, inalterado:** `https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/`, site ID `f53fc134-ba63-4896-abaf-8b407d0b18fc`.
4. **Novo caminho permanente dentro do Wix:** `https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/baixar.html`. O endereço da central não depende da versão do EXE; `website/download-channel.json` indica versão, disponibilidade e artefato APROVADO.

## Incidente comprovado

No dia 18/11/2026, o conector Render retornou para os serviços 1 e 2:
`suspended: "suspended"`, `suspenders: ["billing"]`.
Uma verificação independente via Vercel Sandbox obteve **HTTP 503** em ambos os endereços Render; Wix /, /baixar.html, /download-channel.json e /app.js obtiveram **HTTP 200**.

Não é erro de rota ou do código HTML. A suspensão é aplicada pela plataforma Render. O conector instalado **não possui operação de pagamento de fatura ou de retirada desta suspensão**. Não declarar o endereço Render corrigido até receber HTTP 200 após a liberação. O binário Candidate 1.5.0 não foi anexado ao GitHub Releases; portanto, não há fallback verificável atualmente.

## Procedimento para recuperar o MESMO link divulgado

1. O proprietário abre o serviço original no dashboard: `https://dashboard.render.com/static/srv-dbtorm15efls73cjp8dg`.
2. Em Render > Billing, verifica fatura, método de pagamento e motivo de suspensão; regulariza ou solicita revisão à Render. Não criar outro serviço com subdomínio diferente.
3. Confirmar que o serviço **original** deixou de estar suspenso e responde HTTP 200 no URL divulgado. Verificar por HEAD e GET; não depender só de painel "active".
4. O serviço original usa a branch `feature/gaia-0.7-reconstrucao` (histórica). **Não supor que ele entrega GAIA 1.5.0!** Depois da recuperação, revisar a configuração de build/publicação, atualizar com um artefato aprovado ou implementar um redirecionamento do mesmo subdomínio para a central oficial em Wix; conferir qual arquivo será servido antes de liberar usuários.
5. Verificar disponibilidade por download completo e hash SHA-256 do instalador; não usar 301/302 para um destino que esteja com HTTP 503.
6. Para versões 1.6+, manter os endereços divulgados e atualizar apenas o manifesto do canal de downloads quando o binário for assinado, validado nativamente e aprovado.

## Conteúdo do site voltado a clientes

- `website/index.html`: produto, benefícios, planos e CTA para `baixar.html`; nenhuma referência direta a Render, códigos de commit, builds ou URLs quebradas.
- `website/baixar.html`: link de download aparece **somente** após aprovação, assinatura, execução Windows e verificação de URL/manifesto; estado de indisponibilidade é claro e oferece WhatsApp.
- `website/app.js`: valida `download-channel.json` e atualiza versão exibida sem mudar a URL pública.
- `website/status.html`, `website/termos-contratacao.html`: mensagens profissionais para cliente, sem detalhamento de CI, webhook ou implementação.
- `tests/functional/customer-download-channel.test.mjs`: bloqueio com hospedagem indisponível, validação de URL HTTPS/assinatura/versão e transição simulada para 1.6 sem mudar o endereço público.

**Condição de aceite:** não comunicar recuperação do link original antes de o serviço Render responder 200; não anunciar cobranças Stripe/Pix reais ou licença Premium até concluir a ligação de checkout, webhook, liquidação e emissão segura. Conta Stripe Lamayo Publi aparece em `livemode=true`, que é o modo correto para cobrar clientes reais, mas a autorização da conta não comprova que o GAIA já pode cobrar.
