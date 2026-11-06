# Validação da entrega 0.3

A evidência deste diretório corresponde ao aplicativo local. Não é homologação
de um SaaS na AWS, certificação de segurança ou promessa de capacidade para
amplo público. As APIs pagas não foram exercitadas com credenciais reais nesta
sessão; respostas controladas ficam exclusivamente nas fixtures de teste.

[Captura da interface compilada, com dados exclusivos de teste](studio.png).

## Casos exercitados

- Upgrade aditivo de M0 com cópia criptografada e restauração isolada, preservação
  dos registros e recusa de drift de migration.
- Bootstrap nativo, Argon2id, refresh rotativo/replay, revogação, convites,
  isolamento entre espaços, RBAC e proteção do último proprietário.
- Cofre/contexto/propósito, rotação com chave retida, ausência de tokens em URLs
  de saída, erros sem conteúdo secreto e memória de hash limitada.
- Plano estruturado, recursos verificados, URLs/valores/datas inválidos, arquivo
  adulterado e expansão de imagem limitada.
- Publicação pausada, aprovação vinculada, replay bloqueado, retomada conhecida
  sem duplicação, lease exclusiva e resultado incerto sem repetição automática.
- Revogação de acesso durante uma requisição: IDs confirmados são preservados e
  novas etapas são interrompidas. Troca de credencial invalida o job.
- Ativação, pausa, orçamento, limites, cooldown, relatórios reais das fixtures,
  reprocessamento vazio sem métricas antigas, comparação e CSV.
- Recomendações bloqueadas, rejeição/aprovação L1 e execução L2 permitida.
- Transcrição com conteúdo de áudio, validação de saída e idempotência.
- WhatsApp: consentimento, templates, revisão, fila, HMAC, replay, ordem de
  entrega, webhook antes do acknowledgement, número autorizado e opt-out.
- Cópias portáteis/automáticas: senha errada/adulteração, validação em banco
  separado, preservação do original, reinício e invalidação das sessões.
- Interface compilada: fluxo de conta, rascunhos anteriores, novo estúdio,
  conexões, equipe, diálogo por teclado, 390px sem overflow e análise WCAG AA.

| Verificação                                  | Resultado               |
| -------------------------------------------- | ----------------------- |
| Unitários e contratos HTTP                   | 12/12 passaram          |
| Serviço desktop nativo                       | 8/8 passaram            |
| Funcionais, carga e interface compilada      | 55/55 passaram          |
| Cobertura de linhas no escopo medido         | 96,21%                  |
| Cobertura de ramificações no escopo medido   | 80,47%                  |
| Vulnerabilidades registradas por `npm audit` | 0 na consulta realizada |

Os resultados finais estão no [JSON de evidências](evidence-0.3.0.json). A
integridade e o conteúdo do pacote estão no [manifesto do instalador](../installer-0.3.0.json). Cobertura mede os módulos de negócio,
segurança, mídia e adapters de provedores incluídos no comando `test:coverage`;
não mede toda a aplicação, SQL, Electron ou todas as condições do sistema.

## Limites materiais

A carga mede uma instalação local, com banco temporário e sem tráfego de
provedores. Respostas 409 representam conflitos otimistas previstos; 503 de
sobrecarga são contadas separadamente e exigem Retry-After. Não conte rejeições
rápidas como capacidade de atendimento bem-sucedido. O teste identifica máquina,
concorrência, latências, memória e atraso do event loop. Um teste de contrato
separado mantém dependências lentas até saturar a fila e comprova a resposta 503
com Retry-After, seguida de recuperação da capacidade.

Meta/Google precisam de revisão de permissões, elegibilidade e teste com conta
real antes de comercializar esses conectores como homologados. A API pode
recusar configurações ou anúncios; estado configurado ACTIVE não comprova
entrega. A cobrança real segue as plataformas. Webhook WhatsApp necessita de
origem pública HTTPS, ainda não provisionada. Microfone/voz do sistema e a GUI
Windows dependem de hardware/sistema e precisam de sua própria evidência.

O instalador inclui runtimes e banco e ainda não tem assinatura digital. A
verificação de CRC, arquitetura e payload demonstra a integridade do pacote
produzido; não equivale à execução da GUI em Windows. Não foi confirmada, no
computador que apresentou o erro anterior, a causa específica daquela falha.

A etapa AWS/domínio/assinaturas não foi executada. PWA/passkeys e recuperação por
e-mail não são anunciados como recursos desta distribuição desktop.
