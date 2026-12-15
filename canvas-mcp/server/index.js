#!/usr/bin/env node
/*
 * Canvas MCP-server: zet lesmateriaal direct in Canvas.
 *
 * Werkt met je eigen Canvas-token: je komt alleen bij de cursussen waar jij docent bent.
 * Bewust beperkt: cursusinhoud lezen, maken en bijwerken: pagina's, modules, opdrachten, quizzen en bestanden.
 * De werkwijze voor Claude (vragen, opmaak, leeruitkomsten, toetsen) staat in de instructies onderaan.
 * Geen berichten, aankondigingen, cijfers of studentgegevens. Verwijderen kan alleen na uitdrukkelijk akkoord.
 *
 * Instellingen (omgevingsvariabelen):
 *   CANVAS_URL    optioneel; standaard https://summacollege.instructure.com
 *   CANVAS_TOKEN  je eigen toegangstoken (bij Summa aan te vragen via Topdesk of het servicepunt)
 *   CANVAS_TOKEN_BESTAND  alleen Windows: versleuteld tokenbestand van installeren-windows.ps1
 *
 * Geen extra pakketten nodig: alleen Node 18 of nieuwer.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const NAAM = 'canvas-mcp';
const VERSIE = '0.11.0';
const STANDAARD_URL = 'https://summacollege.instructure.com';  // te wijzigen met CANVAS_URL
const PROTOCOLLEN = ['2025-06-18', '2025-03-26', '2024-11-05'];

// ------------------------------------------------------------------ instellingen
function instellingen() {
  let url = (process.env.CANVAS_URL || STANDAARD_URL).trim().replace(/\/+$/, '');
  const token = (process.env.CANVAS_TOKEN || tokenUitBestand()).trim();
  if (url && !/^https?:\/\//.test(url)) url = 'https://' + url;
  url = url.replace(/\/api\/v1$/, '');
  if (!url || !token) throw new Fout('Er is nog geen Canvas-token ingesteld. Vul bij de installatie je toegangstoken in.');
  if (!url.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url))
    throw new Fout('Het Canvas-adres moet met https:// beginnen.');
  return { url, token };
}

class Fout extends Error {}

// Op Windows bewaart het installatiescript het token versleuteld (Windows DPAPI), zodat alleen
// jouw Windows-account het kan lezen. CANVAS_TOKEN_BESTAND wijst naar dat bestand.
let tokenCache = '';
function tokenUitBestand() {
  if (tokenCache) return tokenCache;
  const f = process.env.CANVAS_TOKEN_BESTAND;
  if (!f || process.platform !== 'win32' || !fs.existsSync(f)) return '';
  // Alleen .NET, geen cmdlets: werkt ook als de MCP-client vanuit PowerShell 7 is gestart.
  const ps = "[void][Reflection.Assembly]::LoadWithPartialName('System.Security'); " +
    "$h = [IO.File]::ReadAllText($env:CANVAS_TOKEN_BESTAND).Trim(); " +
    "$b = [byte[]]::new($h.Length / 2); " +
    "for ($i = 0; $i -lt $b.Length; $i++) { $b[$i] = [Convert]::ToByte($h.Substring($i * 2, 2), 16) }; " +
    "$p = [Security.Cryptography.ProtectedData]::Unprotect($b, $null, 'CurrentUser'); " +
    "[Console]::Out.Write([Text.Encoding]::Unicode.GetString($p))";
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.toUpperCase() === 'PSMODULEPATH') delete env[k];
  try {
    tokenCache = require('child_process').execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps],
      { encoding: 'utf8', windowsHide: true, env, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { tokenCache = ''; }
  return tokenCache;
}

// ------------------------------------------------------------------ Privacy
// De server mag alleen bij cursusinhoud: pagina's, opdrachten, toetsvragen, modules, bestanden,
// discussieonderwerpen en de syllabus. Studentgegevens, inleveringen, cijfers, berichten en
// discussiebijdragen worden hier geblokkeerd, wat de AI ook vraagt. Alleen het aantal studenten
// van een cursus (een getal) mag, voor de veiligheidscontrole.
const TOEGESTAAN = [
  /^\/courses$/,
  /^\/courses\/\d+$/,
  /^\/courses\/\d+\/pages(\/[^/]+)?$/,
  /^\/courses\/\d+\/(assignments|discussion_topics|files|folders)(\/\d+)?$/,
  /^\/courses\/\d+\/modules(\/\d+(\/items(\/\d+)?)?)?$/,
  /^\/courses\/\d+\/quizzes(\/\d+(\/(questions|items)(\/\d+)?)?)?$/,
  /^\/files\/\d+(\/create_success)?$/,
  /^\/courses\/\d+\/rubrics(\/\d+)?$/,
  /^\/courses\/\d+\/rubric_associations(\/\d+)?$/,
  /^\/courses\/\d+\/content_migrations(\/\d+(\/migration_issues)?)?$/,
  /^\/progress\/\d+$/,
  /^\/courses\/\d+\/link_validation$/,
  /^\/courses\/\d+\/tabs(\/[A-Za-z0-9_]+)?$/,
  /^\/courses\/\d+\/assignment_groups(\/\d+)?$/,
];
const TOEGESTANE_INCLUDE = new Set(['total_students', 'items', 'course_image', 'associations', 'syllabus_body', 'assignments']);
const VERBODEN_PARAM = /^(user_id|student_ids?|student_id|as_user_id|grading_period_id|enrollment_type|enrollment_state)$/;

function controleerPrivacy(adres) {
  let u;
  try { u = new URL(adres); } catch { throw new Fout('Ongeldig Canvas-adres.'); }
  const m = u.pathname.match(/^\/api\/(?:v1|quiz\/v1)(\/.*)$/);
  const pad = m ? m[1].replace(/\/+$/, '') : null;
  const weiger = () => { throw new Fout('Geblokkeerd: deze koppeling leest geen studentgegevens, inleveringen of cijfers.'); };
  if (!pad || !TOEGESTAAN.some(r => r.test(pad))) weiger();
  for (const [k, v] of u.searchParams) {
    const sleutel = k.replace(/\[\]$/, '');
    if (sleutel === 'include' && !TOEGESTANE_INCLUDE.has(v)) weiger();
    if (sleutel === 'enrollment_type' && pad === '/courses' && v === 'teacher') continue;
    if (VERBODEN_PARAM.test(sleutel)) weiger();
  }
}

// ------------------------------------------------------------------ Canvas-API
async function api(methode, pad, data, opties = {}) {
  const { url, token } = instellingen();
  const adres = pad.startsWith('http') ? pad : `${url}/api/v1${pad}`;
  controleerPrivacy(adres);
  const init = { method: methode, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } };
  if (data !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(data);
  }
  let r;
  try {
    r = await fetch(adres, init);
  } catch (e) {
    throw new Fout(`Kan Canvas niet bereiken op ${url}. Klopt het adres en is er internet?`);
  }
  if (r.status === 401) throw new Fout('Canvas weigert het token (401). Is het token verlopen of verkeerd overgenomen?');
  if (r.status === 403) throw new Fout('Geen toegang (403). Je bent waarschijnlijk geen docent in deze cursus, of dit mag niet met jouw rechten.');
  if (r.status === 404) throw new Fout(opties.niet_gevonden || 'Niet gevonden (404). Klopt het cursusnummer of de naam?');
  const tekst = await r.text();
  let json = null;
  try { json = tekst ? JSON.parse(tekst) : null; } catch { /* geen json */ }
  if (!r.ok) {
    const melding = json && (json.message || (json.errors && JSON.stringify(json.errors))) || tekst.slice(0, 300);
    throw new Fout(`Canvas gaf een fout (${r.status}): ${melding}`);
  }
  return { json, headers: r.headers };
}

async function alles(pad) {
  // Haalt alle pagina's van een lijst op (Canvas geeft maximaal 100 per keer).
  let volgende = pad + (pad.includes('?') ? '&' : '?') + 'per_page=100';
  const uit = [];
  for (let i = 0; volgende && i < 50; i++) {
    const { json, headers } = await api('GET', volgende);
    uit.push(...(json || []));
    const link = headers.get('link') || '';
    const m = link.split(',').find(d => /rel="next"/.test(d));
    volgende = m ? m.match(/<([^>]+)>/)[1] : null;
  }
  return uit;
}

async function cursus(id) {
  const nr = cursusnummer(id);
  const { json } = await api('GET', `/courses/${nr}?include[]=total_students`, undefined,
    { niet_gevonden: `Cursus ${nr} niet gevonden. Gebruik canvas_cursussen om het juiste nummer te zien.` });
  return json;
}

function cursusnummer(id) {
  const s = String(id ?? '').trim();
  const m = s.match(/courses\/(\d+)/) || s.match(/^(\d+)$/);
  if (!m) throw new Fout(`"${s}" is geen cursusnummer. Geef het nummer of de link van de cursus.`);
  return m[1];
}

// Schrijven in een cursus met studenten, of iets overschrijven, mag alleen na akkoord van de gebruiker.
async function controleer(c, wat, bevestigd, extra_reden) {
  if (bevestigd) return null;
  const redenen = [];
  if (c.total_students > 0) redenen.push(`de cursus "${c.name}" heeft ${c.total_students} studenten`);
  if (extra_reden) redenen.push(extra_reden);
  if (!redenen.length) return null;
  return `NIET UITGEVOERD: ${redenen.join(' en ')}.\n\nDit zou ik doen:\n${wat}\n\n` +
    'Vraag de gebruiker of dit door mag gaan. Is het antwoord ja, roep deze tool dan opnieuw aan met "bevestigd": true.';
}

function paginaAdres(c, p) {
  return `${instellingen().url}/courses/${c.id}/pages/${p.url}`;
}

async function zoekPagina(nr, titel_of_url) {
  const s = String(titel_of_url).trim();
  try {
    const { json } = await api('GET', `/courses/${nr}/pages/${encodeURIComponent(s)}`);
    if (json) return json;
  } catch (e) { if (!(e instanceof Fout) || !/404|niet gevonden/i.test(e.message)) throw e; }
  const lijst = await alles(`/courses/${nr}/pages?search_term=${encodeURIComponent(s.slice(0, 50))}`);
  const p = lijst.find(x => x.title.trim().toLowerCase() === s.toLowerCase());
  if (!p) return null;
  const { json } = await api('GET', `/courses/${nr}/pages/${encodeURIComponent(p.url)}`);
  return json;
}

// ------------------------------------------------------------------ modulevoorwaarden
const VOORWAARDEN = { bekijken: 'must_view', bijdragen: 'must_contribute', inleveren: 'must_submit', minimumscore: 'min_score', afvinken: 'must_mark_done' };
const VOORWAARDE_TEKST = { must_view: 'bekijken', must_contribute: 'bijdragen', must_submit: 'inleveren', min_score: 'minimumscore', must_mark_done: 'afvinken' };
const VOORWAARDE_SCHEMA = {
  voorwaarde: { type: 'string', enum: ['bekijken', 'bijdragen', 'inleveren', 'minimumscore', 'afvinken', 'geen'],
    description: 'Wanneer is dit item af voor de student? bekijken (openen), bijdragen (reageren in een discussie of de pagina bewerken), inleveren (opdracht of toets), minimumscore (opdracht of toets, met "minimumscore"), afvinken (student klikt op Markeren als voltooid, alleen bij pagina\'s) of geen (voorwaarde weghalen).' },
  minimumscore: { type: 'number', description: 'Bij voorwaarde minimumscore: het aantal punten dat de student minstens moet halen.' },
};
const MODULE_REGELS_SCHEMA = {
  op_volgorde: { type: 'boolean', description: 'true: studenten moeten de items in deze module op volgorde afronden.' },
  vereiste_modules: { type: 'array', items: { type: 'string' }, description: 'Modules (naam of id) die eerst af moeten zijn voordat deze module opengaat. Alleen modules die hoger in de lijst staan. Lege lijst: geen vereiste modules.' },
  open_vanaf: { type: 'string', description: 'Datum en tijd waarop de module opengaat, bijvoorbeeld "2027-02-01 08:00". Lege tekst: geen datum.' },
};

function itemVoorwaarde(a) {
  if (a.voorwaarde === undefined) return undefined;
  if (a.voorwaarde === 'geen') return {};
  const type = VOORWAARDEN[a.voorwaarde];
  if (!type) throw new Fout(`Voorwaarde "${a.voorwaarde}" bestaat niet. Kies uit ${Object.keys(VOORWAARDEN).join(', ')} of geen.`);
  if (type === 'min_score') {
    if (!(a.minimumscore >= 0)) throw new Fout('Geef bij voorwaarde minimumscore ook "minimumscore": het aantal punten.');
    return { type, min_score: a.minimumscore };
  }
  return { type };
}

async function moduleRegels(nr, a, eigenId) {
  const uit = {};
  if (a.op_volgorde !== undefined) uit.require_sequential_progress = a.op_volgorde;
  if (a.open_vanaf !== undefined) uit.unlock_at = a.open_vanaf === '' ? null : deadlineUtc(a.open_vanaf, 'open_vanaf');
  if (a.vereiste_modules !== undefined) {
    if (!Array.isArray(a.vereiste_modules)) throw new Fout('vereiste_modules moet een lijst zijn.');
    if (!a.vereiste_modules.length) uit.prerequisite_module_ids = [''];
    else {
      const modules = await alles(`/courses/${nr}/modules`);
      const eigen = modules.find(m => String(m.id) === String(eigenId));
      uit.prerequisite_module_ids = a.vereiste_modules.map(x => {
        const m = modules.find(m => String(m.id) === String(x).trim()) || modules.find(m => gelijk(m.name, x));
        if (!m) throw new Fout(`Module "${x}" niet gevonden. Gebruik canvas_cursus_inhoud.`);
        if (eigenId && String(m.id) === String(eigenId)) throw new Fout('Een module kan niet van zichzelf afhangen.');
        if (eigen && m.position >= eigen.position) throw new Fout(`Module "${m.name}" staat niet boven "${eigen.name}". Vereiste modules moeten hoger in de lijst staan.`);
        return String(m.id);
      });
    }
  }
  return uit;
}

function moduleRegelsTekst(m, namen) {
  const r = [];
  if (m.require_sequential_progress) r.push('op volgorde');
  if (m.unlock_at) r.push(`open vanaf ${new Date(m.unlock_at).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', dateStyle: 'medium', timeStyle: 'short' })}`);
  if ((m.prerequisite_module_ids || []).length) r.push(`eerst af: ${m.prerequisite_module_ids.map(id => namen[id] || id).join(', ')}`);
  return r.length ? ` {${r.join('; ')}}` : '';
}

function itemVoorwaardeTekst(it) {
  const v = it.completion_requirement;
  if (!v || !v.type) return '';
  return ` {voorwaarde: ${VOORWAARDE_TEKST[v.type] || v.type}${v.type === 'min_score' ? ` ${v.min_score} punten` : ''}}`;
}

// ------------------------------------------------------------------ tools
const VRAGEN_SCHEMA = {
          type: 'array', description: 'De vragen.',
          items: {
            type: 'object', required: ['type', 'tekst'],
            properties: {
              type: { type: 'string', enum: ['meerkeuze', 'juist_onjuist', 'meerdere_antwoorden', 'invullen', 'open', 'indelen', 'koppelen', 'sorteren', 'casus'] },
              tekst: { type: 'string', description: 'De vraag, tekst of HTML. Bij casus: de casustekst (situatie, bron of tekstfragment).' },
              vragen: { type: 'array', items: { type: 'object' }, description: 'Alleen bij casus: de vragen bij de casus, in hetzelfde formaat als de andere vragen (geen casus in een casus). In New Quizzes staat de casus in een kader boven elke vraag; in een klassieke quiz als tekstblok erboven.' },
              punten: { type: 'number', description: 'Standaard 1.' },
              opties: {
                type: 'array', description: 'Bij meerkeuze en meerdere_antwoorden.',
                items: { type: 'object', properties: { tekst: { type: 'string' }, goed: { type: 'boolean' }, feedback: { type: 'string' } } },
              },
              antwoord: { type: 'boolean', description: 'Bij juist_onjuist: true als de stelling juist is.' },
              antwoorden: { type: 'array', items: { type: 'string' }, description: 'Bij invullen: de goede antwoorden.' },
              categorieen: {
                type: 'array', description: 'Bij indelen: de categorieën met de items die erin horen. Studenten slepen elk item naar de goede categorie.',
                items: { type: 'object', required: ['naam', 'items'], properties: { naam: { type: 'string' }, items: { type: 'array', items: { type: 'string' } } } },
              },
              paren: {
                type: 'array', description: 'Bij koppelen: de goede paren. Studenten kiezen bij elk links-item het juiste rechts-item.',
                items: { type: 'object', required: ['links', 'rechts'], properties: { links: { type: 'string' }, rechts: { type: 'string' } } },
              },
              afleiders: { type: 'array', items: { type: 'string' }, description: 'Optioneel bij indelen en koppelen: foute keuzes die nergens bij horen.' },
              volgorde: { type: 'array', items: { type: 'string' }, description: 'Bij sorteren: de items in de goede volgorde. Studenten krijgen ze door elkaar en slepen ze op volgorde.' },
              label_boven: { type: 'string', description: 'Optioneel bij sorteren: label boven de lijst, bijvoorbeeld "Eerste stap".' },
              label_onder: { type: 'string', description: 'Optioneel bij sorteren: label onder de lijst, bijvoorbeeld "Laatste stap".' },
              feedback: { type: 'string', description: 'Algemene feedback; bij een open vraag het modelantwoord.' },
              feedback_goed: { type: 'string' },
              feedback_fout: { type: 'string' },
            },
          },
        };

const TOOLS = [
  {
    name: 'canvas_cursussen',
    description: 'Toont de Canvas-cursussen waarin de gebruiker docent is, met cursusnummer, naam, aantal studenten en of de cursus gepubliceerd is. Gebruik dit eerst om het juiste cursusnummer te vinden. Een cursus met 0 studenten is geschikt om te testen.',
    inputSchema: { type: 'object', properties: { zoek: { type: 'string', description: 'Optioneel: deel van de cursusnaam.' } } },
    annotations: { readOnlyHint: true },
    async run({ zoek }) {
      let lijst = await alles('/courses?enrollment_type=teacher&include[]=total_students&state[]=available&state[]=unpublished');
      if (zoek) lijst = lijst.filter(c => (c.name || '').toLowerCase().includes(zoek.toLowerCase()));
      if (!lijst.length) return 'Geen cursussen gevonden waarin je docent bent' + (zoek ? ` met "${zoek}" in de naam.` : '.');
      return lijst.map(c => `${c.id}  ${c.name}  (${c.total_students ?? '?'} studenten, ${c.workflow_state === 'available' ? 'gepubliceerd' : 'niet gepubliceerd'})`).join('\n');
    },
  },
  {
    name: 'canvas_cursus_inhoud',
    description: 'Toont wat er in een cursus staat: de modules met hun items (met item_id), en alle pagina\'s, opdrachten, toetsen en discussies met hun id. Gebruik dit voordat je iets toevoegt, zodat je niets dubbel maakt en weet welke pagina\'s van een template je kunt invullen.',
    inputSchema: { type: 'object', required: ['cursus'], properties: { cursus: { type: 'string', description: 'Cursusnummer of link naar de cursus.' } } },
    annotations: { readOnlyHint: true },
    async run({ cursus: id }) {
      const c = await cursus(id);
      const modules = await alles(`/courses/${c.id}/modules?include[]=items`);
      const paginas = await alles(`/courses/${c.id}/pages?sort=title`);
      const r = [`Cursus ${c.id}: ${c.name} (${c.total_students} studenten)`, '', 'MODULES'];
      if (!modules.length) r.push('  (geen modules)');
      const namen = Object.fromEntries(modules.map(m => [m.id, m.name]));
      for (const m of modules) {
        r.push(`  [${m.id}] ${m.name}${m.published ? '' : ' (niet gepubliceerd)'}${moduleRegelsTekst(m, namen)}`);
        for (const it of m.items || []) r.push(`      - [item ${it.id}] ${it.type}: ${it.title}${it.page_url ? ` (pagina: ${it.page_url})` : ''}${it.published === false ? ' (niet gepubliceerd)' : ''}${itemVoorwaardeTekst(it)}`);
      }
      r.push('', 'PAGINA\'S');
      if (!paginas.length) r.push('  (geen pagina\'s)');
      for (const p of paginas) r.push(`  ${p.title}  (adres: ${p.url}${p.front_page ? ', voorpagina' : ''}${p.published ? '' : ', niet gepubliceerd'})`);
      const [opdr, quizzen] = await Promise.all([opdrachtenZonderQuiz(c.id), alleQuizzen(c.id)]);
      r.push('', 'OPDRACHTEN');
      if (!opdr.length) r.push('  (geen opdrachten)');
      for (const o of opdr) r.push(`  [${o.id}] ${o.name}  (${o.points_possible ?? 0} punten${o.published ? '' : ', niet gepubliceerd'})`);
      r.push('', 'QUIZZEN');
      if (!quizzen.length) r.push('  (geen quizzen)');
      for (const q of quizzen) r.push(`  [${q.id}] ${q.title}  (${q.nieuw ? 'New Quiz' : 'klassiek'}${q.vragen != null ? `, ${q.vragen} vragen` : ''}, ${q.punten ?? 0} punten, ${q.oefen ? 'oefentoets' : 'toets'}${q.published ? '' : ', niet gepubliceerd'})`);
      const disc = (await alles(`/courses/${c.id}/discussion_topics`)).filter(d => !d.is_announcement);
      r.push('', 'DISCUSSIES');
      if (!disc.length) r.push('  (geen discussies)');
      for (const d of disc) r.push(`  [${d.id}] ${d.title}${d.published ? '' : '  (niet gepubliceerd)'}`);
      r.push('', 'Bestanden: zie canvas_bestanden.');
      return r.join('\n');
    },
  },
  {
    name: 'canvas_pagina_lezen',
    description: 'Leest de HTML van een pagina in een cursus, op titel of adres. Handig om een pagina uit een template te bekijken voordat je hem invult.',
    inputSchema: {
      type: 'object', required: ['cursus', 'pagina'],
      properties: { cursus: { type: 'string', description: 'Cursusnummer of link.' }, pagina: { type: 'string', description: 'Titel of adres (url) van de pagina.' } },
    },
    annotations: { readOnlyHint: true },
    async run({ cursus: id, pagina }) {
      const nr = cursusnummer(id);
      const p = await zoekPagina(nr, pagina);
      if (!p) return `Pagina "${pagina}" niet gevonden. Gebruik canvas_cursus_inhoud om de pagina's te zien.`;
      return `Titel: ${p.title}\nAdres: ${p.url}\nGepubliceerd: ${p.published ? 'ja' : 'nee'}${p.front_page ? '\nVoorpagina: ja' : ''}\n\nHTML:\n${p.body || ''}`;
    },
  },
  {
    name: 'canvas_pagina_opslaan',
    description: 'Maakt een pagina in een cursus, of werkt een bestaande pagina met dezelfde titel bij. Bijwerken vervangt de hele inhoud; Canvas bewaart de oude versie onder Paginageschiedenis. Overschrijven, en schrijven in een cursus met studenten, gebeurt pas met "bevestigd": true, na akkoord van de gebruiker. Optioneel komt de pagina meteen in een module.',
    inputSchema: {
      type: 'object', required: ['cursus', 'titel', 'html'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        titel: { type: 'string', description: 'Titel van de pagina. Bestaat die al, dan wordt die pagina bijgewerkt.' },
        html: { type: 'string', description: 'De inhoud als HTML. Gebruik inline stijlen; Canvas verwijdert <style>, <script> en klassen. Afbeeldingen en bestanden van deze computer: zet het volledige pad in src of href (bijvoorbeeld <img src="/Users/jan/les/foto.png" alt="...">); de server uploadt ze en vult de Canvas-link in. Geef elke afbeelding een alt-tekst.' },
        map: { type: 'string', description: 'Optioneel: map in Bestanden voor geüploade afbeeldingen. Standaard "Afbeeldingen".' },
        nieuwe_titel: { type: 'string', description: 'Optioneel: geef een bestaande pagina een nieuwe titel.' },
        gepubliceerd: { type: 'boolean', description: 'Standaard false: de docent publiceert zelf na controle.' },
        voorpagina: { type: 'boolean', description: 'Maak dit de startpagina van de cursus.' },
        module_id: { type: 'string', description: 'Optioneel: zet de pagina ook in deze module (alleen bij een nieuwe pagina, of als hij er nog niet in staat).' },
        bevestigd: { type: 'boolean', description: 'Alleen true als de gebruiker akkoord gaf na de melding van deze tool.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const lokaal = zoekLokaleBestanden(a.html);
      const bestaand = await zoekPagina(c.id, a.titel);
      const wat = bestaand
        ? `- pagina "${bestaand.title}" in "${c.name}" overschrijven (oude versie blijft in Paginageschiedenis)`
        : `- nieuwe pagina "${a.titel}" maken in "${c.name}"`;
      const stop = await controleer(c, wat + (lokaal.length ? `\n- ${new Set(lokaal.map(x => x.pad)).size} bestand(en) van deze computer uploaden` : '') + (a.module_id ? `\n- de pagina in module ${a.module_id} zetten` : ''), a.bevestigd,
        bestaand ? `de pagina "${bestaand.title}" bestaat al en wordt overschreven` : null);
      if (stop) return stop;
      const up = await uploadLokaleBestanden(c.id, a.html, a.map || 'Afbeeldingen');
      const wiki_page = { title: (bestaand && a.nieuwe_titel) || a.titel, body: up.html };
      if (a.gepubliceerd !== undefined || !bestaand) wiki_page.published = a.gepubliceerd === true || a.voorpagina === true;
      if (a.voorpagina) wiki_page.front_page = true;
      const { json: p } = bestaand
        ? await api('PUT', `/courses/${c.id}/pages/${encodeURIComponent(bestaand.url)}`, { wiki_page })
        : await api('POST', `/courses/${c.id}/pages`, { wiki_page });
      let extra = '';
      if (a.module_id) {
        const items = await alles(`/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items`);
        if (items.some(i => i.type === 'Page' && i.page_url === p.url)) extra = '\nStond al in de module.';
        else {
          await api('POST', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items`, { module_item: { type: 'Page', page_url: p.url, title: p.title, indent: 1 } });
          extra = '\nToegevoegd aan de module.';
        }
      }
      return `${bestaand ? 'Bijgewerkt' : 'Gemaakt'}: ${p.title} (${p.published ? 'gepubliceerd' : 'niet gepubliceerd'})\n${paginaAdres(c, p)}${extra}` +
        (up.regels.length ? `\n${up.regels.join('\n')}` : '');
    },
  },
  {
    name: 'canvas_module_maken',
    description: 'Maakt een nieuwe module in een cursus. Standaard niet gepubliceerd. Schrijven in een cursus met studenten gebeurt pas met "bevestigd": true.',
    inputSchema: {
      type: 'object', required: ['cursus', 'naam'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        naam: { type: 'string', description: 'Naam van de module.' },
        positie: { type: 'integer', description: 'Optioneel: plek in de lijst, 1 is bovenaan.' },
        gepubliceerd: { type: 'boolean', description: 'Standaard false.' },
        ...MODULE_REGELS_SCHEMA,
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const regels = await moduleRegels(c.id, a);
      const bestaand = (await alles(`/courses/${c.id}/modules`)).find(m => gelijk(m.name, a.naam));
      if (bestaand) return `Er is al een module "${bestaand.name}" (id ${bestaand.id}). Gebruik die, of kies een andere naam.`;
      const stop = await controleer(c, `- nieuwe module "${a.naam}" maken in "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      const module = { name: a.naam, ...regels };
      if (a.positie) module.position = a.positie;
      const { json: m } = await api('POST', `/courses/${c.id}/modules`, { module });
      if (a.gepubliceerd) await api('PUT', `/courses/${c.id}/modules/${m.id}`, { module: { published: true } });
      return `Module gemaakt: ${m.name} (id ${m.id}, ${a.gepubliceerd ? 'gepubliceerd' : 'niet gepubliceerd'})`;
    },
  },
  {
    name: 'canvas_module_item_toevoegen',
    description: 'Voegt een item toe aan een module: een bestaande pagina, opdracht, quiz of bestand (op titel), een externe link of een tussenkop. Schrijven in een cursus met studenten gebeurt pas met "bevestigd": true.',
    inputSchema: {
      type: 'object', required: ['cursus', 'module_id', 'soort', 'titel'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        module_id: { type: 'string', description: 'Id van de module (zie canvas_cursus_inhoud).' },
        soort: { type: 'string', enum: ['pagina', 'opdracht', 'quiz', 'bestand', 'link', 'kop'] },
        titel: { type: 'string', description: 'Titel van het item. Bij pagina, opdracht, quiz en bestand: de titel of bestandsnaam van wat al in de cursus staat.' },
        url: { type: 'string', description: 'Alleen bij soort link: het https-adres.' },
        inspringen: { type: 'integer', minimum: 0, maximum: 3 },
        ...VOORWAARDE_SCHEMA,
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const item = { title: a.titel, indent: a.inspringen ?? (a.soort === 'kop' ? 0 : 1) };
      const vw = itemVoorwaarde(a);
      if (vw && vw.type) item.completion_requirement = vw;
      if (a.soort === 'pagina') {
        const p = await zoekPagina(c.id, a.titel);
        if (!p) return `Pagina "${a.titel}" niet gevonden. Maak hem eerst met canvas_pagina_opslaan.`;
        Object.assign(item, { type: 'Page', page_url: p.url, title: p.title });
      } else if (a.soort === 'opdracht') {
        const o = (await opdrachtenZonderQuiz(c.id)).find(x => gelijk(x.name, a.titel));
        if (!o) return `Opdracht "${a.titel}" niet gevonden. Maak hem eerst met canvas_opdracht_opslaan.`;
        Object.assign(item, { type: 'Assignment', content_id: o.id, title: o.name });
      } else if (a.soort === 'quiz') {
        const q = (await alleQuizzen(c.id)).find(x => gelijk(x.title, a.titel));
        if (!q) return `Quiz "${a.titel}" niet gevonden. Maak hem eerst met canvas_quiz_maken.`;
        Object.assign(item, { type: q.nieuw ? 'Assignment' : 'Quiz', content_id: q.id, title: q.title });
      } else if (a.soort === 'bestand') {
        const f = (await alles(`/courses/${c.id}/files?search_term=${encodeURIComponent(a.titel.slice(0, 50))}`))
          .find(x => gelijk(x.display_name, a.titel) || gelijk(x.filename, a.titel));
        if (!f) return `Bestand "${a.titel}" niet gevonden. Upload het eerst met canvas_bestand_uploaden.`;
        Object.assign(item, { type: 'File', content_id: f.id, title: f.display_name });
      } else if (a.soort === 'link') {
        if (!/^https?:\/\//.test(a.url || '')) return 'Geef bij een link een url die met https:// begint.';
        Object.assign(item, { type: 'ExternalUrl', external_url: a.url, new_tab: true });
      } else if (a.soort === 'kop') {
        item.type = 'SubHeader';
      } else return 'Soort moet pagina, opdracht, quiz, bestand, link of kop zijn.';
      const stop = await controleer(c, `- ${a.soort} "${item.title}" toevoegen aan module ${a.module_id} in "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      const { json: i } = await api('POST', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items`, { module_item: item });
      if (['ExternalUrl', 'SubHeader'].includes(i.type)) await api('PUT', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items/${i.id}`, { module_item: { published: true } });
      return `Toegevoegd: ${i.type} "${i.title}" in module ${a.module_id}${itemVoorwaardeTekst(i)}`;
    },
  },
  {
    name: 'canvas_opdracht_opslaan',
    description: 'Maakt een inleveropdracht, of werkt een bestaande opdracht met dezelfde naam bij. Bijwerken, en schrijven in een cursus met studenten, gebeurt pas met "bevestigd": true. Optioneel komt de opdracht meteen in een module.',
    inputSchema: {
      type: 'object', required: ['cursus', 'titel', 'html'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        titel: { type: 'string' },
        html: { type: 'string', description: 'De opdrachtbeschrijving als HTML, met inline stijlen. Afbeeldingen van deze computer: volledig pad in src; de server uploadt ze.' },
        punten: { type: 'number', description: 'Standaard 10.' },
        inleveren: { type: 'array', items: { type: 'string' }, description: 'tekst, bestand, url, papier of geen. Standaard bestand. Papier en geen niet combineren.' },
        deadline: { type: 'string', description: 'Optioneel, Nederlandse tijd: "2027-01-15 17:00" of "2027-01-15" (dan 23:59).' },
        gepubliceerd: { type: 'boolean', description: 'Standaard false.' },
        module_id: { type: 'string', description: 'Optioneel: zet de opdracht ook in deze module.' },
        nieuwe_titel: { type: 'string', description: 'Optioneel: geef een bestaande opdracht een nieuwe naam.' },
        beschikbaar_vanaf: { type: 'string', description: 'Optioneel, Nederlandse tijd. Leeg ("") haalt het weg.' },
        beschikbaar_tot: { type: 'string', description: 'Optioneel, Nederlandse tijd. Leeg ("") haalt het weg.' },
        pogingen: { type: 'integer', description: 'Optioneel: aantal keer inleveren, -1 is onbeperkt.' },
        bestandstypes: { type: 'array', items: { type: 'string' }, description: 'Optioneel bij inleveren als bestand: toegestane extensies, bijvoorbeeld ["pdf", "docx"].' },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const waar = `Opdracht "${a.titel}"`;
      const soorten = inlevervormen(a.inleveren ?? ['bestand'], waar);
      const punten = a.punten ?? 10;
      if (!(punten > 0)) throw new Fout(`${waar}: punten moeten groter zijn dan 0.`);
      const due = deadlineUtc(a.deadline, waar);
      zoekLokaleBestanden(a.html);
      const bestaand = await zoekOpdracht(c.id, a.titel);
      const stop = await controleer(c, `- opdracht "${a.titel}" ${bestaand ? 'bijwerken' : 'maken'} in "${c.name}"`, a.bevestigd,
        bestaand ? `de opdracht "${bestaand.name}" bestaat al en wordt bijgewerkt` : null);
      if (stop) return stop;
      const up = await uploadLokaleBestanden(c.id, a.html, 'Afbeeldingen');
      const assignment = { name: (bestaand && a.nieuwe_titel) || (bestaand ? bestaand.name : a.titel), description: up.html, points_possible: punten, submission_types: soorten, due_at: due };
      const leeg = v => (v === '' ? null : deadlineUtc(v, waar));
      if (a.beschikbaar_vanaf !== undefined) assignment.unlock_at = leeg(a.beschikbaar_vanaf);
      if (a.beschikbaar_tot !== undefined) assignment.lock_at = leeg(a.beschikbaar_tot);
      if (a.pogingen !== undefined) assignment.allowed_attempts = a.pogingen;
      if (a.bestandstypes) assignment.allowed_extensions = a.bestandstypes.map(x => String(x).replace(/^\./, '').toLowerCase());
      if (a.gepubliceerd !== undefined || !bestaand) assignment.published = a.gepubliceerd === true;
      const { json: o } = bestaand
        ? await api('PUT', `/courses/${c.id}/assignments/${bestaand.id}`, { assignment })
        : await api('POST', `/courses/${c.id}/assignments`, { assignment });
      const extra = a.module_id ? await zetInModule(c.id, a.module_id, { type: 'Assignment', content_id: o.id, title: o.name }) : '';
      return `${bestaand ? 'Bijgewerkt' : 'Gemaakt'}: opdracht ${o.name} (${o.points_possible} punten, ${o.published ? 'gepubliceerd' : 'niet gepubliceerd'})\n${o.html_url}${extra}`;
    },
  },
  {
    name: 'canvas_quiz_maken',
    description: 'Maakt een toets in Canvas met vragen, standaard als New Quiz (de nieuwe toetsen). Met "klassiek": true wordt het een klassieke quiz. Vraagtypes: meerkeuze, juist_onjuist, meerdere_antwoorden, invullen, open, indelen (items naar categorieën slepen), koppelen (paren maken), sorteren (op volgorde zetten) en casus (een casustekst met meerdere vragen erbij). Een quiz met een titel die al bestaat wordt niet overschreven. Schrijven in een cursus met studenten gebeurt pas met "bevestigd": true.',
    inputSchema: {
      type: 'object', required: ['cursus', 'titel', 'vragen'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        titel: { type: 'string' },
        html: { type: 'string', description: 'Uitleg bovenaan de quiz, als HTML.' },
        soort: { type: 'string', enum: ['toets', 'oefen'], description: 'toets telt mee voor het cijfer, oefen niet. Standaard toets.' },
        pogingen: { type: 'integer', description: 'Aantal pogingen, -1 is onbeperkt. Standaard 1.' },
        tijdslimiet: { type: 'integer', description: 'Optioneel, in minuten.' },
        schudden: { type: 'boolean', description: 'Antwoorden in willekeurige volgorde.' },
        antwoorden_tonen: { type: 'boolean', description: 'Goede antwoorden tonen na inleveren. Standaard true.' },
        deadline: { type: 'string', description: 'Optioneel, Nederlandse tijd: "2027-01-15 17:00".' },
        gepubliceerd: { type: 'boolean', description: 'Standaard false.' },
        module_id: { type: 'string', description: 'Optioneel: zet de quiz ook in deze module.' },
        klassiek: { type: 'boolean', description: 'true: klassieke quiz in plaats van New Quiz. Alleen als de gebruiker daarom vraagt.' },
        vragen: VRAGEN_SCHEMA,
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const waar = `Quiz "${a.titel}"`;
      const vragen = zetVragenOm(a.vragen, waar);
      if ((await alleQuizzen(c.id)).some(q => gelijk(q.title, a.titel)))
        return `Er is al een quiz "${a.titel}". Een quiz wordt niet overschreven. Kies een andere titel, of pas de quiz in Canvas aan.`;
      const pogingen = a.pogingen ?? 1;
      if (pogingen !== -1 && !(pogingen >= 1)) throw new Fout(`${waar}: pogingen is 1 of meer, of -1 voor onbeperkt.`);
      const q = { titel: a.titel, html: a.html || '', soort: a.soort === 'oefen' ? 'practice_quiz' : 'assignment', pogingen,
        tijdslimiet: a.tijdslimiet, schudden: a.schudden, antwoorden_tonen: a.antwoorden_tonen, deadline: deadlineUtc(a.deadline, waar),
        gepubliceerd: a.gepubliceerd === true, vragen };
      const stop = await controleer(c, `- quiz "${a.titel}" met ${aantalVragen(vragen)} vragen maken in "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      zoekLokaleBestanden(q.html);
      q.html = (await uploadLokaleBestanden(c.id, q.html, 'Afbeeldingen')).html;
      const t = await maakToets(c.id, q, h => h, a.klassiek === true);
      await toetsVragen(c.id, t, vragen, h => h, a.schudden);
      const klaar = await rondToetsAf(c.id, t, vragen, q.gepubliceerd);
      const extra = a.module_id ? await zetInModule(c.id, a.module_id, { type: t.nieuw ? 'Assignment' : 'Quiz', content_id: t.id, title: klaar.title }) : '';
      return `Gemaakt: ${klaar.soort} ${klaar.title} (${aantalVragen(vragen)} vragen, ${klaar.punten} punten, ${klaar.published ? 'gepubliceerd' : 'niet gepubliceerd'})` +
        `${t.opmerking ? `\nLet op: ${t.opmerking}.` : ''}\n${klaar.url}${extra}`;
    },
  },
  {
    name: 'canvas_bestand_uploaden',
    description: 'Uploadt een bestand van deze computer naar Bestanden van de cursus, bijvoorbeeld een werkblad of presentatie. Bestaat er al een bestand met dezelfde naam in die map, dan krijgt het nieuwe een volgnummer. Optioneel komt het meteen in een module.',
    inputSchema: {
      type: 'object', required: ['cursus', 'pad'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        pad: { type: 'string', description: 'Volledig pad naar het bestand op deze computer.' },
        map: { type: 'string', description: 'Optioneel: map in Bestanden, bijvoorbeeld "Week 1".' },
        module_id: { type: 'string', description: 'Optioneel: zet het bestand ook in deze module.' },
        vervangen: { type: 'boolean', description: 'true: vervang een bestand met dezelfde naam in die map (links ernaar blijven werken).' },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const pad = lokaalPad(a.pad);
      const c = await cursus(a.cursus);
      const stop = await controleer(c, `- "${path.basename(pad)}" uploaden naar Bestanden van "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      const f = await uploadNaarCursus(c.id, pad, a.map, undefined, a.vervangen === true);
      const extra = a.module_id ? await zetInModule(c.id, a.module_id, { type: 'File', content_id: f.id, title: f.display_name }) : '';
      return `Geüpload: ${f.display_name}${a.map ? ` in map ${a.map}` : ''}\n${instellingen().url}/courses/${c.id}/files/${f.id}${extra}`;
    },
  },
  {
    name: 'canvas_bouwplan_uitvoeren',
    description: 'Zet een complete cursus of les in Canvas vanuit een bouwplan: modules, pagina\'s, opdrachten, quizzen met vragen, bestanden, links en kopjes, in de goede volgorde en met werkende links ertussen. Alleen bruikbaar als er een bouwplan.json is (zoals de skill canvas-cursus-zip die maakt met --api); anders gebruik je de losse tools. Bestaande pagina\'s en opdrachten met dezelfde naam worden bijgewerkt, bestaande modules aangevuld; bestaande quizzen worden overgeslagen. Dat, en schrijven in een cursus met studenten, gebeurt pas met "bevestigd": true.',
    inputSchema: {
      type: 'object', required: ['cursus', 'bouwplan'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        bouwplan: { type: 'string', description: 'Volledig pad naar bouwplan.json.' },
        klassiek: { type: 'boolean', description: 'true: toetsen als klassieke quiz in plaats van New Quiz. Alleen als de gebruiker daarom vraagt.' },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const bpPad = lokaalPad(a.bouwplan);
      let bp;
      try { bp = JSON.parse(fs.readFileSync(bpPad, 'utf-8')); } catch { throw new Fout('Het bouwplan is geen geldig JSON-bestand.'); }
      if (bp.bouwplan !== 1) throw new Fout('Dit is geen bouwplan. Maak het met: bouw_canvas_zip.py cursusplan.json --api bouwplan.json');
      for (const b of bp.bestanden) if (!fs.existsSync(b.pad)) throw new Fout(`Bestand uit het bouwplan ontbreekt: ${b.pad}`);
      const c = await cursus(a.cursus);
      const [paginas, opdrachten, quizzen, modules] = await Promise.all([
        alles(`/courses/${c.id}/pages`), opdrachtenZonderQuiz(c.id), alleQuizzen(c.id), alles(`/courses/${c.id}/modules?include[]=items`)]);
      const botsing = [];
      for (const p of bp.paginas) if (paginas.some(x => gelijk(x.title, p.titel))) botsing.push(`pagina "${p.titel}" wordt bijgewerkt`);
      for (const o of bp.opdrachten) if (opdrachten.some(x => gelijk(x.name, o.titel))) botsing.push(`opdracht "${o.titel}" wordt bijgewerkt`);
      for (const q of bp.quizzen) if (quizzen.some(x => gelijk(x.title, q.titel))) botsing.push(`quiz "${q.titel}" bestaat al en wordt overgeslagen`);
      for (const m of bp.modules) if (modules.some(x => gelijk(x.name, m.titel))) botsing.push(`module "${m.titel}" bestaat al en wordt aangevuld`);
      const voor = bp.paginas.find(p => p.voorpagina);
      const huidigeVoor = paginas.find(p => p.front_page);
      if (voor && huidigeVoor && !gelijk(huidigeVoor.title, voor.titel)) botsing.push(`"${voor.titel}" wordt de voorpagina in plaats van "${huidigeVoor.title}"`);
      const wat = `- ${bp.modules.length} modules, ${bp.paginas.length} pagina's, ${bp.opdrachten.length} opdrachten, ${bp.quizzen.length} quizzen ` +
        `en ${bp.bestanden.length} bestanden zetten in "${c.name}"` + (botsing.length ? '\n- ' + botsing.join('\n- ') : '');
      const stop = await controleer(c, wat, a.bevestigd, botsing.length ? 'er staat al inhoud met dezelfde naam in de cursus' : null);
      if (stop) return stop;

      const log = [];
      const kaart = {}, bestandKaart = {}, bestandId = {};
      const los = h => vervangRefs(h, c.id, kaart, bestandKaart);
      try {
        // 1. bestanden
        for (const b of bp.bestanden) {
          const map = b.canvas_pad.includes('/') ? b.canvas_pad.slice(0, b.canvas_pad.lastIndexOf('/')) : '';
          const naam = path.basename(b.canvas_pad), grootte = fs.statSync(b.pad).size;
          // Staat hetzelfde bestand er al (zelfde naam en grootte)? Dan niet opnieuw uploaden.
          const al = (await alles(`/courses/${c.id}/files?search_term=${encodeURIComponent(naam.slice(0, 50))}`))
            .find(x => x.display_name === naam && x.size === grootte);
          const f = al || await uploadNaarCursus(c.id, b.pad, map, naam);
          bestandKaart[b.canvas_pad] = f; bestandId[b.sleutel] = f;
          log.push(`Bestand ${al ? 'stond er al' : 'geüpload'}: ${f.display_name}`);
        }
        // 2. pagina's, opdrachten en quizzen aanmaken (links ertussen volgen in stap 3)
        const metRefs = [];
        for (const p of bp.paginas) {
          const best = paginas.find(x => gelijk(x.title, p.titel));
          const wiki_page = { title: p.titel, body: los(p.html), published: p.gepubliceerd || p.voorpagina };
          if (p.voorpagina) wiki_page.front_page = true;
          const { json } = best ? await api('PUT', `/courses/${c.id}/pages/${encodeURIComponent(best.url)}`, { wiki_page })
                                : await api('POST', `/courses/${c.id}/pages`, { wiki_page });
          kaart[p.sleutel] = { url: json.url, soort: 'pagina' };
          if (heeftRefs(p.html)) metRefs.push(['pagina', p, json]);
          log.push(`Pagina ${best ? 'bijgewerkt' : 'gemaakt'}: ${json.title}${json.front_page ? ' (voorpagina)' : ''}`);
        }
        for (const o of bp.opdrachten) {
          const best = opdrachten.find(x => gelijk(x.name, o.titel));
          const assignment = { name: o.titel, description: los(o.html), points_possible: o.punten, submission_types: o.inleveren,
            due_at: o.deadline || null, published: o.gepubliceerd };
          const { json } = best ? await api('PUT', `/courses/${c.id}/assignments/${best.id}`, { assignment })
                                : await api('POST', `/courses/${c.id}/assignments`, { assignment });
          kaart[o.sleutel] = { id: json.id, soort: 'opdracht' };
          if (heeftRefs(o.html)) metRefs.push(['opdracht', o, json]);
          log.push(`Opdracht ${best ? 'bijgewerkt' : 'gemaakt'}: ${json.name} (${json.points_possible} punten)`);
        }
        const nieuweQuizzen = [];
        for (const q of bp.quizzen) {
          const best = quizzen.find(x => gelijk(x.title, q.titel));
          if (best) { kaart[q.sleutel] = { id: best.id, soort: 'quiz', nieuw: best.nieuw }; log.push(`Quiz overgeslagen (bestaat al): ${q.titel}`); continue; }
          const t = await maakToets(c.id, q, los, a.klassiek === true);
          if (t.opmerking) log.push(`Let op: ${t.opmerking}.`);
          kaart[q.sleutel] = { id: t.id, soort: 'quiz', nieuw: t.nieuw };
          nieuweQuizzen.push([q, t]);
          if (heeftRefs(q.html)) metRefs.push(['quiz', q, t]);
        }
        // 3. links tussen pagina's, opdrachten en quizzen invullen
        for (const [soort, x, json] of metRefs) {
          if (soort === 'pagina') await api('PUT', `/courses/${c.id}/pages/${encodeURIComponent(json.url)}`, { wiki_page: { body: los(x.html) } });
          if (soort === 'opdracht') await api('PUT', `/courses/${c.id}/assignments/${json.id}`, { assignment: { description: los(x.html) } });
          if (soort === 'quiz' && json.nieuw) await api('PATCH', nq(c.id, `/${json.id}`), { quiz: { instructions: los(x.html) } });
          else if (soort === 'quiz') await api('PUT', `/courses/${c.id}/quizzes/${json.id}`, { quiz: { description: los(x.html) } });
        }
        // 4. quizvragen
        for (const [q, t] of nieuweQuizzen) {
          await toetsVragen(c.id, t, q.vragen, los, q.schudden);
          const klaar = await rondToetsAf(c.id, t, q.vragen, q.gepubliceerd);
          log.push(`${klaar.soort} gemaakt: ${klaar.title} (${aantalVragen(q.vragen)} vragen, ${klaar.punten} punten)`);
        }
        // 5. modules en items
        for (const m of bp.modules) {
          let mod = modules.find(x => gelijk(x.name, m.titel));
          const bestaandeItems = mod ? mod.items || [] : [];
          if (!mod) ({ json: mod } = await api('POST', `/courses/${c.id}/modules`, { module: { name: m.titel } }));
          let n = 0;
          for (const it of m.items) {
            const item = { title: it.titel, indent: it.inspringen ?? 1 };
            if (it.soort === 'pagina') Object.assign(item, { type: 'Page', page_url: kaart[it.ref].url });
            else if (it.soort === 'opdracht') Object.assign(item, { type: 'Assignment', content_id: kaart[it.ref].id });
            else if (it.soort === 'quiz') Object.assign(item, { type: kaart[it.ref].nieuw ? 'Assignment' : 'Quiz', content_id: kaart[it.ref].id });
            else if (it.soort === 'bestand') Object.assign(item, { type: 'File', content_id: bestandId[it.ref].id });
            else if (it.soort === 'link') Object.assign(item, { type: 'ExternalUrl', external_url: it.url, new_tab: true });
            else item.type = 'SubHeader';
            if (bestaandeItems.some(b => b.type === item.type && gelijk(b.title, it.titel))) continue;
            const { json: mi } = await api('POST', `/courses/${c.id}/modules/${mod.id}/items`, { module_item: item });
            if (['ExternalUrl', 'SubHeader'].includes(item.type) && it.gepubliceerd)
              await api('PUT', `/courses/${c.id}/modules/${mod.id}/items/${mi.id}`, { module_item: { published: true } });
            n++;
          }
          if (m.gepubliceerd !== mod.published) await api('PUT', `/courses/${c.id}/modules/${mod.id}`, { module: { published: m.gepubliceerd } });
          log.push(`Module: ${m.titel} (${n} items${m.gepubliceerd ? '' : ', niet gepubliceerd'})`);
        }
      } catch (e) {
        throw new Fout(`Gestopt door een fout: ${e.message}\n\nWat al gedaan is:\n${log.join('\n') || '(nog niets)'}\n\n` +
          'Opnieuw uitvoeren kan: bestaande pagina\'s en opdrachten worden bijgewerkt en bestaande quizzen overgeslagen.');
      }
      return `KLAAR in "${c.name}":\n${log.join('\n')}\n\nBekijk het resultaat: ${instellingen().url}/courses/${c.id}/modules\n` +
        'Laat de docent elke quiz één keer maken in Studentweergave om de antwoorden te controleren.';
    },
  },
  // ================================================================== aanpassen en verwijderen
  {
    name: 'canvas_pagina_verwijderen',
    description: 'Verwijdert een pagina. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'pagina'], properties: {
      cursus: { type: 'string' }, pagina: { type: 'string', description: 'Titel of adres van de pagina.' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const p = await zoekPagina(c.id, a.pagina);
      if (!p) return `Pagina "${a.pagina}" niet gevonden.`;
      if (p.front_page) return `"${p.title}" is de voorpagina. Kies eerst een andere voorpagina; daarna kan deze weg.`;
      const stop = vraagOmVerwijderen(`de pagina "${p.title}" uit "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      await api('DELETE', `/courses/${c.id}/pages/${encodeURIComponent(p.url)}`);
      return `Verwijderd: pagina "${p.title}".`;
    },
  },
  {
    name: 'canvas_opdracht_lezen',
    description: 'Toont een opdracht: beschrijving, alle instellingen (punten, inlevervorm, deadline, beschikbaar van/tot, pogingen, toegestane bestandstypes, gepubliceerd) en de rubric als die er is.',
    inputSchema: { type: 'object', required: ['cursus', 'opdracht'], properties: { cursus: { type: 'string' }, opdracht: { type: 'string', description: 'Naam of id van de opdracht.' } } },
    annotations: { readOnlyHint: true },
    async run(a) {
      const c = await cursus(a.cursus);
      const o = await zoekOpdracht(c.id, a.opdracht);
      if (!o) return `Opdracht "${a.opdracht}" niet gevonden.`;
      return [`Opdracht: ${o.name} (id ${o.id})`, `Punten: ${o.points_possible}`, `Inleveren: ${(o.submission_types || []).join(', ')}`,
        `Deadline: ${o.due_at || 'geen'}`, `Beschikbaar vanaf: ${o.unlock_at || '-'}`, `Beschikbaar tot: ${o.lock_at || '-'}`,
        `Pogingen: ${o.allowed_attempts === -1 || o.allowed_attempts == null ? 'onbeperkt' : o.allowed_attempts}`,
        `Toegestane bestandstypes: ${(o.allowed_extensions || []).join(', ') || 'alle'}`, `Gepubliceerd: ${o.published ? 'ja' : 'nee'}`,
        `Link: ${o.html_url}`, ...rubricTekst(o), '', 'Beschrijving (HTML):', o.description || ''].join('\n');
    },
  },
  {
    name: 'canvas_opdracht_verwijderen',
    description: 'Verwijdert een opdracht, met eventuele inleveringen en cijfers. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'opdracht'], properties: { cursus: { type: 'string' }, opdracht: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const o = await zoekOpdracht(c.id, a.opdracht);
      if (!o) return `Opdracht "${a.opdracht}" niet gevonden.`;
      const stop = vraagOmVerwijderen(`de opdracht "${o.name}" uit "${c.name}"${o.has_submitted_submissions ? ', MET de inleveringen van studenten' : ''}`, a.bevestigd);
      if (stop) return stop;
      await api('DELETE', `/courses/${c.id}/assignments/${o.id}`);
      return `Verwijderd: opdracht "${o.name}".`;
    },
  },
  {
    name: 'canvas_toets_lezen',
    description: 'Toont een toets (New Quiz of klassiek): instellingen en alle vragen met hun nummer (vraag_id), type, punten en goede antwoorden. Gebruik dit voordat je vragen wijzigt of verwijdert.',
    inputSchema: { type: 'object', required: ['cursus', 'toets'], properties: { cursus: { type: 'string' }, toets: { type: 'string', description: 'Titel of id van de toets.' } } },
    annotations: { readOnlyHint: true },
    async run(a) {
      const c = await cursus(a.cursus);
      const t = await zoekToets(c.id, a.toets);
      const r = [`Toets: ${t.titel} (${t.nieuw ? 'New Quiz' : 'klassieke quiz'}, id ${t.id})`, ...t.instellingen, '', 'VRAGEN'];
      const vragen = await toetsVragenLezen(c.id, t);
      if (!vragen.length) r.push('  (geen vragen)');
      vragen.forEach((v, i) => {
        r.push(`  ${i + 1}. [vraag_id ${v.id}] ${v.type}, ${v.punten} punt(en): ${v.tekst}`);
        for (const o of v.opties) r.push(`       ${o.goed ? '✔' : '✗'} ${o.tekst}`);
      });
      return r.join('\n');
    },
  },
  {
    name: 'canvas_toets_instellingen',
    description: 'Wijzigt de instellingen van een bestaande toets (New Quiz of klassiek): titel, uitleg, soort (toets of oefen), pogingen, tijdslimiet, antwoorden schudden, goede antwoorden tonen, deadline, beschikbaar van/tot en publiceren. Geef alleen mee wat verandert. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'toets'], properties: {
      cursus: { type: 'string' }, toets: { type: 'string', description: 'Titel of id van de toets.' },
      nieuwe_titel: { type: 'string' }, html: { type: 'string', description: 'Nieuwe uitleg bovenaan de toets.' },
      soort: { type: 'string', enum: ['toets', 'oefen'] }, pogingen: { type: 'integer', description: '-1 is onbeperkt.' },
      tijdslimiet: { type: 'integer', description: 'Minuten; 0 haalt de tijdslimiet weg.' }, schudden: { type: 'boolean' }, antwoorden_tonen: { type: 'boolean' },
      deadline: { type: 'string', description: 'Nederlandse tijd, bijvoorbeeld "2027-01-15 17:00". Leeg ("") haalt de deadline weg.' },
      beschikbaar_vanaf: { type: 'string' }, beschikbaar_tot: { type: 'string' }, gepubliceerd: { type: 'boolean' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const t = await zoekToets(c.id, a.toets);
      const stop = await controleer(c, `- instellingen van toets "${t.titel}" wijzigen in "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      const datum = (v, w) => (v === undefined ? undefined : v === '' ? null : deadlineUtc(v, w));
      const due = datum(a.deadline, 'Deadline'), van = datum(a.beschikbaar_vanaf, 'Beschikbaar vanaf'), tot = datum(a.beschikbaar_tot, 'Beschikbaar tot');
      if (t.nieuw) {
        const quiz = {}, qs = {};
        if (a.nieuwe_titel) quiz.title = a.nieuwe_titel;
        if (a.html !== undefined) quiz.instructions = a.html;
        if (a.soort) quiz.grading_type = a.soort === 'oefen' ? 'not_graded' : 'points';
        if (due !== undefined) quiz.due_at = due;
        if (van !== undefined) quiz.unlock_at = van;
        if (tot !== undefined) quiz.lock_at = tot;
        if (a.schudden !== undefined) qs.shuffle_answers = a.schudden;
        if (a.tijdslimiet !== undefined) Object.assign(qs, { has_time_limit: a.tijdslimiet > 0, session_time_limit_in_seconds: a.tijdslimiet > 0 ? a.tijdslimiet * 60 : null });
        if (a.pogingen !== undefined) qs.multiple_attempts = a.pogingen === 1 ? { multiple_attempts_enabled: false }
          : { multiple_attempts_enabled: true, attempt_limit: a.pogingen !== -1, max_attempts: a.pogingen === -1 ? null : a.pogingen, score_to_keep: 'highest' };
        if (a.antwoorden_tonen !== undefined) qs.result_view_settings = { display_item_correct_answer: a.antwoorden_tonen };
        if (Object.keys(qs).length) quiz.quiz_settings = qs;
        if (Object.keys(quiz).length) await api('PATCH', nq(c.id, `/${t.id}`), { quiz });
        if (a.gepubliceerd !== undefined) await api('PUT', `/courses/${c.id}/assignments/${t.id}`, { assignment: { published: a.gepubliceerd } });
      } else {
        const quiz = { notify_of_update: false };
        if (a.nieuwe_titel) quiz.title = a.nieuwe_titel;
        if (a.html !== undefined) quiz.description = a.html;
        if (a.soort) quiz.quiz_type = a.soort === 'oefen' ? 'practice_quiz' : 'assignment';
        if (a.pogingen !== undefined) quiz.allowed_attempts = a.pogingen;
        if (a.tijdslimiet !== undefined) quiz.time_limit = a.tijdslimiet > 0 ? a.tijdslimiet : null;
        if (a.schudden !== undefined) quiz.shuffle_answers = a.schudden;
        if (a.antwoorden_tonen !== undefined) quiz.show_correct_answers = a.antwoorden_tonen;
        if (due !== undefined) quiz.due_at = due;
        if (van !== undefined) quiz.unlock_at = van;
        if (tot !== undefined) quiz.lock_at = tot;
        if (a.gepubliceerd !== undefined) quiz.published = a.gepubliceerd;
        await api('PUT', `/courses/${c.id}/quizzes/${t.id}`, { quiz });
      }
      const na = await zoekToets(c.id, String(t.id));
      return `Bijgewerkt: toets "${na.titel}"\n${na.instellingen.join('\n')}`;
    },
  },
  {
    name: 'canvas_toets_vragen_toevoegen',
    description: 'Voegt vragen toe aan het eind van een bestaande toets (New Quiz of klassiek). Zelfde vraagformaat als canvas_quiz_maken. Het puntentotaal wordt bijgewerkt. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'toets', 'vragen'], properties: {
      cursus: { type: 'string' }, toets: { type: 'string' }, vragen: VRAGEN_SCHEMA, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const t = await zoekToets(c.id, a.toets);
      const vragen = zetVragenOm(a.vragen, `Toets "${t.titel}"`);
      const stop = await controleer(c, `- ${aantalVragen(vragen)} vraag/vragen toevoegen aan toets "${t.titel}"`, a.bevestigd);
      if (stop) return stop;
      if (t.nieuw) {
        const bestaand = await alles(nq(c.id, `/${t.id}/items`));
        await toetsVragen(c.id, t, vragen, h => h, false, bestaand.length + 1);
      } else {
        await vragenToevoegen(c.id, t.id, vragen, h => h);
      }
      const punten = await werkPuntenBij(c.id, t);
      return `Toegevoegd: ${aantalVragen(vragen)} vraag/vragen aan "${t.titel}". Totaal nu ${punten} punten.`;
    },
  },
  {
    name: 'canvas_toets_vraag_wijzigen',
    description: 'Vervangt één vraag van een bestaande toets door een nieuwe versie (tekst, type, antwoorden, feedback, punten). Zoek eerst het vraag_id op met canvas_toets_lezen. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'toets', 'vraag_id', 'vraag'], properties: {
      cursus: { type: 'string' }, toets: { type: 'string' }, vraag_id: { type: 'string' },
      vraag: { ...VRAGEN_SCHEMA.items, description: 'De nieuwe vraag, zelfde formaat als bij canvas_quiz_maken.' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const t = await zoekToets(c.id, a.toets);
      if (a.vraag && a.vraag.type === 'casus') return 'Een casus kun je niet als één vraag wijzigen. Wijzig de vragen bij de casus los, of voeg een nieuwe casus toe met canvas_toets_vragen_toevoegen.';
      const [v] = zetVragenOm([a.vraag], `Toets "${t.titel}"`);
      const stop = await controleer(c, `- vraag ${a.vraag_id} van toets "${t.titel}" vervangen`, a.bevestigd);
      if (stop) return stop;
      if (t.nieuw) {
        const items = await alles(nq(c.id, `/${t.id}/items`));
        const it = items.find(x => String(x.id) === String(a.vraag_id));
        if (!it) return `Vraag ${a.vraag_id} niet gevonden in "${t.titel}". Gebruik canvas_toets_lezen.`;
        const entry = nieuwItem(v, h => h, false);
        if (entry.interaction_type_slug === it.entry.interaction_type_slug) {
          await api('PATCH', nq(c.id, `/${t.id}/items/${it.id}`), { item: { position: it.position, points_possible: v.punten, entry_type: 'Item', entry } });
        } else {
          // Canvas laat het type van een bestaande vraag niet veranderen: nieuwe vraag op dezelfde plek, oude eruit.
          await api('POST', nq(c.id, `/${t.id}/items`), { item: { position: it.position, points_possible: v.punten, entry_type: 'Item', entry } });
          await api('DELETE', nq(c.id, `/${t.id}/items/${it.id}`));
        }
      } else {
        await api('PUT', `/courses/${c.id}/quizzes/${t.id}/questions/${encodeURIComponent(a.vraag_id)}`, { question: klassiekeVraag(v, h => h) });
      }
      const punten = await werkPuntenBij(c.id, t);
      return `Gewijzigd: vraag ${a.vraag_id} van "${t.titel}". Totaal nu ${punten} punten.`;
    },
  },
  {
    name: 'canvas_toets_vraag_verwijderen',
    description: 'Verwijdert één vraag uit een toets. Zoek eerst het vraag_id op met canvas_toets_lezen. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'toets', 'vraag_id'], properties: { cursus: { type: 'string' }, toets: { type: 'string' }, vraag_id: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const t = await zoekToets(c.id, a.toets);
      const vragen = await toetsVragenLezen(c.id, t);
      const v = vragen.find(x => String(x.id) === String(a.vraag_id));
      if (!v) return `Vraag ${a.vraag_id} niet gevonden in "${t.titel}". Gebruik canvas_toets_lezen.`;
      const stop = vraagOmVerwijderen(`vraag "${v.tekst.slice(0, 80)}" uit toets "${t.titel}"`, a.bevestigd);
      if (stop) return stop;
      if (t.nieuw) await api('DELETE', nq(c.id, `/${t.id}/items/${v.id}`));
      else await api('DELETE', `/courses/${c.id}/quizzes/${t.id}/questions/${v.id}`);
      const punten = await werkPuntenBij(c.id, t);
      return `Verwijderd: vraag uit "${t.titel}". Totaal nu ${punten} punten.`;
    },
  },
  {
    name: 'canvas_toets_verwijderen',
    description: 'Verwijdert een hele toets (New Quiz of klassiek), met eventuele resultaten van studenten. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'toets'], properties: { cursus: { type: 'string' }, toets: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const t = await zoekToets(c.id, a.toets);
      const stop = vraagOmVerwijderen(`de toets "${t.titel}" uit "${c.name}", met eventuele resultaten van studenten`, a.bevestigd);
      if (stop) return stop;
      if (t.nieuw) await api('DELETE', nq(c.id, `/${t.id}`));
      else await api('DELETE', `/courses/${c.id}/quizzes/${t.id}`);
      return `Verwijderd: toets "${t.titel}".`;
    },
  },
  {
    name: 'canvas_module_wijzigen',
    description: 'Wijzigt een module: naam, plek in de lijst, publiceren of verbergen, en de modulevoorwaarden: items op volgorde afronden, welke modules eerst af moeten zijn en vanaf wanneer de module opengaat. Voorwaarden per item (bekijken, inleveren, minimumscore) stel je in met canvas_module_item_wijzigen. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'module_id'], properties: {
      cursus: { type: 'string' }, module_id: { type: 'string' }, naam: { type: 'string' }, positie: { type: 'integer' },
      gepubliceerd: { type: 'boolean' }, ...MODULE_REGELS_SCHEMA, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const regels = await moduleRegels(c.id, a, a.module_id);
      const stop = await controleer(c, `- module ${a.module_id} wijzigen in "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      const module = {};
      if (a.naam) module.name = a.naam;
      if (a.positie) module.position = a.positie;
      if (a.gepubliceerd !== undefined) module.published = a.gepubliceerd;
      Object.assign(module, regels);
      const { json: m } = await api('PUT', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}`, { module });
      const namen = Object.fromEntries((await alles(`/courses/${c.id}/modules`)).map(x => [x.id, x.name]));
      return `Bijgewerkt: module "${m.name}" (plek ${m.position}, ${m.published ? 'gepubliceerd' : 'niet gepubliceerd'})${moduleRegelsTekst(m, namen)}.`;
    },
  },
  {
    name: 'canvas_module_verwijderen',
    description: 'Verwijdert een module. De pagina\'s, opdrachten en toetsen erin blijven bestaan in de cursus. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'module_id'], properties: { cursus: { type: 'string' }, module_id: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const { json: m } = await api('GET', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}`);
      const stop = vraagOmVerwijderen(`de module "${m.name}" (de pagina's, opdrachten en toetsen erin blijven bestaan)`, a.bevestigd);
      if (stop) return stop;
      await api('DELETE', `/courses/${c.id}/modules/${m.id}`);
      return `Verwijderd: module "${m.name}". De inhoud staat nog in de cursus.`;
    },
  },
  {
    name: 'canvas_module_item_wijzigen',
    description: 'Wijzigt een item in een module: titel, inspringen, plek, publiceren of verbergen, verplaatsen naar een andere module, of de voorwaarde waarmee het item af is (bekijken, bijdragen, inleveren, minimumscore, afvinken). Het item_id staat bij canvas_cursus_inhoud. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'module_id', 'item_id'], properties: {
      cursus: { type: 'string' }, module_id: { type: 'string' }, item_id: { type: 'string' }, titel: { type: 'string' },
      inspringen: { type: 'integer', minimum: 0, maximum: 5 }, positie: { type: 'integer' }, gepubliceerd: { type: 'boolean' },
      naar_module_id: { type: 'string', description: 'Verplaats het item naar deze module.' }, ...VOORWAARDE_SCHEMA, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const stop = await controleer(c, `- item ${a.item_id} in module ${a.module_id} wijzigen`, a.bevestigd);
      if (stop) return stop;
      const module_item = {};
      if (a.titel) module_item.title = a.titel;
      if (a.inspringen !== undefined) module_item.indent = a.inspringen;
      if (a.positie) module_item.position = a.positie;
      if (a.gepubliceerd !== undefined) module_item.published = a.gepubliceerd;
      if (a.naar_module_id) module_item.module_id = a.naar_module_id;
      const vw = itemVoorwaarde(a);
      if (vw) module_item.completion_requirement = vw;
      const { json: i } = await api('PUT', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items/${encodeURIComponent(a.item_id)}`, { module_item });
      return `Bijgewerkt: ${i.type} "${i.title}" (module ${i.module_id}, plek ${i.position}, ${i.published ? 'gepubliceerd' : 'niet gepubliceerd'})${itemVoorwaardeTekst(i) || (a.voorwaarde ? ' {geen voorwaarde}' : '')}.`;
    },
  },
  {
    name: 'canvas_module_item_verwijderen',
    description: 'Haalt een item uit een module. De pagina, opdracht, toets of het bestand zelf blijft bestaan in de cursus. Gebeurt alleen met "bevestigd": true, nadat de gebruiker akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'module_id', 'item_id'], properties: { cursus: { type: 'string' }, module_id: { type: 'string' }, item_id: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const { json: i } = await api('GET', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items/${encodeURIComponent(a.item_id)}`);
      const stop = vraagOmVerwijderen(`het item "${i.title}" uit de module (het onderdeel zelf blijft bestaan)`, a.bevestigd);
      if (stop) return stop;
      await api('DELETE', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items/${i.id}`);
      return `Uit de module gehaald: "${i.title}".`;
    },
  },
  {
    name: 'canvas_bestanden',
    description: 'Toont de bestanden van een cursus met id, map, grootte en of ze verborgen zijn. Optioneel zoeken op naam.',
    inputSchema: { type: 'object', required: ['cursus'], properties: { cursus: { type: 'string' }, zoek: { type: 'string' } } },
    annotations: { readOnlyHint: true },
    async run(a) {
      const c = await cursus(a.cursus);
      const fs_ = await alles(`/courses/${c.id}/files${a.zoek ? `?search_term=${encodeURIComponent(a.zoek)}` : ''}`);
      const mappen = Object.fromEntries((await alles(`/courses/${c.id}/folders`)).map(f => [f.id, f.full_name.replace(/^course files\/?/, '') || '(hoofdmap)']));
      if (!fs_.length) return 'Geen bestanden gevonden.';
      return fs_.map(f => `[${f.id}] ${f.display_name}  (${mappen[f.folder_id] || '?'}, ${Math.max(1, Math.round(f.size / 1024))} kB${f.hidden || f.locked ? ', verborgen' : ''})`).join('\n');
    },
  },
  {
    name: 'canvas_bestand_wijzigen',
    description: 'Wijzigt een bestand in de cursus: nieuwe naam, naar een andere map, of verbergen/tonen voor studenten. Het id staat bij canvas_bestanden. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'bestand_id'], properties: {
      cursus: { type: 'string' }, bestand_id: { type: 'string' }, naam: { type: 'string' }, map: { type: 'string', description: 'Map in Bestanden, bijvoorbeeld "Week 1".' },
      verborgen: { type: 'boolean' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const stop = await controleer(c, `- bestand ${a.bestand_id} wijzigen`, a.bevestigd);
      if (stop) return stop;
      const body = {};
      if (a.naam) body.name = a.naam;
      if (a.verborgen !== undefined) body.locked = a.verborgen;
      if (a.map !== undefined) {
        const pad = a.map.replace(/^\/+|\/+$/g, '');
        let doel = (await alles(`/courses/${c.id}/folders`)).find(f => f.full_name === `course files${pad ? '/' + pad : ''}`);
        if (!doel) doel = (await api('POST', `/courses/${c.id}/folders`, { name: pad.split('/').pop(), parent_folder_path: pad.split('/').slice(0, -1).join('/') })).json;
        body.parent_folder_id = doel.id;
      }
      const { json: f } = await api('PUT', `/files/${encodeURIComponent(a.bestand_id)}`, body);
      return `Bijgewerkt: ${f.display_name}${f.locked ? ' (verborgen)' : ''}.`;
    },
  },
  {
    name: 'canvas_bestand_verwijderen',
    description: 'Verwijdert een bestand uit de cursus. Links ernaar werken daarna niet meer. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'bestand_id'], properties: { cursus: { type: 'string' }, bestand_id: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const { json: f } = await api('GET', `/courses/${c.id}/files/${encodeURIComponent(a.bestand_id)}`);
      const stop = vraagOmVerwijderen(`het bestand "${f.display_name}" (links ernaar op pagina's werken daarna niet meer)`, a.bevestigd);
      if (stop) return stop;
      await api('DELETE', `/files/${f.id}`);
      return `Verwijderd: bestand "${f.display_name}".`;
    },
  },
  {
    name: 'canvas_discussie_opslaan',
    description: 'Maakt een discussie, of werkt een bestaande discussie met dezelfde titel bij. Geen aankondigingen. In een cursus met studenten, of bij bijwerken, pas met "bevestigd": true. Optioneel meteen in een module.',
    inputSchema: { type: 'object', required: ['cursus', 'titel', 'html'], properties: {
      cursus: { type: 'string' }, titel: { type: 'string' }, html: { type: 'string', description: 'De vraag of opdracht van de discussie, als HTML.' },
      eerst_zelf_posten: { type: 'boolean', description: 'Studenten zien reacties van anderen pas na hun eigen bericht.' },
      gepubliceerd: { type: 'boolean', description: 'Standaard false.' }, module_id: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const bestaand = (await alles(`/courses/${c.id}/discussion_topics`)).find(d => gelijk(d.title, a.titel));
      const stop = await controleer(c, `- discussie "${a.titel}" ${bestaand ? 'bijwerken' : 'maken'} in "${c.name}"`, a.bevestigd,
        bestaand ? `de discussie "${bestaand.title}" bestaat al en wordt bijgewerkt` : null);
      if (stop) return stop;
      zoekLokaleBestanden(a.html);
      const up = await uploadLokaleBestanden(c.id, a.html, 'Afbeeldingen');
      const body = { title: a.titel, message: up.html, discussion_type: 'threaded' };
      if (a.eerst_zelf_posten !== undefined) body.require_initial_post = a.eerst_zelf_posten;
      if (a.gepubliceerd !== undefined || !bestaand) body.published = a.gepubliceerd === true;
      const { json: d } = bestaand ? await api('PUT', `/courses/${c.id}/discussion_topics/${bestaand.id}`, body)
                                   : await api('POST', `/courses/${c.id}/discussion_topics`, body);
      const extra = a.module_id ? await zetInModule(c.id, a.module_id, { type: 'Discussion', content_id: d.id, title: d.title }) : '';
      return `${bestaand ? 'Bijgewerkt' : 'Gemaakt'}: discussie "${d.title}" (${d.published ? 'gepubliceerd' : 'niet gepubliceerd'})\n${d.html_url}${extra}`;
    },
  },
  {
    name: 'canvas_discussie_verwijderen',
    description: 'Verwijdert een discussie, met alle reacties van studenten. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'discussie'], properties: { cursus: { type: 'string' }, discussie: { type: 'string', description: 'Titel of id.' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const d = (await alles(`/courses/${c.id}/discussion_topics`)).find(x => String(x.id) === String(a.discussie) || gelijk(x.title, a.discussie));
      if (!d) return `Discussie "${a.discussie}" niet gevonden.`;
      const stop = vraagOmVerwijderen(`de discussie "${d.title}" met alle reacties`, a.bevestigd);
      if (stop) return stop;
      await api('DELETE', `/courses/${c.id}/discussion_topics/${d.id}`);
      return `Verwijderd: discussie "${d.title}".`;
    },
  },
  {
    name: 'canvas_syllabus_opslaan',
    description: 'Vervangt de tekst van de syllabus van de cursus. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'html'], properties: { cursus: { type: 'string' }, html: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const stop = await controleer(c, `- de syllabus van "${c.name}" vervangen`, a.bevestigd);
      if (stop) return stop;
      zoekLokaleBestanden(a.html);
      const up = await uploadLokaleBestanden(c.id, a.html, 'Afbeeldingen');
      await api('PUT', `/courses/${c.id}`, { course: { syllabus_body: up.html } });
      return `Bijgewerkt: syllabus van "${c.name}".\n${instellingen().url}/courses/${c.id}/assignments/syllabus`;
    },
  },
  {
    name: 'canvas_rubric_maken',
    description: 'Maakt een rubric (beoordelingsmodel) en koppelt die aan een opdracht. Elk criterium heeft niveaus met punten, van hoog naar laag. Heeft de opdracht al een rubric, dan wordt die vervangen (pas met "bevestigd": true). Met "voor_beoordeling": true (standaard) telt de rubric mee voor het cijfer en worden de punten van de opdracht gelijk aan het totaal van de rubric. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: {
      type: 'object', required: ['cursus', 'opdracht', 'criteria'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        opdracht: { type: 'string', description: 'Naam of id van de opdracht.' },
        titel: { type: 'string', description: 'Naam van de rubric. Standaard "Rubric <opdracht>".' },
        criteria: {
          type: 'array', description: 'De criteria, in de volgorde waarin ze in de rubric staan.',
          items: {
            type: 'object', required: ['naam', 'niveaus'],
            properties: {
              naam: { type: 'string', description: 'Korte naam van het criterium.' },
              omschrijving: { type: 'string', description: 'Optioneel: langere uitleg.' },
              niveaus: {
                type: 'array', description: 'Minstens 2 niveaus. Het hoogste aantal punten is het maximum van het criterium.',
                items: { type: 'object', required: ['naam', 'punten'], properties: { naam: { type: 'string', description: 'Bijvoorbeeld Goed, Voldoende, Onvoldoende.' }, omschrijving: { type: 'string' }, punten: { type: 'number' } } },
              },
            },
          },
        },
        voor_beoordeling: { type: 'boolean', description: 'Standaard true: de rubric bepaalt de punten. false: alleen als feedback.' },
        totaal_verbergen: { type: 'boolean', description: 'true: studenten zien het totaal van de rubric niet.' },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const o = await zoekOpdracht(c.id, a.opdracht);
      if (!o) return `Opdracht "${a.opdracht}" niet gevonden.`;
      const criteria = zetCriteriaOm(a.criteria);
      const totaal = criteria.reduce((t, k) => t + k.punten, 0);
      const voorCijfer = a.voor_beoordeling !== false;
      const titel = String(a.titel || `Rubric ${o.name}`).trim();
      const oud = o.rubric_settings && o.rubric_settings.id ? o.rubric_settings : null;
      const wat = `- rubric "${titel}" (${criteria.length} criteria, ${totaal} punten) koppelen aan opdracht "${o.name}"` +
        (voorCijfer && o.points_possible !== totaal ? `\n- punten van de opdracht van ${o.points_possible ?? 0} naar ${totaal}` : '');
      const stop = await controleer(c, wat, a.bevestigd, oud ? `opdracht "${o.name}" heeft al rubric "${oud.title}"; die wordt vervangen` : '');
      if (stop) return stop;
      const rubric = { title: titel, free_form_criterion_comments: false, criteria: {} };
      if (a.totaal_verbergen) rubric.hide_score_total = true;
      criteria.forEach((k, i) => {
        rubric.criteria[i] = { description: k.naam, long_description: k.omschrijving, points: k.punten, criterion_use_range: false, ratings: {} };
        k.niveaus.forEach((n, j) => { rubric.criteria[i].ratings[j] = { description: n.naam, long_description: n.omschrijving, points: n.punten }; });
      });
      const { json } = await api('POST', `/courses/${c.id}/rubrics`, { rubric, rubric_association: {
        association_id: o.id, association_type: 'Assignment', use_for_grading: voorCijfer, purpose: 'grading',
        hide_score_total: a.totaal_verbergen === true } });
      const r = json && (json.rubric || json);
      if (!r || !r.id) throw new Fout('Canvas bevestigde de rubric niet.');
      if (voorCijfer && o.points_possible !== totaal) await api('PUT', `/courses/${c.id}/assignments/${o.id}`, { assignment: { points_possible: totaal } });
      return `Rubric gemaakt: "${r.title}" (${criteria.length} criteria, ${totaal} punten) gekoppeld aan "${o.name}"` +
        `${voorCijfer ? ', telt mee voor de beoordeling' : ', alleen als feedback'}.` +
        (voorCijfer && o.points_possible !== totaal ? `\nPunten van de opdracht: ${o.points_possible ?? 0} → ${totaal}.` : '') +
        `\n${o.html_url}`;
    },
  },
  {
    name: 'canvas_rubric_verwijderen',
    description: 'Haalt de rubric van een opdracht weg en verwijdert die rubric. Wordt de rubric ook bij andere opdrachten gebruikt, dan wordt alleen de koppeling met deze opdracht weggehaald. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'opdracht'], properties: { cursus: { type: 'string' }, opdracht: { type: 'string', description: 'Naam of id van de opdracht.' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const o = await zoekOpdracht(c.id, a.opdracht);
      if (!o) return `Opdracht "${a.opdracht}" niet gevonden.`;
      if (!o.rubric_settings || !o.rubric_settings.id) return `Opdracht "${o.name}" heeft geen rubric.`;
      const { json: r } = await api('GET', `/courses/${c.id}/rubrics/${o.rubric_settings.id}?include[]=associations`);
      const koppelingen = (r.associations || []).filter(x => x.association_type === 'Assignment');
      const eigen = koppelingen.find(x => String(x.association_id) === String(o.id));
      const gedeeld = koppelingen.length > 1;
      const stop = vraagOmVerwijderen(gedeeld ? `de koppeling van rubric "${r.title}" met opdracht "${o.name}" (de rubric blijft bij ${koppelingen.length - 1} andere opdracht(en))`
        : `rubric "${r.title}" van opdracht "${o.name}", met eventuele beoordelingen die al met deze rubric zijn gedaan`, a.bevestigd);
      if (stop) return stop;
      if (gedeeld && eigen) await api('DELETE', `/courses/${c.id}/rubric_associations/${eigen.id}`);
      else await api('DELETE', `/courses/${c.id}/rubrics/${r.id}`);
      return gedeeld ? `Rubric "${r.title}" losgekoppeld van "${o.name}".` : `Verwijderd: rubric "${r.title}" van "${o.name}".`;
    },
  },
  {
    name: 'canvas_inhoud_kopieren',
    description: 'Kopieert inhoud van de ene cursus naar de andere, bijvoorbeeld van een sandbox naar een echte cursus: modules (met wat erin staat), pagina\'s, opdrachten, toetsen, bestanden en discussies, of de hele cursus. Studentgegevens en cijfers gaan nooit mee. Let op: wat eerder al uit dezelfde bron is gekopieerd, kan in de doelcursus worden overschreven. Schrijven in een cursus met studenten pas met "bevestigd": true. Duurt het langer dan twee minuten, controleer het dan later met canvas_kopie_status.',
    inputSchema: {
      type: 'object', required: ['van', 'naar'],
      properties: {
        van: { type: 'string', description: 'Broncursus: nummer of link.' },
        naar: { type: 'string', description: 'Doelcursus: nummer of link.' },
        alles: { type: 'boolean', description: 'true: de hele cursusinhoud kopiëren (zonder cursusinstellingen).' },
        modules: { type: 'array', items: { type: 'string' }, description: 'Namen of id\'s van modules; de inhoud van de module gaat mee.' },
        paginas: { type: 'array', items: { type: 'string' }, description: 'Titels van pagina\'s.' },
        opdrachten: { type: 'array', items: { type: 'string' }, description: 'Namen of id\'s van opdrachten.' },
        toetsen: { type: 'array', items: { type: 'string' }, description: 'Titels of id\'s van toetsen (New Quiz of klassiek).' },
        bestanden: { type: 'array', items: { type: 'string' }, description: 'Bestandsnamen of id\'s.' },
        discussies: { type: 'array', items: { type: 'string' }, description: 'Titels of id\'s van discussies.' },
        datums_weghalen: { type: 'boolean', description: 'true: deadlines en beschikbaarheidsdatums niet meenemen.' },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const bron = await cursus(a.van), doel = await cursus(a.naar);
      if (bron.id === doel.id) throw new Fout('Bron- en doelcursus zijn dezelfde.');
      const select = {}, namen = [], fouten = [];
      const kies = async (lijst, sleutel, soort, ophalen, idVan, naamVan) => {
        if (!Array.isArray(lijst) || !lijst.length) return;
        const alle = await ophalen();
        for (const x of lijst) {
          const m = alle.find(o => String(idVan(o)) === String(x).trim()) || alle.find(o => gelijk(naamVan(o), x));
          if (!m) { fouten.push(`${soort} "${x}" niet gevonden in "${bron.name}"`); continue; }
          (select[sleutel] = select[sleutel] || []).push(String(idVan(m)));
          namen.push(`${soort} "${naamVan(m)}"`);
        }
      };
      if (!a.alles) {
        await kies(a.modules, 'modules', 'module', () => alles(`/courses/${bron.id}/modules`), o => o.id, o => o.name);
        await kies(a.paginas, 'pages', 'pagina', () => alles(`/courses/${bron.id}/pages`), o => o.page_id, o => o.title);
        await kies(a.opdrachten, 'assignments', 'opdracht', () => opdrachtenZonderQuiz(bron.id), o => o.id, o => o.name);
        if (Array.isArray(a.toetsen) && a.toetsen.length) {
          const q = await alleQuizzen(bron.id);
          for (const x of a.toetsen) {
            const m = q.find(o => String(o.id) === String(x).trim()) || q.find(o => gelijk(o.title, x));
            if (!m) { fouten.push(`toets "${x}" niet gevonden in "${bron.name}"`); continue; }
            const k = m.nieuw ? 'assignments' : 'quizzes';
            (select[k] = select[k] || []).push(String(m.id));
            namen.push(`toets "${m.title}"`);
          }
        }
        await kies(a.bestanden, 'files', 'bestand', () => alles(`/courses/${bron.id}/files`), o => o.id, o => o.display_name);
        await kies(a.discussies, 'discussion_topics', 'discussie', () => alles(`/courses/${bron.id}/discussion_topics`), o => o.id, o => o.title);
        if (fouten.length) return `Niet gekopieerd:\n- ${fouten.join('\n- ')}\nGebruik canvas_cursus_inhoud om de juiste namen te zien.`;
        if (!namen.length) return 'Geef aan wat er mee moet (modules, paginas, opdrachten, toetsen, bestanden, discussies) of zet "alles": true.';
      }
      const wat = `- van "${bron.name}" naar "${doel.name}" kopiëren: ${a.alles ? 'de hele cursusinhoud' : namen.join(', ')}${a.datums_weghalen ? ' (zonder datums)' : ''}`;
      const stop = await controleer(doel, wat, a.bevestigd, a.alles ? 'de hele cursusinhoud wordt gekopieerd' : '');
      if (stop) return stop;
      const body = { migration_type: 'course_copy_importer', settings: { source_course_id: String(bron.id), importer_skips: ['all_course_settings', 'visibility_settings'] } };
      if (!a.alles) body.select = select;
      if (a.datums_weghalen) body.date_shift_options = { remove_dates: true };
      const { json: mig } = await api('POST', `/courses/${doel.id}/content_migrations`, body);
      const status = await wachtOpKopie(doel.id, mig.id, 120);
      return `Kopie ${status.tekst} (kopie-id ${mig.id}): ${a.alles ? 'hele cursusinhoud' : namen.join(', ')} → "${doel.name}".` +
        `${status.meldingen}\nNieuwe inhoud is standaard niet gepubliceerd. Bekijk: ${instellingen().url}/courses/${doel.id}/modules`;
    },
  },
  {
    name: 'canvas_kopie_status',
    description: 'Toont of een kopie (van canvas_inhoud_kopieren) klaar is, met eventuele waarschuwingen.',
    inputSchema: { type: 'object', required: ['naar', 'kopie_id'], properties: { naar: { type: 'string', description: 'Doelcursus.' }, kopie_id: { type: 'string' } } },
    annotations: { readOnlyHint: true },
    async run(a) {
      const doel = await cursus(a.naar);
      const s = await wachtOpKopie(doel.id, String(a.kopie_id).trim(), 20);
      return `Kopie ${a.kopie_id} naar "${doel.name}": ${s.tekst}.${s.meldingen}`;
    },
  },
  {
    name: 'canvas_links_controleren',
    description: 'Laat Canvas alle links en afbeeldingen in een cursus controleren (pagina\'s, opdrachten, toetsen, discussies, syllabus) en toont welke niet werken, per onderdeel. Herstel daarna met canvas_link_vervangen of door de pagina aan te passen.',
    inputSchema: { type: 'object', required: ['cursus'], properties: { cursus: { type: 'string' }, opnieuw: { type: 'boolean', description: 'true: altijd een nieuwe controle starten, ook als er al een uitslag is.' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      let { json: lv } = await api('GET', `/courses/${c.id}/link_validation`);
      const bezig = x => x && ['queued', 'running'].includes(x.workflow_state);
      if (a.opnieuw || !lv || (!bezig(lv) && !lv.results)) { await api('POST', `/courses/${c.id}/link_validation`); lv = null; }
      for (let i = 0; i < 40 && (!lv || bezig(lv)); i++) { await slaap(3000); lv = (await api('GET', `/courses/${c.id}/link_validation`)).json; }
      if (bezig(lv)) return `De controle van "${c.name}" loopt nog. Roep canvas_links_controleren straks opnieuw aan (zonder "opnieuw").`;
      if (!lv || lv.workflow_state === 'failed') return `De linkcontrole van "${c.name}" is mislukt. Probeer het later opnieuw.`;
      const issues = (lv.results && lv.results.issues) || [];
      const r = [`Linkcontrole "${c.name}"${lv.updated_at ? ` (${new Date(lv.updated_at).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' })})` : ''}:`];
      if (!issues.length) return r[0] + ' geen kapotte links gevonden.';
      const reden = { unreachable: 'niet bereikbaar', missing_item: 'onderdeel bestaat niet (meer)', course_mismatch: 'verwijst naar een andere cursus', unpublished_item: 'onderdeel is niet gepubliceerd', deleted: 'verwijderd', missing_file: 'bestand ontbreekt' };
      for (const is of issues) {
        r.push(`- ${is.name} (${is.type})${is.content_url ? `: ${is.content_url.startsWith('http') ? is.content_url : instellingen().url + is.content_url}` : ''}`);
        for (const l of is.invalid_links || []) r.push(`    ${l.url}${l.link_text ? ` ("${l.link_text}")` : ''}: ${reden[l.reason] || l.reason}`);
      }
      return r.join('\n');
    },
  },
  {
    name: 'canvas_link_vervangen',
    description: 'Vervangt een link (of afbeeldingsadres) overal in een cursus: pagina\'s, opdrachten, discussies en de syllabus. Met "weghalen": true wordt de link weggehaald en blijft de linktekst staan. Toont eerst wat er verandert; voer pas uit met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus', 'oude_url'], properties: {
      cursus: { type: 'string' }, oude_url: { type: 'string', description: 'Het adres zoals het in de cursus staat (zie canvas_links_controleren).' },
      nieuwe_url: { type: 'string' }, weghalen: { type: 'boolean' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const oud = String(a.oude_url || '').trim();
      if (!oud) throw new Fout('Geef de oude_url.');
      if (!a.weghalen && !String(a.nieuwe_url || '').trim()) throw new Fout('Geef een nieuwe_url, of zet "weghalen": true.');
      const basis = instellingen().url;
      const paden = [oud, oud.startsWith('/') ? basis + oud : oud, oud.startsWith(basis + '/') ? oud.slice(basis.length) : oud];
      const varianten = [...new Set(paden.flatMap(x => [x, x.replace(/&/g, '&amp;'), x.replace(/&amp;/g, '&')]))];
      const nieuw = String(a.nieuwe_url || '').trim().replace(/&(?!amp;)/g, '&amp;');
      const pas = html => {
        let uit = html, n = 0;
        for (const v of varianten) {
          const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (a.weghalen) uit = uit.replace(new RegExp(`<a\\b[^>]*href=["']${esc}["'][^>]*>([\\s\\S]*?)<\\/a>`, 'gi'), (_, t) => { n++; return t; });
          else uit = uit.replace(new RegExp(`(["'])${esc}\\1`, 'g'), (_, q) => { n++; return q + nieuw + q; });
        }
        return { uit, n };
      };
      const wijzigingen = [];
      for (const p of await alles(`/courses/${c.id}/pages`)) {
        const { json: v } = await api('GET', `/courses/${c.id}/pages/${encodeURIComponent(p.url)}`);
        const r = pas(v.body || ''); if (r.n) wijzigingen.push({ wat: `pagina "${p.title}"`, n: r.n, doe: () => api('PUT', `/courses/${c.id}/pages/${encodeURIComponent(p.url)}`, { wiki_page: { body: r.uit } }) });
      }
      for (const o of await alles(`/courses/${c.id}/assignments`)) {
        const r = pas(o.description || ''); if (r.n) wijzigingen.push({ wat: `opdracht "${o.name}"`, n: r.n, doe: () => api('PUT', `/courses/${c.id}/assignments/${o.id}`, { assignment: { description: r.uit } }) });
      }
      for (const d of await alles(`/courses/${c.id}/discussion_topics`)) {
        const r = pas(d.message || ''); if (r.n) wijzigingen.push({ wat: `discussie "${d.title}"`, n: r.n, doe: () => api('PUT', `/courses/${c.id}/discussion_topics/${d.id}`, { message: r.uit }) });
      }
      const { json: cs } = await api('GET', `/courses/${c.id}?include[]=syllabus_body`);
      const rs = pas(cs.syllabus_body || ''); if (rs.n) wijzigingen.push({ wat: 'de syllabus', n: rs.n, doe: () => api('PUT', `/courses/${c.id}`, { course: { syllabus_body: rs.uit } }) });
      if (!wijzigingen.length) return `"${oud}" komt niet voor in pagina's, opdrachten, discussies of de syllabus van "${c.name}". Staat de link in een toets, pas die dan aan met de toetstools.`;
      const lijst = wijzigingen.map(w => `- ${w.wat}: ${w.n}x`).join('\n');
      if (!a.bevestigd) return `NIET UITGEVOERD. Dit zou ik doen in "${c.name}": ${a.weghalen ? 'de link weghalen (tekst blijft staan)' : `"${oud}" vervangen door "${a.nieuwe_url}"`}\n${lijst}\n\nVraag de gebruiker of dit door mag gaan. Is het antwoord ja, roep deze tool dan opnieuw aan met "bevestigd": true.`;
      for (const w of wijzigingen) await w.doe();
      return `Bijgewerkt in "${c.name}":\n${lijst}`;
    },
  },
  {
    name: 'canvas_cursus_instellingen',
    description: 'Toont of wijzigt cursusinstellingen: cursusnaam, cursuscode, de startpagina (modules, een eigen pagina, syllabus, opdrachten of activiteit) en het cursusmenu (onderdelen verbergen, tonen of verplaatsen). Zonder wijzigingen toont het de huidige instellingen en het menu. Startpagina en Instellingen in het menu kun je niet verbergen. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: { type: 'object', required: ['cursus'], properties: {
      cursus: { type: 'string' }, naam: { type: 'string' }, cursuscode: { type: 'string' },
      startpagina: { type: 'string', enum: ['modules', 'pagina', 'syllabus', 'opdrachten', 'activiteit'], description: 'Wat studenten zien als ze de cursus openen. Bij pagina ook "voorpagina" meegeven.' },
      voorpagina: { type: 'string', description: 'Titel van de pagina die de voorpagina wordt (bij startpagina pagina).' },
      menu_verbergen: { type: 'array', items: { type: 'string' }, description: 'Menu-onderdelen (naam zoals in het menu, bijvoorbeeld Personen, Cijfers, Bestanden) die studenten niet zien.' },
      menu_tonen: { type: 'array', items: { type: 'string' }, description: 'Verborgen menu-onderdelen weer tonen.' },
      menu_volgorde: { type: 'array', items: { type: 'string' }, description: 'Menu-onderdelen in de gewenste volgorde (bovenaan eerst). Niet genoemde onderdelen komen erna.' },
      bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const VIEW = { modules: 'modules', pagina: 'wiki', syllabus: 'syllabus', opdrachten: 'assignments', activiteit: 'feed' };
      const VIEW_TEKST = Object.fromEntries(Object.entries(VIEW).map(([k, v]) => [v, k]));
      const tabs = (await api('GET', `/courses/${c.id}/tabs`)).json || [];
      const zoekTab = x => tabs.find(t => gelijk(t.label, x) || gelijk(t.id, x));
      const wijzig = [a.naam, a.cursuscode, a.startpagina, a.menu_verbergen, a.menu_tonen, a.menu_volgorde].some(x => x !== undefined);
      if (!wijzig) {
        const voor = (await alles(`/courses/${c.id}/pages`)).find(p => p.front_page);
        return [`Cursus ${c.id}: ${c.name}`, `Cursuscode: ${c.course_code}`, `Startpagina: ${VIEW_TEKST[c.default_view] || c.default_view}${voor ? ` (voorpagina: ${voor.title})` : ''}`,
          `Gepubliceerd: ${c.workflow_state === 'available' ? 'ja' : 'nee'}`, '', 'MENU (in volgorde)',
          ...tabs.sort((x, y) => (x.position || 99) - (y.position || 99)).map(t => `  ${t.position ?? '-'}. ${t.label}${t.hidden ? ' (verborgen voor studenten)' : ''}${['home', 'settings'].includes(t.id) ? ' (vast)' : ''}`)].join('\n');
      }
      const fouten = [], plan = [], acties = [];
      const course = {};
      if (a.naam) { course.name = a.naam; plan.push(`naam → "${a.naam}"`); }
      if (a.cursuscode) { course.course_code = a.cursuscode; plan.push(`cursuscode → "${a.cursuscode}"`); }
      if (a.startpagina) {
        if (!VIEW[a.startpagina]) fouten.push(`startpagina "${a.startpagina}" kan niet`);
        else {
          if (a.startpagina === 'pagina') {
            const p = a.voorpagina ? await zoekPagina(c.id, a.voorpagina) : (await alles(`/courses/${c.id}/pages`)).find(x => x.front_page);
            if (!p) fouten.push(a.voorpagina ? `pagina "${a.voorpagina}" niet gevonden` : 'geef "voorpagina": de titel van de pagina');
            else {
              if (!p.published) fouten.push(`pagina "${p.title}" is niet gepubliceerd; publiceer die eerst, anders kan hij geen voorpagina zijn`);
              acties.push(() => api('PUT', `/courses/${c.id}/pages/${encodeURIComponent(p.url)}`, { wiki_page: { front_page: true } }));
              plan.push(`voorpagina → "${p.title}"`);
            }
          }
          course.default_view = VIEW[a.startpagina]; plan.push(`startpagina → ${a.startpagina}`);
        }
      }
      for (const [lijst, verbergen] of [[a.menu_verbergen, true], [a.menu_tonen, false]]) for (const x of lijst || []) {
        const t = zoekTab(x);
        if (!t) fouten.push(`menu-onderdeel "${x}" niet gevonden (kies uit: ${tabs.map(t => t.label).join(', ')})`);
        else if (['home', 'settings'].includes(t.id)) fouten.push(`"${t.label}" kun je niet verbergen of verplaatsen`);
        else { acties.push(() => api('PUT', `/courses/${c.id}/tabs/${t.id}`, { hidden: verbergen })); plan.push(`menu: ${t.label} ${verbergen ? 'verbergen' : 'tonen'}`); }
      }
      if (Array.isArray(a.menu_volgorde) && a.menu_volgorde.length) {
        const vast = tabs.filter(t => t.id === 'home').length;
        const gekozen = a.menu_volgorde.map(zoekTab);
        if (gekozen.some(t => !t)) fouten.push(`menu_volgorde: niet gevonden: ${a.menu_volgorde.filter((x, i) => !gekozen[i]).join(', ')}`);
        else if (gekozen.some(t => ['home', 'settings'].includes(t.id))) fouten.push('Startpagina en Instellingen staan vast in het menu');
        else gekozen.forEach((t, i) => { acties.push(() => api('PUT', `/courses/${c.id}/tabs/${t.id}`, { position: vast + i + 1 })); });
        if (!fouten.length) plan.push(`menuvolgorde: ${gekozen.map(t => t.label).join(', ')}`);
      }
      if (fouten.length) return `Niet gewijzigd:\n- ${fouten.join('\n- ')}`;
      const stop = await controleer(c, plan.map(x => `- ${x}`).join('\n'), a.bevestigd);
      if (stop) return stop;
      for (const f of acties.filter((_, i) => i === 0 && course.default_view === 'wiki')) await f();
      if (Object.keys(course).length) await api('PUT', `/courses/${c.id}`, { course });
      for (const f of acties.filter((_, i) => !(i === 0 && course.default_view === 'wiki'))) await f();
      return `Bijgewerkt in "${a.naam || c.name}":\n${plan.map(x => `- ${x}`).join('\n')}\n${instellingen().url}/courses/${c.id}/settings`;
    },
  },
  {
    name: 'canvas_opdrachtgroepen',
    description: 'Toont de opdrachtgroepen van een cursus (zoals Toetsen en Opdrachten) met weging en de opdrachten en toetsen erin, en of de weging aan staat.',
    inputSchema: { type: 'object', required: ['cursus'], properties: { cursus: { type: 'string' } } },
    annotations: { readOnlyHint: true },
    async run(a) {
      const c = await cursus(a.cursus);
      const groepen = await alles(`/courses/${c.id}/assignment_groups?include[]=assignments`);
      const { json: cw } = await api('GET', `/courses/${c.id}`);
      const r = [`Opdrachtgroepen "${c.name}" (weging ${cw.apply_assignment_group_weights ? 'aan' : 'uit'}):`];
      let som = 0;
      for (const g of groepen.sort((x, y) => x.position - y.position)) {
        som += g.group_weight || 0;
        r.push(`  [${g.id}] ${g.name}${cw.apply_assignment_group_weights ? ` (${g.group_weight}%)` : ''}`);
        for (const o of g.assignments || []) r.push(`      - ${o.name} (${o.points_possible ?? 0} punten${o.published ? '' : ', niet gepubliceerd'})`);
        if (!(g.assignments || []).length) r.push('      (leeg)');
      }
      if (cw.apply_assignment_group_weights && Math.round(som) !== 100) r.push(`Let op: de weging telt op tot ${som}%, niet 100%.`);
      return r.join('\n');
    },
  },
  {
    name: 'canvas_opdrachtgroep_opslaan',
    description: 'Maakt een opdrachtgroep of wijzigt een bestaande (op naam): nieuwe naam, weging in procenten, plek, en welke opdrachten en toetsen erin komen. Met "weging_gebruiken" zet je de weging voor de hele cursus aan of uit. In een cursus met studenten pas met "bevestigd": true, want het eindcijfer kan veranderen.',
    inputSchema: { type: 'object', required: ['cursus'], properties: {
      cursus: { type: 'string' }, naam: { type: 'string', description: 'Naam van de groep. Bestaat die niet, dan wordt hij gemaakt.' },
      nieuwe_naam: { type: 'string' }, weging: { type: 'number', description: 'Percentage, bijvoorbeeld 40.' }, positie: { type: 'integer' },
      opdrachten: { type: 'array', items: { type: 'string' }, description: 'Opdrachten en toetsen (naam of id) die naar deze groep gaan.' },
      weging_gebruiken: { type: 'boolean', description: 'true: eindcijfer volgens de weging van de groepen; false: alle punten tellen gewoon op.' },
      bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      if (!a.naam && a.weging_gebruiken === undefined) throw new Fout('Geef de naam van een opdrachtgroep, of "weging_gebruiken".');
      const groepen = await alles(`/courses/${c.id}/assignment_groups`);
      const g = a.naam ? groepen.find(x => gelijk(x.name, a.naam) || String(x.id) === String(a.naam).trim()) : null;
      const plan = [], fouten = [];
      let teVerplaatsen = [];
      if (a.opdrachten && a.opdrachten.length) {
        const alle = await alles(`/courses/${c.id}/assignments`);
        teVerplaatsen = a.opdrachten.map(x => alle.find(o => String(o.id) === String(x).trim()) || alle.find(o => gelijk(o.name, x)) || x);
        teVerplaatsen.filter(x => typeof x === 'string').forEach(x => fouten.push(`opdracht of toets "${x}" niet gevonden`));
      }
      if (a.weging !== undefined && !(a.weging >= 0 && a.weging <= 100)) fouten.push('weging moet tussen 0 en 100 liggen');
      if (fouten.length) return `Niet gewijzigd:\n- ${fouten.join('\n- ')}`;
      if (a.naam) plan.push(g ? `groep "${g.name}" wijzigen${a.nieuwe_naam ? ` → "${a.nieuwe_naam}"` : ''}${a.weging !== undefined ? `, weging ${a.weging}%` : ''}` : `nieuwe groep "${a.naam}"${a.weging !== undefined ? ` (${a.weging}%)` : ''}`);
      if (teVerplaatsen.length) plan.push(`naar deze groep: ${teVerplaatsen.map(o => o.name).join(', ')}`);
      if (a.weging_gebruiken !== undefined) plan.push(`weging ${a.weging_gebruiken ? 'aan' : 'uit'} voor de cursus`);
      const stop = await controleer(c, plan.map(x => `- ${x}`).join('\n'), a.bevestigd);
      if (stop) return stop;
      let groep = g;
      if (a.naam) {
        const ag = {};
        if (!g || a.nieuwe_naam) ag.name = a.nieuwe_naam || a.naam;
        if (a.weging !== undefined) ag.group_weight = a.weging;
        if (a.positie) ag.position = a.positie;
        groep = g ? (Object.keys(ag).length ? (await api('PUT', `/courses/${c.id}/assignment_groups/${g.id}`, ag)).json : g)
          : (await api('POST', `/courses/${c.id}/assignment_groups`, ag)).json;
      }
      for (const o of teVerplaatsen) await api('PUT', `/courses/${c.id}/assignments/${o.id}`, { assignment: { assignment_group_id: groep.id } });
      if (a.weging_gebruiken !== undefined) await api('PUT', `/courses/${c.id}`, { course: { apply_assignment_group_weights: a.weging_gebruiken } });
      const na = await alles(`/courses/${c.id}/assignment_groups`);
      const som = na.reduce((t, x) => t + (x.group_weight || 0), 0);
      const { json: cw } = await api('GET', `/courses/${c.id}`);
      return `Bijgewerkt:\n${plan.map(x => `- ${x}`).join('\n')}` +
        (cw.apply_assignment_group_weights && Math.round(som) !== 100 ? `\nLet op: de weging telt nu op tot ${som}%, niet 100%.` : '');
    },
  },
  {
    name: 'canvas_opdrachtgroep_verwijderen',
    description: 'Verwijdert een opdrachtgroep. Geef "opdrachten_naar" (een andere groep) om de opdrachten en toetsen te bewaren; zonder dat worden ze mee verwijderd. Gebeurt alleen met "bevestigd": true, nadat de gebruiker uitdrukkelijk akkoord gaf.',
    inputSchema: { type: 'object', required: ['cursus', 'naam'], properties: { cursus: { type: 'string' }, naam: { type: 'string' }, opdrachten_naar: { type: 'string' }, bevestigd: { type: 'boolean' } } },
    async run(a) {
      const c = await cursus(a.cursus);
      const groepen = await alles(`/courses/${c.id}/assignment_groups?include[]=assignments`);
      const zoek = x => groepen.find(g => gelijk(g.name, x) || String(g.id) === String(x).trim());
      const g = zoek(a.naam);
      if (!g) return `Opdrachtgroep "${a.naam}" niet gevonden.`;
      const naar = a.opdrachten_naar ? zoek(a.opdrachten_naar) : null;
      if (a.opdrachten_naar && !naar) return `Opdrachtgroep "${a.opdrachten_naar}" niet gevonden.`;
      if (naar && naar.id === g.id) return 'Kies voor opdrachten_naar een andere groep.';
      const n = (g.assignments || []).length;
      const stop = vraagOmVerwijderen(`de opdrachtgroep "${g.name}"` + (n ? (naar ? ` (de ${n} opdracht(en) erin gaan naar "${naar.name}")` : ` MET de ${n} opdracht(en) en toetsen erin`) : ''), a.bevestigd);
      if (stop) return stop;
      await api('DELETE', `/courses/${c.id}/assignment_groups/${g.id}${naar ? `?move_assignments_to=${naar.id}` : ''}`);
      return `Verwijderd: opdrachtgroep "${g.name}"${naar && n ? `; ${n} opdracht(en) staan nu in "${naar.name}"` : ''}.`;
    },
  },
  {
    name: 'canvas_cursusafbeelding_instellen',
    description: 'Stelt de cursusafbeelding in: de afbeelding op de cursuskaart in het dashboard. Geef een afbeelding op deze computer (pad, wordt geüpload naar Bestanden > Cursusafbeelding) of een bestaand bestand uit de cursus (bestand_id). Liggend formaat werkt het best, bijvoorbeeld 1200 x 675 pixels (Canvas toont de kaart in 262 x 146). Met "verwijderen": true haal je de afbeelding weg. In een cursus met studenten pas met "bevestigd": true.',
    inputSchema: {
      type: 'object', required: ['cursus'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        pad: { type: 'string', description: 'Volledig pad naar een afbeelding (jpg, png, gif) op deze computer.' },
        bestand_id: { type: 'string', description: 'Of: het nummer van een afbeelding die al in Bestanden van de cursus staat.' },
        verwijderen: { type: 'boolean', description: 'true: haal de cursusafbeelding weg.' },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      if (a.verwijderen) {
        const stop = await controleer(c, `- de cursusafbeelding van "${c.name}" weghalen`, a.bevestigd);
        if (stop) return stop;
        await api('PUT', `/courses/${c.id}`, { course: { remove_image: true } });
        return `Cursusafbeelding weggehaald bij "${c.name}". Het bestand zelf staat nog in Bestanden.`;
      }
      if (!a.pad && !a.bestand_id) throw new Fout('Geef een pad naar een afbeelding of een bestand_id.');
      let f;
      if (a.pad) {
        const pad = lokaalPad(a.pad);
        if (!/\.(jpe?g|png|gif)$/i.test(pad)) throw new Fout('Gebruik een jpg-, png- of gif-afbeelding.');
        const stop = await controleer(c, `- "${path.basename(pad)}" uploaden en instellen als cursusafbeelding van "${c.name}"`, a.bevestigd);
        if (stop) return stop;
        f = await uploadNaarCursus(c.id, pad, 'Cursusafbeelding');
      } else {
        const id = String(a.bestand_id).trim();
        if (!/^\d+$/.test(id)) throw new Fout('bestand_id moet een nummer zijn. Zoek het op met canvas_bestanden.');
        f = (await api('GET', `/courses/${c.id}/files/${id}`, undefined, { niet_gevonden: `Bestand ${id} niet gevonden in deze cursus.` })).json;
        if (!/^image\//.test(f['content-type'] || '')) throw new Fout(`"${f.display_name}" is geen afbeelding.`);
        const stop = await controleer(c, `- "${f.display_name}" instellen als cursusafbeelding van "${c.name}"`, a.bevestigd);
        if (stop) return stop;
      }
      await api('PUT', `/courses/${c.id}`, { course: { image_id: f.id } });
      const { json } = await api('GET', `/courses/${c.id}?include[]=course_image`);
      const gelukt = !!(json && json.image_download_url);
      return `${gelukt ? 'Ingesteld' : 'Verstuurd (Canvas bevestigde het niet; kijk even in Instellingen)'}: "${f.display_name}" als cursusafbeelding van "${c.name}".\n` +
        `Bekijk het op het dashboard: ${instellingen().url}/\nInstellingen: ${instellingen().url}/courses/${c.id}/settings`;
    },
  },
];

// ------------------------------------------------------------------ hulpfuncties voor aanpassen en verwijderen
function zetCriteriaOm(criteria) {
  if (!Array.isArray(criteria) || !criteria.length) throw new Fout('Geef minstens één criterium met niveaus.');
  const fouten = [];
  const uit = criteria.map((k, i) => {
    const w = `criterium ${i + 1}`;
    const naam = String(k && k.naam || '').trim();
    if (!naam) fouten.push(`${w}: naam ontbreekt`);
    const niveaus = (Array.isArray(k && k.niveaus) ? k.niveaus : []).map(n => ({ naam: String(n && n.naam || '').trim(), omschrijving: String(n && n.omschrijving || '').trim(), punten: Number(n && n.punten) }));
    if (niveaus.length < 2) fouten.push(`${w} ("${naam}"): minstens 2 niveaus nodig`);
    if (niveaus.some(n => !n.naam)) fouten.push(`${w} ("${naam}"): elk niveau heeft een naam nodig`);
    if (niveaus.some(n => !Number.isFinite(n.punten) || n.punten < 0)) fouten.push(`${w} ("${naam}"): punten moeten 0 of hoger zijn`);
    niveaus.sort((x, y) => y.punten - x.punten);
    return { naam, omschrijving: String(k && k.omschrijving || '').trim(), niveaus, punten: niveaus.length ? niveaus[0].punten : 0 };
  });
  if (fouten.length) throw new Fout(`Rubric niet gemaakt:\n- ${fouten.join('\n- ')}`);
  return uit;
}

function rubricTekst(o) {
  if (!Array.isArray(o.rubric) || !o.rubric.length) return ['Rubric: geen'];
  const st = o.rubric_settings || {};
  const r = ['', `Rubric: ${st.title || ''} (${st.points_possible ?? ''} punten${o.use_rubric_for_grading ? ', telt mee voor de beoordeling' : ''})`];
  for (const k of o.rubric) {
    r.push(`  - ${k.description} (${k.points} punten)${k.long_description ? `: ${k.long_description}` : ''}`);
    for (const n of k.ratings || []) r.push(`      ${n.points}: ${n.description}${n.long_description ? ` - ${n.long_description}` : ''}`);
  }
  return r;
}

function slaap(ms) { return new Promise(r => setTimeout(r, ms)); }

async function wachtOpKopie(nr, id, seconden) {
  let m;
  for (let i = 0; i <= seconden / 3; i++) {
    m = (await api('GET', `/courses/${nr}/content_migrations/${id}`)).json;
    if (['completed', 'failed'].includes(m.workflow_state)) break;
    await slaap(3000);
  }
  const tekst = { completed: 'klaar', failed: 'MISLUKT' }[m.workflow_state] || `loopt nog (${m.workflow_state}); controleer straks met canvas_kopie_status`;
  let meldingen = '';
  if (['completed', 'failed'].includes(m.workflow_state)) {
    const issues = await alles(`/courses/${nr}/content_migrations/${id}/migration_issues`);
    if (issues.length) meldingen = `\nMeldingen van Canvas:\n${issues.slice(0, 15).map(x => `- ${x.issue_type}: ${x.description}`).join('\n')}${issues.length > 15 ? `\n- en nog ${issues.length - 15}` : ''}`;
  }
  return { tekst, meldingen };
}

function vraagOmVerwijderen(wat, bevestigd) {
  if (bevestigd) return null;
  return `NIET UITGEVOERD: dit verwijdert ${wat}.\n\nVraag de gebruiker uitdrukkelijk of dit weg mag. Herstellen kan soms nog via Canvas ` +
    '(cursusadres + /undelete), maar reken daar niet op. Zegt de gebruiker ja, roep deze tool dan opnieuw aan met "bevestigd": true.';
}

async function zoekOpdracht(nr, naamOfId) {
  const lijst = await opdrachtenZonderQuiz(nr);
  return lijst.find(o => String(o.id) === String(naamOfId)) || lijst.find(o => gelijk(o.name, naamOfId)) || null;
}

const SLUG_NAAR_TYPE = { choice: 'meerkeuze', 'true-false': 'juist_onjuist', 'multi-answer': 'meerdere_antwoorden', 'rich-fill-blank': 'invullen', essay: 'open',
  categorization: 'indelen', matching: 'koppelen', ordering: 'sorteren' };
const KLASSIEK_NAAR_TYPE = { multiple_choice_question: 'meerkeuze', true_false_question: 'juist_onjuist', multiple_answers_question: 'meerdere_antwoorden',
  short_answer_question: 'invullen', essay_question: 'open', matching_question: 'koppelen' };

async function zoekToets(nr, titelOfId) {
  const q = (await alleQuizzen(nr)).find(x => String(x.id) === String(titelOfId)) || (await alleQuizzen(nr)).find(x => gelijk(x.title, titelOfId));
  if (!q) throw new Fout(`Toets "${titelOfId}" niet gevonden. Gebruik canvas_cursus_inhoud om de toetsen te zien.`);
  const datum = d => (d ? d : '-');
  if (q.nieuw) {
    const { json: z } = await api('GET', nq(nr, `/${q.id}`));
    const { json: o } = await api('GET', `/courses/${nr}/assignments/${q.id}`);
    const s = z.quiz_settings || {}, m = s.multiple_attempts || {};
    return { id: q.id, nieuw: true, titel: z.title, instellingen: [
      `Soort: ${z.grading_type === 'not_graded' ? 'oefentoets' : 'toets'}`, `Punten: ${z.points_possible ?? 0}`,
      `Pogingen: ${!m.multiple_attempts_enabled ? 1 : m.attempt_limit ? m.max_attempts : 'onbeperkt'}`,
      `Tijdslimiet: ${s.has_time_limit ? Math.round(s.session_time_limit_in_seconds / 60) + ' minuten' : 'geen'}`,
      `Antwoorden schudden: ${s.shuffle_answers ? 'ja' : 'nee'}`, `Deadline: ${datum(z.due_at)}`, `Beschikbaar vanaf: ${datum(z.unlock_at)}`,
      `Beschikbaar tot: ${datum(z.lock_at)}`, `Gepubliceerd: ${o.published ? 'ja' : 'nee'}`, `Link: ${o.html_url}`] };
  }
  const { json: z } = await api('GET', `/courses/${nr}/quizzes/${q.id}`);
  return { id: q.id, nieuw: false, titel: z.title, instellingen: [
    `Soort: ${z.quiz_type === 'practice_quiz' ? 'oefentoets' : 'toets'}`, `Punten: ${z.points_possible ?? 0}`,
    `Pogingen: ${z.allowed_attempts === -1 ? 'onbeperkt' : z.allowed_attempts}`, `Tijdslimiet: ${z.time_limit ? z.time_limit + ' minuten' : 'geen'}`,
    `Antwoorden schudden: ${z.shuffle_answers ? 'ja' : 'nee'}`, `Goede antwoorden tonen: ${z.show_correct_answers ? 'ja' : 'nee'}`,
    `Deadline: ${datum(z.due_at)}`, `Beschikbaar vanaf: ${datum(z.unlock_at)}`, `Beschikbaar tot: ${datum(z.lock_at)}`,
    `Gepubliceerd: ${z.published ? 'ja' : 'nee'}`, `Link: ${z.html_url}`] };
}

async function toetsVragenLezen(nr, t) {
  if (t.nieuw) {
    return (await alles(nq(nr, `/${t.id}/items`))).filter(i => i.entry_type === 'Item').sort((a, b) => a.position - b.position).map(i => {
      const e = i.entry, d = e.interaction_data || {}, slug = e.interaction_type_slug;
      const basis = { id: i.id, type: SLUG_NAAR_TYPE[slug] || slug, punten: i.points_possible, tekst: platteTekst(e.item_body) };
      if (slug === 'categorization') {
        const ds = d.distractors || {}, ingedeeld = new Set();
        const opties = (e.scoring_data.value || []).map(c => { (c.scoring_data.value || []).forEach(x => ingedeeld.add(x));
          return { tekst: `${platteTekst((d.categories || {})[c.id]?.item_body)}: ${(c.scoring_data.value || []).map(x => platteTekst(ds[x]?.item_body)).join(', ')}`, goed: true }; });
        Object.keys(ds).filter(x => !ingedeeld.has(x)).forEach(x => opties.push({ tekst: `afleider: ${platteTekst(ds[x].item_body)}`, goed: false }));
        return { ...basis, opties };
      }
      if (slug === 'matching') {
        const opties = (d.questions || []).map(q => ({ tekst: `${platteTekst(q.item_body)} → ${e.scoring_data.value[q.id]}`, goed: true }));
        ((e.scoring_data.edit_data || {}).distractors || []).forEach(x => opties.push({ tekst: `afleider: ${x}`, goed: false }));
        return { ...basis, opties };
      }
      if (slug === 'ordering') {
        const ch = d.choices || {};
        return { ...basis, opties: (e.scoring_data.value || []).map((x, n) => ({ tekst: `${n + 1}. ${platteTekst(ch[x]?.item_body)}`, goed: true })) };
      }
      const ch = d.choices || [];
      const goed = Array.isArray(e.scoring_data.value) ? e.scoring_data.value.map(x => (x && x.id) || x) : [e.scoring_data.value];
      let opties = ch.map(c => ({ tekst: platteTekst(c.item_body), goed: goed.includes(c.id) }));
      if (e.interaction_type_slug === 'true-false') opties = [{ tekst: 'Juist', goed: e.scoring_data.value === true }, { tekst: 'Onjuist', goed: e.scoring_data.value === false }];
      if (e.interaction_type_slug === 'rich-fill-blank') opties = ((e.scoring_data.value[0] || {}).scoring_data || {}).value?.map(x => ({ tekst: x, goed: true })) || [];
      return { id: i.id, type: SLUG_NAAR_TYPE[e.interaction_type_slug] || e.interaction_type_slug, punten: i.points_possible, tekst: platteTekst(e.item_body), opties };
    });
  }
  return (await alles(`/courses/${nr}/quizzes/${t.id}/questions`)).sort((a, b) => a.position - b.position).map(v => ({
    id: v.id, type: KLASSIEK_NAAR_TYPE[v.question_type] || v.question_type, punten: v.points_possible, tekst: platteTekst(v.question_text),
    opties: v.question_type === 'matching_question'
      ? [...(v.answers || []).map(o => ({ tekst: `${o.left} → ${o.right}`, goed: true })),
         ...String(v.matching_answer_incorrect_matches || '').split('\n').filter(Boolean).map(x => ({ tekst: `afleider: ${x}`, goed: false }))]
      : (v.answers || []).map(o => ({ tekst: o.text || platteTekst(o.html), goed: o.weight === 100 })) }));
}

function klassiekeVraag(v, los) {
  if (v.type === 'text_only_question') return { question_name: v.naam, question_text: casusKader({ titel: v.naam, html: v.tekst }, los), question_type: 'text_only_question', points_possible: 0, answers: [] };
  if (v.type === 'categorization' || v.type === 'ordering')
    throw new Fout(`Indeel- en sorteervragen kunnen alleen in New Quizzes, niet in een klassieke quiz. Maak de toets als New Quiz of zet de vraag als uitklapvraag op een pagina.`);
  if (v.type === 'matching_question') return {
    question_name: v.naam, question_text: los(v.tekst), question_type: 'matching_question', points_possible: v.punten,
    correct_comments_html: los(v.feedback_goed || ''), incorrect_comments_html: los(v.feedback_fout || ''), neutral_comments_html: los(v.feedback || ''),
    answers: v.paren.map(x => ({ answer_match_left: x.links, answer_match_right: x.rechts, answer_weight: 100 })),
    matching_answer_incorrect_matches: v.afleiders.join('\n'),
  };
  return {
    question_name: v.naam, question_text: los(v.tekst), question_type: v.type, points_possible: v.punten,
    correct_comments_html: los(v.feedback_goed || ''), incorrect_comments_html: los(v.feedback_fout || ''), neutral_comments_html: los(v.feedback || ''),
    answers: v.type === 'essay_question' ? [] : v.opties.map(o => ({
      answer_text: o.tekst, ...(o.html ? { answer_html: los(o.html), html: los(o.html) } : {}), answer_weight: o.goed ? 100 : 0,
      comments: platteTekst(o.feedback), comments_html: los(o.feedback || ''),
    })),
  };
}

async function werkPuntenBij(nr, t) {
  if (t.nieuw) {
    const items = await alles(nq(nr, `/${t.id}/items`));
    const punten = items.reduce((s, i) => s + (i.points_possible || 0), 0);
    await api('PATCH', nq(nr, `/${t.id}`), { quiz: { points_possible: punten } });
    return punten;
  }
  const { json: z } = await api('GET', `/courses/${nr}/quizzes/${t.id}`);
  const k = await rondQuizAf(nr, t.id, z.published);
  return k.points_possible;
}

// ------------------------------------------------------------------ toetsen: New Quizzes (standaard) of klassiek
const crypto = require('crypto');
function nq(nr, rest = '') { return `${instellingen().url}/api/quiz/v1/courses/${nr}/quizzes${rest}`; }
function escHtml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

async function alleQuizzen(nr) {
  // Klassieke quizzen en New Quizzes samen. New Quizzes zijn in Canvas ook opdrachten; id is het opdrachtnummer.
  const klassiek = (await alles(`/courses/${nr}/quizzes`)).map(q => ({ id: q.id, title: q.title, nieuw: false, vragen: q.question_count,
    punten: q.points_possible, oefen: q.quiz_type === 'practice_quiz', published: q.published }));
  let nieuw = [];
  try {
    nieuw = (await alles(nq(nr))).map(q => ({ id: q.id, title: q.title, nieuw: true, vragen: null, punten: q.points_possible,
      oefen: q.grading_type === 'not_graded', published: q.published }));
  } catch { /* New Quizzes niet beschikbaar */ }
  return [...nieuw, ...klassiek];
}

async function maakToets(nr, q, los, klassiek) {
  // Geeft { id, nieuw, opmerking } terug. Valt terug op klassiek als New Quizzes niet beschikbaar is.
  if (!klassiek) {
    const pogingen = q.pogingen ?? 1;
    const quiz_settings = {
      shuffle_answers: q.schudden === true,
      has_time_limit: !!q.tijdslimiet, session_time_limit_in_seconds: q.tijdslimiet ? q.tijdslimiet * 60 : null,
      multiple_attempts: pogingen === 1 ? { multiple_attempts_enabled: false }
        : { multiple_attempts_enabled: true, attempt_limit: pogingen !== -1, max_attempts: pogingen === -1 ? null : pogingen, score_to_keep: 'highest' },
    };
    if (q.antwoorden_tonen === false) quiz_settings.result_view_settings = { display_item_correct_answer: false };
    const quiz = { title: q.titel, instructions: los(q.html || ''), published: false,
      grading_type: q.soort === 'practice_quiz' ? 'not_graded' : 'points', quiz_settings };
    if (q.deadline) quiz.due_at = q.deadline;
    try {
      const { json } = await api('POST', nq(nr), { quiz });
      return { id: json.id, nieuw: true };
    } catch (e) {
      if (!(e instanceof Fout) || !/404|403|niet gevonden|geen toegang/i.test(e.message)) throw e;
      const k = await maakQuiz(nr, q, los);
      return { id: k.id, nieuw: false, opmerking: 'New Quizzes is niet beschikbaar in deze cursus; klassieke quiz gemaakt' };
    }
  }
  const k = await maakQuiz(nr, q, los);
  return { id: k.id, nieuw: false };
}

function nieuwItem(v, los, schudden) {
  const entry = { title: v.naam, item_body: los(v.tekst), calculator_type: 'none' };
  const feedback = {};
  if (v.feedback) feedback.neutral = los(v.feedback);
  if (v.feedback_goed) feedback.correct = los(v.feedback_goed);
  if (v.feedback_fout) feedback.incorrect = los(v.feedback_fout);
  const keuzes = () => v.opties.map((o, i) => ({ id: crypto.randomUUID(), position: i + 1, item_body: o.html ? los(o.html) : `<p>${escHtml(o.tekst)}</p>` }));
  const perAntwoord = ch => {
    const af = {};
    v.opties.forEach((o, i) => { if (o.feedback) af[ch[i].id] = los(o.feedback); });
    if (Object.keys(af).length) entry.answer_feedback = af;
  };
  const schud = { shuffle_rules: { choices: { to_lock: [], shuffled: schudden === true } } };
  if (v.type === 'multiple_choice_question') {
    const ch = keuzes();
    Object.assign(entry, { interaction_type_slug: 'choice', interaction_data: { choices: ch }, properties: { ...schud, vary_points_by_answer: false },
      scoring_data: { value: ch[v.opties.findIndex(o => o.goed)].id }, scoring_algorithm: 'Equivalence' });
    perAntwoord(ch);
  } else if (v.type === 'multiple_answers_question') {
    const ch = keuzes();
    Object.assign(entry, { interaction_type_slug: 'multi-answer', interaction_data: { choices: ch }, properties: schud,
      scoring_data: { value: ch.filter((c, i) => v.opties[i].goed).map(c => c.id) }, scoring_algorithm: 'AllOrNothing' });
    perAntwoord(ch);
  } else if (v.type === 'true_false_question') {
    const juist = v.opties[0].goed === true;
    Object.assign(entry, { interaction_type_slug: 'true-false', interaction_data: { true_choice: 'Juist', false_choice: 'Onjuist' },
      properties: {}, scoring_data: { value: juist }, scoring_algorithm: 'Equivalence' });
    // Feedback bij een juist/onjuist-optie wordt feedback bij goed of fout.
    const goedOptie = v.opties.find(o => o.goed), foutOptie = v.opties.find(o => !o.goed);
    if (!feedback.correct && goedOptie && goedOptie.feedback) feedback.correct = los(goedOptie.feedback);
    if (!feedback.incorrect && foutOptie && foutOptie.feedback) feedback.incorrect = los(foutOptie.feedback);
  } else if (v.type === 'short_answer_question') {
    const id = crypto.randomUUID();
    const antwoorden = [...new Set(v.opties.map(o => o.tekst))];
    Object.assign(entry, {
      item_body: `${los(v.tekst)}<p><span id="blank_${id}"></span></p>`,
      interaction_type_slug: 'rich-fill-blank',
      interaction_data: { blanks: [{ id, answer_type: 'openEntry' }], reuse_word_bank_choices: false },
      properties: { shuffle_rules: { blanks: { children: { [id]: { children: null } } } } },
      scoring_data: { value: [{ id, scoring_data: { value: antwoorden, blank_text: antwoorden[0] }, scoring_algorithm: 'TextInChoices' }],
        working_item_body: `${los(v.tekst)}<p>\`${antwoorden[0]}\`</p>` },
      scoring_algorithm: 'MultipleMethods',
    });
  } else if (v.type === 'essay_question') {
    Object.assign(entry, { interaction_type_slug: 'essay', interaction_data: { rce: true, essay: null, word_count: true, file_upload: false,
      spell_check: true, word_limit_enabled: false, word_limit_max: null, word_limit_min: null }, properties: {}, scoring_data: { value: '' }, scoring_algorithm: 'None' });
  } else if (v.type === 'categorization') {
    const cats = v.categorieen.map(c => ({ id: crypto.randomUUID(), naam: c.naam, items: c.items.map(t => ({ id: crypto.randomUUID(), t })) }));
    const alle = [...cats.flatMap(c => c.items), ...v.afleiders.map(t => ({ id: crypto.randomUUID(), t }))];
    Object.assign(entry, { interaction_type_slug: 'categorization',
      interaction_data: {
        categories: Object.fromEntries(cats.map(c => [c.id, { id: c.id, item_body: escHtml(c.naam) }])),
        distractors: Object.fromEntries(alle.map(x => [x.id, { id: x.id, item_body: escHtml(x.t) }])),
        category_order: cats.map(c => c.id),
      },
      properties: { shuffle_rules: { questions: { shuffled: false } } },
      scoring_data: { value: cats.map(c => ({ id: c.id, scoring_data: { value: c.items.map(x => x.id) }, scoring_algorithm: 'AllOrNothing' })), score_method: 'all_or_nothing' },
      scoring_algorithm: 'Categorization' });
  } else if (v.type === 'matching_question') {
    const vragen = v.paren.map(x => ({ id: crypto.randomUUID(), item_body: escHtml(x.links) }));
    const goed = [...new Set(v.paren.map(x => x.rechts))];
    Object.assign(entry, { interaction_type_slug: 'matching',
      interaction_data: { answers: [...goed, ...v.afleiders], questions: vragen },
      properties: { shuffle_rules: { questions: { shuffled: schudden === true } } },
      scoring_data: { value: Object.fromEntries(vragen.map((q, i) => [q.id, v.paren[i].rechts])),
        edit_data: { matches: vragen.map((q, i) => ({ answer_body: v.paren[i].rechts, question_id: q.id, question_body: v.paren[i].links })), distractors: v.afleiders } },
      scoring_algorithm: 'PartialDeep' });
  } else if (v.type === 'ordering') {
    const ch = v.volgorde.map(t => ({ id: crypto.randomUUID(), item_body: `<p>${escHtml(t)}</p>` }));
    const labels = !!(v.label_boven || v.label_onder);
    Object.assign(entry, { interaction_type_slug: 'ordering',
      interaction_data: { choices: Object.fromEntries(ch.map(c => [c.id, c])) },
      properties: { top_label: v.label_boven || '', bottom_label: v.label_onder || '', shuffle_rules: null, include_labels: labels, display_answers_paragraph: false },
      scoring_data: { value: ch.map(c => c.id) }, scoring_algorithm: 'DeepEquals' });
  } else throw new Fout(`Vraagtype ${v.type} kan niet in New Quizzes.`);
  if (Object.keys(feedback).length) entry.feedback = feedback;
  if (v.casus) {
    const k = casusKader(v.casus, los);
    entry.item_body = k + entry.item_body;
    if (entry.scoring_data && entry.scoring_data.working_item_body) entry.scoring_data.working_item_body = k + entry.scoring_data.working_item_body;
  }
  return entry;
}

function aantalVragen(vragen) { return vragen.filter(v => v.type !== 'text_only_question').length; }

async function toetsVragen(nr, t, vragen, los, schudden, start = 1) {
  if (!t.nieuw) return vragenToevoegen(nr, t.id, vragen, los);
  let pos = start;
  for (const v of vragen.filter(x => x.type !== 'text_only_question'))
    await api('POST', nq(nr, `/${t.id}/items`), { item: { position: pos++, points_possible: v.punten, entry_type: 'Item', entry: nieuwItem(v, los, schudden) } });
}

async function rondToetsAf(nr, t, vragen, publiceren) {
  if (!t.nieuw) {
    const k = await rondQuizAf(nr, t.id, publiceren);
    return { title: k.title, punten: k.points_possible, published: k.published, url: k.html_url, soort: 'klassieke quiz' };
  }
  const punten = vragen.reduce((s, v) => s + v.punten, 0);
  await api('PATCH', nq(nr, `/${t.id}`), { quiz: { points_possible: punten } });
  const { json: o } = await api('PUT', `/courses/${nr}/assignments/${t.id}`, { assignment: { published: publiceren === true } });
  return { title: o.name, punten: o.points_possible, published: o.published, url: o.html_url, soort: 'New Quiz' };
}

// ------------------------------------------------------------------ afbeeldingen en bestanden van deze computer
// In html mag <img src="..."> of <a href="..."> naar een bestand op deze computer wijzen (bijvoorbeeld
// /Users/jan/les/foto.png of C:\Users\jan\les\foto.png). De server uploadt dat bestand naar de cursus
// en zet de goede Canvas-link ervoor in de plaats.
const LOKAAL = /(<img\b[^>]*?\ssrc|<a\b[^>]*?\shref)\s*=\s*(["'])((?:file:\/\/|~\/|\/(?!\/|courses\/|api\/)|[A-Za-z]:[\\\/])[^"']*)\2/gi;

function lokaalNaarPad(v) {
  let p = v.replace(/&amp;/g, '&');
  if (p.startsWith('file://')) { p = decodeURIComponent(p.slice(7)); if (/^\/[A-Za-z]:[\\\/]/.test(p)) p = p.slice(1); }
  if (p.startsWith('~/')) p = path.join(process.env.HOME || process.env.USERPROFILE || '', p.slice(2));
  return path.resolve(p);
}

function zoekLokaleBestanden(h) {
  const uit = [];
  for (const m of String(h || '').matchAll(LOKAAL)) uit.push({ tag: m[1], waarde: m[3], pad: lokaalNaarPad(m[3]) });
  const mist = uit.filter(x => !fs.existsSync(x.pad) || !fs.statSync(x.pad).isFile()).map(x => x.pad);
  if (mist.length) throw new Fout(`Deze bestanden bestaan niet op deze computer:\n- ${[...new Set(mist)].join('\n- ')}`);
  return uit;
}

async function uploadLokaleBestanden(nr, h, map) {
  const gevonden = zoekLokaleBestanden(h);
  if (!gevonden.length) return { html: h, regels: [] };
  const klaar = {}, regels = [];
  for (const g of gevonden) {
    if (klaar[g.pad]) continue;
    const naam = path.basename(g.pad), grootte = fs.statSync(g.pad).size;
    const al = (await alles(`/courses/${nr}/files?search_term=${encodeURIComponent(naam.slice(0, 50))}`))
      .find(x => x.display_name === naam && x.size === grootte);
    klaar[g.pad] = al || await uploadNaarCursus(nr, g.pad, map);
    regels.push(`${al ? 'Stond er al' : 'Geüpload'}: ${klaar[g.pad].display_name}`);
  }
  const isLokaal = new RegExp(LOKAAL.source, 'i');
  const zonderAlt = (h.match(/<img\b[^>]*>/gi) || []).filter(t => isLokaal.test(t) && !/\salt\s*=\s*["'][^"']+["']/i.test(t)).length;
  const nieuw = h.replace(LOKAAL, (heel, tag, q, waarde) => {
    const f = klaar[lokaalNaarPad(waarde)];
    if (/^<img/i.test(tag)) {
      return `${tag}=${q}/courses/${nr}/files/${f.id}/preview${q}`;
    }
    return `${tag}=${q}/courses/${nr}/files/${f.id}/download?download_frd=1${q}`;
  });
  if (zonderAlt) regels.push(`Let op: ${zonderAlt} afbeelding(en) zonder alt-tekst. Voeg een korte beschrijving toe voor studenten met een schermlezer.`);
  return { html: nieuw, regels };
}

// ------------------------------------------------------------------ hulpfuncties voor opdrachten, quizzen en bestanden
function gelijk(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }

async function opdrachtenZonderQuiz(nr) {
  // Een toets is in Canvas ook een opdracht; die laten we hier weg.
  return (await alles(`/courses/${nr}/assignments`)).filter(o => !o.quiz_id && !o.is_quiz_lti_assignment && !(o.submission_types || []).includes('online_quiz'));
}

async function zetInModule(nr, module_id, item) {
  const items = await alles(`/courses/${nr}/modules/${encodeURIComponent(module_id)}/items`);
  if (items.some(i => i.type === item.type && i.content_id === item.content_id)) return '\nStond al in de module.';
  await api('POST', `/courses/${nr}/modules/${encodeURIComponent(module_id)}/items`, { module_item: { ...item, indent: 1 } });
  return '\nToegevoegd aan de module.';
}

function lokaalPad(p) {
  const pad = path.resolve(String(p || '').replace(/^~(?=\/|$)/, process.env.HOME || process.env.USERPROFILE || '~'));
  if (!fs.existsSync(pad) || !fs.statSync(pad).isFile()) throw new Fout(`Bestand niet gevonden: ${pad}`);
  return pad;
}

async function uploadNaarCursus(nr, pad, map, naam, vervangen) {
  naam = naam || path.basename(pad);
  const grootte = fs.statSync(pad).size;
  if (grootte > 500 * 1024 * 1024) throw new Fout(`${naam} is groter dan 500 MB. Link grote video's in plaats van ze te uploaden.`);
  const { json: pre } = await api('POST', `/courses/${nr}/files`, { name: naam, size: grootte, parent_folder_path: map || '', on_duplicate: vervangen ? 'overwrite' : 'rename' });
  if (!pre.upload_url) throw new Fout('Canvas gaf geen uploadadres terug.');
  const form = new FormData();
  for (const [k, v] of Object.entries(pre.upload_params || {})) form.append(k, String(v));
  form.append('file', new Blob([fs.readFileSync(pad)]), naam);
  const up = await fetch(pre.upload_url, { method: 'POST', body: form, redirect: 'manual' });
  let f = null;
  if (up.status >= 300 && up.status < 400 && up.headers.get('location')) f = (await api('GET', up.headers.get('location'))).json;
  else if (up.ok) { try { f = await up.json(); } catch { /* leeg */ } if (f && !f.id && f.location) f = (await api('GET', f.location)).json; }
  else throw new Fout(`Uploaden van ${naam} mislukt (${up.status}).`);
  if (!f || !f.id) throw new Fout(`Uploaden van ${naam} niet bevestigd door Canvas.`);
  return f;
}

function deadlineUtc(s, waar) {
  if (s === undefined || s === null || s === '') return null;
  const t = String(s).trim();
  if (/([zZ]|[+-]\d\d:?\d\d)$/.test(t)) {
    const d = new Date(t);
    if (isNaN(d)) throw new Fout(`${waar}: deadline "${t}" niet herkend.`);
    return d.toISOString();
  }
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!m) throw new Fout(`${waar}: deadline "${t}" niet herkend. Gebruik bijvoorbeeld "2027-01-15 17:00".`);
  const [, j, mo, d, h = '23', mi = '59'] = m;
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  for (const off of [1, 2]) {
    const utc = new Date(Date.UTC(+j, +mo - 1, +d, +h - off, +mi));
    if (fmt.format(utc) === `${h}:${mi}`) return utc.toISOString();
  }
  return new Date(Date.UTC(+j, +mo - 1, +d, +h - 1, +mi)).toISOString();
}

const INLEVER = { tekst: 'online_text_entry', tekstvak: 'online_text_entry', online_text_entry: 'online_text_entry',
  bestand: 'online_upload', upload: 'online_upload', online_upload: 'online_upload', url: 'online_url', website: 'online_url',
  online_url: 'online_url', papier: 'on_paper', op_papier: 'on_paper', on_paper: 'on_paper', geen: 'none', none: 'none' };

function inlevervormen(lijst, waar) {
  if (typeof lijst === 'string') lijst = lijst.split(',');
  const uit = [];
  for (const v of lijst) {
    const s = INLEVER[String(v).trim().toLowerCase()];
    if (!s) throw new Fout(`${waar}: onbekende inlevervorm "${v}". Kies uit tekst, bestand, url, papier of geen.`);
    if (!uit.includes(s)) uit.push(s);
  }
  if (!uit.length) throw new Fout(`${waar}: geef minstens één inlevervorm.`);
  if (uit.length > 1 && uit.some(s => s === 'none' || s === 'on_paper')) throw new Fout(`${waar}: papier en geen kun je niet combineren met een andere inlevervorm.`);
  return uit;
}

const VRAAGTYPES = { meerkeuze: 'multiple_choice_question', juist_onjuist: 'true_false_question',
  meerdere_antwoorden: 'multiple_answers_question', invullen: 'short_answer_question', open: 'essay_question',
  indelen: 'categorization', koppelen: 'matching_question', sorteren: 'ordering' };

function alsHtml(s) {
  s = String(s ?? '').trim();
  if (!s) return '';
  return s.includes('<') ? s : `<p>${s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`;
}
function platteTekst(h) { return String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }

function zetVragenOm(vragen, waar, binnenCasus) {
  if (!Array.isArray(vragen) || !vragen.length) throw new Fout(`${waar}: heeft geen vragen.`);
  const fouten = [];
  const uit = vragen.map((v, i) => {
    const vw = `vraag ${i + 1}`;
    if (v && v.type === 'casus') {
      if (binnenCasus) { fouten.push(`${vw}: een casus kan niet in een casus`); return null; }
      if (!platteTekst(v.tekst)) { fouten.push(`${vw}: casus heeft "tekst" nodig: de casustekst`); return null; }
      let sub;
      try { sub = zetVragenOm(v.vragen, `casus (${vw})`, true); } catch (e) { fouten.push(e.message.replace(/\n/g, ' ')); return null; }
      const naam = v.titel || `Casus ${i + 1}`;
      const casus = { titel: naam, html: alsHtml(v.tekst) };
      return [{ naam, type: 'text_only_question', tekst: casus.html, punten: 0, opties: [] }, ...sub.map(x => ({ ...x, casus }))];
    }
    const type = VRAAGTYPES[v.type];
    if (!type) { fouten.push(`${vw}: vraagtype "${v.type}" kan niet. Kies uit ${Object.keys(VRAAGTYPES).join(', ')}. Hotspotvragen blijven een pagina.`); return null; }
    if (!platteTekst(v.tekst)) fouten.push(`${vw}: vraagtekst ontbreekt`);
    const punten = v.punten ?? 1;
    if (!(punten > 0)) fouten.push(`${vw}: punten moeten groter zijn dan 0`);
    let opties = [], extra = {};
    if (v.type === 'juist_onjuist') {
      if (typeof v.antwoord !== 'boolean') fouten.push(`${vw}: juist_onjuist heeft "antwoord": true of false`);
      opties = [{ tekst: 'Juist', goed: v.antwoord === true, feedback: v.feedback_juist || '' }, { tekst: 'Onjuist', goed: v.antwoord === false, feedback: v.feedback_onjuist || '' }];
    } else if (v.type === 'invullen') {
      const a = typeof v.antwoorden === 'string' ? [v.antwoorden] : v.antwoorden;
      if (!Array.isArray(a) || !a.length || a.some(x => !String(x).trim())) fouten.push(`${vw}: invullen heeft "antwoorden": een lijst met goede antwoorden`);
      else opties = a.map(x => ({ tekst: String(x).trim(), goed: true }));
    } else if (v.type === 'indelen' || v.type === 'koppelen' || v.type === 'sorteren') {
      const tekstLijst = (l, naam) => {
        if (l === undefined || l === null) return [];
        if (!Array.isArray(l)) { fouten.push(`${vw}: "${naam}" moet een lijst zijn`); return []; }
        const t = l.map(x => String(x ?? '').trim());
        if (t.some(x => !x)) fouten.push(`${vw}: "${naam}" bevat een lege tekst`);
        return t;
      };
      const uniek = (l, wat) => { if (new Set(l.map(x => x.toLowerCase())).size !== l.length) fouten.push(`${vw}: ${wat} komen dubbel voor`); };
      const afleiders = tekstLijst(v.afleiders, 'afleiders');
      if (v.type === 'indelen') {
        if (!Array.isArray(v.categorieen) || v.categorieen.length < 2) fouten.push(`${vw}: indelen heeft "categorieen" nodig: minstens 2, elk met een naam en items`);
        else {
          const cats = v.categorieen.map((c, j) => ({ naam: String(c && c.naam || '').trim(), items: tekstLijst(c && c.items, `categorieen[${j + 1}].items`) }));
          if (cats.some(c => !c.naam)) fouten.push(`${vw}: elke categorie heeft een naam nodig`);
          if (cats.some(c => !c.items.length)) fouten.push(`${vw}: elke categorie heeft minstens één item nodig`);
          uniek(cats.map(c => c.naam), 'categorienamen');
          uniek([...cats.flatMap(c => c.items), ...afleiders], 'items (ook afleiders)');
          extra = { categorieen: cats, afleiders };
        }
      } else if (v.type === 'koppelen') {
        if (!Array.isArray(v.paren) || v.paren.length < 2) fouten.push(`${vw}: koppelen heeft "paren" nodig: minstens 2, elk met links en rechts`);
        else {
          const paren = v.paren.map(x => ({ links: String(x && x.links || '').trim(), rechts: String(x && x.rechts || '').trim() }));
          if (paren.some(x => !x.links || !x.rechts)) fouten.push(`${vw}: elk paar heeft "links" en "rechts" nodig`);
          uniek(paren.map(x => x.links), 'linker items');
          const rechts = [...new Set(paren.map(x => x.rechts))];
          if (afleiders.some(x => rechts.some(r => r.toLowerCase() === x.toLowerCase()))) fouten.push(`${vw}: een afleider is ook een goed antwoord`);
          uniek(afleiders, 'afleiders');
          extra = { paren, afleiders };
        }
      } else {
        const volgorde = tekstLijst(v.volgorde, 'volgorde');
        if (volgorde.length < 2) fouten.push(`${vw}: sorteren heeft "volgorde" nodig: minstens 2 items in de goede volgorde`);
        uniek(volgorde, 'items in de volgorde');
        extra = { volgorde, label_boven: String(v.label_boven || '').trim(), label_onder: String(v.label_onder || '').trim() };
      }
    } else if (v.type !== 'open') {
      if (!Array.isArray(v.opties) || v.opties.length < 2) fouten.push(`${vw}: minstens 2 antwoordopties nodig`);
      else {
        const goed = v.opties.filter(o => o.goed === true).length;
        if (v.type === 'meerkeuze' && goed !== 1) fouten.push(`${vw}: precies één optie moet "goed": true hebben (nu ${goed})`);
        if (v.type === 'meerdere_antwoorden' && goed < 1) fouten.push(`${vw}: minstens één optie moet "goed": true hebben`);
        const t = v.opties.map(o => platteTekst(alsHtml(o.tekst)).toLowerCase());
        if (t.some(x => !x)) fouten.push(`${vw}: een antwoordoptie heeft geen tekst`);
        if (new Set(t).size !== t.length) fouten.push(`${vw}: twee antwoordopties zijn gelijk`);
        opties = v.opties.map(o => ({ tekst: platteTekst(alsHtml(o.tekst)), html: String(o.tekst || '').includes('<') ? o.tekst : '', goed: o.goed === true, feedback: alsHtml(o.feedback) }));
      }
    }
    return { naam: v.titel || `Vraag ${i + 1}`, type, tekst: alsHtml(v.tekst), punten, opties, ...extra,
      feedback_goed: alsHtml(v.feedback_goed), feedback_fout: alsHtml(v.feedback_fout), feedback: alsHtml(v.feedback) };
  });
  if (fouten.length) throw new Fout(`${waar} niet gemaakt:\n- ${fouten.join('\n- ')}`);
  return uit.flat();
}

function casusKader(c, los) {
  return `<div style="border: 1px solid #E2E8F0; border-left: 4px solid #2B6CB0; background: #F5F7FA; padding: 12px 16px; border-radius: 6px; margin-bottom: 12px;">` +
    `<p style="margin: 0 0 6px; font-weight: bold; color: #1F3A5F;">${escHtml(c.titel)}</p>${los(c.html)}</div>`;
}

async function maakQuiz(nr, q, los) {
  const quiz = { title: q.titel, description: los(q.html || ''), quiz_type: q.soort, allowed_attempts: q.pogingen ?? 1,
    shuffle_answers: q.schudden === true, show_correct_answers: q.antwoorden_tonen !== false, published: false };
  if (q.tijdslimiet) quiz.time_limit = q.tijdslimiet;
  if (q.deadline) quiz.due_at = q.deadline;
  return (await api('POST', `/courses/${nr}/quizzes`, { quiz })).json;
}

async function vragenToevoegen(nr, quiz_id, vragen, los) {
  for (const v of vragen) await api('POST', `/courses/${nr}/quizzes/${quiz_id}/questions`, { question: klassiekeVraag(v, los) });
}

async function rondQuizAf(nr, quiz_id, publiceren) {
  // Opslaan na de vragen laat Canvas het totaal aantal punten opnieuw berekenen.
  return (await api('PUT', `/courses/${nr}/quizzes/${quiz_id}`, { quiz: { published: publiceren === true, notify_of_update: false } })).json;
}

function heeftRefs(h) { return /\$(WIKI_REFERENCE|CANVAS_OBJECT_REFERENCE|IMS-CC-FILEBASE)\$/.test(h || ''); }

function vervangRefs(h, nr, kaart, bestandKaart) {
  if (!h) return h || '';
  return h
    .replace(/\$WIKI_REFERENCE\$\/pages\/(g[0-9a-f]{32})/g, (m, g) => (kaart[g] && kaart[g].url ? `/courses/${nr}/pages/${kaart[g].url}` : m))
    .replace(/\$CANVAS_OBJECT_REFERENCE\$\/(assignments|quizzes)\/(g[0-9a-f]{32})/g, (m, s, g) => (kaart[g] && kaart[g].id ? `/courses/${nr}/${kaart[g].nieuw ? 'assignments' : s}/${kaart[g].id}` : m))
    .replace(/(src|href)="\$IMS-CC-FILEBASE\$\/([^"?]*)(\?canvas_download=1)?"/g, (m, attr, p) => {
      const f = bestandKaart[decodeURIComponent(p)];
      if (!f) return m;
      return attr === 'src' ? `src="/courses/${nr}/files/${f.id}/preview"` : `href="/courses/${nr}/files/${f.id}/download?download_frd=1"`;
    });
}

// ------------------------------------------------------------------ MCP over stdio
function stuur(bericht) { process.stdout.write(JSON.stringify(bericht) + '\n'); }

async function verwerk(v) {
  const { id, method, params } = v;
  const antwoord = result => id !== undefined && stuur({ jsonrpc: '2.0', id, result });
  const fout = (code, message) => id !== undefined && stuur({ jsonrpc: '2.0', id, error: { code, message } });
  try {
    if (method === 'initialize') {
      const gevraagd = params && params.protocolVersion;
      return antwoord({
        protocolVersion: PROTOCOLLEN.includes(gevraagd) ? gevraagd : PROTOCOLLEN[0],
        capabilities: { tools: {} },
        serverInfo: { name: NAAM, version: VERSIE },
        instructions: [
          'Zet lesmateriaal direct in Canvas met het Canvas-token van de gebruiker.',
          'WERKWIJZE. 1) Vraag kort wat de gebruiker wil maken (een pagina, een les, een lessenreeks of een cursus) en in welke cursus: een link, een naam, of toon canvas_cursussen. ' +
          'Raad een sandbox of cursus zonder studenten aan. 2) Lees het lesmateriaal en kijk met canvas_cursus_inhoud wat er al staat. ' +
          '3) Stel een indeling voor: modules met pagina\'s, opdrachten en toetsen. Laat die zien en wacht op akkoord. ' +
          '4) Maak het per module: canvas_module_maken, dan canvas_pagina_opslaan, canvas_opdracht_opslaan, canvas_quiz_maken en canvas_bestand_uploaden, telkens met module_id, in de volgorde van de module. ' +
          '5) Geef aan het eind de link naar de modules en zeg wat er niet gepubliceerd is.',
          'INHOUD. Neem tekst uit het lesmateriaal trouw over; ordenen en opmaken mag. Verzin geen feiten en geen goede antwoorden; vraag het na als iets ontbreekt.',
          'OPMAAK. De gebruiker bepaalt de opmaak: volg altijd wat die vraagt (kleuren, huisstijl, kaders, lettergrootte, indeling). Vraagt de gebruiker niets, ' +
          'gebruik dan een rustige, nette opmaak: duidelijke koppen, korte alinea\'s, kaders met afgeronde hoeken voor tips en opdrachten, <details><summary> voor antwoorden ' +
          'die studenten eerst zelf moeten bedenken, en kleuren koppen #1F3A5F, accent #2B6CB0, lichte achtergrond #F5F7FA, randen #E2E8F0. ' +
          'Canvas verwijdert <style>, <script> en klassen: werk altijd met eenvoudige HTML en inline stijlen.',
          'LEERUITKOMSTEN. Elke leeruitkomst heeft drie delen: gedrag (een waarneembaar handelingswerkwoord in de hij-vorm, vooraan), inhoud (wat) en context (hoe, kader of voorwaarde). ' +
          'Voorbeeld: "Behandelt brandwondenslachtoffers volgens de EHBO-richtlijnen." Niet beginnen met "De student kan"; geen kent, weet, begrijpt of is zich bewust van.',
          'AFBEELDINGEN. Haal afbeeldingen uit het lesmateriaal (bijvoorbeeld met pdfimages of door een stuk van een PDF-pagina als afbeelding op te slaan) en bewaar ze als bestand op deze computer. ' +
          'Zet in de HTML het volledige pad in src, met een korte alt-tekst: <img src="/pad/naar/foto.png" alt="..." style="max-width: 100%; height: auto;">. De server uploadt ze naar de cursus en vult de link in.',
          'TOETSEN worden New Quizzes. Vraagtypes: meerkeuze, juist/onjuist, meerdere antwoorden, invullen, open, indelen (items naar categorieën slepen), koppelen (paren maken) sorteren (op volgorde zetten) en casus (een casustekst met meerdere vragen erbij; in New Quizzes staat de casus boven elke vraag, want Canvas laat geen los stimulusblok maken via de koppeling). Wil je dat studenten meteen kunnen oefenen, maak dan een oefentoets met meerdere pogingen. Hotspotvragen kunnen niet; zet die als uitklapvraag op een pagina.',
          'TEMPLATE. Vul je een pagina van de cursustemplate in (zoals Leeruitkomsten of Planning), lees die dan eerst met canvas_pagina_lezen en vervang alleen de voorbeeldtekst; laat menu en opmaak staan.',
          'AANPASSEN. Bestaande pagina\'s, opdrachten, toetsen (instellingen en losse vragen), modules, module-items, bestanden, discussies en de syllabus kun je wijzigen. ' +
          'MODULEVOORWAARDEN stel je in met canvas_module_wijzigen (op volgorde, vereiste modules, open vanaf) en per item met canvas_module_item_wijzigen (bekijken, bijdragen, inleveren, minimumscore, afvinken). ' +
          'KOPIËREN tussen cursussen met canvas_inhoud_kopieren (modules, pagina\'s, opdrachten, toetsen, bestanden, discussies of alles). LINKS controleer je met canvas_links_controleren en herstel je met canvas_link_vervangen. ' +
          'CURSUSINSTELLINGEN (naam, startpagina, menu) met canvas_cursus_instellingen. OPDRACHTGROEPEN en weging met canvas_opdrachtgroepen en canvas_opdrachtgroep_opslaan. ' +
          'RUBRICS maak je met canvas_rubric_maken bij een opdracht: per criterium niveaus met punten. Verzin geen beoordelingscriteria; gebruik wat de docent of het lesmateriaal geeft en laat het voorstel eerst zien. ' +
          'Lees eerst wat er staat (canvas_cursus_inhoud, canvas_pagina_lezen, canvas_opdracht_lezen, canvas_toets_lezen, canvas_bestanden) en verander alleen wat de gebruiker vraagt.',
          'VERWIJDEREN gebeurt alleen na uitdrukkelijk akkoord: noem precies wat er weggaat en wacht op een duidelijk ja, ook in een cursus zonder studenten.',
          'PRIVACY. Deze koppeling kan geen studentgegevens, inleveringen, cijfers, berichten of discussiebijdragen lezen; dat blokkeert de server zelf. Vraagt de gebruiker daarom, leg dat uit. ' +
          'VEILIGHEID. Geeft een tool NIET UITGEVOERD, vraag de gebruiker dan om akkoord en roep pas daarna opnieuw aan met bevestigd: true. Nieuwe inhoud is standaard niet gepubliceerd. ' +
          'Laat de docent elke toets één keer maken in Studentweergave.',
          'Is er een bouwplan.json (van de skill canvas-cursus-zip), gebruik dan canvas_bouwplan_uitvoeren.',
        ].join('\n\n'),
      });
    }
    if (method === 'ping') return antwoord({});
    if (method === 'tools/list') {
      return antwoord({ tools: TOOLS.map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, ...(annotations ? { annotations } : {}) })) });
    }
    if (method === 'tools/call') {
      const tool = TOOLS.find(t => t.name === (params && params.name));
      if (!tool) return fout(-32602, `Onbekende tool: ${params && params.name}`);
      try {
        const tekst = await tool.run((params && params.arguments) || {});
        return antwoord({ content: [{ type: 'text', text: tekst }] });
      } catch (e) {
        const melding = e instanceof Fout ? e.message : `Onverwachte fout: ${e.message}`;
        return antwoord({ content: [{ type: 'text', text: melding }], isError: true });
      }
    }
    if (method && method.startsWith('notifications/')) return;
    return fout(-32601, `Onbekende methode: ${method}`);
  } catch (e) {
    return fout(-32603, e.message);
  }
}

const rl = readline.createInterface({ input: process.stdin });
// Verzoeken een voor een afhandelen, zodat schrijfacties nooit door elkaar lopen.
let rij = Promise.resolve();
rl.on('line', regel => {
  if (!regel.trim()) return;
  let v;
  try { v = JSON.parse(regel); } catch { return stuur({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Ongeldige JSON' } }); }
  rij = rij.then(() => verwerk(v));
});
rl.on('close', () => { rij.then(() => process.exit(0)); });
