---
name: canvas-cursus-zip
description: Maakt van willekeurig lesmateriaal (Word, PowerPoint, PDF, losse teksten, een map met bestanden, een website of e-learning) een zip-bestand dat je in Canvas LMS importeert als complete cursus, met modules, pagina's, bestanden, links, opdrachten en quizzen netjes op de goede plek. Gebruik deze skill altijd als iemand materiaal "in Canvas" wil zetten, een Canvas-cursus, Canvas-import, cursusexport, Common Cartridge of IMSCC wil maken, of vraagt om lessen, een lespakket of een module om te zetten naar Canvas, of als iemand een toets, zelftest of inleveropdracht in Canvas wil. Ook als het woord zip niet valt, bijvoorbeeld bij "kun je hier een Canvas-cursus van maken" of "zet deze lessen klaar voor onze Canvas-omgeving".
---

# Canvas-cursus als importbestand

Met deze skill maak je van lesmateriaal een `.zip` die een docent in Canvas importeert via *Instellingen > Cursusinhoud importeren > Canvas-cursusexportpakket*. Na de import staat alles in modules: pagina's met opgemaakte tekst, bestanden om te downloaden, kopjes, links, inleveropdrachten en quizzen.

Het zware werk doet het script `scripts/bouw_canvas_zip.py`. Jij levert een **cursusplan** (JSON) met de structuur en de inhoud van de pagina's. Het script maakt daar het pakket van, met de mapstructuur, XML en interne links die Canvas verwacht, en controleert het resultaat. Schrijf die XML niet zelf: kleine fouten zorgen ervoor dat Canvas een import half of helemaal niet uitvoert, en dat zie je pas na het uploaden.

## Werkwijze

### 0. Vraag eerst wat de gebruiker wil

Begin met een paar korte vragen, voordat je het materiaal uitwerkt. Zo weet je wat je moet maken en hoef je niets over te doen. Gebruik een vraagtool met keuzes als je die hebt. Heb je die niet? Stel de vragen dan in één bericht, als genummerde lijst met keuzes, zodat de gebruiker kort kan antwoorden ("1b, 2a en c, 3a").

Vraag alleen wat nog niet duidelijk is uit het bericht of het materiaal. Zegt de gebruiker al "zet deze vijf lessen om naar een cursus, de zelftest wordt een quiz"? Sla die vragen dan over. Hooguit vijf vragen:

1. **Wat wil je maken?**
   - a. één pagina, bijvoorbeeld een lesbrief of uitleg;
   - b. één les of module;
   - c. een lessenreeks: meerdere lessen als modules;
   - d. een hele cursus, met startpagina en eventueel een docentendeel.
2. **Wat moet erin?** (meer antwoorden mogelijk)
   - a. pagina's met lesinhoud;
   - b. bestanden om te downloaden, zoals werkbladen en presentaties;
   - c. opdrachten die studenten inleveren in Canvas;
   - d. toetsen of zelftests als Canvas-quiz, die Canvas zelf nakijkt.
3. **Alleen als er toetsen in zitten: hoe?**
   - a. als Canvas-quiz;
   - b. als pagina met uitklapbare antwoorden, zonder cijfer.
4. **Waar komt het terecht?**
   - a. in een nieuwe, lege cursus;
   - b. in een bestaande cursus, naast wat er al staat.
5. **Wil je leeruitkomsten erbij?**
   - a. ja, stel ze voor op basis van het materiaal;
   - b. ja, ik heb ze al (plak ze of noem het document);
   - c. nee.

Wat de antwoorden betekenen:

- **Eén pagina of één les:** maak één module, zonder voorpagina en zonder docentenmodule. Geef bij het opleveren de importstappen voor een bestaande cursus (zie stap 5).
- **Lessenreeks of hele cursus:** werk de structuur uit zoals in stap 2.
- **Opdrachten en toetsen:** zie stap 3b. Kiest de gebruiker 3b, of is het niet duidelijk, dan wordt een toets een pagina.
- **Leeruitkomsten:** zie stap 2b. Bij c maak je er geen.
- **Bestaande cursus:** maak geen voorpagina. Die zou de startpagina van de cursus vervangen.

Vraag de naam van de cursus, het docentendeel en de kleuren pas in stap 2, en alleen als je ze nodig hebt.

### 1. Breng het materiaal in kaart

Kijk eerst naar alles wat je hebt gekregen: geplakte tekst, bestanden, mappen, links. Lees de inhoud echt. Je kunt pas een goede cursus maken als je weet wat erin staat.

- Gebruik voor **Word en PowerPoint** `python3 scripts/lees_bestand.py <bestand of map>`. Dat werkt zonder extra pakketten en laat koppen, opsommingen, tabellen en links zien.
- Lees een **PDF** direct.
- Een **website of e-learning** lees je met de browser- of fetch-tools die je hebt. Haal ook de subpagina's op als die bij het pakket horen.
- Noteer per bron wat het is: lesinhoud voor op een pagina, een bestand dat studenten downloaden (werkblad, presentatie, hand-out), een video of een externe link.

### 2. Stel de structuur voor

Bedenk een logische indeling die past bij wat de gebruiker in stap 0 koos. Bij een hele cursus is dat meestal:

- een startmodule met een welkomstpagina;
- per les, week of thema een module;
- een module voor docenten, ongepubliceerd;
- eventueel een module met bronnen of colofon.

Binnen een module zet je eerst de lespagina, dan de oefenstof en daarna de bestanden, met kopjes ertussen.

Laat de structuur in één overzicht zien: modules met daaronder de items. Vraag om akkoord voordat je alles uitwerkt. Zo voorkom je veel dubbel werk.

Vraag alleen wat je niet zelf kunt afleiden:

- de naam van de cursus;
- of er een docentendeel bij moet;
- of er een schoolkleur gebruikt moet worden.

Heeft de gebruiker al gezegd "maak het maar" of is alles duidelijk? Ga dan door en noem je keuzes in het overzicht.

### 2b. Leeruitkomsten

Koos de gebruiker voor leeruitkomsten? Formuleer ze dan, of zet de aangeleverde leeruitkomsten om, volgens dit format. Een goede leeruitkomst heeft minimaal drie onderdelen:

1. **Gedrag:** een handelingswerkwoord. Het gedrag is waarneembaar en beoordeelbaar.
2. **Inhoud:** het onderwerp waarop de handeling betrekking heeft (wat).
3. **Context:** het kader of de voorwaarde. Die maakt concreet hoe het gedrag moet plaatsvinden (hoe).

Voorbeeld: *Behandelt brandwondenslachtoffers volgens de EHBO-richtlijnen.* Gedrag: behandelt. Inhoud: brandwondenslachtoffers. Context: volgens de EHBO-richtlijnen.

- Begin met het werkwoord in de hij-vorm, dus niet met "De student kan".
- Gebruik geen werkwoorden die je niet kunt zien of beoordelen, zoals kent, weet, begrijpt of is zich bewust van.
- Baseer ze op het materiaal. Staan er al leerdoelen in, zoals "Je weet wat nepnieuws is"? Herschrijf die naar dit format.
- Kies het niveau: leeruitkomsten voor de hele cursus (`leeruitkomsten` bovenaan het plan, komen op de voorpagina), per module (komen bovenaan de eerste pagina van de module) of per pagina, opdracht of quiz. Bij één pagina of één les volstaan leeruitkomsten voor die pagina of module.
- Meestal zijn twee tot vijf leeruitkomsten per module genoeg.

Laat de leeruitkomsten zien in het structuuroverzicht van stap 2, met per leeruitkomst de drie onderdelen, en vraag om akkoord. In het cursusplan schrijf je elke leeruitkomst als `{"gedrag": ..., "inhoud": ..., "context": ...}`. Zie `references/cursusplan.md`, deel "Leeruitkomsten". Het script controleert de drie onderdelen en weigert te bouwen als er een ontbreekt of als het werkwoord niet waarneembaar is.

### 3. Schrijf de pagina's

Zet de inhoud om naar eenvoudige HTML in losse bestanden, bijvoorbeeld in `pagina/<sleutel>.html` naast het cursusplan. Houd je daarbij aan de bron:

- **Neem tekst letterlijk over.** Je mag ordenen, kopjes toevoegen en opmaken. Herschrijf of vat alleen samen als de gebruiker daarom vraagt. Wat je zelf toevoegt, zoals een korte inleiding of uitleg bij een omgezette oefening, houd je kort en zakelijk.
- **Verzin niets.** Mist er iets, zoals een video die niet werkt of een bestand dat ontbreekt? Zet dan een korte notitie op de pagina en noem het in je eindbericht.
- **Toetsen en inleveropdrachten** kunnen echte Canvas-onderdelen worden. Zie de stap hieronder.
- **Interactieve onderdelen** (quizvragen die geen quiz worden, sleepopdrachten, flipkaarten, invulvelden) kan Canvas op een pagina niet uitvoeren. Zet ze om naar statische tekst volgens `references/cursusplan.md` (deel "Interactie omzetten"). Gebruik `<details>`-uitklapblokken voor antwoorden en feedback. Zo moet een student eerst zelf nadenken.
- **Bestanden** die studenten moeten downloaden, zoals werkbladen, presentaties en hand-outs, neem je op als bestand-item of link je vanuit een pagina met `bestand:`. Vraag eerst of het in orde is als de inhoud van een bestand ook op een pagina komt.
- **Video's** van YouTube of Vimeo mag je insluiten met een `<iframe>` met https. Andere video's krijgen een knop of link.
- **Bronvermelding:** komt het materiaal uit een open bron (bijvoorbeeld CC BY of CC BY-NC-SA)? Zet dan de vereiste naamsvermelding in `bronvermelding`. Het script zet die onder elke pagina. Verwijder nooit bestaande licentie-informatie.

Alle opmaak komt van het script, via inline stijlen. Canvas verwijdert namelijk eigen CSS en klassen. Gebruik dus alleen de bouwstenen uit `references/cursusplan.md`: gewone HTML plus `data-blok="kaart|tip|let-op|opdracht|knop"`.

### 3b. Opdrachten en quizzen

De skill maakt echte Canvas-onderdelen:

- **Opdracht** (`"type": "opdracht"`): een inleveropdracht met punten, inlevervorm (tekst, bestand, URL, op papier of niets) en eventueel een deadline. Studenten leveren in via Canvas en de docent beoordeelt in SpeedGrader.
- **Quiz** (`"type": "quiz"`): een Canvas-quiz met meerkeuze, juist/onjuist, meerdere antwoorden, invullen en open vragen. Canvas kijkt alles na behalve open vragen; die beoordeelt de docent. Een quiz is een *toets* (telt mee voor het cijfer) of een *oefenquiz* (telt niet mee).

Wanneer maak je zo'n onderdeel?

- **Als de gebruiker het vraagt.** Bijvoorbeeld: "maak van de zelftest een quiz", "de eindopdracht moet ingeleverd worden", "zet de toetsvragen in Canvas". Maak er dan een `quiz` of `opdracht` van.
- **Als het materiaal er duidelijk om vraagt**, zoals een zelftest met goede antwoorden of een opdracht die studenten inleveren. Stel het dan voor in het structuuroverzicht ("Zelftest 1 wordt een oefenquiz, de eindopdracht een inleveropdracht"). Wacht op akkoord.
- **Twijfel je?** Maak er een pagina van, zoals hierboven. Een docent kan altijd later nog een quiz maken.

Vraag bij een opdracht naar wat je niet uit het materiaal haalt: het aantal punten, hoe studenten inleveren en de deadline. Bij een quiz: toets of oefenquiz, het aantal pogingen en een eventuele tijdslimiet. Geen antwoord? Gebruik de standaardwaarden uit `references/cursusplan.md` en noem ze in het overzicht.

Houd je ook hier aan de bron: neem vragen, antwoorden en feedback letterlijk over. Verzin geen goede antwoorden. Staat het goede antwoord niet in het materiaal? Vraag het na, of maak er een pagina van.

**Wat kan wel als quizvraag en wat niet:**

- Wel: **meerkeuze** (één goed antwoord), **juist/onjuist**, **meerdere antwoorden** (één of meer goed), **invullen** (een kort antwoord, met één of meer goede varianten) en **open vraag** (de docent beoordeelt). Feedback kan per antwoord en per vraag. Zet bij een open vraag een modelantwoord in de feedback als de bron er een heeft.
- Nooit: **sleep-, sorteer-, koppel- en hotspotvragen**. Die blijven een pagina met uitklapblokken.

**Beperkingen om aan de gebruiker te melden:**

- **Direct in Canvas** (Canvas-MCP-server): toetsen worden standaard **New Quizzes**, de nieuwe toetsen van Canvas. Alleen als de gebruiker om klassieke quizzen vraagt, geef je `klassiek: true` mee. Staan New Quizzes in een cursus uit, dan maakt de server vanzelf een klassieke quiz en meldt dat.
- **Via een zip** worden het **klassieke quizzen**. Canvas kan die bij het importeren omzetten naar New Quizzes, als bij de import het vinkje *Bestaande quizzen importeren als New Quizzes* aan staat. Of je dat vinkje ziet, hangt af van de instellingen van de school.
- Een deadline is een vaste datum in Nederlandse tijd. Bij hergebruik in een nieuw schooljaar past de docent die aan, of verschuift de datums tijdens het importeren.
- Rubrics, groepsopdrachten, peer reviews en vragenbanken maakt de skill niet. Die stelt de docent in Canvas in.

### 4. Bouw en controleer

Er zijn twee routes. Kies eerst welke:

- **Direct in Canvas (de voorkeur):** heb je de tools van de Canvas-MCP-server, zoals `canvas_cursussen` en `canvas_bouwplan_uitvoeren`? Dan maakt het script een **bouwplan** en zet de server alles rechtstreeks via de Canvas-API in de cursus. Er komt geen zip aan te pas.
- **Zip:** heb je die tools niet, of wil de gebruiker zelf importeren? Dan maakt het script een zip.

**Direct in Canvas:**

```bash
python3 scripts/bouw_canvas_zip.py <werkmap>/cursusplan.json --api <werkmap>/bouwplan.json --voorbeeld <werkmap>/voorbeeld
```

1. Laat de gebruiker met `canvas_cursussen` een cursus kiezen. Kies bij voorkeur een sandbox of testcursus zonder studenten.
2. Kijk met `canvas_cursus_inhoud` wat er al in staat. Gebruik geen titels die al bestaan, tenzij de gebruiker die pagina's wil laten bijwerken. Dat geldt bijvoorbeeld voor de pagina's van een template.
3. Voer het plan uit met `canvas_bouwplan_uitvoeren`, met de cursus en het volledige pad naar `bouwplan.json`.
4. Geeft de tool "NIET UITGEVOERD"? Laat de gebruiker dan de lijst zien en vraag om akkoord. Pas bij een ja roep je de tool opnieuw aan met `bevestigd: true`.

Opnieuw uitvoeren kan veilig. Bestaande pagina's en opdrachten worden bijgewerkt, bestaande modules aangevuld, en bestaande quizzen overgeslagen. Voor een kleine wijziging achteraf gebruik je de losse tools: `canvas_pagina_opslaan`, `canvas_opdracht_opslaan`, `canvas_quiz_maken`, `canvas_bestand_uploaden` en `canvas_module_item_toevoegen`.

**Zip:**

```bash
python3 scripts/bouw_canvas_zip.py <werkmap>/cursusplan.json "<uitvoermap>/<Cursusnaam> (Canvas-import).zip" --voorbeeld <werkmap>/voorbeeld
```

Zet de zip op een plek die de gebruiker kan openen, bijvoorbeeld in de gekoppelde map, en niet alleen in een tijdelijke map.

**Bij beide routes:**

- Krijg je "NIET GEBOUWD"? Los dan de genoemde fouten op en bouw opnieuw.
- Lees ook alle regels "LET OP" en los ze op, of noem ze aan de gebruiker.
- Open `voorbeeld/voorbeeld.html` in de browser, als je er een hebt. Kijk of de pagina's goed leesbaar zijn en of er niets ontbreekt.
- Vergelijk ten slotte de inhoud met de bron. Staat alles van het materiaal ergens in de cursus?

### 5. Lever op

**Ging alles direct in Canvas?** Geef dan de link naar de modules van de cursus, wat er is gemaakt of bijgewerkt, en wat er niet gepubliceerd is. De importstappen hieronder sla je over. Vraag de docent wel elke quiz één keer te maken in *Studentweergave*.

**Ging het via een zip?** Geef dan in je eindbericht:

1. de link naar de zip;
2. **Importeren:**
   1. Maak een lege testcursus.
   2. Ga naar *Instellingen*.
   3. Kies *Cursusinhoud importeren*.
   4. Kies als type *Canvas-cursusexportpakket*.
   5. Kies het zip-bestand. Pak het niet uit.
   6. Kies *Alle inhoud*.
   7. Start de import.
   
   Importeer nooit meteen in een echte cursus met studenten.

   Gaat het om **één pagina of les voor een bestaande cursus**? Laat de gebruiker het dan eerst in een testcursus bekijken. Daarna importeert de gebruiker in de echte cursus met *Specifieke inhoud selecteren* in plaats van *Alle inhoud*. Dan kiest de gebruiker alleen de module en de pagina's die erbij horen. Zo blijven de instellingen van de cursus ongewijzigd.

   Zitten er **quizzen** in? Zie je bij het importeren een vinkje als *Bestaande quizzen importeren als New Quizzes*? Dan bepaalt de gebruiker zelf: met vinkje worden het New Quizzes, zonder vinkje klassieke quizzen.
3. wat erin zit: aantal modules, pagina's, bestanden, opdrachten, quizzen en leeruitkomsten, en wat er ongepubliceerd is;
4. wat er anders is dan in de bron: welke interactie tekst is geworden en wat ontbreekt;
5. bij quizzen: dat het klassieke quizzen zijn (tenzij omgezet bij het importeren) en dat de docent na de import elke quiz één keer zelf maakt als student (*Studentweergave*) om de antwoorden te controleren;
6. dat de import in Canvas zelf niet getest is, tenzij dat wel gebeurd is.

## Wat deze skill wel en niet maakt

- **Wel:** modules, pagina's (ook de voorpagina), leeruitkomsten, bestanden, kopjes in modules, externe links, inleveropdrachten, quizzen (meerkeuze, juist/onjuist, meerdere antwoorden, invullen, open vraag), en wat er gepubliceerd of ongepubliceerd is.
- **Niet:**
  - **Leeruitkomsten als Canvas-uitkomsten** (voor rubrics en het leerresultatenoverzicht): de leeruitkomsten staan als tekst op de pagina's.
  - **Discussies, rubrics en vragenbanken:** zet het materiaal klaar als pagina en zeg dat de docent zo'n onderdeel in Canvas zelf aanmaakt.
  - **New Quizzes via een zip:** de zip bevat klassieke quizzen; Canvas zet ze om met het vinkje bij het importeren. Direct in Canvas worden het wel meteen New Quizzes.
  - **Echte interactieve oefeningen:** die worden statische tekst.
- **Grootte:** houd de zip onder 500 MB. Grote video's link je, je zet ze niet in de zip.

## Bestanden in deze skill

- `scripts/bouw_canvas_zip.py`: bouwt en controleert de zip, of met `--api` een bouwplan voor de Canvas-MCP-server, en maakt een voorbeeld-HTML.
- `scripts/lees_bestand.py`: leest .docx, .pptx, .html, .md en .txt als platte tekst.
- `references/cursusplan.md`: alle velden van het cursusplan (ook opdrachten en quizzen), de HTML-bouwstenen en de regels om interactie om te zetten. **Lees dit voordat je het plan schrijft.**
- `assets/voorbeeld-cursusplan.json`: een klein, compleet voorbeeld om van te vertrekken.
