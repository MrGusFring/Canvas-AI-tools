# Installeert de Canvas-koppeling op Windows voor de Claude-app, Claude Code en Codex (ChatGPT).
# Het token wordt versleuteld opgeslagen met Windows zelf (DPAPI): alleen jouw Windows-account kan het lezen.
# Opnieuw uitvoeren kan altijd, bijvoorbeeld als je token verloopt of er een nieuwe versie is.
#
# Starten: dubbelklik op Installeren.cmd
#      of: powershell -ExecutionPolicy Bypass -File installeren-windows.ps1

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
$Utf8 = New-Object Text.UTF8Encoding $false
$Overzicht = [ordered]@{}

function Stoppen($melding) {
  Write-Host ''
  Write-Host $melding -ForegroundColor Red
  Write-Host ''
  Read-Host 'Druk op Enter om af te sluiten'
  exit 1
}

Write-Host ''
Write-Host 'Canvas-koppeling installeren (Claude-app, Claude Code en Codex)'
Write-Host '----------------------------------------------------------------'

# --- Controles vooraf -------------------------------------------------------------------------------

if (-not (Test-Path -LiteralPath (Join-Path $Bron 'server\index.js'))) {
  Stoppen ("De map 'server' ontbreekt naast dit script.`n" +
    "Heb je de zip uitgepakt? Rechtsklik op de zip > Alles uitpakken, en start Installeren.cmd vanuit de uitgepakte map.")
}

# Node.js: eerst op het pad, dan op de standaardplekken (net geinstalleerd en het pad nog niet bijgewerkt),
# dan de losse Node.js die dit script eerder in de map van de koppeling heeft gezet.
function NodeVersie($pad) {
  try { $v = (& $pad -v) 2>$null } catch { return $null }
  if ($v -match '^v(\d+)\.') { return @{ tekst = $v; hoofd = [int]$Matches[1] } }
  return $null
}
$NodeMap = Join-Path $Doel 'node'
$kandidaten = @()
$n = Get-Command node -ErrorAction SilentlyContinue
if ($n) { $kandidaten += $n.Source }
$kandidaten += @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe",
  "$env:LOCALAPPDATA\Programs\nodejs\node.exe", (Join-Path $NodeMap 'node.exe'))
$nodePad = $null; $nodeVersie = $null
foreach ($p in $kandidaten) {
  if (-not $p -or -not (Test-Path -LiteralPath $p)) { continue }
  $v = NodeVersie $p
  if ($v -and $v.hoofd -ge 18) { $nodePad = $p; $nodeVersie = $v.tekst; break }
}

# Geen (bruikbare) Node.js? Dan zetten we de losse versie van nodejs.org in de map van de koppeling.
# Daar zijn geen beheerdersrechten voor nodig, en er wordt niets op de computer geinstalleerd.
if (-not $nodePad) {
  Write-Host ''
  Write-Host 'Node.js staat niet op deze computer. Ik zet een losse versie in de map van de koppeling.'
  Write-Host 'Daar zijn geen beheerdersrechten voor nodig. Dit kan een minuut duren...'
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' }
  $tijdelijk = Join-Path $env:TEMP ('canvas-node-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Force -Path $tijdelijk | Out-Null
  $zip = $null; $melding = ''
  try {
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    try { [Net.WebRequest]::DefaultWebProxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials } catch { }
    $lijst = Invoke-RestMethod -UseBasicParsing -Uri 'https://nodejs.org/dist/index.json' -TimeoutSec 60
    $lts = $lijst | Where-Object { $_.lts -and $_.files -contains "win-$arch-zip" } | Select-Object -First 1
    if (-not $lts) { throw 'geen LTS-versie gevonden' }
    $naam = "node-$($lts.version)-win-$arch.zip"
    $zip = Join-Path $tijdelijk $naam
    Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$($lts.version)/$naam" -OutFile $zip -TimeoutSec 600
    # Controleren of het bestand echt van nodejs.org komt en heel is aangekomen.
    $sommen = (Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$($lts.version)/SHASUMS256.txt" -TimeoutSec 60).Content
    if ($sommen -is [byte[]]) { $sommen = [Text.Encoding]::ASCII.GetString($sommen) }
    $verwacht = (($sommen -split "`n") | Where-Object { $_ -match ([regex]::Escape($naam) + '\s*$') } | Select-Object -First 1) -replace '\s.*$', ''
    $echt = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
    if (-not $verwacht -or $echt -ne $verwacht.ToUpper()) { throw 'de controle van het gedownloade bestand klopt niet' }
  } catch {
    $melding = $_.Exception.Message
    $zip = $null
  }
  # Lukte downloaden niet (bijvoorbeeld door een netwerkblokkade), dan zoeken we een zip die je zelf
  # via de browser hebt gedownload, in Downloads of naast dit script.
  if (-not $zip) {
    $downloads = Join-Path $env:USERPROFILE 'Downloads'
    $zelf = @(Get-ChildItem -Path $Bron, $downloads -Filter "node-v*-win-$arch.zip" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending)
    if ($zelf.Count -gt 0) { $zip = $zelf[0].FullName; Write-Host ('Gevonden: ' + $zelf[0].Name) }
  }
  if (-not $zip) {
    Start-Process 'https://nodejs.org/nl/download' -ErrorAction SilentlyContinue
    Stoppen ("Node.js downloaden lukte niet ($melding).`n" +
      "Doe het zo: op de pagina die net is geopend kies je Windows en dan het zip-bestand (Standalone binary, .zip, $arch).`n" +
      "Laat het in je map Downloads staan, niet uitpakken, en start Installeren.cmd opnieuw.`n" +
      "Lukt ook dat niet? Vraag ICT om Node.js (LTS) te installeren.")
  }
  try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $uitpak = Join-Path $tijdelijk 'uit'
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $uitpak)
    $binnen = Get-ChildItem -LiteralPath $uitpak -Directory | Select-Object -First 1
    if (-not $binnen -or -not (Test-Path -LiteralPath (Join-Path $binnen.FullName 'node.exe'))) { throw 'node.exe niet gevonden in de zip' }
    if (Test-Path -LiteralPath $NodeMap) { Remove-Item -LiteralPath $NodeMap -Recurse -Force -ErrorAction Stop }
    New-Item -ItemType Directory -Force -Path $Doel | Out-Null
    Move-Item -LiteralPath $binnen.FullName -Destination $NodeMap -ErrorAction Stop
  } catch {
    Stoppen ('Node.js uitpakken mislukt: ' + $_.Exception.Message)
  } finally {
    Remove-Item -LiteralPath $tijdelijk -Recurse -Force -ErrorAction SilentlyContinue
  }
  $nodePad = Join-Path $NodeMap 'node.exe'
  $v = NodeVersie $nodePad
  if (-not $v) {
    Stoppen ("Node.js staat klaar, maar Windows laat het niet starten. Waarschijnlijk blokkeert de beveiliging van deze laptop`n" +
      "programma's buiten Program Files. Vraag ICT om Node.js (LTS) te installeren en start Installeren.cmd daarna opnieuw.")
  }
  $nodeVersie = $v.tekst
  Write-Host "Losse Node.js klaargezet ($nodeVersie) in $NodeMap."
} else {
  Write-Host "Node.js gevonden ($nodeVersie)."
}

try {
  New-Item -ItemType Directory -Force -Path (Join-Path $Doel 'server') -ErrorAction Stop | Out-Null
  Copy-Item -Force (Join-Path $Bron 'server\index.js') (Join-Path $Doel 'server\index.js') -ErrorAction Stop
} catch {
  Stoppen ('Kopieren mislukt: ' + $_.Exception.Message)
}
$server = Join-Path $Doel 'server\index.js'

# --- Adres en token ---------------------------------------------------------------------------------

Write-Host ''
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
  if ($geheim.Length -eq 0) { Stoppen 'Geen token ingevuld. Gestopt.' }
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
    Stoppen ('Token opslaan mislukt: ' + $_.Exception.Message)
  }
  Write-Host '   Token versleuteld opgeslagen.'
}

# --- Verbinding testen ------------------------------------------------------------------------------
# Eerst testen: werkt het token niet, dan heeft het geen zin om de programma's in te stellen.

Write-Host ''
Write-Host 'Verbinding met Canvas testen...'
$env:CANVAS_TOKEN_BESTAND = $tokenBestand
if ($url) { $env:CANVAS_URL = $url } else { Remove-Item Env:\CANVAS_URL -ErrorAction SilentlyContinue }
$vragen = @(
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}',
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"canvas_cursussen","arguments":{}}}'
)
$cursussen = ''
try {
  $uit = $vragen | & $nodePad $server
  $antwoord = ($uit | Select-Object -Last 1 | ConvertFrom-Json).result
  if (-not $antwoord) { $Overzicht['Verbinding met Canvas'] = 'MISLUKT: geen antwoord van de koppeling' }
  elseif ($antwoord.isError) { $Overzicht['Verbinding met Canvas'] = 'MISLUKT: ' + $antwoord.content[0].text }
  else { $Overzicht['Verbinding met Canvas'] = 'GELUKT'; $cursussen = $antwoord.content[0].text }
} catch {
  $Overzicht['Verbinding met Canvas'] = 'MISLUKT: ' + $_.Exception.Message
}
if ($Overzicht['Verbinding met Canvas'] -ne 'GELUKT') {
  Write-Host $Overzicht['Verbinding met Canvas'] -ForegroundColor Red
  Write-Host 'Controleer je token en het Canvas-adres, en start Installeren.cmd opnieuw (typ n voor een nieuw token).'
  Write-Host 'Ik stel de programma''s toch alvast in, zodat je daarna alleen het token hoeft te vervangen.'
} else {
  Write-Host 'GELUKT.' -ForegroundColor Green
}

# --- Claude-app -------------------------------------------------------------------------------------
# De gewone installatie leest %APPDATA%\Claude. De Store-versie gebruikt %LOCALAPPDATA%\Packages\Claude_*
# of (nieuwere versies) %LOCALAPPDATA%\Claude-Data\claude_*. We schrijven naar elke plek die er is,
# voegen alleen het blok "canvas" toe en laten de rest van het bestand staan.

$pakketten = @(Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'Packages') -Directory -Filter 'Claude_*' -ErrorAction SilentlyContinue)
$claudeData = Join-Path $env:LOCALAPPDATA 'Claude-Data'
$appdataMap = Join-Path $env:APPDATA 'Claude'
$appGeinstalleerd = ($pakketten.Count -gt 0) -or (Test-Path -LiteralPath $claudeData) -or
  (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'AnthropicClaude')) -or (Test-Path -LiteralPath $appdataMap)

if (-not $appGeinstalleerd) {
  $Overzicht['Claude-app'] = 'niet gevonden, overgeslagen'
} else {
  # Alleen de desktopapp afsluiten, niet Claude Code (dat heet ook claude.exe).
  $lopend = @(Get-Process claude -ErrorAction SilentlyContinue | Where-Object { $_.Path -notmatch '\\\.local\\bin\\|\\npm\\|node_modules' })
  if ($lopend.Count -gt 0) {
    Write-Host ''
    Write-Host 'De Claude-app is open. Die moet dicht, anders overschrijft hij de instellingen weer.'
    Read-Host 'Druk op Enter om de Claude-app nu af te sluiten'
    $lopend | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 3
  }

  $mappen = New-Object System.Collections.Generic.List[string]
  foreach ($f in @(Get-ChildItem -Path $claudeData -Recurse -Filter 'claude_desktop_config.json' -ErrorAction SilentlyContinue)) { $mappen.Add($f.DirectoryName) }
  if ($mappen.Count -eq 0) {
    foreach ($d in @(Get-ChildItem -Path $claudeData -Directory -Filter 'claude*' -ErrorAction SilentlyContinue)) { $mappen.Add($d.FullName) }
  }
  foreach ($pk in $pakketten) { $mappen.Add((Join-Path $pk.FullName 'LocalCache\Roaming\Claude')) }
  $mappen.Add($appdataMap)

  $omgeving = [ordered]@{ CANVAS_TOKEN_BESTAND = $tokenBestand }
  if ($url) { $omgeving['CANVAS_URL'] = $url }
  $item = [ordered]@{ command = $nodePad; args = @($server); env = $omgeving }

  $gelukt = 0; $fouten = @()
  foreach ($map in ($mappen | Select-Object -Unique)) {
    try {
      New-Item -ItemType Directory -Force -Path $map -ErrorAction Stop | Out-Null
      $cfgPad = Join-Path $map 'claude_desktop_config.json'
      $cfg = $null
      if (Test-Path -LiteralPath $cfgPad) {
        $ruw = [IO.File]::ReadAllText($cfgPad)
        if ($ruw.Trim()) {
          try { $cfg = $ruw | ConvertFrom-Json -ErrorAction Stop }
          catch { throw "het bestaande bestand is geen geldige JSON en is niet aangeraakt ($cfgPad)" }
          Copy-Item -LiteralPath $cfgPad -Destination ($cfgPad + '.backup') -Force
        }
      }
      if (-not $cfg) { $cfg = New-Object PSObject }
      if (-not $cfg.PSObject.Properties['mcpServers']) { $cfg | Add-Member -NotePropertyName mcpServers -NotePropertyValue (New-Object PSObject) }
      if ($cfg.mcpServers.PSObject.Properties['canvas']) { $cfg.mcpServers.PSObject.Properties.Remove('canvas') }
      $cfg.mcpServers | Add-Member -NotePropertyName canvas -NotePropertyValue $item
      [IO.File]::WriteAllText($cfgPad, ($cfg | ConvertTo-Json -Depth 20), $Utf8)
      # Teruglezen: staat het er echt in?
      $terug = [IO.File]::ReadAllText($cfgPad) | ConvertFrom-Json
      if ($terug.mcpServers.canvas.args[0] -ne $server) { throw "na het opslaan staat canvas er niet goed in ($cfgPad)" }
      $gelukt++
    } catch {
      $fouten += $_.Exception.Message
    }
  }
  if ($gelukt -gt 0) { $Overzicht['Claude-app'] = "toegevoegd ($gelukt instellingenbestand" + $(if ($gelukt -gt 1) { 'en)' } else { ')' }) }
  else { $Overzicht['Claude-app'] = 'MISLUKT: ' + ($fouten -join '; ') }
  foreach ($f in $fouten) { Write-Host ('Let op, Claude-app: ' + $f) -ForegroundColor Yellow }
}

# --- Claude Code ------------------------------------------------------------------------------------

$claude = Get-Command claude -ErrorAction SilentlyContinue
if (-not $claude -and (Test-Path (Join-Path $env:USERPROFILE '.local\bin\claude.exe'))) {
  $claude = Get-Item (Join-Path $env:USERPROFILE '.local\bin\claude.exe')
  $claudePad = $claude.FullName
} elseif ($claude) { $claudePad = $claude.Source }
if (-not $claude) {
  $Overzicht['Claude Code'] = 'niet gevonden, overgeslagen'
} else {
  & $claudePad mcp remove canvas --scope user 2>&1 | Out-Null
  $mcpArgs = @('mcp', 'add', '--scope', 'user', 'canvas', '-e', "CANVAS_TOKEN_BESTAND=$tokenBestand")
  if ($url) { $mcpArgs += @('-e', "CANVAS_URL=$url") }
  $mcpArgs += @('--', $nodePad, $server)
  & $claudePad @mcpArgs 2>&1 | Out-Null
  & $claudePad mcp get canvas 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) { $Overzicht['Claude Code'] = 'toegevoegd' }
  else { $Overzicht['Claude Code'] = 'MISLUKT: claude mcp add gaf een fout' }
}

# --- Codex ------------------------------------------------------------------------------------------
# We schrijven zelf naar config.toml. Het commando 'codex' is er bij de Codex-app vaak niet,
# en zonder dat commando sloeg het oude script Codex stil over.

$codexMap = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' }
$codexGevonden = (Get-Command codex -ErrorAction SilentlyContinue) -or (Test-Path -LiteralPath $codexMap) -or
  (@(Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'Packages') -Directory -Filter '*Codex*' -ErrorAction SilentlyContinue).Count -gt 0) -or
  (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'Programs\Codex'))
if (-not $codexGevonden) {
  $Overzicht['Codex'] = 'niet gevonden, overgeslagen'
} else {
  try {
    New-Item -ItemType Directory -Force -Path $codexMap -ErrorAction Stop | Out-Null
    $toml = Join-Path $codexMap 'config.toml'
    $regels = @()
    if (Test-Path -LiteralPath $toml) {
      Copy-Item -LiteralPath $toml -Destination ($toml + '.backup') -Force
      # Een eerder canvas-blok weghalen, de rest van het bestand blijft staan.
      $inCanvas = $false
      foreach ($r in [IO.File]::ReadAllLines($toml)) {
        if ($r -match '^\s*\[') { $inCanvas = ($r -match '^\s*\[\s*mcp_servers\.(canvas|"canvas")\s*(\]|\.)') }
        if (-not $inCanvas) { $regels += $r }
      }
    }
    $bestaand = ($regels -join "`r`n").Trim()
    # TOML-tekst tussen enkele aanhalingstekens: backslashes in Windows-paden hoeven dan niet te worden verdubbeld.
    # Staat er een enkel aanhalingsteken in het pad (zoals bij O'Brien), dan een gewone string met escapes.
    function TomlTekst($t) {
      if ($t -notmatch "'") { return "'" + $t + "'" }
      return '"' + ($t -replace '\\', '\\' -replace '"', '\"') + '"'
    }
    $blok = @('[mcp_servers.canvas]', ('command = ' + (TomlTekst $nodePad)), ('args = [' + (TomlTekst $server) + ']'),
      'startup_timeout_sec = 30', '', '[mcp_servers.canvas.env]', ('CANVAS_TOKEN_BESTAND = ' + (TomlTekst $tokenBestand)))
    if ($url) { $blok += ('CANVAS_URL = ' + (TomlTekst $url)) }
    $nieuw = (($blok -join "`r`n").Trim() + "`r`n")
    if ($bestaand) { $nieuw = $bestaand + "`r`n`r`n" + $nieuw }
    [IO.File]::WriteAllText($toml, $nieuw, $Utf8)
    if (-not (Select-String -LiteralPath $toml -Pattern '^\[mcp_servers\.canvas\]' -Quiet)) { throw 'na het opslaan staat canvas er niet in' }
    $Overzicht['Codex'] = 'toegevoegd'
  } catch {
    $Overzicht['Codex'] = 'MISLUKT: ' + $_.Exception.Message
  }
}

# --- Overzicht --------------------------------------------------------------------------------------

Write-Host ''
Write-Host 'Overzicht'
Write-Host '---------'
foreach ($k in $Overzicht.Keys) {
  $v = $Overzicht[$k]
  $kleur = if ($v -match '^(GELUKT|toegevoegd)') { 'Green' } elseif ($v -match '^MISLUKT') { 'Red' } else { 'Gray' }
  Write-Host ('{0,-23} {1}' -f $k, $v) -ForegroundColor $kleur
}
if ($cursussen) {
  Write-Host ''
  Write-Host 'Je cursussen als docent:'
  Write-Host $cursussen
}

Write-Host ''
Write-Host 'Volgende stap:'
if ($Overzicht['Claude-app'] -match '^toegevoegd') {
  Write-Host '- Claude-app: sluit Claude helemaal af (ook via het pictogram bij de klok rechtsonder) en start hem opnieuw.'
}
if ($Overzicht['Codex'] -match '^toegevoegd') { Write-Host '- Codex: sluit Codex helemaal af en start opnieuw.' }
if ($Overzicht['Claude Code'] -match '^toegevoegd') { Write-Host '- Claude Code: start een nieuwe sessie.' }
Write-Host '- Vraag daarna: Welke Canvas-cursussen heb ik?'
Write-Host ''
Write-Host 'Werkt het daarna niet? Dubbelklik op Controleren.cmd in deze map en stuur het bestand dat het maakt naar wie je helpt.'
Write-Host ''
Read-Host 'Druk op Enter om dit venster te sluiten'
