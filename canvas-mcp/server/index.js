#!/usr/bin/env node
/*
 * Canvas MCP-server: zet lesmateriaal direct in Canvas.
 *
 * Werkt met je eigen Canvas-token: je komt alleen bij de cursussen waar jij docent bent.
 * Bewust beperkt: cursusinhoud lezen, maken en bijwerken, en een zip van de skill canvas-cursus-zip importeren.
 * Geen berichten, cijfers, studentgegevens of verwijderen.
 *
 * Instellingen (omgevingsvariabelen):
 *   CANVAS_URL    optioneel; standaard https://summacollege.instructure.com
 *   CANVAS_TOKEN  je eigen toegangstoken (Canvas > Account > Instellingen > Nieuw toegangstoken)
 *
 * Geen extra pakketten nodig: alleen Node 18 of nieuwer.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const NAAM = 'canvas-mcp';
const VERSIE = '0.1.0';
const STANDAARD_URL = 'https://summacollege.instructure.com';  // te wijzigen met CANVAS_URL
const PROTOCOLLEN = ['2025-06-18', '2025-03-26', '2024-11-05'];

// ------------------------------------------------------------------ instellingen
function instellingen() {
  let url = (process.env.CANVAS_URL || STANDAARD_URL).trim().replace(/\/+$/, '');
  const token = (process.env.CANVAS_TOKEN || '').trim();
  if (url && !/^https?:\/\//.test(url)) url = 'https://' + url;
  url = url.replace(/\/api\/v1$/, '');
  if (!url || !token) throw new Fout('Er is nog geen Canvas-token ingesteld. Vul bij de installatie je toegangstoken in.');
  if (!url.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url))
    throw new Fout('Het Canvas-adres moet met https:// beginnen.');
  return { url, token };
}

class Fout extends Error {}

// ------------------------------------------------------------------ Canvas-API
async function api(methode, pad, data, opties = {}) {
  const { url, token } = instellingen();
  const adres = pad.startsWith('http') ? pad : `${url}/api/v1${pad}`;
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

// ------------------------------------------------------------------ tools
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
    description: 'Toont wat er in een cursus staat: de modules met hun items en alle pagina\'s. Gebruik dit voordat je iets toevoegt, zodat je niets dubbel maakt en weet welke pagina\'s van een template je kunt invullen.',
    inputSchema: { type: 'object', required: ['cursus'], properties: { cursus: { type: 'string', description: 'Cursusnummer of link naar de cursus.' } } },
    annotations: { readOnlyHint: true },
    async run({ cursus: id }) {
      const c = await cursus(id);
      const modules = await alles(`/courses/${c.id}/modules?include[]=items`);
      const paginas = await alles(`/courses/${c.id}/pages?sort=title`);
      const r = [`Cursus ${c.id}: ${c.name} (${c.total_students} studenten)`, '', 'MODULES'];
      if (!modules.length) r.push('  (geen modules)');
      for (const m of modules) {
        r.push(`  [${m.id}] ${m.name}${m.published ? '' : ' (niet gepubliceerd)'}`);
        for (const it of m.items || []) r.push(`      - ${it.type}: ${it.title}${it.page_url ? ` (pagina: ${it.page_url})` : ''}`);
      }
      r.push('', 'PAGINA\'S');
      if (!paginas.length) r.push('  (geen pagina\'s)');
      for (const p of paginas) r.push(`  ${p.title}  (adres: ${p.url}${p.front_page ? ', voorpagina' : ''}${p.published ? '' : ', niet gepubliceerd'})`);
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
        html: { type: 'string', description: 'De inhoud als HTML. Gebruik inline stijlen; Canvas verwijdert <style>, <script> en klassen.' },
        gepubliceerd: { type: 'boolean', description: 'Standaard false: de docent publiceert zelf na controle.' },
        voorpagina: { type: 'boolean', description: 'Maak dit de startpagina van de cursus.' },
        module_id: { type: 'string', description: 'Optioneel: zet de pagina ook in deze module (alleen bij een nieuwe pagina, of als hij er nog niet in staat).' },
        bevestigd: { type: 'boolean', description: 'Alleen true als de gebruiker akkoord gaf na de melding van deze tool.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const bestaand = await zoekPagina(c.id, a.titel);
      const wat = bestaand
        ? `- pagina "${bestaand.title}" in "${c.name}" overschrijven (oude versie blijft in Paginageschiedenis)`
        : `- nieuwe pagina "${a.titel}" maken in "${c.name}"`;
      const stop = await controleer(c, wat + (a.module_id ? `\n- de pagina in module ${a.module_id} zetten` : ''), a.bevestigd,
        bestaand ? `de pagina "${bestaand.title}" bestaat al en wordt overschreven` : null);
      if (stop) return stop;
      const wiki_page = { title: a.titel, body: a.html };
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
      return `${bestaand ? 'Bijgewerkt' : 'Gemaakt'}: ${p.title} (${p.published ? 'gepubliceerd' : 'niet gepubliceerd'})\n${paginaAdres(c, p)}${extra}`;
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
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const bestaand = (await alles(`/courses/${c.id}/modules`)).find(m => m.name.trim().toLowerCase() === a.naam.trim().toLowerCase());
      if (bestaand) return `Er is al een module "${bestaand.name}" (id ${bestaand.id}). Gebruik die, of kies een andere naam.`;
      const stop = await controleer(c, `- nieuwe module "${a.naam}" maken in "${c.name}" (niet gepubliceerd)`, a.bevestigd);
      if (stop) return stop;
      const module = { name: a.naam };
      if (a.positie) module.position = a.positie;
      const { json: m } = await api('POST', `/courses/${c.id}/modules`, { module });
      return `Module gemaakt: ${m.name} (id ${m.id}, niet gepubliceerd)`;
    },
  },
  {
    name: 'canvas_module_item_toevoegen',
    description: 'Voegt een item toe aan een module: een bestaande pagina, een externe link of een tussenkop. Schrijven in een cursus met studenten gebeurt pas met "bevestigd": true.',
    inputSchema: {
      type: 'object', required: ['cursus', 'module_id', 'soort', 'titel'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        module_id: { type: 'string', description: 'Id van de module (zie canvas_cursus_inhoud).' },
        soort: { type: 'string', enum: ['pagina', 'link', 'kop'], description: 'pagina: een bestaande pagina; link: een externe website; kop: een tussenkop.' },
        titel: { type: 'string', description: 'Titel van het item. Bij soort pagina: de titel of het adres van de pagina.' },
        url: { type: 'string', description: 'Alleen bij soort link: het https-adres.' },
        inspringen: { type: 'integer', minimum: 0, maximum: 3 },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const c = await cursus(a.cursus);
      const item = { title: a.titel, indent: a.inspringen ?? (a.soort === 'kop' ? 0 : 1) };
      if (a.soort === 'pagina') {
        const p = await zoekPagina(c.id, a.titel);
        if (!p) return `Pagina "${a.titel}" niet gevonden. Maak hem eerst met canvas_pagina_opslaan.`;
        Object.assign(item, { type: 'Page', page_url: p.url, title: p.title });
      } else if (a.soort === 'link') {
        if (!/^https?:\/\//.test(a.url || '')) return 'Geef bij een link een url die met https:// begint.';
        Object.assign(item, { type: 'ExternalUrl', external_url: a.url, new_tab: true });
      } else if (a.soort === 'kop') {
        item.type = 'SubHeader';
      } else return 'Soort moet pagina, link of kop zijn.';
      const stop = await controleer(c, `- ${a.soort} "${item.title}" toevoegen aan module ${a.module_id} in "${c.name}"`, a.bevestigd);
      if (stop) return stop;
      const { json: i } = await api('POST', `/courses/${c.id}/modules/${encodeURIComponent(a.module_id)}/items`, { module_item: item });
      return `Toegevoegd: ${i.type} "${i.title}" in module ${a.module_id}`;
    },
  },
  {
    name: 'canvas_zip_importeren',
    description: 'Importeert een zip die de skill canvas-cursus-zip heeft gemaakt (Canvas-cursusexportpakket) in een cursus, met alle inhoud. Gebruik bij voorkeur een lege testcursus. In een cursus met studenten gebeurt het pas met "bevestigd": true. De import loopt daarna verder in Canvas; volg hem met canvas_import_status.',
    inputSchema: {
      type: 'object', required: ['cursus', 'zip_pad'],
      properties: {
        cursus: { type: 'string', description: 'Cursusnummer of link.' },
        zip_pad: { type: 'string', description: 'Volledig pad naar het zip-bestand op deze computer.' },
        new_quizzes: { type: 'boolean', description: 'true: zet quizzen om naar New Quizzes (als de school dat toestaat). Standaard false: klassieke quizzen.' },
        bevestigd: { type: 'boolean', description: 'Alleen true na akkoord van de gebruiker.' },
      },
    },
    async run(a) {
      const pad = path.resolve(String(a.zip_pad).replace(/^~(?=\/|$)/, process.env.HOME || process.env.USERPROFILE || '~'));
      if (!fs.existsSync(pad) || !fs.statSync(pad).isFile()) return `Bestand niet gevonden: ${pad}`;
      if (!/\.(zip|imscc)$/i.test(pad)) return 'Kies een .zip- of .imscc-bestand.';
      const grootte = fs.statSync(pad).size;
      if (grootte > 500 * 1024 * 1024) return 'Het bestand is groter dan 500 MB. Maak het kleiner, bijvoorbeeld door video\'s te linken.';
      const c = await cursus(a.cursus);
      const stop = await controleer(c, `- alle inhoud uit "${path.basename(pad)}" importeren in "${c.name}". Bestaande inhoud blijft staan; pagina's met dezelfde naam kunnen dubbel komen.`, a.bevestigd);
      if (stop) return stop;
      const body = {
        migration_type: 'canvas_cartridge_importer',
        pre_attachment: { name: path.basename(pad), size: grootte },
        settings: { import_quizzes_next: a.new_quizzes === true },
      };
      const { json: mig } = await api('POST', `/courses/${c.id}/content_migrations`, body);
      const pre = mig.pre_attachment || {};
      if (!pre.upload_url) throw new Fout('Canvas gaf geen uploadadres terug: ' + (pre.message || 'onbekende reden'));
      const form = new FormData();
      for (const [k, v] of Object.entries(pre.upload_params || {})) form.append(k, String(v));
      form.append('file', new Blob([fs.readFileSync(pad)], { type: 'application/zip' }), path.basename(pad));
      const up = await fetch(pre.upload_url, { method: 'POST', body: form, redirect: 'manual' });
      if (up.status >= 300 && up.status < 400 && up.headers.get('location')) {
        await api('GET', up.headers.get('location'));
      } else if (!up.ok) {
        throw new Fout(`Uploaden mislukt (${up.status}).`);
      }
      return `Upload klaar. De import loopt nu in Canvas (import-id ${mig.id}).\n` +
        `Volg hem met canvas_import_status, of kijk in Canvas bij Instellingen > Cursusinhoud importeren.\n` +
        `${instellingen().url}/courses/${c.id}/content_migrations`;
    },
  },
  {
    name: 'canvas_import_status',
    description: 'Laat zien hoe ver een import is en welke problemen Canvas meldt. Zonder import_id toont het de laatste imports van de cursus.',
    inputSchema: {
      type: 'object', required: ['cursus'],
      properties: { cursus: { type: 'string', description: 'Cursusnummer of link.' }, import_id: { type: 'string' } },
    },
    annotations: { readOnlyHint: true },
    async run({ cursus: id, import_id }) {
      const nr = cursusnummer(id);
      const STATUS = { pre_processing: 'bezig met uploaden', pre_processed: 'geüpload', queued: 'in de wachtrij', running: 'bezig',
        completed: 'klaar', failed: 'mislukt', waiting_for_select: 'wacht op keuze van inhoud in Canvas' };
      const regel = m => `Import ${m.id}: ${STATUS[m.workflow_state] || m.workflow_state}` +
        `${m.started_at ? `, gestart ${m.started_at}` : ''}${m.finished_at ? `, klaar ${m.finished_at}` : ''}`;
      if (!import_id) {
        const lijst = (await alles(`/courses/${nr}/content_migrations`)).slice(-5).reverse();
        return lijst.length ? lijst.map(regel).join('\n') : 'Nog geen imports in deze cursus.';
      }
      const { json: m } = await api('GET', `/courses/${nr}/content_migrations/${encodeURIComponent(import_id)}`);
      const r = [regel(m)];
      if (m.progress_url) {
        try { const { json: p } = await api('GET', m.progress_url); if (p && p.completion != null) r.push(`Voortgang: ${Math.round(p.completion)}%`); } catch { /* niet belangrijk */ }
      }
      if (m.migration_issues_count) {
        const issues = await alles(`/courses/${nr}/content_migrations/${encodeURIComponent(import_id)}/migration_issues`);
        r.push(`Meldingen van Canvas (${issues.length}):`, ...issues.slice(0, 20).map(i => `- ${i.issue_type}: ${i.description}`));
      }
      return r.join('\n');
    },
  },
];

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
        instructions: 'Zet lesmateriaal direct in Canvas met het token van de gebruiker. Begin met canvas_cursussen en canvas_cursus_inhoud. ' +
          'Werk bij voorkeur in een testcursus zonder studenten. Geeft een tool NIET UITGEVOERD, vraag de gebruiker dan om akkoord en ' +
          'roep pas daarna opnieuw aan met bevestigd: true. Nieuwe pagina\'s en modules zijn standaard niet gepubliceerd.',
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
