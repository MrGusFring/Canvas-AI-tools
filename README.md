# Canvas AI-tools

Vraag in de chat wat je wilt, en het staat **meteen in je Canvas-cursus**. Dat werkt met **Claude** en met **ChatGPT (Codex)**.

Bijvoorbeeld:

> Maak van deze PowerPoint een les in mijn cursus met ID 11111, met drie pagina's, een opdracht en een toets.

De AI leest je lesmateriaal, maakt er nette, professioneel opgemaakte pagina's van en zet alles gestructureerd in je cursus: in modules, met pagina's, opdrachten en toetsen. Je krijgt eerst een indeling te zien.

> 🔒 **Privacy van studenten**
> - **Geen studentgegevens en geen cijfers.** De koppeling blokkeert zelf alles over studenten, inleveringen, cijfers, berichten en discussiebijdragen, wat je de AI ook vraagt. Alleen het aantal studenten in een cursus is zichtbaar, zonder namen.
> - **Alleen jouw eigen cursussen.** Je hebt met deze koppeling alleen toegang tot de cursussen waar jij in Canvas rechten voor hebt.

## Korte introductie

[![Bekijk de korte introductie: wat kun je met deze Canvas-koppeling?](afbeeldingen/promovideo.jpg)](https://vimeo.com/1253897498/93752187a5)

▶ **[Bekijk de introductie op Vimeo](https://vimeo.com/1253897498/93752187a5)** (1 minuut 20): in het kort wat de koppeling doet en hoe het met privacy zit.

## Instructievideo

[![Bekijk de instructievideo: Canvas vullen met behulp van de MCP-server in Claude of ChatGPT](afbeeldingen/instructievideo.jpg)](https://vimeo.com/1253038546/cfc60aa524)

▶ **[Bekijk de video op Vimeo](https://vimeo.com/1253038546/cfc60aa524)** (5 minuten): Canvas vullen met behulp van de MCP-server in Claude of ChatGPT.

## Wat kun je maken?

- **Pagina's:** maken en vullen met eigen of AI-gegenereerd lesmateriaal, in de gewenste opmaak, ook templatepagina's zoals Leeruitkomsten en Planning.
- **Modules:** aanmaken, structureren en organiseren, met modulevoorwaarden (op volgorde, eerst de vorige module af, open vanaf een datum, minimumscore).
- **Opdrachten:** maken in de gewenste opmaak, inclusief punten, deadlines en inlevervormen (tekst, bestand of link), met een rubric (beoordelingsmodel).
- **Opdrachtgroepen en weging:** bijvoorbeeld Toetsen 40% en Opdrachten 60%.
- **Toetsen (New Quizzes):** samenstellen met meerkeuzevragen, juist/onjuist-vragen, vragen met meerdere juiste antwoorden, invulvragen, open vragen, sleepvragen (indelen, koppelen en sorteren) en casusvragen. Ook als oefentoets.
- **Bestanden:** genereren en toevoegen, zoals werkbladen en presentaties.
- **Discussies en syllabus:** aanmaken en aanpassen.
- **Cursusafbeelding:** de afbeelding op de cursuskaart in het dashboard instellen.
- **Cursusinstellingen:** naam, startpagina en het cursusmenu aanpassen.
- **Kopiëren:** modules, pagina's, opdrachten en toetsen van de ene cursus naar de andere, bijvoorbeeld van je sandbox naar de echte cursus.
- **Kapotte links:** opsporen en overal tegelijk herstellen.
- **Bestaande cursusinhoud:** aanpassen, uitbreiden of verwijderen.

**De opmaak bepaal je zelf.** Vraag het gewoon in de chat, zoals je altijd met AI praat. Bijvoorbeeld: *"Gebruik de kleuren van mijn school"*, *"zet de opdrachten in een gekleurd kader"* of *"maak de antwoorden uitklapbaar"*. Vraag je niets, dan krijg je een rustige, nette standaardopmaak.

Je kunt ook laten zien wat er al in een cursus staat. **Verwijderen** kan ook, maar alleen nadat je in de chat akkoord geeft. Berichten sturen kan bewust níet.

## Installeren

Gebruik altijd de **desktop-app** van Claude of ChatGPT Codex, niet de browser. Heb je die nog niet? Download hem hier:

- [Claude-app](https://claude.com/download) (met Claude Code erin)
- [ChatGPT Codex-app](https://openai.com/codex/)

**Stap 1. Installeer Node.js**

De koppeling draait op **Node.js**, een gratis programma. Download de **LTS-versie** via [nodejs.org](https://nodejs.org/nl/download) en installeer die met de standaardinstellingen. Dit hoeft maar één keer.

**Stap 2. Maak een token aan**

Een token is je persoonlijke sleutel: daarmee krijgt de koppeling toegang tot jouw Canvas. Maak het aan in Canvas via *Account > Instellingen > + Nieuw toegangstoken* en kopieer het.
(Werk je bij Summa? Vraag dan een token aan via **Topdesk**.)

**Stap 3. Installeer de koppeling**

- **Windows:** download [de zip](https://github.com/MrGusFring/Canvas-AI-tools/archive/refs/heads/main.zip), pak hem uit, open de map `canvas-mcp` en dubbelklik op **Installeren.cmd**. Dit zet de koppeling in één keer in de Claude-app, Claude Code en Codex.
- **Mac, gewone chat in de Claude-app:** download [canvas-mcp.mcpb](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-mcp/canvas-mcp.mcpb) en dubbelklik erop.
- **Claude Code of ChatGPT Codex (Windows en Mac):** je kunt ook dit in de chat plakken:

  > Installeer deze MCP-server: https://github.com/MrGusFring/Canvas-AI-tools

Er verschijnt een venster dat om je token vraagt. Plak het daar, **nooit in de chat**.
Werk je niet bij Summa? Vul in hetzelfde venster ook het adres van jouw Canvas in.

**Stap 4. Test het**

Sluit Claude of Codex helemaal af en start opnieuw. Vraag in een nieuwe chat: *"Welke Canvas-cursussen heb ik?"* Krijg je een lijst met je cursussen? Dan werkt het.

Werkt het niet op Windows? Dubbelklik op **Controleren.cmd** in dezelfde map en stuur het bestand `canvas-controle.txt` van je bureaublad naar wie je helpt. Je token staat er niet in. Meer hulp: [canvas-mcp](canvas-mcp/README.md#werkt-het-niet).

Een nieuwe versie installeren? Doe stap 3 opnieuw.

## Gebruiken

**Kies je cursus:** plak de link van je cursus uit de adresbalk, of noem de naam (*"mijn sandbox"*). **Test altijd eerst in je sandbox.**

Voorbeelden:

> Zet deze vijf lessen als cursus in mijn sandbox. Maak van de zelftests oefentoetsen.

> Vul de pagina Leeruitkomsten in met de leeruitkomsten van deze module.

> Maak een opdracht "Reflectieverslag" van 10 punten, inleveren als bestand, deadline 15 maart.

> Maak een toets met tien meerkeuzevragen over dit hoofdstuk.

Nieuwe inhoud staat op **niet gepubliceerd**. In een cursus met studenten vraagt de AI eerst om akkoord. Kijk alles na en maak elke toets één keer in *Studentweergave* voordat je publiceert.

Meer uitleg: [canvas-mcp](canvas-mcp/README.md).

## Voor de AI die dit installeert

Laat de gebruiker het token altijd zelf invullen in het installatievenster. Vraag het nooit in de chat en lees het nooit uit.

1. **Controleer Node.js** (`node -v`, versie 18 of hoger). Ontbreekt het, vraag de gebruiker dan de LTS-versie te installeren via https://nodejs.org/nl/download en daarna verder te gaan.
2. **Download de repo** naar de thuismap: `git clone https://github.com/MrGusFring/Canvas-AI-tools.git` of, zonder git, de zip https://github.com/MrGusFring/Canvas-AI-tools/archive/refs/heads/main.zip uitpakken. Staat de map er al, werk hem dan bij.
3. **Open het installatiescript in een eigen venster**, zodat de gebruiker daar het token plakt:
   - **Windows:** `Start-Process -FilePath '<map>\canvas-mcp\Installeren.cmd'`. Het script zet de koppeling in de Claude-app, Claude Code en Codex, en vraagt eerst of de Claude-app afgesloten mag worden. Draai je zelf in de Claude-app, zeg de gebruiker dan dat deze chat daarbij stopt en dat dat de bedoeling is.
   - **Mac:** `osascript -e 'tell application "Terminal" to do script "zsh <map>/canvas-mcp/installeren-mac.sh"'`
4. **Vraag de gebruiker het overzicht** aan het eind van het venster te lezen en daarna Claude of Codex helemaal af te sluiten en opnieuw te starten.

Kun je geen commando's uitvoeren (bijvoorbeeld een sandboxfout zoals `CreateProcessWithLogonW` of `1920` op Windows), probeer dan niet om de sandbox heen te werken. Vraag de gebruiker de zip zelf te downloaden, uit te pakken en op **Installeren.cmd** te dubbelklikken. Gaat er daarna iets mis, laat de gebruiker dan **Controleren.cmd** draaien en lees `canvas-controle.txt` van het bureaublad.
