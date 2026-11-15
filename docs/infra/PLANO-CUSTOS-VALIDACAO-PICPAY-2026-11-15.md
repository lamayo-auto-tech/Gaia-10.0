# GAIA | Plano de infraestrutura isolada e cotação preliminar

Data: 2026-11-15. **Proposta não aprovada. Nenhum serviço pago foi provisionado.**

## Resultado da segurança
- Anexo do usuário contém **Client ID** e **Client Secret** PicPay Empresas, sem o token do webhook.
- Os valores não foram nem serão inseridos em GitHub, HTML, instalador, logs ou documentação. Receber por DOCX não equivale a cadastrar no cofre de segredos.
- Formato dos dois campos foi validado offline. A autenticação real PicPay Sandbox **não foi validada** neste ambiente porque o runtime não dispõe de acesso DNS/HTTP externo. Utilizar `scripts/gaia-picpay-auth-docx.py` em máquina de confiança com internet.
- Testes locais de licenças e estorno com simulação de provedor foram executados. Um comprovante, webhook ou QR Code não libera licença sem consulta autenticada ao PicPay e ligação ao ledger da compra.
- Após configurar o segredo em cofre de segredos e verificar o funcionamento, avaliar rotação do Client Secret compartilhado anteriormente em anexo.

## Banco GAIA de homologação criado; demais recursos propostos

| Serviço | Sandbox | Comercial | Observações |
|---|---|---|---|
| PostgreSQL Supabase GAIA *dedicado* | Free US$0 se houver cota | Pro a partir de US$25/mês | Plano Free pausa após inatividade e não oferece backup automático. Não reutilizar banco Flower. |
| API Node HTTPS + webhook | Render Free para protótipo, com limitações | Render Starter a partir de US$7/mês | Necessário confirmar faturamento, limites e disponibilidade na conta do usuário. |
| Hospedagem de .exe | Cloudflare R2 Free dentro da franquia | Grátis dentro de 10 GB/10 milhões de leituras/mês; excedentes cobrados | Arquivo 156.732.334 bytes; CDN/URL público permanente a provisionar e verificar. |
| Site Wix Headless | Atual hospedagem gratuita | Conectar domínio requer plano Premium | Não solicitar upgrade ou compra sem cotação específica. |
| Domínio .br mais curto | Opcional | R$40/ano no Registro.br, se disponível | Verificar disponibilidade e plano Wix, ou hospedar frontend em serviço que permita domínio próprio sem plano pago. |

Estimativa **mínima de infraestrutura comercial** separada: **US$32/mês** (Supabase Pro US$25 + Render Starter US$7), mais eventuais excedentes, tributos e domínio. Se permanecer no Wix e exigir domínio personalizado, há custo Wix adicional. Esses são preços públicos de tabela e **não** uma cotação específica da conta.

Referências oficiais:
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/billing-on-supabase
- https://render.com/pricing
- https://developers.cloudflare.com/r2/pricing/
- https://registro.br/dominio
- https://support.wix.com/en/article/wix-headless-an-overview

## Infraestrutura técnica pendente

1. **Concluído:** cotação do novo projeto Supabase nesta organização: US$ 0/mês, autorização condicional recebida.
2. **Concluído:** projeto GAIA-Licensing-Sandbox em São Paulo criado separadamente, com esquema privado, RLS e índices; Flower intocado.
3. Preparar cofre de segredos gerenciado e injetar Client ID/Secret somente no runtime.
4. Gerar token de webhook PicPay após criar URL HTTPS pública; guardar no cofre e validar evento e consulta na API.
5. Liberar apenas sandbox: conferir autenticação real, QR Code de teste, estados PAID/PENDING/REFUNDED e reconciliação idempotente; verificar revogação e expiração offline da licença.
6. Implementar cartão recorrente mediante habilitação PicPay, termos, quotas, cancelamentos e recuperação; executar testes de ponta a ponta.
7. Distribuir o executável Windows 1.4.0 **original**, com mesmo hash, em armazenamento público estável antes de ativar botão direto no site. Não alterar a versão 1.4.0 para incluir features não entregues.
8. Recompilar e homologar um instalador novo do GAIA Local com plano/entitlement, chaves públicas e cache seguro. GitHub Actions faturamento bloqueado é impeditivo à execução de CI até regularização.
9. Encurtar o link com domínio legítimo; não inventar encurtador ou apontar URL que ainda não está registrada.
10. Somente habilitar cobranças reais após aprovação explícita, testes sandbox autenticados e revisão de segurança operacional.

Todos os scripts de homologação devem mascarar tokens e nunca publicar segredos.

## Atualização verificada de 15/11/2026

- Projeto exclusivo **GAIA-Licensing-Sandbox** (ref `mcyazcafcjefpqawepcy`) criado na organização `keday49c's Org` com custo de projeto cotado em **US$ 0/mês**. Estado do projeto: `ACTIVE_HEALTHY`.
- Migrado esquema privado `gaia_licensing`: tabelas `orders` e `webhook_events`, índices, RLS ativado, acesso público e roles de navegador revogados. Sem dados de compradores ou transações.
- A API remota de pagamento e os segredos do PicPay **ainda não foram instalados nem ativados**; infraestrutura adicional terá orçamento separado e exigirá nova autorização.
- [Painel do projeto](https://supabase.com/dashboard/project/mcyazcafcjefpqawepcy).
