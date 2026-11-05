# GAIA para Windows

O arquivo **gaiaexecutavelwd.exe**, na raiz do repositório, instala o GAIA como
aplicativo para Windows 10/11 de 64 bits. Não exige Docker, Node.js, PostgreSQL,
PowerShell de configuração ou ferramentas de desenvolvimento instaladas pelo
usuário. O instalador contém o programa, o runtime e o banco de dados necessários.

## Instalar e usar

1. Baixe `gaiaexecutavelwd.exe` e abra o arquivo.
2. Conclua as etapas do instalador.
3. Abra **GAIA** pelo atalho da área de trabalho ou pelo menu Iniciar.
4. Para encerrar, feche a janela. O aplicativo também encerra seu banco local.

O programa verifica a API e o banco antes de apresentar a interface. A primeira
abertura prepara um banco exclusivo. Não pede chave de API nem configura conta
de demonstração. A instalação e a primeira abertura usam os componentes incluídos
no arquivo; não baixam outro runtime. Integrações futuras com plataformas externas
continuarão dependendo de internet e de credenciais válidas.

Esta versão contém a **fundação M0**: consulta de disponibilidade real da API e
do banco. Login, campanhas, métricas de anúncios e automação ainda não estão
implementados. O formato de aplicativo não adiciona essas funcionalidades.

## Seus dados

O programa fica por padrão em `%LOCALAPPDATA%\Programs\GAIA`. Os dados ficam em
`%APPDATA%\GAIA`, separados da instalação. Atualizar ou desinstalar o programa
preserva a pasta de dados. Feche o GAIA antes de atualizar/desinstalar. Não apague
a pasta de dados para contornar um erro de inicialização.

Credenciais locais são geradas na primeira abertura e protegidas pela DPAPI do
Windows para o usuário atual. Nenhum segredo do ambiente de desenvolvimento é
incluído no instalador. Copiar somente a pasta para outro usuário/computador não
constitui um procedimento de recuperação: a proteção do Windows está vinculada
ao contexto do usuário. Agendamento/retensão e recuperação entre computadores
exigem o marco de backup correspondente. Bancos antigos em Docker continuam
separados; esta versão não importa ou modifica seus registros.

## Verificação desta entrega

- Instalador PE/NSIS gerado neste ambiente Linux com componentes Windows fixados.
- Componentes incluídos: Electron 45.2.3 e PostgreSQL 15.19, além das DLLs C++
  redistribuídas necessárias. Downloads e versões estão em `desktop/assets.json`.
- Checksums do Electron conferidos com a publicação oficial; o build também
  verifica os SHA256 fixados de todos os arquivos antes de extraí-los.
- Testes nativos de PostgreSQL sem Docker confirmaram readiness, isolamento em
  loopback, recusa de origem externa, permissões DML, encerramento, reabertura,
  persistência e recusa de credencial incorreta/banco desconhecido.
- Tipagem, lint, build, contratos e scanner continuam fazendo parte de `check`.
- A execução do instalador e da janela em um **Windows real ainda não foi
  realizada nesta sessão**. Não apresentar esse gate como aprovado. O workflow
  `windows-desktop.yml` instala o pacote em Windows, remove Node/Docker do PATH
  do aplicativo, abre e reabre a janela e verifica DPAPI e desinstalação.
- O `.exe` não tem assinatura digital de editor. Não foi fornecido certificado
  de assinatura; a distribuição não deve ser anunciada como assinada.

O hash de integridade acompanha o arquivo em `gaiaexecutavelwd.exe.sha256`.
Ele verifica o arquivo recebido, não substitui assinatura de editor nem os testes
do sistema operacional de destino.

## Manutenção e build

Os requisitos a seguir são de quem compila o instalador, não do usuário final:
Node 24/npm 11, Python 3.13 e acesso aos destinos dos componentes fixados.

```sh
npm ci
npm run check
npm run desktop:build
npm run desktop:test
```

`desktop:build` baixa componentes fixados para `.local/desktop-downloads`, monta
uma aplicação com dependências de produção e usa NSIS para produzir
`gaiaexecutavelwd.exe` e seu SHA256 na raiz. Dados do usuário, `.local`, segredos,
fixtures, ferramentas de desenvolvimento e binários Docker não são copiados
para o aplicativo. Licenças do Electron/Chromium, PostgreSQL e os avisos fornecidos
com as bibliotecas C++ são incluídos no pacote.

O arquivo supera o limite de blobs comuns do GitHub; `.gitattributes` declara
Git LFS para versioná-lo. O arquivo binário real está no checkout. Publicação
remota, upload LFS e execução de GitHub Actions não foram realizados nesta sessão.
No CI, o instalador é recompilado das fontes e entregue como artifact.

## Arquitetura do aplicativo

O processo principal do Electron mantém o Node embutido fora do renderer.
A janela usa sandbox, isolamento de contexto, sem Node no renderer, CSP local,
bloqueio de navegação externa e de novas janelas. Permissões não usadas são
negadas. Não há importação de CA no Windows nem acesso da API/banco pela LAN.

O PostgreSQL é iniciado como processo do usuário, sem serviço global, com SCRAM e
porta dinâmica em `127.0.0.1`. A API também escuta somente loopback e serve os
assets locais na mesma origem; origens e Host externos são recusados. O tráfego
HTTP de loopback não requer certificados locais. Não há promessa de proteção
contra administrador do computador ou processo malicioso do mesmo usuário.

Worker/scheduler usam as mesmas implementações operacionais da versão de
desenvolvimento e encerram antes do PostgreSQL. Continuam sem tarefas de negócio.
A migration 0001 publicada permanece inalterada; banco com versão/identidade
desconhecida é recusado sem reset. Falhas são exibidas por código sanitizado,
preservando dados e evitando mostrar senhas ou strings de conexão.
