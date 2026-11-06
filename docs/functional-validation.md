# Validação histórica da versão 0.2

A correção de inicialização 0.2.1 está documentada em [validation-0.2.1.md](validation-0.2.1.md). O hash abaixo identifica o instalador anterior, preservado no commit `815562c944d887d9b0c9fe9915e5f40be92275ca`.

Evidências coletadas em 2026-11-05, no ambiente Linux desta tarefa. A cobertura é
medida sobre os módulos de negócio e adaptadores de segurança/provedores; não é
cobertura de todo o aplicativo, SQL, instalador ou sistema operacional.

| Verificação executada                                        | Resultado observado                               |
| ------------------------------------------------------------ | ------------------------------------------------- |
| Contratos OpenAPI gerados, TypeScript, ESLint                | Passaram                                          |
| Testes unitários/contratuais da fundação                     | 11 passaram                                       |
| Build server/client e scanner de simulação                   | Passaram                                          |
| Formatação Prettier                                          | Passou                                            |
| npm audit, incluindo desenvolvimento                         | 0 vulnerabilidades reportadas na consulta         |
| Identidade, segurança, HTTP e adaptadores de provedores      | 22 testes passaram                                |
| Cobertura desses módulos                                     | 100% linhas, 93,26% ramificações; gate mínimo 80% |
| Lifecycle nativo PostgreSQL e preservação/reabertura         | 2 testes passaram                                 |
| UI compilada no Chromium, com banco real                     | Passou                                            |
| Mesmo lifecycle/UI no Node incluído no Electron 45.2.3 Linux | 3 testes passaram                                 |
| Snapshot M0 → 0005, autenticação e restauração isolada       | Passaram nos testes de identidade                 |

O teste de UI cria conta, recupera de erro temporário no login após cadastro,
cria/edita/arquiva campanha, recarrega e verifica persistência; percorre formulários
Meta/Google Ads/Gemini, configurações e ajuda; verifica ausência de segredos no
DOM após salvar e de dados em localStorage/sessionStorage; verifica Escape em
diálogo, viewport 390px sem overflow e erros JavaScript.

Axe não encontrou violações nas telas/estados checados com tags WCAG 2 A/AA,
2.1 AA e 2.2 AA. Isso não substitui auditoria humana, teste completo com leitor de
tela ou certificação de conformidade de todos os estados.

Testes de provedores usam fixtures explícitas em tests/functional. Exercitam
headers, URLs, modelos, autorização, falhas, limites e contratos; não comprovam
conexão a contas reais Meta/Google/Gemini. Não foi usado token fornecido pelo chat,
nem foi feito anúncio, gasto ou consulta cobrável em conta do usuário.

O pacote Windows deve ser validado no SO alvo. O workflow Windows está configurado
para instalação real, DPAPI, cadastro/campanha/reabertura e execução sem Node ou
Docker no PATH. A configuração do workflow e a inspeção binária não equivalem a
um resultado aprovado no Windows. O resultado da execução deve ser consultado em
Actions; esta sessão Linux não certifica a execução GUI do novo pacote no Windows.

A CI de infraestrutura M0 continua separada. Seus cenários Docker são históricos;
não foram repetidos nesta sessão para apresentar homologação do produto funcional.
O laboratório expõe o diagnóstico em /?view=diagnostics.

## Recursos ainda pendentes

Publicação e alterações remotas de anúncios, ingestão de métricas, automação,
WhatsApp, voz, biometria, recuperação de senha por e-mail, exportação portátil de
backup e downgrade automático não estão implementados. A UI e o README mostram
esse limite. Ações de IA são somente orientações, com actionsExecuted=false.

A instalação não possui assinatura digital. Backup no mesmo disco depende das
chaves DPAPI deste usuário e tem limite de 128 MiB plaintext. A atualização preserva
o original; falhas de autenticação, schema ou backup interrompem o upgrade.

## Artefato gerado e inspecionado

`executavelgaia2.exe`: 142.937.797 bytes. SHA256:
`56aab34a11df44322841a8257d3c99c33c464420987c922b80ac40fa5415f740`.

O teste CRC do NSIS passou. A extração foi comparada com os serviços compilados,
UI, migrations e helpers de desktop testados. Os executáveis Electron/PostgreSQL/
pg_dump/pg_restore foram identificados como Windows x64. Não foram incluídos
perfil, credenciais locais ou dependências de desenvolvimento. O bootstrap NSIS
é x86 e valida Windows x64 antes de instalar o payload.

[Manifest de verificação](installer-0.2.json). Inspeção binária não substitui a
execução GUI no Windows, que continua pendente nesta evidência.
