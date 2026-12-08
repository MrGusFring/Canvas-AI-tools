#!/bin/zsh
# Installeert de Canvas-MCP-server voor Claude Code en/of Codex (ChatGPT) op een Mac.
# Het token komt in de sleutelhanger van macOS, niet in een bestand.
# Opnieuw uitvoeren kan altijd, bijvoorbeeld als je token verloopt.
set -e
BRON="${0:A:h}"
DOEL="$HOME/.claude/mcp/canvas-mcp"
STANDAARD="https://summacollege.instructure.com"

NODE="$(command -v node || true)"
[[ -z "$NODE" ]] && { echo "Node.js ontbreekt. Installeer het via https://nodejs.org en probeer opnieuw."; exit 1; }
CLAUDE="$(command -v claude || true)"
[[ -z "$CLAUDE" && -x "$HOME/.local/bin/claude" ]] && CLAUDE="$HOME/.local/bin/claude"
CODEX="$(command -v codex || true)"

echo ""
echo "Canvas-koppeling installeren (Claude Code en Codex)"
echo "----------------------------------------------------"
mkdir -p "$DOEL/server"
cp "$BRON/server/index.js" "$DOEL/server/index.js"
cat > "$DOEL/start.sh" <<EOF
#!/bin/zsh
D="\${0:A:h}"
[[ -f "\$D/canvas_url" ]] && export CANVAS_URL="\$(cat "\$D/canvas_url")"
export CANVAS_TOKEN="\$(security find-generic-password -s canvas-mcp -a canvas -w 2>/dev/null)"
exec "$NODE" "\$D/server/index.js"
EOF
chmod +x "$DOEL/start.sh"

read "url?1. Canvas-adres (druk op Enter voor $STANDAARD): "
url="${url%%/}"
if [[ -z "$url" || "$url" == "$STANDAARD" ]]; then
  rm -f "$DOEL/canvas_url"
else
  [[ "$url" != https://* ]] && url="https://${url#http://}"
  print -r -- "$url" > "$DOEL/canvas_url"
fi

echo ""
NIEUW_TOKEN=ja
if security find-generic-password -s canvas-mcp -a canvas >/dev/null 2>&1; then
  read "keuze?2. Er staat al een token. Druk op Enter om het te houden, of typ n en Enter voor een nieuw token: "
  [[ "$keuze" != [nN]* ]] && NIEUW_TOKEN=nee
fi
if [[ "$NIEUW_TOKEN" == ja ]]; then
  echo "2. Plak je Canvas-toegangstoken. Je ziet niets tijdens het plakken; dat is normaal."
  echo "   Druk op Enter, plak het daarna nog een keer en druk weer op Enter."
  echo "   (Nog geen token? Maak het aan in Canvas: Account > Instellingen. Bij Summa via Topdesk.)"
  security add-generic-password -U -s canvas-mcp -a canvas -l "Canvas-token voor Claude" -w
else
  echo "   Je huidige token blijft staan."
fi

if [[ -n "$CLAUDE" ]]; then
  "$CLAUDE" mcp remove canvas --scope user >/dev/null 2>&1 || true
  "$CLAUDE" mcp add --scope user canvas -- /bin/zsh "$DOEL/start.sh" >/dev/null
  echo ""
  echo "Toegevoegd aan Claude Code."
fi
if [[ -n "$CODEX" ]]; then
  "$CODEX" mcp remove canvas >/dev/null 2>&1 || true
  "$CODEX" mcp add canvas -- /bin/zsh "$DOEL/start.sh" >/dev/null
  echo ""
  echo "Toegevoegd aan Codex (ChatGPT)."
fi
if [[ -z "$CLAUDE" && -z "$CODEX" ]]; then
  echo ""
  echo "Claude Code en Codex niet gevonden. Voeg de server later toe met:"
  echo "  claude mcp add --scope user canvas -- /bin/zsh \"$DOEL/start.sh\""
  echo "  codex mcp add canvas -- /bin/zsh \"$DOEL/start.sh\""
fi

echo ""
echo "Verbinding testen..."
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"canvas_cursussen","arguments":{}}}' \
  | "$DOEL/start.sh" | tail -1 \
  | "$NODE" -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s).result;const t=r.content[0].text;console.log(r.isError?"MISLUKT: "+t:"GELUKT. Je cursussen als docent:\n"+t)})'
echo ""
echo "Start een nieuwe sessie in Claude Code of Codex. Vraag bijvoorbeeld: Welke Canvas-cursussen heb ik?"
