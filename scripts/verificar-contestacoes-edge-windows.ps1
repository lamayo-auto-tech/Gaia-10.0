#Requires -Version 5.1
# GAIA - validação real de Contestações PicPay Sandbox via Edge Function.
# Não imprime nem salva chaves; não gera cobranças ou envio de defesa.
[CmdletBinding()]
param([ValidateSet('auth','read')][string]$Acao='auth')
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$endpoint='https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-chargeback-sandbox-probe'
$client=$null; $request=$null; $response=$null; $handler=$null; $jwt=$null; $key=$null
function RevealInMemory([Security.SecureString]$s) {
  $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try {return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)}
  finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}
}
try {
  Write-Host 'GAIA: validacao somente no sandbox, sem pagamentos.'
  $jwt=RevealInMemory (Read-Host 'Chave anon LEGADA JWT do Supabase GAIA' -AsSecureString)
  $key=RevealInMemory (Read-Host 'GAIA_CHARGEBACK_SANDBOX_PROBE_KEY' -AsSecureString)
  if ($jwt -notmatch '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' -or
      $key -cnotmatch '^[A-Za-z0-9_-]{43,128}$') {Write-Host 'Formato de chave invalido'; exit 2}
  [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
  Add-Type -AssemblyName System.Net.Http
  $handler=[System.Net.Http.HttpClientHandler]::new()
  $handler.AllowAutoRedirect=$false
  $client=[System.Net.Http.HttpClient]::new($handler)
  $client.Timeout=[TimeSpan]::FromSeconds(25)
  $request=[System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post,$endpoint)
  $request.Headers.Authorization=[System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$jwt)
  $request.Headers.Add('x-gaia-probe-key',$key)
  $request.Headers.Add('x-gaia-probe-action',$Acao)
  $request.Headers.Accept.Add([System.Net.Http.Headers.MediaTypeWithQualityHeaderValue]::new('application/json'))
  $response=$client.SendAsync($request).GetAwaiter().GetResult()
  $raw=$response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  if($raw.Length -gt 4000){throw 'unexpected'}
  $obj=$raw|ConvertFrom-Json
  $status=[string]$obj.status
  $http=[int]$response.StatusCode
  if($http -eq 200 -and $Acao -eq 'auth' -and $status -ceq 'OAUTH_CONFIRMED'){
    Write-Host 'SUCESSO: OAUTH_CONFIRMED (sandbox).' -ForegroundColor Green
    exit 0
  }
  if($http -eq 200 -and $Acao -eq 'read' -and $status -ceq 'READ_ONLY_CONFIRMED'){
    Write-Host 'SUCESSO: READ_ONLY_CONFIRMED (sandbox).' -ForegroundColor Green
    exit 0
  }
  if($http -eq 503 -and $status -ceq 'DISABLED_NOT_CONFIGURED'){
    Write-Host 'DESABILITADO: altere GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED para true.' -ForegroundColor Yellow
    exit 3
  }
  if($http -eq 403 -and $status -ceq 'ACCESS_DENIED'){
    Write-Host 'Chave de operador incorreta.' -ForegroundColor Yellow
    exit 4
  }
  Write-Host 'Nao confirmado: verifique o JWT legado, a configuracao ou a API PicPay.' -ForegroundColor Yellow
  exit 5
} catch {
  Write-Host 'Nao confirmado: falha de conexao ou autenticacao (sem imprimir erros sensiveis).' -ForegroundColor Yellow
  exit 1
} finally {
  if($null -ne $response){$response.Dispose()}
  if($null -ne $request){$request.Dispose()}
  if($null -ne $client){$client.Dispose()}
  if($null -ne $handler){$handler.Dispose()}
  $jwt=$null;$key=$null
}
