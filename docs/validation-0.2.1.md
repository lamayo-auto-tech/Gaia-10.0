# Correção de inicialização 0.2.1

O usuário relatou `DESKTOP_POSTGRES_COMMAND_FAILED` ao abrir o instalador 0.2.
Essa mensagem antiga não identifica qual comando falhou. O log do computador não
estava disponível e não houve acesso remoto ao Windows. Não foi confirmada a causa
específica da falha apresentada.

## Alterações

- O lançador usa spawn com stdio fechado e confirma o evento exit. Não depende do
  fechamento de pipes que um descendente do PostgreSQL pode herdar.
- Saída por sinal e timeout são falhas explícitas, nunca sucesso por código nulo.
- Filhos usam diretório do binário e não herdam opções PG* de outra instalação.
  No Windows, ComSpec aponta para o cmd.exe do SystemRoot para o uso interno do pg_ctl.
- O arquivo de startup é exclusivo de cada abertura, evitando reutilizar um log
  ainda aberto por um processo anterior no Windows.
- A tela de erro distingue criar/verificar/iniciar/encerrar banco. O botão
  **Copiar diagnóstico** copia versão, plataforma, etapa, motivo e códigos.
  Não copia caminho pessoal, argumentos, ambiente, senha ou erro nativo bruto.
- A falha de startup também consulta somente o trecho final do log desta tentativa e retorna categorias permitidas (porta, acesso, espaço, configuração ou recuperação). O texto bruto não entra no diagnóstico.
- A mesma informação é gravada em diagnostico-inicializacao.json no perfil.
  Credenciais, migrations e dados existentes não foram redefinidos.

## Verificações executadas

| Verificação                                         | Resultado                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| npm run check                                       | Passou: contratos, tipos, lint, 11 testes, build e scanner                            |
| npm run desktop:test                                | 8 testes passaram                                                                     |
| npm run test:functional                             | 23 testes passaram, incluindo UI e PostgreSQL reais                                   |
| Reprodução do problema de herança de pipes          | Passou: novo lançador termina sem esperar o descendente                               |
| Falha real de configuração no PostgreSQL temporário | Detectada automaticamente; banco preservado e reaberto após reparar somente a fixture |
| Diagnóstico sem segredos                            | Passou, com erro bruto e caminho como entradas de teste                               |
| Dependências DLL dos comandos PostgreSQL            | Closure de 19 binários/bibliotecas sem DLL não sistêmica ausente                      |

Os testes foram executados em Linux. O teste gráfico do instalador 0.2.1 no Windows
não foi executado nesta sessão. A consulta aos runs do GitHub Actions pela CLI foi
bloqueada pela rede; não há resultado de CI Windows confirmado aqui. Não há
homologação externa de contas/provedores ou novos recursos de marketing neste patch.

Se o problema continuar no computador do usuário, usar **Copiar diagnóstico** na
nova janela fornece a próxima evidência necessária sem localizar logs manualmente.
[Escopo funcional da versão 0.2](functional-design.md).

## Instalador verificado

`executavelgaia2.exe`, versão 0.2.1: 142.831.631 bytes. SHA256:
`19f80fb143d3f33fe39b04618cb5eb0c52367c96bf8769d6045e7aa9174d1e71`.

CRC NSIS passou; conteúdo extraído corresponde ao código testado, incluindo o
novo lançador, a tela de erro e as migrations. Executáveis do payload são Windows
x64. Perfil, credenciais locais e dependências de desenvolvimento não foram
incluídos. [Manifest](installer-0.2.1.json).

A resolução da falha no computador relatado ainda precisa ser confirmada pela
execução da nova versão; inspeção do pacote não equivale a teste gráfico Windows.
