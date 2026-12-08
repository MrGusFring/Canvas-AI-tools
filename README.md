# Canvas AI-tools

Vraag in de chat wat je wilt, en het staat **meteen in je Canvas-cursus**. Dat werkt met **Claude** en met **ChatGPT (Codex)**.

Bijvoorbeeld:

> Maak van deze PowerPoint een les in mijn cursus met ID 11111, met drie pagina's, een opdracht en een toets.

De AI leest je lesmateriaal, laat eerst een indeling zien, en zet het daarna in Canvas.

## Instructievideo

[![Bekijk de instructievideo: Canvas vullen met behulp van de MCP-server in Claude of ChatGPT](afbeeldingen/instructievideo.jpg)](https://vimeo.com/1253038546/cfc60aa524)

▶ **[Bekijk de video op Vimeo](https://vimeo.com/1253038546/cfc60aa524)** (5 minuten): Canvas vullen met behulp van de MCP-server in Claude of ChatGPT.

## Wat kun je maken?

- **Pagina's** in de Summa-stijl, met **leeruitkomsten**
- **Afbeeldingen** uit je lesmateriaal, bijvoorbeeld uit een PDF, op de pagina
- **Modules**, met kopjes en links
- **Opdrachten** met punten, deadline en inlevervorm (tekst, bestand of link)
- **Toetsen** als New Quizzes: meerkeuze, juist/onjuist, meerdere antwoorden, invullen en open vragen
- **Bestanden** zoals werkbladen en presentaties
- **Template-pagina's** invullen, zoals Leeruitkomsten en Planning
- Een **hele les of cursus in één keer**, van Word, PowerPoint of PDF

Je kunt ook laten zien wat er al in een cursus staat. Berichten sturen, cijfers, studentgegevens en verwijderen kan bewust níet.

## Installeren

**1. Vraag een Canvas-token aan** via **Topdesk** of het **servicepunt**. Dat is je sleutel; deel hem met niemand.

**2. Installeer de koppeling (MCP-server):**

| Waar werk je? | Zo installeer je (gebruik hiervoor de ChatGPT desktopapp of Claude desktopapp) |
|---|---|
| **Claude-app** (gewone chat) | Download [canvas-mcp.mcpb](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-mcp/canvas-mcp.mcpb), dubbelklik erop, klik op *Installeren* en plak je token. |
| **Claude Code** of **ChatGPT Codex** | Plak het bericht hieronder in de chat. Er opent een venster: druk op Enter en plak je token. |

> Installeer de Canvas-MCP-server uit https://github.com/MrGusFring/Canvas-AI-tools. Start het installatiescript in een apart venster (installeren-windows.ps1 op Windows, installeren-mac.sh op een Mac), zodat ik zelf mijn token kan invullen.

Werkt op Windows en Mac. Plak je token **nooit in de chat**, alleen in het installatievenster. In de browser (claude.ai of chatgpt.com) werkt de koppeling niet.

**3. Start een nieuwe chat** en vraag: *"Welke Canvas-cursussen heb ik?"* Zie je je cursussen? Dan werkt het.

## Bijwerken naar de nieuwste versie

Heb je de koppeling al? Zo krijg je de nieuwste versie:

- **Claude-app:** download opnieuw [canvas-mcp.mcpb](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-mcp/canvas-mcp.mcpb) en dubbelklik erop. De oude versie wordt vervangen. Vraagt de app om je token, plak het dan opnieuw.
- **Claude Code of Codex:** plak hetzelfde installatiebericht als de eerste keer in de chat. Druk in het venster twee keer op **Enter**: je adres en je token blijven staan.

Start daarna een **nieuwe chat** of **nieuwe sessie**.

## Gebruiken

**Kies je cursus:** plak de link van je cursus uit de adresbalk, of noem de naam (*"mijn sandbox"*). **Test altijd eerst in je sandbox.**

Voorbeelden:

> Zet deze vijf lessen als cursus in mijn sandbox. Maak van de zelftests oefentoetsen.

> Vul de pagina Leeruitkomsten in met de leeruitkomsten van deze module.

> Maak een opdracht "Reflectieverslag" van 10 punten, inleveren als bestand, deadline 15 maart.

> Maak een toets met tien meerkeuzevragen over dit hoofdstuk.

Nieuwe inhoud staat op **niet gepubliceerd**. In een cursus met studenten vraagt de AI eerst om akkoord. Kijk alles na en maak elke toets één keer in *Studentweergave* voordat je publiceert.

Meer uitleg: [canvas-mcp](canvas-mcp/README.md).
