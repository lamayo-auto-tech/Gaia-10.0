# GAIA · Site institucional para clientes

Site existente no Wix:
https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/

## Publicação de 16/11/2026

- Apresentação institucional finalizada, responsiva e com chamada direta
  para WhatsApp profissional, incluindo botão flutuante no celular.
- O cliente vê funcionalidades e soluções de maneira objetiva, não
  status de deploy, nomes de branches, preparação de sandbox, hashes,
  custos técnicos ou avisos de desenvolvimento.
- As páginas `index.html`, `pagamentos.html` e `legal.html`
  foram simplificadas para atendimento e transparência.
- `assets/customer-site.css` traz layout responsivo e botão de contato.
- A página de pagamento NÃO oferece checkout, assinaturas ou cobrança.
  Contato comercial é feito por WhatsApp; preços não homologados não são
  exibidos como ofertas ativas.
- A página comercial NÃO oferece download de Candidate sem assinatura
  nem testes nativos de Windows. O link de download direto poderá aparecer
  apenas quando `release.json` atestar uma versão assinada, homologada,
  aprovada e hospedada diretamente por HTTPS. O manifest atual permanece
  bloqueado. O público pode solicitar informações sobre o GAIA Windows.
- **O aplicativo Windows 1.4.x anterior não inclui redefinição automática
  de senha local**. Foi incluído no código do próximo Candidate um acesso
  a orientações de suporte no login ("Esqueci minha senha"), mas isso
  não substitui a implementação segura de redefinição após prova de
  titularidade e não está retroativamente presente no EXE antigo.

## Atualização

1. Alterar esta pasta em `feature/gaia-0.7-reconstrucao`.
2. Verificar `node --test tests/functional/site-download.test.mjs` via
   Render staging e as verificações de compatibilidade do GAIA.
3. Publicar somente os arquivos alterados no Wix existente usando
   `metaSiteId=f53fc134-ba63-4896-abaf-8b407d0b18fc`. Não criar
   um novo site.
4. Conferir HTML, atendimento WhatsApp, navegação, dispositivo móvel e
   URLs. Não enviar credenciais nem segredos em sites estáticos.
5. Manter a promoção do instalador estável dependente de assinatura
   Authenticode, execução Windows, prova de integridade, licença e
   autorização de distribuição. Nenhuma versão experimental deve ser
   disfarçada de executável comercial.
