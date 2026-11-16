# GAIA — validação automatizada isolada (16/11/2026)

Este branch existe apenas para disparar a suíte de pull requests sobre o estado da
`feature/gaia-0.7-reconstrucao`, sem mesclar a branch comercial com a `master`.

**Proibições:** nenhum pagamento real, publicação em produção ou migração de
credenciais. Os planos pagos permanecem desativados.

Critérios:
- GitHub Actions: testes de unitários, licenciamento, segurança e build.
- Gateway Supabase: TLS health 200 e readiness do banco 200, checkout/licença 503.
- Site: manifesto de instalador público jamais aponta para repositório privado.
- Windows: geração e instalação de candidato exigem evidência adicional separada.
- Declaração NO-GO até passar integração PicPay, SMTP, antifraude e Windows.
