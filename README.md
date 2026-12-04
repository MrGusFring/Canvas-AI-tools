# Lesmateriaal in Canvas zetten met AI

Deze skill zet je lesmateriaal om naar een bestand dat je in één keer in **Canvas** importeert. Lesmateriaal omzetten naar een volledig ingerichte Canvas cursus. Je gebruikt hem met Claude of ChatGPT.

## Wat kun je ermee?

- Je zet **Word, PowerPoint, PDF, een website of een e-learning** om naar Canvas.
- Je kiest wat je maakt: **één pagina**, **één les**, **een lessenreeks** of **een hele cursus**.
- Je krijgt **pagina's** in de Summa-huisstijl, **bestanden** om te downloaden en **links**, netjes in modules.
- **Opdrachten** waarin studenten iets inleveren, met punten en een deadline.
- **Toetsen en zelftests** die Canvas zelf nakijkt: meerkeuze, juist/onjuist, meerdere antwoorden, invullen en open vragen.

Je hoeft niets te weten van techniek. De AI stelt je eerst een paar korte vragen en laat de indeling zien voordat hij begint.

## Installeren

### Claude Code of de Code-tab van de Claude-app
Plak dit in de chat:

> Installeer de skill uit https://github.com/MrGusFring/Canvas-AI-tools

### Claude (claude.ai of de Claude-app)
1. Download het bestand [canvas-cursus-zip.skill](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-cursus-zip.skill).
2. Ga in Claude naar *Instellingen > Mogelijkheden > Skills* en upload het bestand.
3. Zet daar ook code-uitvoering aan.

### ChatGPT
1. Download het bestand [canvas-cursus-zip.skill](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-cursus-zip.skill).
2. Upload het in de chat, samen met je lesmateriaal.
3. Typ: *Dit is een skill. Pak hem uit, lees SKILL.md en volg die stappen om mijn lesmateriaal om te zetten naar een Canvas-zip.*

## Gebruiken

Voeg je materiaal toe en vraag bijvoorbeeld:

> Maak hier een Canvas-cursus van.

> Zet deze les om naar één Canvas-pagina.

> Maak van de zelftest een Canvas-quiz en van de eindopdracht een inleveropdracht.

Je krijgt een zip-bestand. Pak dat **niet** uit.

## Importeren in Canvas

1. Maak een **lege testcursus**. Importeer nooit meteen in een cursus met studenten.
2. Ga naar *Instellingen > Cursusinhoud importeren*.
3. Kies *Canvas-cursusexportpakket* en selecteer de zip.
4. Kies *Alle inhoud* en start de import.
5. Bekijk alles en maak elke toets één keer in *Studentweergave*.

Wil je het in een **bestaande cursus** zetten? Kies dan *Specifieke inhoud selecteren* en vink alleen aan wat je nodig hebt.

## Direct in Canvas zetten (optioneel, alleen in Claude)

Wil je niet zelf importeren? Installeer dan ook de **Canvas-koppeling** (een MCP-server). Claude zet alles dan direct in je eigen cursussen, met je eigen Canvas-token:

- complete lessen en cursussen, met pagina's, modules en bestanden;
- opdrachten met punten en deadline;
- toetsen als New Quizzes;
- de pagina's van de cursustemplate invullen, zoals Leeruitkomsten en Planning.

Welke cursus? Plak de link van je cursus in de chat, of vraag *"Welke Canvas-cursussen heb ik?"*. Test altijd eerst in je sandbox.

Installeren, voorbeelden en wat wel en niet kan: zie [canvas-mcp](canvas-mcp/README.md).
