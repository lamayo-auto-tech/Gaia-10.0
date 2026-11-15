# GAIA - PicPay Empresas: verifica apenas autenticacao em sandbox.
# Nao cria cobrancas, nao cadastra chaves Pix e nao envia segredos ao GitHub/GAIA.
# Execute localmente com PowerShell 7+: & .\\scripts\\verificar-picpay-sandbox.ps1
# Nunca execute com gravacao de transcricao habilitada.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($PSVersionTable.PSVersion.Major -lt 7) {
    Write-Host 'Use PowerShell 7 ou superior.' -ForegroundColor Yellow
    exit 1
}
$endpoint = 'https://ecommerce-api.svcp.ppay.me/sandbox/oauth2/token'
Write-Host ''
Write-Host 'GAIA | PicPay Empresas | Teste seguro de autenticacao SANDBOX'
Write-Host 'Nenhuma cobranca sera criada. O token nao sera exibido ou salvo.'
Write-Host ''

$id = Read-Host 'Digite o CLIENT_ID de teste'
$secure = Read-Host 'Digite o CLIENT_SECRET de teste (entrada oculta)' -AsSecureString
$secret = $null
$payload = $null
$response = $null
try {
    if ([string]::IsNullOrWhiteSpace($id) -or $id -notmatch '^[A-Za-z0-9_-]{4,200}$') {
        throw 'ID_INVALIDO'
    }
    $secret = ConvertFrom-SecureString -SecureString $secure -AsPlainText
    if ($secret -notmatch '^[A-Za-z0-9_]{4,200}$') {
        throw 'SEGREDO_INVALIDO'
    }
    $payload = @{
        grant_type = 'client_credentials'
        client_id = $id
        client_secret = $secret
    } | ConvertTo-Json -Compress

    $response = Invoke-RestMethod -Uri $endpoint -Method Post `
        -ContentType 'application/json' -Headers @{ Accept = 'application/json' } `
        -Body $payload -TimeoutSec 20 -MaximumRedirection 0

    if ($response.token_type -ne 'Bearer' -or
        [string]::IsNullOrWhiteSpace([string]$response.access_token) -or
        [int]$response.expires_in -le 0) {
        throw 'RESPOSTA_INVALIDA'
    }

    Write-Host ''
    Write-Host 'OK: autenticacao no SANDBOX confirmada.' -ForegroundColor Green
    Write-Host 'Credenciais nao foram gravadas. Nenhum Pix foi criado.'
    Write-Host 'Comunique apenas: autenticacao OK (sem mostrar tokens).'
    exit 0
} catch {
    Write-Host ''
    Write-Host 'NAO CONFIRMADO: o sandbox recusou a autenticacao ou ocorreu erro de rede.' -ForegroundColor Yellow
    Write-Host 'Confira se gerou credenciais de TESTE (nao de producao).'
    Write-Host 'Nao compartilhe a mensagem bruta de erro, pois pode conter detalhes sensiveis.'
    exit 1
} finally {
    $payload = $null
    $response = $null
    $secret = $null
    $secure = $null
    $id = $null
}
