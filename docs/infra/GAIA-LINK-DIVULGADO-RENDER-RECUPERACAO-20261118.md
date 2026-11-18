# GAIA | Recuperação do link divulgado e canal permanente de downloads
Data: 18/11/2026. Branch: `fix/gaia-provider-foundation-20261118`.

## Endereços: preservar, não trocar

1. **SITE ORIGINAL QUE O USUÁRIO DIVULGOU:** `https://gaia-site-staging.onrender.com/`. Serviço Render `srv-dbtajfm1egvs73ftpuu0`, `gaia-site-staging`, branch histórica `feature/gaia-0.7-reconstrucao`. **Este é o endereço a ser recuperado prioritariamente.**
2. **Hospedagem antiga de instalador, não o site divulgado:** `https://gaia-candidate-installer-preview.onrender.com/`. Serviço `srv-dbtorm15efls73cjp8dg`.
3. **Hospedagem nova do EXE 1.5, não o site divulgado:** `https://gaia-1-5-candidate-installer.onrender.com/`. Serviço `srv-dbul182jnfac73dj03j0`.
4. **Site Wix existente:** `https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/`, site ID `f53fc134-ba63-4896-abaf-8b407d0b18fc`. É uma página separada, e não há como torná-la dona do subdomínio reservado `onrender.com`.
5. **Central de downloads sob o mesmo domínio Wix:** `https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/baixar.html`, independente da versão. `website/download-channel.json` controla disponibilidade e lançamento aprovado.

## Incidente comprovado

Em 18/11/2026, o conector Render confirmou os três serviços como:
`suspended: "suspended"`, `suspenders: ["billing"]`.

Verificação externa em Vercel Sandbox:
- **Site publicado pelo usuário:** `https://gaia-site-staging.onrender.com/` => **HTTP 503**;
- **Render do candidato antigo e novo:** também **HTTP 503** em verificação independente;
- **Wix (site e `/baixar.html`):** **HTTP 200**. As páginas `/app.js` e `/download-channel.json` também carregam.

A causa atual é a suspensão de faturamento no Render, não uma URL digitada incorretamente. O conector não oferece pagamento/regularização de faturas nem retirada manual da suspensão. Não alegar recuperação ou configurar redirect como se funcionasse enquanto o provedor rejeitar a URL. O Candidate 1.5.0 foi compilado e teve SHA-256 validado anteriormente, mas seu host ficou suspenso e **não existe fallback binário em GitHub Releases confirmado**.

## Procedimento para recuperar exatamente o site divulgado

1. Abrir o serviço **GAIA SITE ORIGINAL**, não o instalador: `https://dashboard.render.com/static/srv-dbtajfm1egvs73ftpuu0`.
2. Em **Render > Billing**, verificar a pendência da conta/workspace que originou a suspensão; regularizar a fatura/método de pagamento ou pedir revisão ao suporte Render. Isso exige a ação do proprietário, não pode ser contornado pelo código.
3. Verificar que o serviço original `gaia-site-staging` deixou de estar suspenso. Confirmar HTTP 200 por HEAD/GET do **mesmo** URL, sem divulgar outro.
4. O serviço ainda aponta para `feature/gaia-0.7-reconstrucao`, com buildCommand `node --test tests/functional/site-download.test.mjs` e autoDeploy desligado. Após liberação, rever branch e build/publicação para servir a vitrine atual (a branch de continuação mantém os arquivos `website/` atuais) ou redirecionar **o próprio URL antigo** para a central de download no Wix. Sem mudança de branch/build, o antigo site pode continuar a servir informações desatualizadas mesmo se voltar a responder.
5. Não realizar deploy de checkout comercial nem apontar o site a um EXE 503. Validar o arquivo por GET completo e SHA-256 antes de liberar o download. Para 1.6+, atualizar o canal `download-channel.json` e refletir a versão sem criar novo endereço público.

## Conteúdo do site voltado a clientes

- `website/index.html`: produto, benefícios, planos e CTA para `baixar.html`; nenhuma referência direta a Render, códigos de commit, builds ou URLs quebradas.
- `website/baixar.html`: link de download aparece **somente** após aprovação, assinatura, execução Windows e verificação de URL/manifesto; estado de indisponibilidade é claro e oferece WhatsApp.
- `website/app.js`: valida `download-channel.json` e atualiza versão exibida sem mudar a URL pública.
- `website/status.html`, `website/termos-contratacao.html`: mensagens profissionais para cliente, sem detalhamento de CI, webhook ou implementação.
- `tests/functional/customer-download-channel.test.mjs`: bloqueio com hospedagem indisponível, validação de URL HTTPS/assinatura/versão e transição simulada para 1.6 sem mudar o endereço público.

**Condição de aceite:** não comunicar recuperação do link original antes de o serviço Render responder 200; não anunciar cobranças Stripe/Pix reais ou licença Premium até concluir a ligação de checkout, webhook, liquidação e emissão segura. Conta Stripe Lamayo Publi aparece em `livemode=true`, que é o modo correto para cobrar clientes reais, mas a autorização da conta não comprova que o GAIA já pode cobrar.
