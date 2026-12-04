# Lesmateriaal in Canvas zetten met Claude

Zet je lesmateriaal met **Claude** om naar een ingerichte **Canvas**-cursus. Je praat gewoon in de chat. Claude maakt de pagina's, opdrachten en toetsen, en zet ze in je cursus.

Je hoeft niets te weten van techniek of AI.

## Wat heb je nodig?

**Alleen de Canvas-koppeling (MCP-server).** Daarmee kan Claude rechtstreeks in je Canvas-cursus werken.

Zo werkt het:

1. **Geef Claude je lesmateriaal.** Voeg Word-bestanden, PowerPoints of PDF's toe aan de chat, of koppel een map met al je bestanden.
2. **Laat Claude het lesmateriaal maken.** Pagina's, opdrachten, toetsen, leeruitkomsten: je vraagt het gewoon in de chat en past het samen aan tot het goed is.
3. **Laat Claude het naar Canvas sturen.** Via de koppeling zet Claude alles in je cursus, in modules en in de goede volgorde.

Ook lesmateriaal dat je eerder met Claude hebt gemaakt, kun je zo naar Canvas sturen.

### De skill is optioneel

Naast de koppeling is er een **skill**: een vaste werkwijze voor Claude. Die heb je niet nodig. Hij is handig als je extra houvast wilt:

- Claude stelt je eerst een paar vragen en laat een overzicht zien voordat hij begint.
- Elke pagina krijgt dezelfde **Summa-opmaak**, ook als collega's hem gebruiken.
- **Leeruitkomsten** worden gecontroleerd op jullie format: gedrag, inhoud en context.
- **Toetsvragen** worden gecontroleerd voordat ze in Canvas komen.
- Kun je de koppeling niet gebruiken? Dan maakt de skill een **zip-bestand** dat je zelf importeert.

## Wat kun je ermee?

- Je zet **Word, PowerPoint, PDF, een website of een e-learning** om naar Canvas.
- Je kiest wat je maakt: **één pagina**, **één les**, **een lessenreeks** of **een hele cursus**.
- **Pagina's** met **leeruitkomsten**.
- **Opdrachten** waarin studenten iets inleveren, met punten en deadline.
- **Toetsen en zelftests** als New Quizzes: meerkeuze, juist/onjuist, meerdere antwoorden, invullen en open vragen.
- **Bestanden** om te downloaden en **links**, netjes in modules.
- De pagina's van de **cursustemplate** invullen, zoals Leeruitkomsten en Planning.

## Installeren

### De Canvas-koppeling (MCP-server)

**Waarvoor is dit?** Zonder koppeling kan Claude niet bij je Canvas. Hij maakt dan een zip-bestand dat je zelf moet importeren. Met de koppeling zet Claude alles **zelf** in je cursus, terwijl je in de chat praat. Technisch heet zo'n koppeling een **MCP-server**: een klein programma op je eigen computer dat Claude met Canvas verbindt.

De koppeling gebruikt een **toegangstoken**. Dat is een soort sleutel waarmee Claude namens jou in Canvas mag werken, alleen in de cursussen waar jij docent bent.

**Stap 1. Vraag een token aan**

Een Canvas-token vraag je aan via **Topdesk** of bij het **servicepunt**. Bewaar het token goed en deel het met niemand.

**Stap 2. Installeer de koppeling**

Hoe je installeert, hangt af van waar je Claude gebruikt:

| Waar gebruik je Claude? | Zo installeer je de koppeling |
|---|---|
| De **gewone chat** in de Claude-app op je computer | Download het `.mcpb`-bestand en dubbelklik erop (zie hieronder). Claude kan in de gewone chat niets op je computer installeren. |
| **Claude Code** of de **Code-tab** van de Claude-app | Plak de link van deze repo in de chat en vraag Claude om de koppeling te installeren (zie verderop). |

In de browser (claude.ai) werkt de koppeling niet. Gebruik daarvoor de Claude-app op je computer.

**In de gewone chat (Claude-app)**

1. Download [canvas-mcp.mcpb](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-mcp/canvas-mcp.mcpb).
2. Dubbelklik op het gedownloade bestand. De Claude-app opent een venster *Canvas voor docenten*.
3. Klik op **Installeren**.
4. Plak je token in het veld **Toegangstoken**. Het veld *Canvas-adres* kun je laten staan.
5. Klik op **Opslaan** en zet de koppeling **aan**.
6. Start een **nieuwe chat** en vraag: *"Welke Canvas-cursussen heb ik?"* Zie je je cursussen? Dan werkt het.

Later je token vervangen, bijvoorbeeld als het verloopt? Ga naar *Instellingen > Extensies > Canvas voor docenten > Configureren*.

**In Claude Code of de Code-tab (Windows en Mac)**

1. Plak dit in Claude Code:

   > Installeer de Canvas-MCP-server uit https://github.com/MrGusFring/Canvas-AI-tools. Start het installatiescript in een apart venster (installeren-windows.ps1 op Windows, installeren-mac.sh op een Mac), zodat ik zelf mijn token kan invullen.

2. Er opent een venster. Druk op **Enter** bij het Canvas-adres.
3. Plak je token en druk op **Enter**.
   - **Windows:** je ziet sterretjes. Eén keer plakken is genoeg.
   - **Mac:** je ziet niets tijdens het plakken; dat is normaal. Plak het daarna nog een keer en druk weer op **Enter**.
4. Je ziet **GELUKT** met je cursussen. Start een **nieuwe sessie** in Claude Code.

Je hebt hiervoor **Node.js** nodig. Ontbreekt het? Dan zegt het script dat. Installeer het via [nodejs.org](https://nodejs.org) en probeer het opnieuw.

Plak je token **nooit in de chat**. Het hoort alleen in het installatievenster of de terminal. Daar wordt het veilig bewaard, in de beveiligde opslag van je computer.

Meer uitleg: zie [de koppeling](canvas-mcp/README.md).

### Optioneel: de skill

Wil je de vaste werkwijze met Summa-opmaak en controles? Installeer dan ook de skill.

**Gewone chat (Claude-app of claude.ai)**
1. Download [canvas-cursus-zip.skill](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-cursus-zip.skill).
2. Ga in Claude naar *Instellingen > Mogelijkheden > Skills* en upload het bestand.
3. Zet daar ook *code-uitvoering* aan.

**Claude Code of de Code-tab**

Plak dit in de chat:

> Installeer de skill uit https://github.com/MrGusFring/Canvas-AI-tools

## Gebruiken

### Welke cursus?

Claude moet weten in welke cursus hij werkt:

- **Plak de link van je cursus** uit de adresbalk van je browser. Dat is het makkelijkst.
- Of vraag: *"Welke Canvas-cursussen heb ik?"* en kies er een.
- Of noem de naam: *"Zet dit in mijn sandbox."*

**Test altijd eerst in je sandbox.**

### Voorbeelden

Voeg je lesmateriaal toe aan de chat, of koppel je map, en vraag bijvoorbeeld:

> Maak van deze PowerPoint een les met drie pagina's, een opdracht en een toets. Laat het eerst zien.

> Ziet er goed uit. Zet het in mijn sandbox.

> Maak hier een les van in mijn sandbox, met een opdracht en een toets.

> Zet deze vijf lessen als cursus in mijn sandbox. Maak van de zelftests oefentoetsen.

> Vul de pagina Leeruitkomsten in met de leeruitkomsten van deze module.

Kijk alles na en maak elke toets één keer in *Studentweergave*. Publiceer pas daarna.

## Veilig werken

- Claude werkt met **jouw eigen token**, dus alleen in cursussen waar jij docent bent.
- Nieuwe inhoud staat standaard op **niet gepubliceerd**.
- In een cursus met studenten, of als iets bestaands wordt overschreven, vraagt Claude **eerst om akkoord**.
- Claude kan **geen** berichten sturen, cijfers geven of bekijken, studentgegevens bekijken of iets verwijderen.

## Zonder koppeling: zelf importeren

Kun je de koppeling niet gebruiken, maar heb je wel de skill? Dan maakt Claude een **zip-bestand**. Pak dat niet uit, maar importeer het zo:

1. Ga in een **lege testcursus** naar *Instellingen > Cursusinhoud importeren*.
2. Kies *Canvas-cursusexportpakket* en selecteer de zip.
3. Kies *Alle inhoud* en start de import.

Toetsen worden dan klassieke quizzen. Zie je bij het importeren het vinkje *Bestaande quizzen importeren als New Quizzes*? Zet het aan, dan worden het New Quizzes.
