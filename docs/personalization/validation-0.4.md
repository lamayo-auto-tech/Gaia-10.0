# Validação 0.4.0

O botão de preparar proposta foi exercitado na interface compilada, com API e
PostgreSQL reais locais e respostas de IA restritas às fixtures dos testes.
Campo vazio, configuração incompleta, processamento, erro e criação persistente
do rascunho têm verificações próprias. Erros são trazidos para a área visível.

| Verificação                                      | Resultado                                              |
| ------------------------------------------------ | ------------------------------------------------------ |
| Unitários e contratos                            | 12/12 passaram                                         |
| Serviço desktop, preferências e ícone executável | 11/11 passaram                                         |
| Funcionais, segurança, carga e interface         | 64/64 passaram                                         |
| Revalidação final de voz/interface/temas/teclado | 2/2 passaram, casos já incluídos na contagem funcional |
| Cobertura de linhas no escopo medido             | 96,37%                                                 |
| Cobertura de ramificações no escopo medido       | 80,99%                                                 |
| `npm audit`                                      | 0 vulnerabilidades conhecidas na consulta realizada    |

A cobertura usa 61 casos de backend e mede os módulos de negócio e adapters de
segurança, mídia e provedores configurados em `test:coverage`. Não mede toda a
aplicação, SQL ou a execução da GUI Electron. Os 87 casos principais não somam
novamente os testes repetidos na medição de cobertura ou na revalidação da UI.

As novas conexões foram exercitadas para descoberta de modelos, headers sem
segredos em URLs, cofre, idempotência, isolamento, rascunhos e respostas
malformadas/incompletas. A voz foi testada com áudio/vozes artificiais somente
nos testes: transcrição editável sem envio automático, seleção/velocidade/parada,
negação de microfone e concessão tardia após sair da tela. O teste interrompe o
stream concedido depois da navegação. Não houve teste de hardware real aqui.

Temas claro/escuro, fonte maior, navegação por teclado, editor e prévia tiveram
verificações WCAG AA automatizadas. As [capturas claras](studio-light.png) e
[escuras](studio-dark.png) usam dados exclusivos de teste. As preferências do
processo principal são restritas a valores conhecidos e à janela/origem local.
A persistência entre instâncias do armazenamento foi testada; o workflow Windows
também inclui a jornada de reabertura do aplicativo instalado.

O ensaio de carga tem 120 segundos de carga sustentada e estágios com 10, 50 e
100 operações concorrentes. O [JSON de evidências](evidence-0.4.0.json) informa
máquina, HTTPs, operações, latências, conflitos esperados e memória. Ele não
mede provedores reais nem demonstra capacidade de uma futura implantação AWS.

O [manifesto do pacote](../installer-0.4.0.json) registra a integridade, comparação
com a fonte, ícones e preservação das seções de código do Electron. Sem um
certificado configurado, o instalador continua **não assinado**. O aviso relatado
foi SmartScreen de editor não identificado; não foi relatada uma detecção com
nome de malware. Não foi executado um scanner antimalware nesta máquina.
O workflow Windows registra separadamente o estado de assinatura e a eventual
varredura do Defender; indisponibilidade não é tratada como aprovação.

Não há homologação de contas reais, microfone/voz do sistema ou GUI Windows nesta
sessão, nem implantação AWS, cobrança de assinaturas ou certificação comercial.
Veja [assinatura](windows-trust.md) e [o que falta antes da AWS](before-aws.md).
