# Canvas voor docenten (MCP-server)

Hiermee zet Claude lesmateriaal **direct** in je eigen Canvas-cursussen. Je hoeft dan geen zip meer zelf te importeren.

## Wat kan het?

- Je cursussen en de inhoud ervan bekijken.
- Pagina's maken of bijwerken, bijvoorbeeld de pagina's van de cursustemplate invullen.
- Modules maken en daar pagina's, links en kopjes in zetten.
- Een zip van de skill importeren in een cursus.

Het werkt met **je eigen toegangstoken**, dus alleen in cursussen waar jij docent bent. Berichten, cijfers, studentgegevens en verwijderen zitten er bewust niet in. In een cursus met studenten, en bij het overschrijven van een pagina, vraagt Claude eerst om akkoord. Nieuwe pagina's en modules staan standaard op niet gepubliceerd.

Het Canvas-adres staat standaard op `https://summacollege.instructure.com`. Op een andere school vul je bij het installeren het eigen adres in.

## Eerst: een token maken

In Canvas: *Account > Instellingen > + Nieuw toegangstoken*. Geef een doel en een vervaldatum, en kopieer het token meteen. Zie je die knop niet? Dan staat je school het niet toe.

## Installeren

### Claude-app
1. Download [canvas-mcp.mcpb](https://github.com/MrGusFring/CanvasConversionSkill/raw/main/canvas-mcp/canvas-mcp.mcpb).
2. Dubbelklik op het bestand en klik op *Installeren*.
3. Plak je token. Het Canvas-adres kun je laten staan.

### Claude Code op een Mac
Plak dit in Claude Code:

> Installeer de Canvas-MCP-server uit https://github.com/MrGusFring/CanvasConversionSkill en start het installatiescript in een terminal, zodat ik zelf mijn token kan invullen.

Of doe het zelf: download de repo en voer `canvas-mcp/installeren-mac.sh` uit in de Terminal. Het token komt in de sleutelhanger van je Mac.

## Gebruiken

Start een nieuwe chat of sessie en vraag bijvoorbeeld:

> Welke Canvas-cursussen heb ik?

> Vul in cursus 12345 de pagina Leeruitkomsten in met de leeruitkomsten van deze les.

> Importeer deze zip in mijn sandbox.

Begin altijd in een **sandbox of testcursus zonder studenten**. Deel je token nooit en zet het niet in een chat of document.
