# Aparência 0.5 — compacta, discreta e personalizável

O padrão usa grafite, violeta suave, divisórias finas, ícones próprios e poucos
realces. A referência cyberpunk aparece nos detalhes; os controles mantêm texto
legível e estados identificáveis. Não há fontes baixadas, animações de neon ou
bibliotecas novas de execução.

## Disposição

- Texto base de 13 px, ajustável de 12 a 18 px. O título principal fica em
  aproximadamente 23 px no padrão, em vez dos antigos títulos de até 48 px.
- Controles compactos de 34 px, opção confortável de 40 px, cantos discretos e
  espaçamentos menores. Os elementos crescem com o tamanho do texto.
- Cabeçalho de 64 px e navegação de 184 px, com opção de somente ícones. Os
  botões mantêm nomes acessíveis e indicação de foco ao usar o teclado.
- Em telas largas, comando à esquerda e lista/detalhes à direita. Em telas
  menores, as áreas se empilham. O editor continua usando diálogo com rolagem.
- O resumo mostra planos não arquivados, rascunhos/em revisão, estado ativo
  registrado e conexões de IA configuradas. São contagens dos dados carregados
  do espaço, não receitas, métricas de anúncio ou garantia de cota disponível.
  O estado ativo salvo deve ser confirmado pela coleta da campanha.

![Estúdio compacto](screenshots/studio-0.5.png)

## Personalização

Abra **Configurações → Personalização**. As mudanças são aplicadas imediatamente.

| Opção       | Escolhas                                                         |
| ----------- | ---------------------------------------------------------------- |
| Estilos     | Obsidiana, Rubi, Maré, Papel                                     |
| Tema        | Escuro, claro ou sistema                                         |
| Superfícies | Grafite, azul profundo ou ametista                               |
| Cores       | Destaque, fundo e painéis com seletor de cor                     |
| Fonte       | Sistema, Verdana ou Consolas, conforme disponíveis no computador |
| Texto       | 12, 13, 14, 15, 16 ou 18 px                                      |
| Espaçamento | Compacto ou confortável                                          |
| Navegação   | Ícones e nomes ou somente ícones                                 |
| Cantos      | Retos, suaves ou arredondados                                    |
| Iluminação  | Sutil ou desligada                                               |

Os estilos prontos alteram a paleta, preservando os ajustes de tamanho e
disposição. **Restaurar aparência padrão** repõe todas as preferências visuais.
Textos, textos secundários e links recebem cores calculadas para suas próprias
superfícies; a cor escolhida continua nos botões e detalhes. Isso preserva a
legibilidade mesmo se o usuário escolher fundo claro e painéis escuros.

![Controles de personalização](screenshots/appearance-0.5.png)

## Persistência e limites de segurança

O desktop salva apenas um objeto de exibição em `%APPDATA%\GAIA\appearance.json`,
independente da porta local escolhida ao iniciar. No navegador, o cache não
sensível usa `gaia.appearance.v1`. A chave do cache permanece a mesma para ler as
preferências anteriores; o objeto agora possui `version: 2`.

As preferências antigas de tema, destaque e texto normal/grande são lidas e
convertidas para o novo formato. Texto grande mantém 18 px. O banco, as campanhas,
as credenciais, os limites de uso e as aprovações não são modificados.

A ponte do desktop aceita somente campos conhecidos, cores hexadecimais e
valores de listas fechadas. Arquivo danificado, versão desconhecida ou conteúdo
fora dos limites não bloqueia a abertura do aplicativo. URLs, caminhos, código,
CSS arbitrário e credenciais são recusados. A ponte continua limitada à janela
principal e à origem local atual; não oferece acesso geral a arquivos/processos.

## Validação e limites da entrega

A evidência automatizada está em [evidence-0.5.0.json](evidence-0.5.0.json), e a
verificação do pacote em [installer-0.5.0.json](../installer-0.5.0.json).
Os testes exercitam API e interface compiladas, PostgreSQL real temporário,
perfis antigos e novos de aparência, teclado, tela estreita, temas e cores
personalizadas. Respostas dos provedores e áudio são fixtures nos testes.

A cobertura de código dos módulos de negócio não mede cobertura visual, SQL ou
Electron. A suíte verifica regras de contraste e jornadas com axe; isso não
substitui uma auditoria humana de acessibilidade. As imagens são de dados de
teste, não de campanhas publicadas.

O instalador contém os runtimes, sem exigir Docker, Node.js ou PostgreSQL
separados. Continua sem assinatura digital; o aviso SmartScreen de editor não
identificado pode permanecer. Não houve execução da GUI Windows ou scanner de
malware neste ambiente Linux. Testes em hardware Windows, voz real e contas dos
provedores permanecem necessários. A carga anterior da versão 0.4 é histórica;
a mudança visual não estabelece capacidade de uma hospedagem pública.

AWS, domínio e assinaturas comerciais continuam para a etapa posterior. Consulte
[o que falta antes da AWS](before-aws.md) e
[o diagnóstico de limites de IA](usage-limits-0.4.1.md), incluído nesta versão.
