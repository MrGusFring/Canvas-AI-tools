# Controleert de Canvas-koppeling op Windows en zet de uitkomst in een tekstbestand op het bureaublad.
# Dat bestand kun je naar iemand sturen die je helpt. Het token staat er nooit in:
# van de instellingen van andere koppelingen en uit de logboeken wordt alleen het deel over canvas getoond.
#
# Starten: dubbelklik op Controleren.cmd

$ErrorActionPreference = 'Continue'
if ($PSVersionTable.PSEdition -ne 'Core' -and $env:PSModulePath) {
  $env:PSModulePath = (($env:PSModulePath -split ';') | Where-Object { $_ -and $_ -notmatch '\\PowerShell\\(7|Modules)|\\pwsh' }) -join ';'
}
[void][System.Reflection.Assembly]::LoadWithPartialName('System.Security')
$Doel = Join-Path $env:USERPROFILE '.claude\mcp\canvas-mcp'
$tokenBestand = Join-Path $Doel 'token.dat'
$server = Join-Path $Doel 'server\index.js'
$uitvoer = New-Object System.Collections.Generic.List[string]

function Regel($t) { $uitvoer.Add([string]$t) }
function Kop($t) { Regel ''; Regel "== $t =="; Write-Host "Controleren: $t" }
# Alles wat op een token lijkt vervangen we, voor de zekerheid.
function Veilig($t) {
  $t = [string]$t
  $t = $t -replace '\d{3,6}~[A-Za-z0-9]{20,}', '[TOKEN VERBORGEN]'
  $t = $t -replace '(?i)(token|secret|password|api[_-]?key)("?\s*[:=]\s*"?)[^"\s,]{8,}', '$1$2[VERBORGEN]'
  $t = $t -replace 'sbp_[A-Za-z0-9]{10,}|sk-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{10,}', '[VERBORGEN]'
  return $t
}
function Ja($b) { if ($b) { 'ja' } else { 'nee' } }

Write-Host ''
Write-Host 'Canvas-koppeling controleren. Dit duurt even...'

Kop 'Algemeen'
Regel ('Datum: ' + (Get-Date -Format 'yyyy-MM-dd HH:mm'))
Regel ('Windows: ' + [Environment]::OSVersion.VersionString)
Regel ('PowerShell: ' + $PSVersionTable.PSVersion)

Kop 'Node.js'
$n = Get-Command node -ErrorAction SilentlyContinue
$nodePad = if ($n) { $n.Source } else { $null }
if (-not $nodePad -and (Test-Path "$env:ProgramFiles\nodejs\node.exe")) { $nodePad = "$env:ProgramFiles\nodejs\node.exe"; Regel 'Niet op het pad, wel in Program Files.' }
if (-not $nodePad -and (Test-Path (Join-Path $Doel 'node\node.exe'))) { $nodePad = Join-Path $Doel 'node\node.exe'; Regel 'Losse Node.js in de map van de koppeling.' }
if ($nodePad) { Regel ("Gevonden: $nodePad, versie " + ((& $nodePad -v) 2>$null)) } else { Regel 'NIET GEVONDEN. Installeer Node.js (LTS) via https://nodejs.org' }

Kop 'Koppeling en token'
Regel ("Server aanwezig: " + (Ja (Test-Path $server)) + "  ($server)")
if (Test-Path $server) {
  $v = Select-String -LiteralPath $server -Pattern "const VERSIE = '([^']+)'" | Select-Object -First 1
  if ($v) { Regel ('Versie koppeling: ' + $v.Matches[0].Groups[1].Value) }
}
Regel ("Tokenbestand aanwezig: " + (Ja (Test-Path $tokenBestand)))
if (Test-Path $tokenBestand) {
  Regel ('Tokenbestand gewijzigd: ' + (Get-Item $tokenBestand).LastWriteTime.ToString('yyyy-MM-dd HH:mm'))
  try {
    $hex = [IO.File]::ReadAllText($tokenBestand).Trim()
    $b = New-Object byte[] ($hex.Length / 2)
    for ($i = 0; $i -lt $b.Length; $i++) { $b[$i] = [Convert]::ToByte($hex.Substring($i * 2, 2), 16) }
    $t = [Text.Encoding]::Unicode.GetString([Security.Cryptography.ProtectedData]::Unprotect($b, $null, 'CurrentUser'))
    Regel ('Token te ontsleutelen door dit Windows-account: ja (' + $t.Length + ' tekens)')
    $t = $null
  } catch { Regel ('Token te ontsleutelen door dit Windows-account: NEE (' + $_.Exception.Message + ')') }
}

Kop 'Verbinding met Canvas'
if ($nodePad -and (Test-Path $server) -and (Test-Path $tokenBestand)) {
  $env:CANVAS_TOKEN_BESTAND = $tokenBestand
  $vragen = @(
    '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"controle","version":"1"}}}',
    '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"canvas_cursussen","arguments":{}}}'
  )
  try {
    $antwoord = (($vragen | & $nodePad $server) | Select-Object -Last 1 | ConvertFrom-Json).result
    if ($antwoord.isError) { Regel ('MISLUKT: ' + (Veilig $antwoord.content[0].text)) }
    else { Regel ('GELUKT (' + @(($antwoord.content[0].text -split "`n") | Where-Object { $_ -match '^\d+  ' }).Count + ' cursussen gevonden)') }
  } catch { Regel ('MISLUKT: ' + $_.Exception.Message) }
} else { Regel 'Overgeslagen: Node.js, de server of het tokenbestand ontbreekt.' }

Kop 'Claude-app'
$proc = @(Get-Process claude -ErrorAction SilentlyContinue | ForEach-Object { $_.Path } | Where-Object { $_ } | Select-Object -Unique)
Regel ('Draait nu: ' + $(if ($proc.Count) { $proc -join ', ' } else { 'nee (of niet te zien)' }))
$pk = @(Get-AppxPackage -Name '*Claude*' -ErrorAction SilentlyContinue | ForEach-Object { $_.Name + ' ' + $_.Version })
Regel ('Store-pakket: ' + $(if ($pk.Count) { $pk -join ', ' } else { 'geen' }))
Regel ('Klassieke installatie (AnthropicClaude): ' + (Ja (Test-Path (Join-Path $env:LOCALAPPDATA 'AnthropicClaude'))))

$cfgs = New-Object System.Collections.Generic.List[string]
foreach ($f in @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Claude-Data') -Recurse -Filter 'claude_desktop_config.json' -ErrorAction SilentlyContinue)) { $cfgs.Add($f.FullName) }
foreach ($p in @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Packages') -Directory -Filter 'Claude_*' -ErrorAction SilentlyContinue)) { $cfgs.Add((Join-Path $p.FullName 'LocalCache\Roaming\Claude\claude_desktop_config.json')) }
$cfgs.Add((Join-Path $env:APPDATA 'Claude\claude_desktop_config.json'))
foreach ($c in ($cfgs | Select-Object -Unique)) {
  Regel ''
  Regel "Instellingenbestand: $c"
  if (-not (Test-Path -LiteralPath $c)) { Regel '  bestaat niet'; continue }
  Regel ('  gewijzigd: ' + (Get-Item -LiteralPath $c).LastWriteTime.ToString('yyyy-MM-dd HH:mm'))
  try {
    $j = [IO.File]::ReadAllText($c) | ConvertFrom-Json -ErrorAction Stop
    $namen = @(); if ($j.mcpServers) { $namen = @($j.mcpServers.PSObject.Properties.Name) }
    Regel ('  koppelingen: ' + $(if ($namen.Count) { $namen -join ', ' } else { 'geen' }))
    if ($j.mcpServers.canvas) {
      $cv = $j.mcpServers.canvas
      Regel ('  canvas.command: ' + $cv.command + '  (bestaat: ' + (Ja (Test-Path -LiteralPath $cv.command)) + ')')
      Regel ('  canvas.args: ' + ($cv.args -join ' ') + '  (bestaat: ' + (Ja (Test-Path -LiteralPath $cv.args[0])) + ')')
      foreach ($e in @($cv.env.PSObject.Properties)) { Regel ('  canvas.env.' + $e.Name + ' = ' + (Veilig $e.Value)) }
    }
  } catch { Regel ('  GEEN GELDIGE JSON: ' + $_.Exception.Message) }
}

$logMappen = @((Join-Path $env:APPDATA 'Claude\logs'), (Join-Path $env:LOCALAPPDATA 'Claude\logs'))
$logMappen += @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Claude-Data') -Recurse -Directory -Filter logs -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
$logMappen += @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Packages') -Directory -Filter 'Claude_*' -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'LocalCache\Roaming\Claude\logs' })
foreach ($lm in ($logMappen | Select-Object -Unique)) {
  if (-not (Test-Path -LiteralPath $lm)) { continue }
  Regel ''
  Regel "Logboekmap: $lm"
  $canvasLog = Get-ChildItem -LiteralPath $lm -Filter 'mcp-server-canvas*.log' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($canvasLog) {
    Regel ("  laatste regels van $($canvasLog.Name) (" + $canvasLog.LastWriteTime.ToString('yyyy-MM-dd HH:mm') + '):')
    foreach ($r in @(Get-Content -LiteralPath $canvasLog.FullName -Tail 25 -ErrorAction SilentlyContinue)) { Regel ('    ' + (Veilig $r)) }
  } else { Regel '  geen logboek van canvas: de Claude-app heeft de koppeling nog niet gestart' }
  $main = Join-Path $lm 'main.log'
  if (Test-Path -LiteralPath $main) {
    $hits = @(Get-Content -LiteralPath $main -Tail 2000 -ErrorAction SilentlyContinue | Where-Object { $_ -match '(?i)canvas|claude_desktop_config' } | Select-Object -Last 15)
    if ($hits.Count) { Regel '  main.log, regels over canvas:'; foreach ($r in $hits) { Regel ('    ' + (Veilig $r)) } }
  }
}

Kop 'Codex'
$codexMap = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' }
Regel ('Commando codex: ' + $(if (Get-Command codex -ErrorAction SilentlyContinue) { 'ja' } else { 'nee' }))
$toml = Join-Path $codexMap 'config.toml'
Regel "config.toml: $toml  (bestaat: $(Ja (Test-Path -LiteralPath $toml)))"
if (Test-Path -LiteralPath $toml) {
  $in = $false
  foreach ($r in [IO.File]::ReadAllLines($toml)) {
    if ($r -match '^\s*\[') { $in = ($r -match '^\s*\[\s*mcp_servers\.canvas') }
    if ($in) { Regel ('  ' + (Veilig $r)) }
  }
  if (-not (Select-String -LiteralPath $toml -Pattern '^\s*\[mcp_servers\.canvas\]' -Quiet)) { Regel '  canvas staat er NIET in' }
}

Kop 'Claude Code'
$cc = Get-Command claude -ErrorAction SilentlyContinue
$ccPad = if ($cc) { $cc.Source } elseif (Test-Path "$env:USERPROFILE\.local\bin\claude.exe") { "$env:USERPROFILE\.local\bin\claude.exe" } else { $null }
if ($ccPad) {
  Regel "Gevonden: $ccPad"
  foreach ($r in @(& $ccPad mcp get canvas 2>&1)) { Regel ('  ' + (Veilig $r)) }
} else { Regel 'Niet gevonden.' }

$bureaublad = [Environment]::GetFolderPath('Desktop')
if (-not $bureaublad -or -not (Test-Path $bureaublad)) { $bureaublad = $env:USERPROFILE }
$bestand = Join-Path $bureaublad 'canvas-controle.txt'
[IO.File]::WriteAllLines($bestand, $uitvoer, (New-Object Text.UTF8Encoding $true))

Write-Host ''
Write-Host "Klaar. De uitkomst staat in: $bestand" -ForegroundColor Green
Write-Host 'Stuur dat bestand naar wie je helpt. Je token staat er niet in.'
Start-Process notepad.exe $bestand -ErrorAction SilentlyContinue
Write-Host ''
Read-Host 'Druk op Enter om dit venster te sluiten'
