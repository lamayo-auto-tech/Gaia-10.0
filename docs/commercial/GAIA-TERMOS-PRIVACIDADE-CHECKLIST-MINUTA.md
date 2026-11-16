# GAIA — documentação comercial preliminar (NÃO PUBLICAR SEM REVISÃO)

**Status:** minuta de trabalho. Não constitui aconselhamento jurídico nem termo em vigor. Revisão jurídica, identificação do fornecedor e verificação da jornada de compra são obrigatórias antes de vender.

## Dados do fornecedor a preencher
- Razão social / nome do fornecedor: **[PENDENTE]**
- CPF/CNPJ aplicável: **[PENDENTE]**
- Endereço comercial para identificação e comunicações: **[PENDENTE]**
- Canal de suporte e contato para privacidade: **[PENDENTE]**
- Prazo e canais de resposta ao consumidor: **[PENDENTE]**
- Contato para exercício de direitos da LGPD: **[PENDENTE]**

## Resumo ao consumidor: assinatura GAIA Windows
1. **Free:** acesso local conforme recursos expressamente disponibilizados; não envolve cobrança.
2. **Starter, Pro e Studio:** propostas de assinatura mensal com valores R$39,90, R$79,90 e R$159,90, respectivamente, **a confirmar antes da publicação comercial**. Funcionalidades/limites de cada plano precisam ser descritos de modo preciso e comparável, sem prometer integrações ainda no roadmap.
3. Cada assinatura paga autoriza **um computador**. Renovação e upgrade mantêm o dispositivo autorizado; o procedimento de transferência depende de autorização do titular e mecanismo antifraude.
4. O pagamento é processado pelo PicPay em checkout externo. A licença só é emitida após o backend confirmar a transação e os dados da contratação; a tela de retorno do PicPay, sozinha, não constitui confirmação.
5. **Importante:** a integração atual é de cobrança por pedido. **Não anunciar débito ou renovação automática** sem contratar e homologar produto de recorrência compatível; renovação pode exigir nova compra.
6. Cancelamentos de renovações futuras, estornos, contestação de cobranças e direito de arrependimento devem ter procedimento visível e testado. Não criar cláusulas que excluam direitos legais.
7. Condições de inadimplência, suspensão, restabelecimento, vigência, reajuste, suporte, atualizações e reembolso: **[PENDENTES DE DECISÃO E REVISÃO]**.

## Direitos do consumidor e atendimento
- Compras contratadas fora do estabelecimento estão sujeitas ao direito de arrependimento previsto no art. 49 do CDC, em regra no prazo legal de 7 dias, observadas a legislação vigente e particularidades da contratação.
- Não restringir arbitrariamente direitos de garantia, informação clara, atendimento e devolução de valores quando legalmente exigidos.
- O cliente deve ter acesso aos termos **antes de concluir o pagamento**, com registro da versão aceita e data/hora no backend.
- O GAIA deve disponibilizar canal acessível de cancelamento e solicitações de reembolso, com protocolo e registro de auditoria.

Fonte: Código de Defesa do Consumidor, Lei 8.078/1990, art. 49: https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm

## Privacidade e LGPD — matriz inicial
| Dado | Uso previsto | Destino | Validade/retenção |
| --- | --- | --- | --- |
| Nome, e-mail e autenticação | Conta e identificação | Supabase Auth GAIA | **[Definir política]** |
| ID de comprador, tenant e plano | Autorizar e verificar assinatura | Banco privado de licenças GAIA | **[Definir política]** |
| Nome e CPF no checkout | Iniciar cobrança e prevenção a fraudes | PicPay, transmitido por backend seguro | **[Verificar requisitos contratuais]** |
| Referência, valor, status, estornos | Faturamento, conciliação e auditoria | Banco privado GAIA | **[Definir prazo legal]** |
| Identificador e prova criptográfica do computador | Limite de licenças e antifraude | Banco de licenciamento e Windows | **[Definir revisão e exclusão]** |
| Logs de falha e segurança | Proteção contra fraude e suporte | Backend seguro | **[Definir prazo e anonimização]** |

- Informar base legal e responsáveis por cada finalidade, inclusive compartilhamento com prestadores e eventuais transferências internacionais.
- Direitos do titular: acesso, confirmação, correção, revisão e eliminação nas hipóteses legais, entre outros. Não exigir divulgação de segredo para exercer direitos.
- Senhas e segredos das APIs de terceiros não devem ser registrados em logs nem expostos no front-end.
- Reavaliar risco de uso de identificador de máquina e aplicar minimização de dados.
- Manter RLS e revogação de Data API ao público para tabelas de finanças e licenças.

Referências:
- Lei Geral de Proteção de Dados, Lei 13.709/2018: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- Direitos dos titulares, ANPD: https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares

## Checklist jurídico/comercial antes de publicação
- [ ] Confirmar identidade legal e contato do fornecedor
- [ ] Aprovar termos finais com suporte jurídico brasileiro
- [ ] Definir bases legais, retenção e resposta a titulares
- [ ] Redigir comparativo real e verificável das funcionalidades por plano
- [ ] Definir renovação manual ou recorrência homologada, sem ambiguidade
- [ ] Testar cancelamento, estorno, direito de arrependimento, suporte e revisão antifraude
- [ ] Registrar aceite de termos e versão em transação confiável
- [ ] Publicar termos e política de privacidade no site e no GAIA Windows
- [ ] Confirmar download de EXE real, com hash SHA-256, assinatura e verificação de versão
