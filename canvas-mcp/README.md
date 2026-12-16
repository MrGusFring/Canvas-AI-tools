# Canvas voor docenten (MCP-server)

Hiermee zet de AI lesmateriaal **direct** in je eigen Canvas-cursussen. Je praat gewoon in de chat, en het verschijnt in Canvas.

Het werkt in **Claude** (de Claude-app en Claude Code) en in **ChatGPT Codex**. Je hebt daarnaast alleen **Node.js** nodig, een gratis programma.

## Wat kun je ermee?

**Bekijken**
- Je cursussen, en wat erin staat: modules (met voorwaarden), pagina's, opdrachten, toetsen, discussies en bestanden.
- Een pagina, opdracht (met rubric) of toets lezen, met alle instellingen en vragen.
- Cursusinstellingen, het cursusmenu en de opdrachtgroepen met hun weging.

**Maken en aanpassen, per onderdeel**
- **Complete les of cursus in één keer**, vanuit je lesmateriaal of vanuit wat je eerder met de AI hebt gemaakt.
- **Pagina's:** maken en aanpassen, met leeruitkomsten en in de opmaak die jij wilt (vraag je niets, dan krijg je een rustige, nette standaardopmaak). Titel, publiceren of verbergen, en de voorpagina instellen. Ook **pagina's van de cursustemplate** invullen, zoals Leeruitkomsten en Planning.
- **Afbeeldingen** uit je lesmateriaal, bijvoorbeeld uit een PDF of PowerPoint, met een korte beschrijving (alt-tekst). In de gewone chat van de Claude-app moeten de afbeeldingen als losse bestanden op je computer staan.
- **Modules:** maken, naam, volgorde, publiceren, kopjes en links, en items toevoegen, verplaatsen, hernoemen of eruit halen.
- **Modulevoorwaarden:** items op volgorde afronden, een module pas openen als de vorige af is of vanaf een datum, en per item wanneer het af is (bekijken, bijdragen, inleveren, minimumscore of afvinken).
- **Opdrachten:** maken en aanpassen, met beschrijving, punten, inlevervorm (tekst, bestand of link), deadline, beschikbaar van/tot, aantal pogingen en toegestane bestandstypes.
- **Rubrics** (beoordelingsmodellen) bij een opdracht, met criteria en niveaus. Vervangen kan ook.
- **Opdrachtgroepen en weging:** groepen maken en hernoemen, bijvoorbeeld Toetsen 40% en Opdrachten 60%, opdrachten en toetsen erin zetten, en de weging aan- of uitzetten.
- **Toetsen** als New Quizzes (klassieke quizzen kan ook): toets of oefentoets, titel, pogingen, tijdslimiet, schudden, goede antwoorden tonen, deadline, beschikbaarheid en publiceren. Vragen toevoegen, wijzigen of verwijderen.
- **Vraagtypes:** meerkeuze, juist/onjuist, meerdere antwoorden, invullen en open vragen, met feedback.
- **Sleepvragen** in New Quizzes: **indelen** (items naar de goede categorie slepen), **koppelen** (paren maken) en **sorteren** (stappen op volgorde zetten). Als oefentoets met onbeperkt pogingen kunnen studenten er meteen mee oefenen.
- **Casusvragen:** een casus of tekstfragment met meerdere vragen erbij. In New Quizzes staat de casus in een kader boven elke vraag.
- **Bestanden:** uploaden, vervangen, hernoemen, verplaatsen naar een map en verbergen.
- **Discussies** en de **syllabus:** maken en aanpassen.
- **Cursusafbeelding** op de cursuskaart in het dashboard: een afbeelding van je computer, of een afbeelding die de AI voor je heeft gemaakt. Weghalen kan ook.
- **Cursusinstellingen:** naam, cursuscode, startpagina en het cursusmenu (onderdelen verbergen, tonen of verplaatsen).
- **Inhoud kopiëren** van de ene cursus naar de andere, bijvoorbeeld van je sandbox naar de echte cursus: modules met hun inhoud, losse pagina's, opdrachten, toetsen, bestanden en discussies, of alles. Datums kun je weglaten.
- **Kapotte links:** laat Canvas alle links in de cursus controleren, en vervang of verwijder een link overal tegelijk.

**Verwijderen**
- Pagina's, opdrachten, toetsen, losse toetsvragen, modules, module-items, bestanden, discussies, rubrics en opdrachtgroepen.
- Dit gebeurt **altijd pas nadat je in de chat akkoord geeft**, ook in een cursus zonder studenten. De AI zegt eerst precies wat er weggaat.
- In een cursus mét studenten vraagt de AI ook bij maken en aanpassen eerst om akkoord.

**Wat het bewust níet kan**
- Berichten of aankondigingen sturen.
- Cijfers geven of bekijken, ook niet via een rubric.
- Studentgegevens, inleveringen of beoordelingen bekijken. De koppeling blokkeert dat zelf, wat je de AI ook vraagt.

**Veiligheid**
- Je werkt met **je eigen token**, dus alleen in cursussen waar jij docent bent.
- Nieuwe inhoud staat standaard op **niet gepubliceerd**.
- In een cursus met studenten, of als iets bestaands wordt overschreven, vraagt de AI **eerst om akkoord**. Bij verwijderen altijd.
- De koppeling kan **geen studentgegevens, inleveringen, cijfers, berichten of discussiebijdragen** lezen. De server laat alleen aanvragen voor cursusinhoud door; alles anders wordt geblokkeerd.

## Installeren

### 1. Node.js
De koppeling draait op **Node.js**, een gratis programma.
- **Windows:** je hoeft niets te doen. Staat Node.js niet op je computer, dan zet Installeren.cmd zelf een losse versie in de map van de koppeling. Daar zijn geen beheerdersrechten voor nodig, dus het werkt ook op een werklaptop.
- **Mac:** download de **LTS-versie** via [nodejs.org](https://nodejs.org/nl/download) en installeer die met de standaardinstellingen. Dit hoeft maar één keer.

### 2. Maak een token aan
Een token is je persoonlijke sleutel: daarmee krijgt de koppeling toegang tot jouw Canvas. Maak het aan in Canvas via *Account > Instellingen > + Nieuw toegangstoken* en kopieer het. (Werk je bij Summa? Vraag dan een token aan via **Topdesk**.)

Plak je token **nooit in de chat**. Het hoort alleen in het installatievenster. Daar wordt het veilig bewaard.

### 3. Installeer de koppeling

**Windows** (Claude-app, Claude Code en Codex in één keer)
1. Download [de koppeling als zip](https://github.com/MrGusFring/Canvas-AI-tools/archive/refs/heads/main.zip).
2. Pak de zip uit: rechtsklik > *Alles uitpakken*. Start niets vanuit de zip zelf.
3. Open de map **Canvas-AI-tools-main** (soms zit die in een map met dezelfde naam) en dubbelklik op **Installeren.cmd**. Krijg je een blauwe waarschuwing van Windows? Klik op *Meer info* > *Toch uitvoeren*.
4. Druk op Enter bij het Canvas-adres en plak je token.
5. Je krijgt een overzicht, bijvoorbeeld:
   ```
   Verbinding met Canvas   GELUKT
   Claude-app              toegevoegd (1 instellingenbestand)
   Claude Code             niet gevonden, overgeslagen
   Codex                   toegevoegd
   ```
6. Sluit de Claude-app of Codex **helemaal** af, ook via het pictogram bij de klok rechtsonder, en start opnieuw.

Het script zoekt zelf welke programma's er op je computer staan en zet de koppeling in elk ervan. Het werkt ook met de Claude-app uit de Microsoft Store. Wat al in de instellingen stond, blijft staan; van elk bestand wordt eerst een reservekopie gemaakt. Het token wordt versleuteld opgeslagen met Windows zelf: alleen jouw Windows-account kan het lezen.

**Mac**
- **Claude-app:** download [canvas-mcp.mcpb](https://github.com/MrGusFring/Canvas-AI-tools/raw/main/canvas-mcp/canvas-mcp.mcpb), dubbelklik erop, klik op *Installeren* en plak je token in het veld dat de app toont.
- **Claude Code of Codex:** download de zip (zie hierboven), pak hem uit en voer in Terminal uit: `zsh canvas-mcp/installeren-mac.sh`. Het token komt in de sleutelhanger van je Mac.

**Of laat je AI-assistent het doen** (Claude Code, de Code-tab of Codex, op Windows en Mac). Plak dit in de chat:

> Installeer de Canvas-MCP-server uit https://github.com/MrGusFring/Canvas-AI-tools

De assistent downloadt de koppeling en opent het installatievenster. Daar plak je zelf je token.

Git en Node.js heb je daar op Windows niet voor nodig. Codex mag op Windows standaard niet op internet. Het vraagt daarom of het het installatiecommando buiten zijn beveiligde omgeving mag uitvoeren. Klik op **Toestaan**: het downloadt alleen de koppeling en opent het installatievenster.

Lukt het toch niet, bijvoorbeeld omdat de beveiliging van een werklaptop het blokkeert? Download de zip dan zelf in de browser en dubbelklik op Installeren.cmd. Daar heb je geen Git, Node.js of beheerdersrechten voor nodig.

In de browser (claude.ai of chatgpt.com) werkt de koppeling niet.

Het Canvas-adres staat standaard op `https://summacollege.instructure.com`. Op een andere school vul je bij het installeren het eigen adres in.

### Werkt het niet?
**Windows:** dubbelklik in dezelfde map op **Controleren.cmd**. Dat zet een bestand `canvas-controle.txt` op je bureaublad met alles wat nodig is om het probleem te vinden: welke Claude-versie je hebt, waar de instellingen staan, of de koppeling erin staat en wat het logboek zegt. Je token staat er niet in. Stuur dat bestand naar wie je helpt.

Veelvoorkomende oorzaken:
- **Node.js downloaden lukt niet** (netwerk van school): het script opent de downloadpagina. Download daar het zip-bestand (*Standalone binary*), laat het in Downloads staan en start Installeren.cmd opnieuw.
- **Windows laat Node.js niet starten:** de beveiliging van de laptop blokkeert programma's buiten Program Files. Vraag ICT om Node.js (LTS) te installeren.
- **Canvas weigert het token (401):** het token is verlopen of niet goed geplakt. Start Installeren.cmd opnieuw en typ `n` voor een nieuw token.
- **De Claude-app ziet de koppeling niet:** Claude was niet helemaal afgesloten. Sluit hem ook via het pictogram bij de klok af en start opnieuw.

## Bijwerken naar de nieuwste versie

- **Windows:** download de zip opnieuw en dubbelklik op Installeren.cmd. Druk twee keer op **Enter** om je adres en token te houden.
- **Mac, Claude-app:** download het nieuwe `.mcpb`-bestand en dubbelklik erop.
- **Mac, Claude Code of Codex:** voer het script opnieuw uit, of plak het installatiebericht opnieuw in de chat.

Start daarna Claude of Codex opnieuw.

## Welke cursus?

De AI moet weten in welke cursus hij werkt. Dat kan op drie manieren:

1. **Plak de link van je cursus.** Open de cursus in Canvas en kopieer het adres uit de adresbalk, bijvoorbeeld `https://summacollege.instructure.com/courses/12345`. Dit is het makkelijkst en het zekerst.
2. **Vraag om een overzicht:** *"Welke Canvas-cursussen heb ik?"* Je krijgt al je cursussen met nummer, naam en het aantal studenten. Kies er een.
3. **Noem de naam:** *"Zet dit in mijn sandbox."* Zijn er meer cursussen met die naam? Dan vraagt de AI welke je bedoelt.

**Test altijd eerst in je sandbox** of een cursus met 0 studenten. Pas als alles goed is, zet je het in je echte cursus.

## Gebruiken

Start een nieuwe chat (Claude-app) of een nieuwe sessie (Claude Code of Codex). Voorbeelden:

> Welke Canvas-cursussen heb ik?

> Laat zien wat er in deze cursus staat: https://summacollege.instructure.com/courses/12345

> Maak van deze les een module in mijn sandbox, met een pagina, de opdracht en de toets.

> Zet deze vijf lessen als cursus in mijn sandbox. Maak van de zelftests oefentoetsen.

> Vul de pagina Leeruitkomsten in met de leeruitkomsten van deze module.

> Maak een opdracht "Reflectieverslag" van 10 punten, inleveren als bestand, deadline 15 maart.

> Maak een toets met tien meerkeuzevragen over dit hoofdstuk.

> Maak een oefentoets met een indeelvraag, een koppelvraag en een sorteervraag over dit hoofdstuk.

De AI laat eerst zien wat hij gaat maken. Daarna zet hij het in Canvas en geeft hij je de link. Kijk het na en maak elke toets één keer in *Studentweergave*. Publiceer pas daarna.
