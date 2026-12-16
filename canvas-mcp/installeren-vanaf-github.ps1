# Downloadt de nieuwste Canvas-koppeling van GitHub en opent het installatievenster.
# Bedoeld voor een AI-assistent (Codex, Claude Code) die de koppeling voor je installeert, in een regel:
#
#   irm https://raw.githubusercontent.com/MrGusFring/Canvas-AI-tools/main/canvas-mcp/installeren-vanaf-github.ps1 | iex
#
# Er is geen Git en geen Node.js voor nodig. Het token vul je zelf in, in het venster dat opent.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  try { [Net.WebRequest]::DefaultWebProxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials } catch { }

  $map = Join-Path $env:USERPROFILE '.claude\mcp\canvas-download'
  $tijdelijk = Join-Path $env:TEMP ('canvas-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Force -Path $tijdelijk | Out-Null
  $zip = Join-Path $tijdelijk 'koppeling.zip'
  Write-Host 'Canvas-koppeling downloaden van GitHub...'
  Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/MrGusFring/Canvas-AI-tools/archive/refs/heads/main.zip' -OutFile $zip -TimeoutSec 300

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, (Join-Path $tijdelijk 'uit'))
  $bron = Get-ChildItem -LiteralPath (Join-Path $tijdelijk 'uit') -Directory | Select-Object -First 1
  if (-not $bron -or -not (Test-Path -LiteralPath (Join-Path $bron.FullName 'canvas-mcp\Installeren.cmd'))) { throw 'Installeren.cmd niet gevonden in de download' }
  if (Test-Path -LiteralPath $map) { Remove-Item -LiteralPath $map -Recurse -Force }
  New-Item -ItemType Directory -Force -Path (Split-Path $map) | Out-Null
  Move-Item -LiteralPath $bron.FullName -Destination $map
  Remove-Item -LiteralPath $tijdelijk -Recurse -Force -ErrorAction SilentlyContinue

  # In een eigen venster, zodat de gebruiker daar zelf het token plakt.
  $cmd = Join-Path $map 'canvas-mcp\Installeren.cmd'
  Start-Process -FilePath $cmd -WorkingDirectory (Split-Path $cmd)
  Write-Host ''
  Write-Host 'GELUKT: het installatievenster is geopend.'
  Write-Host 'Plak je Canvas-token in dat venster, niet in de chat. Lees aan het eind het overzicht.'
  Write-Host "De bestanden staan in $map"
} catch {
  Write-Host ''
  Write-Host ('MISLUKT: ' + $_.Exception.Message)
  Write-Host 'Download de zip dan zelf in de browser: https://github.com/MrGusFring/Canvas-AI-tools/archive/refs/heads/main.zip'
  Write-Host 'Pak hem uit en dubbelklik op canvas-mcp\Installeren.cmd.'
}
