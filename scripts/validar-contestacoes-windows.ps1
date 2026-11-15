#Requires -Version 5.1
<#
PicPay Contestações / Sandbox. Não registra credenciais nem tokens.
Uso: .\validar-contestacoes-windows.ps1 -DocxPath '.\Credenciais de contestações.docx'
Opcional -Consultar: GET de leitura sem mostrar detalhes.
Não execute com transcrição PowerShell ativa.
#>
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string] $DocxPath,[switch] $Consultar)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$oauth='https://acquirer-platform.svc.ppay.me/oauth2/token'
$read='https://acquirer-platform.svc.ppay.me/v2/chargebacks'
$zip=$null; $reader=$null; $stream=$null; $client=$null; $handler=$null
$id=$null; $secret=$null; $token=$null
try {
  if (-not (Test-Path -LiteralPath $DocxPath -PathType Leaf)) {throw 'DOCX_INVALID'}
  $file=Get-Item -LiteralPath $DocxPath
  if ($file.Length -gt 1000000 -or $file.Length -lt 500) {throw 'DOCX_INVALID'}
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip=[System.IO.Compression.ZipFile]::OpenRead($file.FullName)
  $entry=$zip.GetEntry('word/document.xml')
  if ($null -eq $entry -or $entry.Length -gt 200000) {throw 'DOCX_INVALID'}
  $stream=$entry.Open(); $reader=[System.IO.StreamReader]::new($stream)
  $xmlText=$reader.ReadToEnd(); $reader.Dispose(); $reader=$null; $stream=$null
  $doc=[System.Xml.XmlDocument]::new()
  $doc.XmlResolver=$null
  $doc.LoadXml($xmlText)
  $ns=[System.Xml.XmlNamespaceManager]::new($doc.NameTable)
  $ns.AddNamespace('w','http://schemas.openxmlformats.org/wordprocessingml/2006/main')
  $lines=foreach ($p in $doc.SelectNodes('//w:p',$ns)) {
    ($p.SelectNodes('.//w:t',$ns)|ForEach-Object {$_.InnerText}) -join ''
  }
  $content=$lines -join [Environment]::NewLine
  $mid=[regex]::Match($content,'(?im)^\s*(?:client id|cliend id|cliente id|client_id)\s*:\s*(\S+)\s*$')
  $ms=[regex]::Match($content,'(?im)^\s*(?:client secret|cliente secret|client_secret)\s*:\s*(\S+)\s*$')
  if (-not $mid.Success -or -not $ms.Success) {throw 'CREDENTIALS_INVALID'}
  $id=$mid.Groups[1].Value; $secret=$ms.Groups[1].Value
  if ($id -cnotmatch '^[A-Za-z0-9_-]{12,200}$' -or $secret -cnotmatch '^[A-Za-z0-9_]{16,200}$') {throw 'CREDENTIALS_INVALID'}
  Write-Host 'Documento reconhecido. Autenticando SOMENTE no sandbox do PicPay.'
  [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
  Add-Type -AssemblyName System.Net.Http
  $handler=[System.Net.Http.HttpClientHandler]::new()
  $handler.AllowAutoRedirect=$false
  $handler.UseProxy=$false
  $client=[System.Net.Http.HttpClient]::new($handler)
  $client.Timeout=[TimeSpan]::FromSeconds(12)
  $payload=@{grant_type='client_credentials';client_id=$id;client_secret=$secret}|ConvertTo-Json -Compress
  $body=[System.Net.Http.StringContent]::new($payload,[Text.Encoding]::UTF8,'application/json')
  try {
    $res=$client.PostAsync($oauth,$body).GetAwaiter().GetResult()
    try {
      if (-not $res.IsSuccessStatusCode) {throw 'OAUTH_FAILED'}
      $text=$res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
      if ($text.Length -gt 16384) {throw 'OAUTH_FAILED'}
      $response=$text|ConvertFrom-Json
      if ($response.token_type -cne 'Bearer' -or
          [string]::IsNullOrWhiteSpace([string]$response.access_token) -or
          $response.access_token.Length -lt 20 -or
          [int]$response.expires_in -le 0 -or [int]$response.expires_in -gt 3600) {throw 'OAUTH_FAILED'}
      $token=[string]$response.access_token
    } finally {$res.Dispose()}
  } finally {$body.Dispose()}
  Write-Host 'OAUTH SANDBOX: CONFIRMADO.' -ForegroundColor Green
  if ($Consultar) {
    $req=[System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Get,$read)
    $req.Headers.Authorization=[System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$token)
    $req.Headers.Accept.Add([System.Net.Http.Headers.MediaTypeWithQualityHeaderValue]::new('application/json'))
    try {
      $res=$client.SendAsync($req).GetAwaiter().GetResult()
      try {
        if (-not $res.IsSuccessStatusCode) {throw 'READ_FAILED'}
        $text=$res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        if ($text.Length -gt 262144) {throw 'READ_FAILED'}
        $obj=$text|ConvertFrom-Json
        if ($null -eq $obj) {throw 'READ_FAILED'}
        Write-Host 'CONSULTA SOMENTE LEITURA: CONFIRMADA (dados ocultados).' -ForegroundColor Green
      } finally {$res.Dispose()}
    } finally {$req.Dispose()}
  }
  Write-Host 'Nenhuma cobrança, estorno, defesa ou licença foi gerada.'
  exit 0
} catch {
  Write-Host 'NAO CONFIRMADO: credenciais, rede ou permissões de sandbox.' -ForegroundColor Yellow
  exit 1
} finally {
  if ($null -ne $reader) {$reader.Dispose()}
  if ($null -ne $stream) {$stream.Dispose()}
  if ($null -ne $zip) {$zip.Dispose()}
  if ($null -ne $client) {$client.Dispose()}
  if ($null -ne $handler) {$handler.Dispose()}
  $id=$null; $secret=$null; $token=$null; $payload=$null
}
