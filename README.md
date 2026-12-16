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

Je hebt de **Claude-app** ([downloaden](https://claude.com/download)) of de **Codex-app** van ChatGPT ([downloaden](https://openai.com/codex/)) nodig op je computer. In de browser werkt het niet.

Het zijn drie stappen:

| Stap | Wat doe je? |
|:---:|---|
| **1** | **Vraag een token aan**: je persoonlijke sleutel voor Canvas |
| **2** | **Installeer de koppeling**: kies de route die bij jou past |
| **3** | **Test het**: vraag naar je cursussen |

---

### Stap 1 · Vraag een token aan

Een token is je persoonlijke sleutel: daarmee krijgt de koppeling toegang tot jouw Canvas.

- **Bij Summa:** vraag het aan via **Topdesk**.
- **Andere school:** maak het zelf aan in Canvas via *Account > Instellingen > + Nieuw toegangstoken*.

> [!CAUTION]
> Plak je token **nooit in de chat**. Het hoort alleen in het installatievenster.

---

### Stap 2 · Installeer de koppeling

Kies de route die past bij het programma en de computer die je gebruikt:

| Je werkt in… | Op… | Route |
|---|---|:---:|
| Claude Code (de Code-tab in de Claude-app) | Windows of Mac, ook een Summa-laptop | **A** |
| De gewone chat in de Claude-app | Windows of Mac | **B** |
| De Codex-app (ChatGPT) | een Summa-laptop | **C** |
| De Codex-app (ChatGPT) | je eigen computer | **D** |

> [!TIP]
> **Route A: Claude Code**
>
> Open de Code-tab in de Claude-app en plak:
>
> ```text
> Installeer deze MCP-server: https://github.com/MrGusFring/Canvas-AI-tools
> ```
>
> Claude vraagt een paar keer of het iets mag doen: klik op **Toestaan**. Er opent een venster waarin je je token plakt.

> [!TIP]
> **Route B: de gewone chat in de Claude-app**
>
> - **Windows:** volg de stappen van route C hieronder. Installeren.cmd zet de koppeling ook in de Claude-app.
> - **Mac:** download [canvas-mcp.mcpb](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-mcp/canvas-mcp.mcpb), dubbelklik erop, klik op **Installeren** en plak je token.

> [!TIP]
> **Route C: de Codex-app op een Summa-laptop**
>
> Op een werklaptop mag Codex zelf niets downloaden. Installeer het daarom zo:
>
> 1. Download [de koppeling](https://github.com/MrGusFring/Canvas-AI-tools/archive/refs/heads/main.zip).
> 2. Rechtsklik op het gedownloade bestand en kies **Alles uitpakken**.
> 3. Open de map **Canvas-AI-tools-main** (soms zit die in een map met dezelfde naam) en dubbelklik op **Installeren.cmd**.
>    Blauwe waarschuwing van Windows? Klik op *Meer info* > *Toch uitvoeren*.
> 4. Druk op Enter en plak je token. Je ziet sterretjes; dat is normaal.
> 5. Lees het overzicht aan het eind: groen is goed, rood vertelt wat je moet doen.
>
> Verder hoef je niets te installeren, ook geen Node.js: het script regelt dat zelf, zonder beheerdersrechten.

> [!TIP]
> **Route D: de Codex-app op je eigen computer**
>
> Plak in Codex:
>
> ```text
> Installeer deze MCP-server: https://github.com/MrGusFring/Canvas-AI-tools
> ```
>
> Vraagt Codex of het iets buiten zijn beveiligde omgeving mag uitvoeren? Klik op **Toestaan**. Lukt het niet, gebruik dan route C.

Werk je niet bij Summa? Vul bij het installeren dan het adres van jouw Canvas in.

---

### Stap 3 · Test het

> [!IMPORTANT]
> Sluit Claude of Codex **helemaal** af, ook via het pictogram bij de klok rechtsonder (Windows) of met Cmd+Q (Mac), en start opnieuw.

Vraag in een nieuwe chat: *"Welke Canvas-cursussen heb ik?"* Krijg je een lijst met je cursussen? Dan werkt het.

> [!NOTE]
> **Werkt het niet?** Dubbelklik op Windows op **Controleren.cmd** in dezelfde map. Stuur het bestand `canvas-controle.txt` van je bureaublad naar wie je helpt; je token staat er niet in. Meer hulp: [canvas-mcp](canvas-mcp/README.md#werkt-het-niet).
>
> **Nieuwe versie?** Doe stap 2 opnieuw. Druk twee keer op Enter om je token te houden.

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

**Windows.** Git en Node.js zijn niet nodig. Voer precies dit ene commando uit in PowerShell:

```powershell
irm https://raw.githubusercontent.com/MrGusFring/Canvas-AI-tools/main/canvas-mcp/installeren-vanaf-github.ps1 | iex
```

Het downloadt de koppeling en opent Installeren.cmd in een eigen venster. Dat zet zelf een losse Node.js klaar als die ontbreekt, vraagt het token, en zet de koppeling in de Claude-app, Claude Code en Codex. Draai je zelf in de Claude-app, zeg de gebruiker dan dat deze chat stopt als het script de Claude-app afsluit, en dat dat de bedoeling is.

**Mac.** Node.js 18 of hoger is nodig (`node -v`); ontbreekt het, vraag de gebruiker de LTS-versie te installeren via https://nodejs.org/nl/download. Voer dan uit:

```sh
git clone https://github.com/MrGusFring/Canvas-AI-tools.git ~/Canvas-AI-tools 2>/dev/null || git -C ~/Canvas-AI-tools pull; osascript -e 'tell application "Terminal" to do script "zsh ~/Canvas-AI-tools/canvas-mcp/installeren-mac.sh"'
```

**Sandbox en internet.** Dit commando heeft internet nodig en opent een venster. In een sandbox zonder netwerk (zoals Codex op Windows standaard) mislukt het daarom. Voer het commando dan uit met verhoogde rechten: vraag de gebruiker via de gewone goedkeuringsvraag van je omgeving om het buiten de sandbox uit te voeren (in Codex: escalatie voor dit ene commando), en zeg erbij dat het alleen de koppeling van GitHub downloadt en het installatievenster opent. Wijzig geen instellingen van de sandbox zelf.

Daarna: vraag de gebruiker het overzicht aan het eind van het venster te lezen en Claude of Codex helemaal af te sluiten en opnieuw te starten.

Lukt het ook met goedkeuring niet (bijvoorbeeld een sandboxfout zoals `CreateProcessWithLogonW` of `1920`, of het netwerk van de school blokkeert GitHub), vraag de gebruiker dan de zip zelf in de browser te downloaden (https://github.com/MrGusFring/Canvas-AI-tools/archive/refs/heads/main.zip), uit te pakken en in de map `Canvas-AI-tools-main` op **Installeren.cmd** te dubbelklikken. Gaat er daarna iets mis, laat de gebruiker dan **Controleren.cmd** draaien en lees `canvas-controle.txt` van het bureaublad.
