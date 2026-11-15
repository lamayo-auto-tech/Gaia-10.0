# GAIA · Site público (Wix)

Este diretório corresponde à versão **0.3** do site estático GAIA em:
https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com

**Fonte de verdade:** esta pasta versionada acompanha o conteúdo atualmente publicado via Wix MCP.
- `index.html`, `styles.css`, `app.js`: site de apresentação, planos propostos e nove conectores publicitários.
- `assets/hero-neon.css`, `assets/hero-neon.js`: primeira dobra animada, atalhos/CTAs neon, cursor responsivo e acessibilidade com `prefers-reduced-motion`.
- `assets/brands/*.svg`: logomarcas das plataformas, usadas apenas como identificação e sem declarar parceria oficial.
- `pagamentos.html`: conteúdo informativo. **Não processa pagamentos ou dados bancários.**
- `release.json`: manifesto de uma versão Windows já documentada; link GitHub permanece privado.

## Como atualizar
1. Faça alterações nesta pasta, sem segredos nem credenciais, e verifique HTML/JS e responsividade.
2. Publique somente os arquivos alterados no site Wix **existente**, metaSiteId `f53fc134-ba63-4896-abaf-8b407d0b18fc`. Nunca crie um segundo site por engano.
3. Confira URL, arquivos e interações. Mantenha o commit GitHub atualizado a cada mudança.
4. Não ative checkout, assinaturas, Pix ou licenças sem backend seguro, homologação e autorização explícita.
5. As marcas pertencem aos seus titulares; a presença da logomarca não implica afiliação.

**Situação comercial:** Free, Starter, Pro e Studio são propostas. Pix/card via PicPay Empresas exigem endpoints de pagamento, webhooks autenticados, conciliação persistida, testes sandbox e licença antes de disponibilização pública. AWS/Stripe não utilizados nesta publicação.
