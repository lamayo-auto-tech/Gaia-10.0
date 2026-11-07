# M0 — escopo concreto para a próxima implementação

Base: arquitetura aprovada da Fase 3; código 0.5 (`1863921`) e snapshot de fontes `474ca11`. Documento preparado em 06/11/2026. **Escopo autorizado pela instrução “prossiga” após a apresentação do roadmap.** O aceite originalmente proposto abaixo é rastreado em [M0-IMPLEMENTACAO.md](M0-IMPLEMENTACAO.md).

## Entrega para o usuário

O GAIA apresentará a situação verdadeira das plataformas e destinos do seu plano. A estrutura permitirá identificar cada destino sem afirmar que uma conexão ou publicação inexistente funciona. As campanhas e funções atuais continuam disponíveis dentro das suas regras.

O marco pode ser implementado e validado localmente sem chaves de Ads, portal externo ou gasto. Essa independência vale para M0, não para a liberação dos novos conectores.

## Ordem interna de trabalho

| Passo | Trabalho aprovado pelo roadmap, quando confirmado                                                                                                | Evidência de aceite                                                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| 1     | Reconferir HEADs e arquivos; comparar com `474ca11`; preservar estado local e preparar a branch de implementação sem reset/worktree              | Registro da base, diff seletivo e integridade dos arquivos/índice anteriores                   |
| 2     | Levar a documentação/ADRs aprovados para o local de documentação do projeto, registrando seu status de aprovação para o desenho                  | Documentos completos e links; nenhuma alegação de implementação só por copiar ADR              |
| 3     | Definir contratos de consulta de capabilities/destinos no OpenAPI; separar catálogo de provedores do enum de conexões efetivamente implementadas | Contrato e tipos gerados coerentes; TikTok/Spotify não entram como conexão funcional           |
| 4     | Implementar registro server-side e cálculo de estado por workspace/conta                                                                         | Função indisponível fica indisponível no servidor e na UI; apenas evidências reais registradas |
| 5     | Criar a migration aditiva seguinte à 0008 e o mapeamento dos dados existentes                                                                    | RLS/índices, migração temporária testada e IDs preservados; sem chamada externa                |
| 6     | Consultar os destinos existentes e distinguir publicação/configuração/moderação desconhecida                                                     | Contrato consistente; sem inferir aprovação/entrega a partir do ACTIVE legado                  |
| 7     | Integrar as consultas à interface com textos em pt-BR, personalização e foco preservados                                                         | E2E de estados reais, erro/ausência e autorização, sem botões fictícios                        |
| 8     | Verificar backup/restore, readiness e manifesto do schema, regressão e changelog                                                                 | Cópias compatíveis verificadas em base isolada; testes/build e relatório real do marco         |

Esses passos são um marco interno, não uma autorização para iniciar os demais marcos de Ads.

## Regras do registro de plataformas

- Manter evidência documental, implementação e autorização separadas.
- Meta/Google refletem o código e a verificação da conta; não receber um selo global de homologação sem prova.
- TikTok/Spotify podem ser identificados como documentados/em preparação/bloqueados. Não possuirão autenticação de sucesso, contas, métricas ou chamadas simuladas em produção.
- Requisitos externos desconhecidos ou contraditórios são pendências, não valores padrão permissivos.
- A consulta de outro workspace deve ser rejeitada conforme as regras de acesso atuais.
- Sem dados, apresentar ausência de dados; erro de dependência deve ser explícito, sem retornar sucesso vazio para esconder falha.

## Migração e compatibilidade

A migration **0009 é uma proposta de numeração**: conferir o manifest imediatamente antes de criá-la. Preservar 0001–0008 byte a byte. Criar destinos/referências sem recriar recursos remotos ou alterar orçamento/políticas/credenciais automaticamente.

Mapear o que está comprovado: um registro remoto confirmado mantém seu ID e origem; um plano sem conta vinculada conserva conta ausente; uma etapa parcial não vira campanha publicada. Estados de moderação não coletados ficam não informados/desconhecidos.

Não converter jobs em voo ou incertos em jobs novos. Usar drenagem segura ou manter a execução legada compatível; não reenviar criação durante o upgrade. Qualquer decisão de tratar jobs existentes deve constar da revisão do diff e dos testes, sem usar dados reais como laboratório.

O manifest, a prontidão do serviço e a validação de backups precisam concordar sobre a versão suportada. Não enfraquecer o reconhecimento de schema para fazer um perfil antigo/novo abrir. Testar uma cópia antiga compatível restaurada e migrada em banco separado e uma cópia nova gerada e verificada corretamente. Uma falha nunca deve destruir ou substituir o perfil original.

## Arquivos atuais a revisar

- `shared/contracts/openapi.yaml`, os tipos gerados e os scripts de geração/verificação.
- `server/src/modules/marketing/domain.ts`, `plans.ts`, `execution.ts` e a composição em `server/src/bootstrap/product.ts`.
- `server/src/http/commercial.ts` e as fronteiras em `server/src/adapters/postgres/transactions.ts`.
- `db/migrations/manifest.json`, migrations existentes e `server/src/bootstrap/migrations.ts`.
- `client/src/features/Studio.tsx` e `Connections.tsx`.
- `desktop/backup.mjs`, `desktop/portable-backup.mjs`, `scripts/backup-lib.mjs` e o fluxo de migração/restauração.
- Testes funcionais de identidade, produto, publicidade, segurança de jobs, comandos/UI e recuperação, além dos testes desktop existentes.

Novos módulos propostos: `server/src/modules/marketing/platform-registry.ts` e `destinations.ts`, testes e documentação correspondentes. Esses módulos foram propostos no escopo original; o estado da implementação está registrado no relatório deste marco.

## Critérios verificáveis

| ID    | Cenário                                                    | Resultado obrigatório                                                              |
| ----- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| M0-01 | Consultar catálogo/capabilities                            | Resposta real do backend distingue documentação, implementação e autorização       |
| M0-02 | Consultar por outra identidade/workspace                   | Não há vazamento de conexões, recursos, IDs ou dados de campanha                   |
| M0-03 | Ver TikTok/Spotify sem conector                            | Estado bloqueado/indisponível explícito; nenhuma ação financeira ou sucesso visual |
| M0-04 | Migrar plano existente sem recursos externos               | Dados preservados; nenhuma conta/ID remoto inventado                               |
| M0-05 | Migrar plano com recursos e etapas confirmados/parciais    | IDs preservados; parcial/desconhecido não promovido a publicado                    |
| M0-06 | Encontrar job legado em voo/incerto                        | Sem reenvio de escrita ou descarte do histórico                                    |
| M0-07 | Preservar campanhas/comandos/conexões e outras funções 0.5 | Fluxos existentes respeitam as mesmas aprovações, políticas e permissões           |
| M0-08 | Restaurar cópia compatível e gerar/verificar cópia nova    | Operação em base isolada, manifest coerente e original preservado                  |
| M0-09 | Navegar por teclado e variar aparência/tela estreita       | Nomes, foco, contraste/estados e personalização continuam utilizáveis              |
| M0-10 | Provedor/serviço indisponível                              | Falha sanitizada, sem tokens ou dados brutos nos logs/UI                           |
| M0-11 | Medir efeitos externos do novo marco                       | Zero chamada a plataformas reais e zero nova mutação financeira                    |
| M0-12 | Encerrar marco                                             | Diff/requisitos/testes/changelog e pendências correspondem à execução real         |

## Validação planejada

Usar os scripts e a composição de produção existentes. Começar pelos testes específicos dos contratos, domínio e migração; ampliar para as regressões afetadas após a implementação. Executar contratos, tipos, lint, build e testes relevantes conforme os scripts raiz. Não criar testes que apenas repitam os dados literais do registro: comprovar acesso, falhas e comportamento visível.

Os bancos são temporários próprios. Não apagar volumes, bancos ou arquivos de usuário para fazer testes passar. Fixtures permanecem exclusivamente em testes. A cobertura existente da 0.5 é evidência histórica, não resultado automático da implementação M0.

O pacote Windows só será atualizado quando houver mudança de produto validada e verificações adequadas do conjunto final. Este documento não inclui uma reconstrução do instalador.

## Retorno seguro

Desativar a experiência nova e preservar tabelas, IDs e dados. Usar somente código compatível com o schema resultante; não abrir o banco novo com binário antigo por suposição. Recuperação por cópia exige procedimento verificado em base isolada e nunca apaga o original automaticamente. Não há rollback remoto porque este marco não deve efetuar chamadas de Ads.

Ao concluir, reportar estado real e aguardar **PRÓXIMO MARCO**. **ROADMAP APROVADO** autorizará iniciar somente este M0.
