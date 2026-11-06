# O que falta antes da AWS e da venda

## Fechar a versão local

1. Validar no Windows do usuário o fluxo corrigido de preparar proposta, da
   configuração da chave até o rascunho salvo, com um modelo real escolhido.
2. Homologar Gemini, OpenAI e Anthropic com credenciais próprias e quotas
   configuradas. Os testes automatizados usam fixtures e não comprovam acesso
   às contas reais nem compatibilidade de todo modelo retornado pelo provedor.
3. Homologar publicação **pausada**, ativação autorizada, pausa, orçamento e
   sincronização com contas Meta/Google elegíveis. Confirmar permissões e
   revisão de aplicativos, falhas, revogação e resultado remoto incerto.
4. Exercitar instalação limpa, atualização sobre a versão anterior, reinício,
   microfone, leitura por voz e restauração no Windows. Repetir uso prolongado
   em hardware representativo. O relato de abertura bem-sucedida não substitui
   todas essas jornadas.
5. Concluir assinatura Authenticode com certificado válido e revisar o pacote
   final. Ver [aviso e assinatura](windows-trust.md).

## Montar a versão de hospedagem, em etapa separada

- Arquitetura web multiusuário, autenticação e recuperação de contas adequadas
  ao público, isolamento persistente, segredos de produção e permissões mínimas.
- Domínio, HTTPS, callbacks OAuth e webhook público WhatsApp. Receber entregas e
  aprovações WhatsApp depende desse endereço público; não é requisito já
  concluído pela distribuição em loopback no computador.
- Planos, cobrança recorrente, períodos de teste, cancelamento, limites por plano
  e conciliação de eventos do meio de pagamento.
- Observabilidade, alertas, auditoria, backups fora da máquina, ensaio de desastre,
  atualização segura e procedimentos de suporte.
- Homologação em staging, revisão de segurança do serviço publicado e carga
  representativa com custos, escalabilidade e limites reais da infraestrutura.
- Termos, política de privacidade, retenção/remoção de dados e os requisitos das
  plataformas para distribuição comercial, com definição do público e operação.

A implantação AWS, o domínio e a cobrança não foram executados nesta etapa. As
cargas locais não devem ser convertidas em promessa de capacidade de um SaaS.
