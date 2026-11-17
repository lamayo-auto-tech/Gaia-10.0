# GAIA Windows 1.4.0 Candidate cbbc228231a2

Data: 17/11/2026. **Avaliação, não versão comercial homologada.**

## Compilação e download

- Código da compilação: [cbbc228231a2a5a4120c521bcacb9d3b91b13251](https://github.com/keday49c/Gaia-10.0/commit/cbbc228231a2a5a4120c521bcacb9d3b91b13251).
- Executável: **gaia-1.4.0-candidate-cbbc228231a2-windows-x64.exe**
- Tamanho: **156886000 bytes**
- SHA-256: **a7e30a458bb16b5523b417486a7d20f5d715a9a04627338089de7fe9d68e41e4**
- [Download de avaliação pelo Render](https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-cbbc228231a2-windows-x64.exe)
- [Site GAIA Wix atualizado](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/)
- Deploy Render: dep-dbub2sd6e07s73f2v120, status LIVE, SHA e tamanho conferidos no build.
- O executável ainda **não** é asset do GitHub Releases. Sem assinatura digital Authenticode e sem teste em Windows limpo nesta compilação.

## Correção desta rodada: cobrança PicPay incerta

A tela comercial agora tenta recuperar por GET autenticado o identificador de um pedido cujo pagamento esteja incerto. Não envia outro POST de checkout e não cria cobrança substituta. A ação Atualizar status da assinatura também procura a referência existente para futura conciliação.

Gateway Supabase gaia-wallet-live-gateway atualizado para a versão **6 ACTIVE**. O registro técnico usa apenas etapa e códigos HTTP, sem log de tokens, CPF ou dados de compradores.

**Não equivale a conserto financeiro homologado.** Há duas tentativas com status uncertain sem link de pagamento, e não há pagamento real confirmado ou benefício Premium ativo comprovado. Não repetir cobrança até conciliação.

## Integrações de publicidade

Fluxo esperado:
1. Conectar uma conta de anúncios autorizada;
2. Criar campanha, público, orçamento e mídia;
3. Validar recursos e solicitar aprovação explícita;
4. Enviar a campanha à plataforma pela API autorizada, em geral inicialmente pausada;
5. Consultar status, sincronizar métricas e gerenciar no GAIA.

O código contém adaptadores Meta Ads e Google Ads, além de conectores para outras plataformas. Os testes automatizados usam respostas simuladas, **não comprovam operações reais com contas de anunciantes**. Cada provedor exige credenciais, permissões e aprovação própria.

## Critérios pendentes

1. Instalação, abertura e reabertura da nova versão em Windows 11;
2. Reconciliar os pedidos PicPay incertos com consultas autenticadas;
3. Validar transação real autorizada, webhook, valores e confirmação do acesso Premium por 30 dias;
4. Validar emissão da licença de dispositivo, ainda pendente;
5. Publicar, controlar e consultar uma campanha real com conta autorizada e autorização explícita do cliente;
6. Rever os avisos de segurança apontados por npm audit.

Não promover esta compilação à versão comercial até homologação nativa e financeira. Os pagamentos podem gerar cobranças reais: **não tentar um novo checkout enquanto existir pedido incerto.**
