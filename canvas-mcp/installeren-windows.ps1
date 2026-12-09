# Installeert de Canvas-MCP-server voor Claude Code en/of Codex (ChatGPT) op Windows.
# Het token wordt versleuteld opgeslagen met Windows zelf (DPAPI): alleen jouw Windows-account kan het lezen.
# Opnieuw uitvoeren kan altijd, bijvoorbeeld als je token verloopt.
#
# Starten: powershell -ExecutionPolicy Bypass -File installeren-windows.ps1

# Geen 'Stop': in Windows PowerShell 5.1 geeft foutuitvoer van claude.exe anders een harde fout.
$ErrorActionPreference = 'Continue'

# Wordt dit script gestart vanuit PowerShell 7 (zoals Codex en Windows Terminal soms doen), dan erft
# Windows PowerShell 5.1 de modulemappen van versie 7. Modules als Microsoft.PowerShell.Security laden
# dan niet. Daarom halen we die mappen weg en gebruiken we voor het versleutelen alleen .NET.
if ($PSVersionTable.PSEdition -ne 'Core' -and $env:PSModulePath) {
  $env:PSModulePath = (($env:PSModulePath -split ';') | Where-Object { $_ -and $_ -notmatch '\\PowerShell\\(7|Modules)|\\pwsh' }) -join ';'
}
[void][System.Reflection.Assembly]::LoadWithPartialName('System.Security')
$Bron = Split-Path -Parent $MyInvocation.MyCommand.Path
$Doel = Join-Path $env:USERPROFILE '.claude\mcp\canvas-mcp'
$Standaard = 'https://summacollege.instructure.com'

Write-Host ''
Write-Host 'Canvas-koppeling installeren (Claude Code en Codex)'
Write-Host '----------------------------------------------------'

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  Write-Host 'Node.js ontbreekt. Installeer het via https://nodejs.org en voer dit script daarna opnieuw uit.'
  Read-Host 'Druk op Enter om af te sluiten'
  exit 1
}
$claude = Get-Command claude -ErrorAction SilentlyContinue
$codex = Get-Command codex -ErrorAction SilentlyContinue

try {
  New-Item -ItemType Directory -Force -Path (Join-Path $Doel 'server') -ErrorAction Stop | Out-Null
  Copy-Item -Force (Join-Path $Bron 'server\index.js') (Join-Path $Doel 'server\index.js') -ErrorAction Stop
} catch {
  Write-Host ('Kopieren mislukt: ' + $_.Exception.Message); Read-Host 'Druk op Enter om af te sluiten'; exit 1
}

$url = Read-Host "1. Canvas-adres (druk op Enter voor $Standaard)"
$url = $url.Trim().TrimEnd('/')
if ($url -eq '' -or $url -eq $Standaard) { $url = '' }
elseif ($url -notmatch '^https://') { $url = 'https://' + ($url -replace '^http://', '') }

Write-Host ''
$tokenBestand = Join-Path $Doel 'token.dat'
$nieuwToken = $true
if (Test-Path -LiteralPath $tokenBestand) {
  $keuze = Read-Host '2. Er staat al een token. Druk op Enter om het te houden, of typ n en Enter voor een nieuw token'
  if ($keuze -notmatch '^[nN]') { $nieuwToken = $false; Write-Host '   Je huidige token blijft staan.' }
}
if ($nieuwToken) {
  Write-Host '2. Plak je Canvas-toegangstoken en druk op Enter. Je ziet sterretjes; dat is normaal.'
  Write-Host '   (Nog geen token? Maak het aan in Canvas: Account > Instellingen. Bij Summa via Topdesk.)'
  $geheim = Read-Host 'Token' -AsSecureString
  if ($geheim.Length -eq 0) { Write-Host 'Geen token ingevuld. Gestopt.'; Read-Host 'Druk op Enter om af te sluiten'; exit 1 }
  # Versleutelen met Windows DPAPI (hetzelfde formaat als ConvertFrom-SecureString), zonder cmdlets.
  try {
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($geheim)
    try { $tekst = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr).Trim() }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    $blob = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::Unicode.GetBytes($tekst), $null, 'CurrentUser')
    $tekst = $null
    $hex = -join ($blob | ForEach-Object { $_.ToString('x2') })
    [IO.File]::WriteAllText($tokenBestand, $hex)
  } catch {
    Write-Host ('Token opslaan mislukt: ' + $_.Exception.Message)
    Read-Host 'Druk op Enter om af te sluiten'; exit 1
  }
  Write-Host '   Token versleuteld opgeslagen.'
}

$server = Join-Path $Doel 'server\index.js'
if ($claude) {
  & $claude.Source mcp remove canvas --scope user 2>&1 | Out-Null
  $mcpArgs = @('mcp', 'add', '--scope', 'user', 'canvas', '-e', "CANVAS_TOKEN_BESTAND=$tokenBestand")
  if ($url) { $mcpArgs += @('-e', "CANVAS_URL=$url") }
  $mcpArgs += @('--', $node.Source, $server)
  & $claude.Source @mcpArgs 2>&1 | Out-Null
  Write-Host ''
  Write-Host 'Toegevoegd aan Claude Code.'
}
if ($codex) {
  & $codex.Source mcp remove canvas 2>&1 | Out-Null
  $cxArgs = @('mcp', 'add', 'canvas', '--env', "CANVAS_TOKEN_BESTAND=$tokenBestand")
  if ($url) { $cxArgs += @('--env', "CANVAS_URL=$url") }
  $cxArgs += @('--', $node.Source, $server)
  & $codex.Source @cxArgs 2>&1 | Out-Null
  Write-Host ''
  Write-Host 'Toegevoegd aan Codex (ChatGPT).'
}
if (-not $claude -and -not $codex) {
  Write-Host ''
  Write-Host 'Claude Code en Codex niet gevonden. Voeg de server later toe met:'
  Write-Host "  claude mcp add --scope user canvas -e CANVAS_TOKEN_BESTAND=`"$tokenBestand`" -- node `"$server`""
  Write-Host "  codex mcp add canvas --env CANVAS_TOKEN_BESTAND=`"$tokenBestand`" -- node `"$server`""
}

Write-Host ''
Write-Host 'Verbinding testen...'
$env:CANVAS_TOKEN_BESTAND = $tokenBestand
if ($url) { $env:CANVAS_URL = $url }
$vragen = @(
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}',
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"canvas_cursussen","arguments":{}}}'
)
try {
  $uit = $vragen | & $node.Source $server
  $antwoord = ($uit | Select-Object -Last 1 | ConvertFrom-Json).result
  if ($antwoord.isError) { Write-Host ('MISLUKT: ' + $antwoord.content[0].text) }
  else { Write-Host 'GELUKT. Je cursussen als docent:'; Write-Host $antwoord.content[0].text }
} catch {
  Write-Host ('Testen lukte niet: ' + $_.Exception.Message)
}

Write-Host ''
Write-Host 'Start een nieuwe sessie in Claude Code of Codex. Vraag bijvoorbeeld: Welke Canvas-cursussen heb ik?'
Read-Host 'Druk op Enter om dit venster te sluiten'
