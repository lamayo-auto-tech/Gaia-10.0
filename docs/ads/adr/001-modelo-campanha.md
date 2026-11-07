# ADR 001 — plano comum e destinos nativos

Estado: **arquitetura aprovada pelo usuário na Fase 3**; implementação por marcos. Este registro não comprova a entrega de todos os recursos propostos. Data: 06/11/2026.

## Contexto

O plano atual reúne plataformas, mas a operação exige todos os destinos e compartilha moeda/calendário. Precisamos publicar uma seleção sem perder configurações específicas.

## Decisão proposta

Manter o plano como agregado e adicionar destinos com identidade, versão, conta, configuração nativa validada, orçamento/moeda/fuso e vínculo aos recursos existentes. A primeira entrega mantém uma conta por plataforma em cada plano. Preservar IDs e usar migração aditiva, com RLS e sem recriação remota.

## Alternativas e trade-offs

Um único payload universal simplificaria o formulário, mas perderia semântica e criaria campos inválidos. Projetos totalmente separados por canal dificultariam o planejamento conjunto. O agregado com destinos acrescenta modelos e validação, mas preserva ambas as necessidades.

## Validação e retorno seguro

Manter leitura e rotas legadas durante a transição; testar equivalência de IDs, ausência de chamadas externas na migração, seleção de um destino e isolamento. Reverter habilitação do fluxo novo sem apagar registros.
