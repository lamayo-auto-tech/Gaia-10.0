# GAIA Windows Candidate 377113730d0d (17/11/2026)

**Status:** nova compilação Windows x64 para avaliação, gerada em Linux no Render e publicada após checagem de SHA-256. **Abertura e instalação no Windows 11 ainda não homologadas.**

- Fonte da compilação: commit [377113730d0d7b47e168aa3d20f219735eac54e1](https://github.com/keday49c/Gaia-10.0/commit/377113730d0d7b47e168aa3d20f219735eac54e1).
- Arquivo: `gaia-1.4.0-candidate-377113730d0d-windows-x64.exe`.
- Tamanho: **156886568 bytes**.
- SHA-256 verificado pelo processo de publicação: `09eccb668782824e82538bcd73938f678382f0fc9775aa7b2bd6d1efba1de3dd`.
- [Link direto para o instalador de avaliação](https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-377113730d0d-windows-x64.exe).
- Build Render: `dep-dbua8q5bedkc7398ji50` no serviço `gaia-candidate-installer-preview`, status `live`.
- [Site Wix atualizado](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/).
- Distribuição atual: Render e link/manifesto no GitHub. O arquivo binário **não** é um asset do GitHub Releases.

## Correção desta compilação

Na janela NSIS de diretório, a callback `.onVerifyInstDir` fazia verificações enquanto o usuário alterava a pasta, podendo deixar o botão **Instalar** ou o **OK** do seletor bloqueado. A validação de propriedade da pasta foi movida para o clique de confirmação (`GaiaValidateDestinationOnLeave`). A seção de instalação continua fazendo a verificação de propriedade antes de qualquer cópia, inclusive em `/S /D=`.

O empacotador também verifica o runtime Electron e os recursos essenciais do GAIA antes de gerar o instalador. A interface continua com cadastro Free sem convite obrigatório.

## Teste sem sobrescrever dados

1. Feche todas as janelas do GAIA. Baixe o novo EXE e confira o SHA-256 usando `Get-FileHash`.
2. Instale em pasta **nova e vazia** sob `%LOCALAPPDATA%\Programs`. Não reutilize uma instalação incompleta sem marcador; não apague `%APPDATA%\GAIA`.
3. Na interface, confira que é possível selecionar um destino novo e clicar em Instalar.
4. Verifique os arquivos `GAIA.exe`, `icudtl.dat`, `resources.pak`, `v8_context_snapshot.bin`, `resources\component-versions.json`, `resources\app\desktop\main.mjs`, `resources\postgres-tools\bin\pg_dump.exe` e `gaia-install.id`.
5. Só após concluir a instalação, teste abrir, cadastrar conta Free sem convite e reabrir.

### Alternativa quando o seletor continuar travado

O NSIS aceita instalação silenciosa no diretório fornecido por `/D=`, como **último argumento e sem aspas no valor**, mesmo quando o caminho contém espaços. Exemplo (PowerShell 5.1):

```powershell
$exe = Join-Path $env:USERPROFILE "Downloads\gaia-1.4.0-candidate-377113730d0d-windows-x64.exe"
$dest = Join-Path $env:LOCALAPPDATA ("Programs\GAIA-Candidate-Teste-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
$expected = "09eccb668782824e82538bcd73938f678382f0fc9775aa7b2bd6d1efba1de3dd"
if ((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected) { throw "HASH_INVALIDO" }
if (Test-Path -LiteralPath $dest) { throw "DESTINO_JA_EXISTE" }
$p = Start-Process -FilePath $exe -ArgumentList "/S /D=$dest" -Wait -PassThru
Write-Host "Exit code:" $p.ExitCode "Destination:" $dest
```

**Avisos:** não há assinatura Authenticode; nem testes nativos Windows ou pagamentos homologados. O build registrou `WALLET_UI true`, portanto pode oferecer checkout que inicia cobranças reais. **Não efetue pagamentos durante a avaliação**. Nunca desative recursos de segurança do Windows para instalar; se houver bloqueio, pare e reporte.
