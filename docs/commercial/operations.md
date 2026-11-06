# Operação do aplicativo 0.3

## Instalar e atualizar

Use `executavelgaia2.exe` no Windows 10/11 x64. O pacote inclui os runtimes e o
PostgreSQL; não instale Docker, Node ou banco separadamente. Feche o GAIA antes
de atualizar. O instalador mantém `%APPDATA%\GAIA`; a desinstalação não remove
os dados do usuário. Não apague a pasta do banco para resolver falha de abertura.

O laboratório Docker descrito em [operations.md](../operations.md) continua M0.
Ele serve para regressão de infraestrutura e não substitui o runtime desktop.

## Configuração e publicação

Crie a conta pela janela nativa. Não existe senha pública, conta visitante ou
campanha de demonstração. A primeira conta é proprietária da instalação. Outras
contas entram por convite vinculado ao e-mail. Guardar a senha é necessário:
recuperação por e-mail não está implementada nesta distribuição local.

Em Conexões, use os formulários específicos. A verificação consulta as APIs;
credencial salva não significa publicação autorizada. Meta precisa das
permissões de leitura/gestão e de acesso às páginas/pixels usados. Google Ads
precisa de OAuth e token de desenvolvedor; conta de administrador precisa do
login-customer-id correto. Para IA, selecione um modelo verificado. Não envie
credenciais pelo chat ou pelo suporte.

A revisão de publicação exige recursos atuais da conta e um plano válido.
Aprovar cria pausado; ativar exige nova aprovação. Os limites de orçamento são
nominais: a plataforma pode aplicar suas próprias regras de entrega/cobrança.
Parada global/de espaço bloqueia novas publicações, ativações e ajustes; **não
promete pausar automaticamente tudo que já está ativo**. Use a ação Pausar e
confira a plataforma se houver falha de conexão ou resultado incerto.

Uma alteração externa de estado/orçamento pode invalidar uma ação. Use
**Atualizar estado na plataforma** e revise novamente. Uma falha conhecida em
publicação parcial pode ser retomada com nova aprovação quando os recursos
confirmados continuam pausados e o conteúdo não mudou. Resultado incerto não é
repetido automaticamente. Para corrigir textos/configuração já publicada, use
**Duplicar como rascunho** e revise a nova campanha; os recursos anteriores não
são apagados pela duplicação.

## Métricas e autonomia

A coleta pode ser solicitada por período de até 90 dias. A coleta periódica
reprocessa os últimos sete dias e pode ser habilitada sem execução automática.
Registros obsoletos do intervalo são removidos somente após consulta válida.
Uma falha de API não é convertida em zero. Confira o intervalo e a última coleta.

L2 exige configuração explícita do proprietário: Gemini, ações habilitadas,
limites, amostra mínima, intervalo e cota diária. O aplicativo precisa ficar
aberto. L0/L1 não executam decisões sem aprovação. As políticas são verificadas
no servidor em cada etapa; mudar credenciais, versões, permissões ou limites
invalida propostas antigas. A aprovação humana não permite ultrapassar os
limites. Ajustes de orçamento têm variação máxima de 20% e intervalo mínimo de
24 horas. A execução é registrada junto ao resultado confirmado.

## WhatsApp

Registre o consentimento e a fonte da autorização. Somente templates aprovados
compatíveis são aceitos: texto com variáveis numéricas, sem mídia/botões
incompatíveis. Confira destinatário e texto antes de aprovar. A Meta pode cobrar;
o limite local é 100 envios/24h e 10/minuto por espaço. Aceita pela Meta não
significa entregue ou lida.

Entrega, leitura, opt-out por resposta e aprovação por WhatsApp exigem um webhook
público HTTPS. A distribuição local não expõe a porta na internet. Na futura
hospedagem, configure o endpoint `/api/v1/webhooks/whatsapp/{workspaceId}/{id}`
com o mesmo token de verificação e segredo do aplicativo Meta. Nunca publique
esses segredos na URL de documentação ou no repositório.

O webhook autentica o corpo com `X-Hub-Signature-256` e confere conta/número.
Opt-out por SAIR/PARE/STOP/CANCELAR invalida consentimento e concessões pendentes.
Permitir aprovações por um número exige senha do proprietário e consentimento
separado. A resposta APROVAR com código só vale para aquele número, decisão,
versões e prazo. Replay não cria outra ação. Sem webhook público, faça a
aprovação no painel.

## Cópias e restauração

- Antes de upgrade: dump PostgreSQL criptografado, com ensaio de restauração em
  banco separado.
- Com o aplicativo aberto: uma cópia automática a cada 24 horas, verificada em
  outra base, retenção de sete cópias no perfil ativo.
- Em Configurações: exportação portátil protegida por senha de pelo menos 16
  caracteres. Ela inclui dados, imagens e chaves necessárias à recuperação,
  autenticados e criptografados. Guarde arquivo e senha fora do computador.

As cópias automáticas dependem das chaves desta instalação. O limite de conteúdo
serializado é 128 MiB; arquivos incompletos não entram na lista de cópias
verificadas. Confira a data da última cópia e use exportação portátil. Nenhuma
cópia no mesmo disco oferece proteção contra perda do equipamento.

A restauração requer proprietário da instalação, senha atual e confirmação.
Dados entram em uma base nova, com migrations conhecidas, constraints e chaves
verificadas; SQL do arquivo não é executado. Somente após a validação o perfil é
selecionado para a próxima abertura. Feche e abra o GAIA e entre com a conta da
cópia. Sessões são revogadas, filas pendentes são canceladas ou sinalizadas como
incertas e a parada de segurança fica ativa. Recursos/gastos externos não são
revertidos: reconcilie as plataformas antes de reativar operações.

O cluster físico permanece em `%APPDATA%\GAIA\postgres`. Após uma restauração,
`active-profile.json` indica a base `gaia_restore_...` e as chaves/imagens ficam
no respectivo diretório `recovered`. O banco anterior e seus arquivos são
preservados. Retorno a um perfil anterior é uma operação técnica: pare o
aplicativo, proteja uma cópia integral do diretório e confira conjuntamente o
marcador, as chaves e a base correspondente. Não altere somente uma parte nem
apague o cluster.

## Diagnóstico e homologação

Use a referência de erro e **Copiar diagnóstico** quando a inicialização falhar.
O diagnóstico é limitado a informações operacionais seguras; não envie arquivos
`.dpapi`, banco, dump ou tokens. Estado incerto de campanha exige conferência no
provedor antes de repetir a ação.

Testes locais e fixtures demonstram os casos exercitados. A instalação GUI do
pacote final em Windows e as contas reais das plataformas requerem homologação
própria. O workflow Windows instala o pacote, remove Node/Docker do PATH do
aplicativo, testa persistência/DPAPI e verifica preservação na desinstalação. A
configuração do workflow não é uma declaração de que a execução passou.
