# Read-only OAuth authentication against the official PicPay Checkout SANDBOX.
# Run manually on a trusted local Windows machine. No charge or subscription
# operations are supported by this script. No secrets written to disk/logs.
# Requires PicPay Checkout "Teste Checkout API" client_id/client_secret.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$uri = 'https://ecommerce-api.svcp.ppay.me/oauth2/token'
Write-Host 'GAIA | PicPay Checkout - validação OAuth em SANDBOX'
Write-Host 'Esta operação testa somente autenticação. Não cria ou cobra assinaturas.'
$clientId = (Read-Host 'Client ID do Teste Checkout API').Trim()
if ($clientId -notmatch '^[a-zA-Z0-9_-]{8,128}$') {
  throw 'PICPAY_CHECKOUT_CLIENT_ID_INVALIDO'
}
$maskedSecret = Read-Host 'Client Secret do Teste Checkout API (oculto)' -AsSecureString
if (-not $maskedSecret -or $maskedSecret.Length -lt 8) {
  throw 'PICPAY_CHECKOUT_CLIENT_SECRET_INVALIDO'
}
$pointer = [IntPtr]::Zero
try {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($maskedSecret)
  $secretText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  $requestBody = @{
    grant_type = 'client_credentials'
    client_id = $clientId
    client_secret = $secretText
  } | ConvertTo-Json -Compress
  # Never write the body or response/token to a file, event log or console.
  $response = Invoke-RestMethod -Uri $uri -Method POST -ContentType 'application/json' -Headers @{ Accept = 'application/json' } -Body $requestBody -TimeoutSec 15 -MaximumRedirection 0
  if (-not $response -or
      -not ($response.access_token -is [string]) -or
      $response.access_token.Length -lt 20 -or
      -not $response.expires_in -or
      [int]$response.expires_in -lt 30) {
    throw 'PICPAY_OAUTH_RESPOSTA_INVALIDA'
  }
  Write-Host 'PICPAY_CHECKOUT_SANDBOX_OAUTH_AUTENTICADO'
  Write-Host 'Autenticação real concluída no sandbox. Nenhuma cobrança realizada.'
  Write-Host 'A permissão para criar planos/assinaturas ainda exige homologação separada.'
} catch {
  # Do not echo raw exceptions. PowerShell web exceptions can include sensitive
  # headers/body. Never claim success if the provider returned an error.
  throw 'PICPAY_CHECKOUT_SANDBOX_OAUTH_NAO_CONFIRMADO'
} finally {
  if ($pointer -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
  Remove-Variable -Name secretText,requestBody,response,clientId,maskedSecret -ErrorAction SilentlyContinue
}
