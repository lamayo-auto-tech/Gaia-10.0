> Versão atual: 0.3.0. Consulte também o [guia de operação](commercial/operations.md)
> e as [evidências e limites](commercial/validation.md). As referências a marcos
> anteriores abaixo descrevem a evolução da distribuição.

# Instalar o GAIA 0.2 no Windows

O arquivo **executavelgaia2.exe**, na raiz da branch `gaia-windows-installer`,
instala o GAIA no Windows 10/11 x64. Electron, Node e PostgreSQL estão incluídos.

1. Feche o GAIA anterior.
2. Baixe `executavelgaia2.exe` e abra o instalador.
3. Instale para o seu usuário e abra o atalho GAIA.
4. Crie sua conta e espaço na primeira abertura. As demais contas usam convite.
5. Em Campanhas, crie seu primeiro rascunho. Em Conexões, siga a ajuda de cada
   provedor, salve as credenciais e clique em Verificar conexão.
6. Para IA, configure Gemini, verifique a chave e selecione um modelo retornado.
   Depois revise o aviso e autorize cada envio no Assistente.

O programa fica em `%LOCALAPPDATA%\Programs\GAIA`. Os dados ficam em
`%APPDATA%\GAIA`, separados da instalação:

- `postgres`: PostgreSQL 15 e dados locais.
- `credentials.dpapi`: credenciais do banco protegidas pelo Windows.
- `security.dpapi`: chaves do cofre/autenticação protegidas pelo Windows.
- `backups`: snapshots criptografados antes das atualizações de schema e os
  manifests de verificação da restauração.

Não apague esses arquivos para corrigir uma falha. Um arquivo de chave ausente
ou impossível de descriptografar provoca erro de recuperação, sem recriar um
cofre vazio sobre os dados. A proteção é vinculada ao usuário Windows atual.
Não há exportação portátil/recuperação por interface nesta versão.

A atualização preserva os dados. Antes de mudar o schema, autentica o dump e
restaura em uma nova base `gaia_verify_*`, comparando migrations, contagens e
constraints. Só remove essa base temporária depois de verificar; nunca restaura
sobre o banco original. Falha de verificação interrompe a migração. Dumps maiores
que 128 MiB falham explicitamente.

O desinstalador remove o programa e os atalhos e mantém o perfil e o banco.
Backups ficam no mesmo disco e dependem das chaves desta instalação; mantenha
uma política de recuperação adequada antes de armazenar dados insubstituíveis.

## Integridade e validação

`executavelgaia2.exe.sha256` contém o hash do instalador. Ainda não há assinatura
digital. O Windows pode identificar o editor como desconhecido.

O workflow `windows-desktop.yml` instala o pacote, abre sem Node/Docker no PATH,
cria conta/campanha, fecha/reabre e verifica a preservação de dados/DPAPI.
Workflow configurado não equivale a execução aprovada: confira o resultado na
aba Actions do repositório. As verificações executadas nesta entrega e seus
limites estão em [functional-validation.md](functional-validation.md).

## Build reproduzível a partir das versões fixadas

`npm run desktop:build` baixa assets HTTPS e verifica SHA256, compila server/client,
instala somente dependências de produção no pacote e cria NSIS. O SHA é calculado
sobre o arquivo gerado; timestamps e compressão podem impedir igualdade bit a bit
entre builds. Configurações locais, testes, dados e credenciais não entram no
payload. O instalador anterior `gaiaexecutavelwd.exe` é histórico M0.

## Se aparecer erro ao abrir (0.2.1)

Clique em **Copiar diagnóstico** na janela do erro e cole o texto no atendimento.
O texto informa versão, etapa e códigos do processo, sem credenciais ou caminhos
pessoais. A cópia também fica em `%APPDATA%\GAIA\diagnostico-inicializacao.json`.
Não é necessário procurar o log do PostgreSQL. Não apague a pasta de dados.

O pacote 0.2.1 corrige o controle de processos filhos e separa os logs de cada
abertura. Isso trata falhas possíveis do lançador; a causa do erro genérico
`DESKTOP_POSTGRES_COMMAND_FAILED` no computador relatado não foi confirmada.
