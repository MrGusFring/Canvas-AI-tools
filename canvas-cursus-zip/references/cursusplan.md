# Het cursusplan

Het cursusplan is één JSON-bestand. Paden zijn absoluut of relatief ten opzichte van de map van het cursusplan.

Uit hetzelfde plan maakt het script een zip, of met `--api` een bouwplan dat de Canvas-MCP-server rechtstreeks in Canvas zet. Alle velden en controles zijn voor beide routes gelijk.

## Velden

```json
{
  "titel": "Naam van de cursus",
  "code": "optioneel, cursuscode",
  "stijl": {"primair": "#20126E", "accent": "#0064B4", "licht": "#F9F7FD", "rand": "#ECE7F9", "tekst_op_primair": "#FFFFFF"},
  "banner": true,
  "bronvermelding": "<p>Bron: ... Licentie: <a href=\"https://creativecommons.org/licenses/by-nc-sa/4.0/deed.nl\">CC BY-NC-SA 4.0</a>.</p>",
  "modules": [
    {
      "titel": "Les 1: Kennismaking",
      "gepubliceerd": true,
      "map": "Les 1",
      "items": [
        {"type": "pagina", "key": "les1", "titel": "Les 1: Kennismaking", "html_bestand": "pagina/les1.html"},
        {"type": "kop", "titel": "Werkbladen"},
        {"type": "bestand", "pad": "bron/Werkblad les 1.docx", "titel": "Werkblad les 1"},
        {"type": "link", "titel": "Video: uitleg", "url": "https://www.youtube.com/watch?v=..."}
      ]
    }
  ]
}
```

| Veld | Uitleg |
|---|---|
| `titel` | Naam van de cursus. Ook de standaardnaam van de zip. |
| `stijl` | Optioneel. Kleuren voor banner, koppen, blokken en tabellen. Standaard: Summa-indigo en -blauw. Gebruik bij een andere school of huisstijl de eigen kleuren en kies een primaire kleur waarop witte tekst goed leesbaar is. |
| `banner` | Standaard `true`: elke pagina begint met een gekleurde balk met de moduletitel en de paginatitel. Per pagina uit te zetten met `"banner": false`, of het label te veranderen met `"label"`. |
| `bronvermelding` | HTML die onder elke pagina komt. Per pagina te vervangen met een eigen `bronvermelding`, of uit te zetten met `""`. |
| `leeruitkomsten` | Optioneel. Leeruitkomsten van de hele cursus. Ze komen op de voorpagina, of op de eerste pagina als er geen voorpagina is. Zie "Leeruitkomsten". |
| `modules[].leeruitkomsten` | Optioneel. Leeruitkomsten van een module. Ze komen bovenaan de eerste pagina van die module. |
| `modules[].gepubliceerd` | `false` voor bijvoorbeeld een docentenmodule. Alles in die module is dan ongepubliceerd. |
| `modules[].map` | Optioneel. De map in *Bestanden* van Canvas voor de bestanden uit deze module. |

### Items

| `type` | Velden | Wat het wordt |
|---|---|---|
| `pagina` | `titel`, `key` (uniek, kleine letters), `html_bestand` óf `html`, optioneel `voorpagina`, `gepubliceerd`, `inspringen`, `banner`, `label`, `bronvermelding`, `map` | Een Canvas-pagina. Precies één pagina mag `"voorpagina": true` hebben: dat wordt de startpagina van de cursus. |
| `kop` | `titel` | Een tussenkop in de module. |
| `bestand` | `pad`, `titel`, optioneel `map`, `gepubliceerd`, `inspringen` | Een bestand dat studenten downloaden. Het komt ook in *Bestanden*. |
| `link` | `titel`, `url`, optioneel `gepubliceerd`, `inspringen` | Een externe link in de module. Die opent in een nieuw tabblad. |
| `opdracht` | `titel`, `key`, `html_bestand` óf `html`, `punten`, `inleveren`, optioneel `deadline`, `gepubliceerd`, `inspringen` | Een Canvas-opdracht waarin studenten iets inleveren. Zie "Opdrachten". |
| `quiz` | `titel`, `key`, `html_bestand` óf `html`, `vragen`, optioneel `soort`, `pogingen`, `tijdslimiet`, `deadline`, `antwoorden_schudden`, `antwoorden_tonen`, `gepubliceerd`, `inspringen` | Een klassieke Canvas-quiz die Canvas zelf nakijkt. Zie "Quizzen". |

Een `pagina`, `opdracht` of `quiz` mag ook zelf `leeruitkomsten` hebben. Die komen bovenaan dat item.

`inspringen` is 0 tot en met 3. Standaard springen pagina's, bestanden en links één stap in, behalve de voorpagina.

Paginatitels moeten uniek zijn in de hele cursus. Dat geldt ook voor de titels van opdrachten en van quizzen. Het script controleert dit. Een `key` is uniek per soort: een pagina en een quiz mogen dezelfde `key` hebben, twee quizzen niet.

## Leeruitkomsten

Een leeruitkomst beschrijft wat een student aan het eind laat zien. Elke leeruitkomst heeft drie onderdelen:

| Veld | Onderdeel | Voorbeeld |
|---|---|---|
| `gedrag` | Een handelingswerkwoord in de hij-vorm: gedrag dat je kunt waarnemen en beoordelen. | Behandelt |
| `inhoud` | Het onderwerp waarop de handeling betrekking heeft: wat. | brandwondenslachtoffers |
| `context` | De context, het kader of de voorwaarde: hoe het gedrag moet plaatsvinden. | volgens de EHBO-richtlijnen |

```json
"leeruitkomsten": [
  {"gedrag": "Behandelt", "inhoud": "brandwondenslachtoffers", "context": "volgens de EHBO-richtlijnen"}
]
```

Op de pagina wordt dat: *Behandelt brandwondenslachtoffers volgens de EHBO-richtlijnen.* Het script zet de leeruitkomsten in een kaart met de kop "Leeruitkomsten".

Bij een werkwoord dat uit twee delen bestaat, zoals "voert uit", geef je de hele zin mee in `zin`:

```json
{"gedrag": "Voert uit", "inhoud": "een reanimatie", "context": "volgens de richtlijnen van de Reanimatieraad",
 "zin": "Voert een reanimatie uit volgens de richtlijnen van de Reanimatieraad."}
```

Zo formuleer je een goede leeruitkomst:

- **Begin met het werkwoord**, zoals in het voorbeeld. Dus niet "De student kan ..." of "Kan ...".
- **Kies gedrag dat je kunt zien en beoordelen:** beschrijft, benoemt, legt uit, past toe, voert uit, behandelt, maakt, berekent, vergelijkt, analyseert, beoordeelt, presenteert, adviseert, ontwerpt.
- **Vermijd werkwoorden die je niet kunt waarnemen:** kent, weet, begrijpt, snapt, beseft, heeft inzicht in, is zich bewust van, is bekend met.
- **Maak de context concreet:** volgens welke richtlijn, met welk hulpmiddel, in welke situatie of binnen welke voorwaarde.
- **Haal ze uit het materiaal.** Staan er al leerdoelen in de bron? Herschrijf die naar dit format en laat de gebruiker de nieuwe versie zien. Verzin geen leeruitkomsten over stof die niet in het materiaal staat.

Het script controleert:

- dat elke leeruitkomst `gedrag`, `inhoud` en `context` heeft (een losse zin is een fout);
- dat het gedrag niet begint met "kan" of "de student", en geen niet-waarneembaar werkwoord is, zoals kent, weet of begrijpt (fout);
- dat het werkwoord in de hij-vorm staat, zoals "behandelt" (waarschuwing);
- dat de context meer is dan één woord (waarschuwing);
- dat een meegegeven `zin` het werkwoord, de inhoud en de context bevat (fout);
- dat leeruitkomsten van een module of cursus een pagina hebben om op te staan (fout).

## Opdrachten

```json
{"type": "opdracht", "key": "eindopdracht", "titel": "Eindopdracht: Prompt verbeteren",
 "html_bestand": "pagina/eindopdracht.html", "punten": 10,
 "inleveren": ["online_text_entry", "online_upload"], "deadline": "2027-01-15 17:00"}
```

| Veld | Uitleg |
|---|---|
| `html` / `html_bestand` | De beschrijving van de opdracht. Dezelfde HTML-bouwstenen als bij pagina's, maar zonder banner en bronvermelding. |
| `punten` | Groter dan 0. Standaard 10. |
| `inleveren` | Eén of meer van: `online_text_entry` (tekstvak), `online_upload` (bestand), `online_url` (website). Of alleen `on_paper` (op papier) of alleen `none` (niets inleveren, wel een cijfer). Nederlandse namen mogen ook: `tekst`, `bestand`, `url`, `papier`, `geen`. Standaard `online_upload`. |
| `deadline` | Optioneel. `"2027-01-15 17:00"` of `"2027-01-15"` (dan 23:59), in Nederlandse tijd. Het script rekent het om naar UTC, zoals Canvas dat opslaat. |
| `gepubliceerd` | Standaard `true`, tenzij de module ongepubliceerd is. |

Opdrachten komen in de standaard opdrachtgroep van Canvas. Rubrics, groepsopdrachten en peer reviews stelt de docent na de import in.

## Quizzen

```json
{"type": "quiz", "key": "zelftest1", "titel": "Zelftest 1", "soort": "oefen", "pogingen": -1,
 "html": "<p>Test wat je weet. Deze quiz telt niet mee.</p>",
 "vragen": [
   {"type": "meerkeuze", "tekst": "Wat is een prompt?", "punten": 1,
    "opties": [
      {"tekst": "De opdracht die je aan AI geeft", "goed": true, "feedback": "Klopt."},
      {"tekst": "Het antwoord van AI", "feedback": "Nee, dat is de output."}
    ],
    "feedback_goed": "Goed gedaan!", "feedback_fout": "Lees de uitleg nog eens."},
   {"type": "juist_onjuist", "tekst": "AI-tools geven altijd juiste informatie.", "antwoord": false,
    "feedback_juist": "Helaas, AI kan fouten maken.", "feedback_onjuist": "Klopt, AI kan fouten maken."}
 ]}
```

| Veld | Uitleg |
|---|---|
| `html` / `html_bestand` | De introductie die studenten zien voordat ze beginnen. |
| `soort` | `toets` (standaard): telt mee voor het cijfer. `oefen`: oefenquiz, telt niet mee. |
| `pogingen` | Standaard 1. `-1` is onbeperkt. |
| `tijdslimiet` | Optioneel, in minuten. |
| `deadline` | Optioneel, zoals bij opdrachten. |
| `antwoorden_schudden` | `true`: de opties staan voor elke student in een andere volgorde. Standaard `false`. Gebruik `false` bij opties als "beide antwoorden zijn goed". |
| `antwoorden_tonen` | Standaard `true`: studenten zien na afloop welke antwoorden goed waren. |

Het totaal aantal punten van de quiz is de som van de punten van de vragen.

### Vragen

| Veld | Uitleg |
|---|---|
| `type` | `meerkeuze`, `juist_onjuist`, `meerdere_antwoorden`, `invullen` of `open`. |
| `tekst` | De vraag. Platte tekst of HTML. |
| `punten` | Groter dan 0. Standaard 1. |
| `titel` | Optioneel. Standaard "Vraag 1", "Vraag 2", enzovoort. |
| `opties` | Bij `meerkeuze`: minstens 2 opties, met precies één `"goed": true`. Elke optie kan een eigen `feedback` hebben. |
| `opties` bij `meerdere_antwoorden` | Minstens 2 opties, waarvan minstens één `"goed": true`. De student krijgt alleen punten als precies de goede opties zijn aangevinkt. |
| `antwoord` | Bij `juist_onjuist`: `true` of `false`. Feedback per antwoord met `feedback_juist` en `feedback_onjuist`. |
| `antwoorden` | Bij `invullen`: een lijst met goede antwoorden, platte tekst, bijvoorbeeld `["prompt", "een prompt"]`. Canvas let niet op hoofdletters, wel op spelling. Zet daarom de varianten erbij die je goed wilt rekenen. |
| (geen opties) | Bij `open`: de student schrijft een antwoord en de docent beoordeelt het. Zet een modelantwoord in `feedback`. |
| `feedback_goed`, `feedback_fout`, `feedback` | Optioneel. Feedback bij een goed antwoord, bij een fout antwoord en altijd. |

**Nooit als quizvraag:** sleep-, sorteer-, koppel- en hotspotvragen. Die blijven een pagina met uitklapblokken (zie "Interactie omzetten").

### Wat het script controleert

- elke meerkeuzevraag heeft minstens 2 verschillende opties en precies één goed antwoord; bij meerdere antwoorden minstens één goed antwoord; een invulvraag heeft minstens één goed antwoord;
- punten van opdrachten en vragen zijn groter dan 0;
- pogingen, tijdslimiet, inlevervorm en deadline zijn geldig;
- elke quiz heeft vragen;
- alle `key`'s, titels en identifiers zijn uniek;
- alle XML in de zip is geldig en alle verwijzingen kloppen.

### Klassieke quizzen en New Quizzes

Gaat het **direct in Canvas** met de Canvas-MCP-server? Dan worden toetsen standaard New Quizzes. Een invulvraag wordt daar een invulvak onder de vraag. Wat hieronder staat, geldt voor de **zip**.

Canvas importeert dit als **klassieke quizzen**. Canvas zet ze om naar New Quizzes als bij het importeren het vinkje *Bestaande quizzen importeren als New Quizzes* aan staat. Dat is dezelfde instelling die de Canvas-API `import_quizzes_next` noemt. Of je dat vinkje ziet, en of het vast aan of uit staat, hangt af van de instellingen van de school. Zonder omzetting blijven het klassieke quizzen; de docent kan ze later zelf migreren. Laat de docent na de import elke quiz één keer maken in *Studentweergave*.

## HTML-bouwstenen voor pagina's

Schrijf alleen de inhoud. Gebruik geen `<html>`, geen `<head>` en geen CSS. Het script maakt de HTML schoon en voegt de opmaak toe.

**Toegestaan:**
- `p`, `h2` tot en met `h4` (een `h1` wordt `h2`)
- `ul`, `ol`, `li`
- `strong`, `em`
- `table`, `tr`, `th`, `td` (met `colspan` en `rowspan`)
- `details`, `summary`
- `blockquote`, `hr`, `br`
- `img`, `iframe`
- `a`, `span`, `div`

Al het andere verdwijnt, maar de tekst die erin staat blijft. Scripts, formulieren en knoppen verdwijnen helemaal.

**Links:**
- `href="https://..."`: externe link. Opent in een nieuw tabblad.
- `href="pagina:les2"`: link naar een andere pagina in deze cursus, via de `key`.
- `href="opdracht:eindopdracht"` en `href="quiz:zelftest1"`: link naar een opdracht of quiz in deze cursus.
- `href="bestand:bron/Werkblad.docx"`: downloadlink naar een bestand. Het bestand gaat vanzelf mee in de zip.
- Andere links, zoals relatieve paden of `#ankers`, worden verwijderd. Je krijgt daar een melding van.

**Afbeeldingen:** `<img src="bestand:bron/schema.png" alt="...">` of `src="https://..."`. Schrijf altijd een `alt`-tekst.

**Video:** `<iframe src="https://www.youtube.com/embed/ID" title="..."></iframe>`. Of een knop: `<a data-blok="knop" href="https://...">Bekijk de video</a>`.

**Blokken** met `data-blok` op een `div` of `p`:

| Blok | Gebruik |
|---|---|
| `kaart` | Een witte kaart met rand, om een onderdeel af te bakenen. |
| `tip` | Een licht vlak met een gekleurde rand links. Voor tips en extra uitleg. |
| `let-op` | Een oranje vlak. Voor waarschuwingen en belangrijke regels. |
| `opdracht` | Een vlak met een rand in de hoofdkleur. Voor opdrachten en challenges. |
| `knop` | Alleen op een `a`. Een knop in de hoofdkleur. |

**Uitklapblok:** `<details><summary>Bekijk het antwoord</summary> ... </details>`.

## Interactie omzetten

Canvas-pagina's kunnen geen JavaScript uitvoeren. Zet interactie daarom zo om dat de student er toch mee kan oefenen:

| In de bron | Op de Canvas-pagina |
|---|---|
| Meerkeuzevraag | Vraag met de opties als lijst. Daaronder een `details` met "Bekijk het antwoord", het goede antwoord en de feedback per optie. Bij een mening of stelling zonder goed antwoord heet het uitklapblok "Bekijk de feedback". |
| Sleep- of sorteeropdracht | De categorieën en de losse items als lijst. In een `details` de goede indeling en de feedback. |
| Flipkaarten, hotspots, klikbare plusjes | Per kaart of punt een eigen `details` met de titel als `summary`. |
| Knoppenreeks of stappen die je één voor één toont | Alle stappen onder elkaar, elk in een `tip`-blok. |
| Open vraag met invulveld | De vraag in een `opdracht`-blok, met "Schrijf je antwoord op." Staat er een modelantwoord bij? Dan komt dat in een `details`. |
| Invulvelden, keuzerondjes of sterren in een werkblad | Tekst met lege lijnen (`____`), hokjes (`☐`) of "1 / 2 / 3 / 4 / 5". Het script zet `input` en `textarea` hier ook al vanzelf om. |
| Zelftest met score (geen quiz) | Alle vragen zoals hierboven. Daarna: "Tel hoeveel vragen je goed had." Het advies per score staat elk in een eigen `details`. |
| Video in de e-learning | Een `iframe` (YouTube of Vimeo) of een knop naar de video. |

Laat ook een korte zin achter als iets in het origineel interactief was. Bijvoorbeeld: "In de originele module sleep je de items naar het goede vak." Wil de gebruiker een echte Canvas-quiz? Maak dan een item `quiz` (zie "Quizzen"). Dat kan voor meerkeuze, juist/onjuist, meerdere antwoorden, invullen en open vragen.

## Voorbeeldpagina

```html
<div data-blok="kaart">
  <h3>Lesdoelen</h3>
  <ul><li>Je kunt uitleggen wat een prompt is.</li></ul>
</div>
<div data-blok="opdracht">
  <h3>Opdracht</h3>
  <p>Download het <a href="bestand:bron/Werkblad les 1.docx">werkblad</a> en vul het in.</p>
</div>
<h3>Vraag 1</h3>
<p>Wat is een prompt?</p>
<ul><li>de opdracht die je aan AI geeft</li><li>het antwoord van AI</li></ul>
<details><summary>Bekijk het antwoord</summary><p><strong>Goed:</strong> de opdracht die je aan AI geeft.</p></details>
<p>Verder naar <a href="pagina:les2">les 2</a>.</p>
```
