# GAIA comercial — objetivo desta evolução

Autorização direta: concluir funções comercializáveis, modernizar a interface,
permitir campanhas complexas por comandos simples, testar segurança/estabilidade/
carga e atualizar o instalador Windows. A implantação na AWS, domínio e cobrança
ficam para a etapa posterior solicitada pelo usuário; não serão provisionados agora.

Referência histórica da base 0.2.1: auth/workspaces/cofre e CRUD de rascunhos funcionam;
o assistente atual só orienta. Não há publicação, métricas, execução de decisões ou
arquitetura de jobs de negócio no runtime. O código não pode ser apresentado como
serviço comercial completo antes de implementar e validar esses caminhos.

Sequência de implementação autorizada sem novos checkpoints:

1. Modelo completo de campanha, políticas e recursos das plataformas.
2. Comando → proposta estruturada → edição/revisão → aprovação persistente.
3. Publicação real Meta/Google Search, controle remoto e recuperação de resultado incerto.
4. Ingestão de métricas, relatórios e decisões com limites/auditoria.
5. Comunicação/voz e recuperação de dados dentro das capacidades realmente suportadas.
6. UI com central de comandos, revisão guiada, estados reais e acessibilidade.
7. Testes de segurança, contratos, concorrência, carga, reinício/upgrade e pacote Windows.

Regra financeira: a geração por IA cria propostas e rascunhos. Criar nas plataformas
ocorre inicialmente pausado. Ativação/gasto exige aprovação explícita vinculada à
versão do plano, conta, credencial e limites vigentes. L0 recomenda; L1 requer
aprovação; L2 só executa ações expressamente habilitadas dentro das políticas.
Falha ou dúvida não gera retry cego de criação de anúncios.

Não haverá dados comerciais artificiais no runtime. As fixtures de provedores
pertencem aos testes. Homologação com contas reais e instalação GUI em Windows
precisam de evidência própria; testes locais não equivalem a essa homologação.
O relatório de carga identificará máquina, cenário, volume, latência e erros;
não será convertido em promessa de escala para uma AWS ainda não implantada.

## Entrega 0.3.0

Os caminhos acima foram implementados para o aplicativo local. Consulte
[arquitetura](architecture.md), [operação](operations.md) e
[validação](validation.md) para as capacidades, evidências e limites desta versão.
Homologação com contas reais, execução da GUI Windows e implantação comercial
na AWS continuam etapas distintas e não são declaradas concluídas.
