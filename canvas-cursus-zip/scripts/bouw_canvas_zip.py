#!/usr/bin/env python3
"""
Bouwt een Canvas-importbestand (Common Cartridge, Canvas-variant) uit een cursusplan.

Gebruik:
    python3 bouw_canvas_zip.py cursusplan.json [uitvoer.zip] [--voorbeeld map]
    python3 bouw_canvas_zip.py cursusplan.json --api bouwplan.json [--voorbeeld map]

Met --api maakt het script geen zip maar een bouwplan voor de Canvas-MCP-server (tool canvas_bouwplan_uitvoeren),
die alles rechtstreeks via de Canvas-API aanmaakt. Dezelfde controles en opmaak gelden.

Alleen de standaardbibliotheek van Python is nodig.
Het cursusplan is een JSON-bestand; zie references/cursusplan.md voor alle velden.
Na het bouwen controleert het script de zip en drukt een rapport af.
Met --voorbeeld schrijft het ook een HTML-voorbeeld van alle pagina's, opdrachten en quizzen, om in een browser te bekijken.

Opdrachten en quizzen volgen het formaat van een echte Canvas-cursusexport:
- opdracht: <id>/<naam>.html + <id>/assignment_settings.xml
- klassieke quiz: <id>/assessment_meta.xml, <id>/assessment_qti.xml (CC) en non_cc_assessments/<id>.xml.qti (Canvas-QTI 1.2)
"""
import hashlib, html, json, os, re, sys, zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from html.parser import HTMLParser
from urllib.parse import quote, unquote

esc = html.escape

# ---------------------------------------------------------------- plan inlezen
args = [a for a in sys.argv[1:]]
voorbeeld = api_uit = None
if '--api' in args:
    i = args.index('--api'); api_uit = os.path.abspath(args[i + 1]); del args[i:i + 2]
if '--voorbeeld' in args:
    i = args.index('--voorbeeld'); voorbeeld = args[i + 1]; del args[i:i + 2]
if not args:
    sys.exit(__doc__)
PLAN_PAD = os.path.abspath(args[0])
BASIS = os.path.dirname(PLAN_PAD)
plan = json.load(open(PLAN_PAD, encoding='utf-8'))
TITEL = plan['titel']
UIT = os.path.abspath(args[1]) if len(args) > 1 else os.path.join(BASIS, re.sub(r'[\\/:*?"<>|]', '', TITEL) + ' (Canvas-import).zip')

st = plan.get('stijl', {})
P = st.get('primair', '#20126E')      # koppen, banner, knoppen
A = st.get('accent', '#0064B4')       # randen van tips, links
LICHT = st.get('licht', '#F9F7FD')     # achtergrond blokken
RAND = st.get('rand', '#ECE7F9')       # randen kaarten en tabellen
TEKST_OP_P = st.get('tekst_op_primair', '#FFFFFF')
BANNER = plan.get('banner', True)
BRON = plan.get('bronvermelding', '')  # HTML, onder elke pagina

def gid(s):
    return 'g' + hashlib.md5((TITEL + '|' + s).encode()).hexdigest()

def pad_van(p):
    p = os.path.expanduser(p)
    return p if os.path.isabs(p) else os.path.normpath(os.path.join(BASIS, p))

fouten, waarsch = [], []

# ---------------------------------------------------------------- stijlen
S = {
    'kaart': f'background-color: #ffffff; border: 2px solid {RAND}; border-radius: 16px; padding: 18px 24px; margin: 0 0 18px 0;',
    'tip': f'background-color: {LICHT}; border-left: 6px solid {A}; border-radius: 12px; padding: 14px 20px; margin: 12px 0;',
    'let-op': 'background-color: #FFF6E0; border-left: 6px solid #FF8F1C; border-radius: 12px; padding: 14px 20px; margin: 12px 0;',
    'opdracht': f'background-color: {LICHT}; border: 2px solid {P}; border-radius: 16px; padding: 16px 22px; margin: 14px 0;',
    'details': f'background-color: #ffffff; border: 2px solid {RAND}; border-radius: 12px; padding: 10px 18px; margin: 0 0 12px 0;',
    'summary': f'color: {P}; font-weight: bold; cursor: pointer;',
    'h': f'color: {P};',
    'table': 'width: 100%; border-collapse: collapse; margin: 10px 0 16px 0;',
    'td': f'border: 2px solid {RAND}; padding: 8px 10px; vertical-align: top;',
    'th': f'border: 2px solid {RAND}; padding: 8px 10px; vertical-align: top; background-color: {LICHT}; text-align: left;',
    'knop': f'display: inline-block; background-color: {P}; color: {TEKST_OP_P}; border-radius: 40px; padding: 10px 22px; text-decoration: none; font-weight: bold;',
    'blockquote': f'border-left: 4px solid {RAND}; margin: 12px 0; padding: 4px 16px; color: #444444;',
    'img': 'max-width: 100%; height: auto; border-radius: 8px;',
}
BLOKKEN = {'kaart', 'tip', 'let-op', 'opdracht'}
REF = {'pagina': '$WIKI_REFERENCE$/pages/', 'opdracht': '$CANVAS_OBJECT_REFERENCE$/assignments/',
       'quiz': '$CANVAS_OBJECT_REFERENCE$/quizzes/'}


# ---------------------------------------------------------------- leeruitkomsten
# Een leeruitkomst heeft drie delen: gedrag (handelingswerkwoord), inhoud (wat) en context (hoe, kader, voorwaarde).
# Voorbeeld: {"gedrag": "Behandelt", "inhoud": "brandwondenslachtoffers", "context": "volgens de EHBO-richtlijnen"}
NIET_WAARNEEMBAAR = {'kent', 'weet', 'begrijpt', 'snapt', 'beseft', 'inziet', 'leert', 'ervaart', 'waardeert', 'krijgt',
                     'is', 'heeft', 'wordt', 'zal', 'wil', 'herinnert', 'realiseert', 'voelt', 'gelooft', 'denkt'}
VOORBEELD_WW = 'beschrijft, legt uit, past toe, voert uit, behandelt, maakt, vergelijkt, beoordeelt, presenteert'
lu_teller = [0]

def leeruitkomsten(lijst, waar):
    """Controleert leeruitkomsten en geeft het HTML-blok terug ('' als er geen zijn)."""
    if not lijst: return ''
    if not isinstance(lijst, list): fouten.append(f'{waar}: leeruitkomsten is een lijst'); return ''
    zinnen = []
    for n, lu in enumerate(lijst, 1):
        lw = f'{waar}, leeruitkomst {n}'
        if not isinstance(lu, dict):
            fouten.append(f'{lw}: schrijf als {{"gedrag": ..., "inhoud": ..., "context": ...}}, niet als losse zin'); continue
        delen = {d: re.sub(r'\s+', ' ', str(lu.get(d, ''))).strip().rstrip('.') for d in ('gedrag', 'inhoud', 'context')}
        mist = [d for d, w in delen.items() if not w]
        if mist: fouten.append(f'{lw}: {" en ".join(mist)} ontbreekt (elke leeruitkomst heeft gedrag, inhoud en context)'); continue
        g = delen['gedrag'].lower().split()
        if g[0] == 'kan' or delen['gedrag'].lower().startswith(('de student', 'je ', 'student')):
            fouten.append(f'{lw}: begin met het handelingswerkwoord zelf, zoals "Behandelt", niet met "{delen["gedrag"]}"'); continue
        if g[0] in NIET_WAARNEEMBAAR or 'inzicht' in g or 'bewust' in g or 'bekend' in g:
            fouten.append(f'{lw}: "{delen["gedrag"]}" is niet waarneembaar of beoordeelbaar. Kies een handelingswerkwoord, '
                          f'zoals {VOORBEELD_WW}'); continue
        if not g[0].endswith('t'):
            waarsch.append(f'{lw}: zet het werkwoord in de hij-vorm, zoals "Behandelt" (nu "{delen["gedrag"]}")')
        if len(delen['context'].split()) < 2:
            waarsch.append(f'{lw}: de context "{delen["context"]}" is erg kort; beschrijf hoe, waarmee of volgens welk kader')
        zin = re.sub(r'\s+', ' ', str(lu.get('zin', ''))).strip()
        if zin:
            klein = zin.lower()
            for d in ('inhoud', 'context'):
                if delen[d].lower() not in klein: fouten.append(f'{lw}: de zin bevat de {d} "{delen[d]}" niet letterlijk')
            for w in g:
                if not re.search(r'\b' + re.escape(w) + r'\b', klein): fouten.append(f'{lw}: de zin bevat het werkwoord "{w}" niet')
        else:
            zin = f'{delen["gedrag"]} {delen["inhoud"]} {delen["context"]}'
        zin = zin[0].upper() + zin[1:]
        if not zin.endswith(('.', '!', '?')): zin += '.'
        zinnen.append(zin)
    lu_teller[0] += len(zinnen)
    if not zinnen: return ''
    return (f'<div style="{S["kaart"]}"><h3 style="{S["h"]}">Leeruitkomsten</h3><ul>'
            + ''.join(f'<li>{esc(z, quote=False)}</li>' for z in zinnen) + '</ul></div>')

# ---------------------------------------------------------------- inhoud verzamelen
paginas, bestanden, modules, links = [], {}, [], []
opdrachten, quizzen = [], []
sleutels = {}  # (soort, key) -> object

def bestand(pad, map_=None):
    """Registreert een bestand en geeft (id, pad in Canvas) terug."""
    bron = pad_van(pad)
    if not os.path.isfile(bron):
        fouten.append(f'Bestand bestaat niet: {pad}')
        return None, None
    naam = os.path.basename(bron)
    doel = (map_.strip('/') + '/' if map_ else '') + naam
    for k, (i, b) in bestanden.items():
        if b == bron:
            return i, k
    if doel in bestanden:
        stam, ext = os.path.splitext(naam); n = 2
        while f'{doel[:-len(naam)]}{stam} ({n}){ext}' in bestanden: n += 1
        doel = f'{doel[:-len(naam)]}{stam} ({n}){ext}'
    bestanden[doel] = (gid('bestand|' + doel), bron)
    return bestanden[doel][0], doel

# ---------------------------------------------------------------- HTML opschonen
TOEGESTAAN = {'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
              'a', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'details', 'summary', 'blockquote', 'code',
              'pre', 'hr', 'img', 'span', 'div', 'figure', 'figcaption', 'iframe', 'small', 'mark', 'dl', 'dt', 'dd'}
WEG_MET_INHOUD = {'script', 'style', 'head', 'title', 'noscript', 'select', 'option', 'button', 'svg', 'math', 'template'}
LEEG = {'br', 'hr', 'img', 'input'}

class Schoon(HTMLParser):
    def __init__(self, ctx):
        super().__init__(convert_charrefs=False)
        self.uit, self.verberg, self.stack, self.ctx = [], 0, [], ctx

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self.verberg or tag in WEG_MET_INHOUD:
            if tag not in LEEG: self.verberg += 1
            return
        if tag == 'h1': tag = 'h2'
        if tag == 'input':
            self.uit.append('☐ ' if a.get('type') in ('checkbox', 'radio') else '____________________')
            return
        if tag == 'textarea':
            self.uit.append('<p>____________________</p>'); self.verberg += 1; self.stack.append('textarea'); return
        if tag not in TOEGESTAAN:
            self.stack.append(None); return  # tag weg, inhoud blijft
        n = {}
        blok = a.get('data-blok')
        if tag in ('td', 'th'):
            for k in ('colspan', 'rowspan'):
                if a.get(k): n[k] = a[k]
        if tag == 'a':
            u = (a.get('href') or '').strip()
            intern = re.match(r'(pagina|opdracht|quiz):(.+)$', u)
            if intern:
                soort, k = intern.groups()
                self.ctx['interne'].add((soort, k)); n['href'] = REF[soort] + gid(soort + '|' + k)
            elif u.startswith('bestand:'):
                i, p = bestand(u[8:], a.get('data-map') or self.ctx.get('map'))
                if p: n['href'] = '$IMS-CC-FILEBASE$/' + quote(p) + '?canvas_download=1'
            elif re.match(r'(https?:|mailto:)', u):
                n['href'] = u
                if u.startswith('http'): n['target'] = '_blank'; n['rel'] = 'noopener'
            elif u:
                waarsch.append(f'{self.ctx["titel"]}: link "{u}" is geen http-, pagina:- of bestand:-link en is verwijderd')
            if blok == 'knop': n['style'] = S['knop']
            if 'href' not in n:
                self.stack.append(None); return
        if tag == 'img':
            u = a.get('src', '')
            if u.startswith('bestand:'):
                i, p = bestand(u[8:], a.get('data-map') or self.ctx.get('map'))
                if not p: return
                n['src'] = '$IMS-CC-FILEBASE$/' + quote(p)
            elif u.startswith('https:'):
                n['src'] = u
            else:
                waarsch.append(f'{self.ctx["titel"]}: afbeelding "{u[:60]}" weggelaten (gebruik bestand: of https:)'); return
            n['alt'] = a.get('alt', ''); n['style'] = S['img']
        if tag == 'iframe':
            u = a.get('src', '')
            if not u.startswith('https:'):
                waarsch.append(f'{self.ctx["titel"]}: iframe zonder https-adres weggelaten'); self.verberg += 1; self.stack.append('iframe'); return
            n.update({'src': u, 'width': a.get('width', '640'), 'height': a.get('height', '360'), 'allowfullscreen': 'allowfullscreen',
                      'style': 'max-width: 100%; border: 0;', 'title': a.get('title', 'Ingesloten video')})
        if tag in ('h2', 'h3', 'h4', 'h5', 'h6'): n['style'] = S['h']
        if tag in ('table', 'td', 'th', 'details', 'summary', 'blockquote'): n['style'] = S[tag]
        if tag in ('div', 'p', 'section') and blok in BLOKKEN: n['style'] = S[blok]
        self.uit.append(f'<{tag}' + ''.join(f' {k}="{esc(v, quote=True)}"' for k, v in n.items()) + ('/>' if tag in LEEG else '>'))
        if tag not in LEEG: self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in LEEG: self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag == 'h1': tag = 'h2'
        if tag in LEEG: return
        if self.verberg:
            self.verberg -= 1
            if not self.verberg and tag in ('textarea', 'iframe') and self.stack and self.stack[-1] == tag: self.stack.pop()
            return
        if not self.stack: return
        t = self.stack.pop()
        if t: self.uit.append(f'</{t}>')

    def handle_data(self, d):
        if not self.verberg: self.uit.append(esc(html.unescape(d), quote=False))
    def handle_entityref(self, n):
        if not self.verberg: self.uit.append(f'&{n};')
    def handle_charref(self, n):
        if not self.verberg: self.uit.append(f'&#{n};')

    def klaar(self):
        while self.stack:
            t = self.stack.pop()
            if t: self.uit.append(f'</{t}>')
        return ''.join(self.uit)

def schoon(h, ctx):
    s = Schoon(ctx); s.feed(h or ''); s.close(); return s.klaar()

def tekst(h):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h or ''))).strip()

# ---------------------------------------------------------------- pagina's en modules
def banner(label, titel):
    return (f'<div style="background-color: {P}; border-radius: 16px; padding: 24px 28px; margin: 0 0 22px 0;">'
            f'<p style="color: {TEKST_OP_P}; font-weight: bold; margin: 0;">{esc(label)}</p>'
            f'<h2 style="color: {TEKST_OP_P}; margin: 6px 0 0 0;">{esc(titel)}</h2></div>')

def lees_html(it):
    """HTML van een item: uit html_bestand of uit het veld html. None als het bestand ontbreekt."""
    if 'html_bestand' in it:
        bron = pad_van(it['html_bestand'])
        if not os.path.isfile(bron): fouten.append(f'html_bestand bestaat niet: {it["html_bestand"]}'); return None
        h = open(bron, encoding='utf-8').read()
        b = re.search(r'<body[^>]*>(.*)</body>', h, re.S | re.I)
        return b.group(1) if b else h
    return it.get('html', '')

def maak_sleutel(it, soort):
    k = it.get('key') or re.sub(r'[^a-z0-9]+', '-', it['titel'].lower()).strip('-')
    if (soort, k) in sleutels:
        fouten.append(f'Dubbele sleutel "{k}" bij {soort} "{it["titel"]}"'); return None
    return k

def als_html(s, ctx):
    """Tekst of HTML uit het plan, opgeschoond. Platte tekst krijgt een <p>."""
    s = str(s or '').strip()
    if not s: return ''
    return schoon(s if '<' in s else f'<p>{esc(s, quote=False)}</p>', ctx)

def getal(w, waar, geheel=False):
    try:
        g = float(w)
    except (TypeError, ValueError):
        fouten.append(f'{waar}: "{w}" is geen getal'); return None
    if geheel and g != int(g):
        fouten.append(f'{waar}: "{w}" moet een heel getal zijn'); return None
    return int(g) if geheel else g

try:
    from zoneinfo import ZoneInfo
    TZ = ZoneInfo(plan.get('tijdzone', 'Europe/Amsterdam'))
except Exception:
    TZ = None

def deadline(s, waar):
    """'2026-12-15 23:59' of '2026-12-15' (dan 23:59) in Nederlandse tijd -> UTC zoals Canvas exporteert."""
    if not s: return None
    for f in ('%Y-%m-%d %H:%M', '%Y-%m-%dT%H:%M', '%Y-%m-%d'):
        try:
            d = datetime.strptime(str(s).strip(), f); break
        except ValueError:
            pass
    else:
        fouten.append(f'{waar}: deadline "{s}" niet herkend (gebruik bijvoorbeeld "2026-12-15 23:59")'); return None
    if f == '%Y-%m-%d': d = d.replace(hour=23, minute=59)
    if TZ is None:
        waarsch.append(f'{waar}: tijdzone onbekend op deze computer; deadline gerekend als UTC+1')
        d = d.replace(tzinfo=timezone(timedelta(hours=1)))
    else:
        d = d.replace(tzinfo=TZ)
    return d.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S')

INLEVER = {'online_text_entry': 'online_text_entry', 'tekst': 'online_text_entry', 'tekstvak': 'online_text_entry',
           'online_upload': 'online_upload', 'bestand': 'online_upload', 'upload': 'online_upload',
           'online_url': 'online_url', 'url': 'online_url', 'website': 'online_url',
           'on_paper': 'on_paper', 'papier': 'on_paper', 'op_papier': 'on_paper',
           'none': 'none', 'geen': 'none'}
VRAAGTYPES = {'meerkeuze': 'multiple_choice_question', 'juist_onjuist': 'true_false_question',
              'meerdere_antwoorden': 'multiple_answers_question', 'invullen': 'short_answer_question',
              'open': 'essay_question'}
KEUZE = {'multiple_choice_question', 'true_false_question', 'multiple_answers_question'}
SOORTNAAM = {'multiple_choice_question': 'meerkeuze', 'true_false_question': 'juist/onjuist',
             'multiple_answers_question': 'meerdere antwoorden', 'short_answer_question': 'invullen', 'essay_question': 'open vraag'}
antwoord_nr = [1000]  # Canvas wil numerieke antwoord-id's

def maak_opdracht(it, mt, m_pub, ctxmap):
    k = maak_sleutel(it, 'opdracht')
    if k is None: return None
    waar = f'Opdracht "{it["titel"]}"'
    h = lees_html(it)
    if h is None: return None
    ctx = {'titel': it['titel'], 'interne': set(), 'map': ctxmap}
    punten = getal(it.get('punten', 10), waar + ', punten')
    if punten is not None and punten <= 0: fouten.append(f'{waar}: punten moeten groter zijn dan 0')
    vorm = it.get('inleveren', 'online_upload')
    vorm = [v.strip() for v in vorm.split(',')] if isinstance(vorm, str) else list(vorm)
    soorten = []
    for v in vorm:
        if v.lower() not in INLEVER: fouten.append(f'{waar}: onbekende inlevervorm "{v}" (kies uit online_text_entry, online_upload, online_url, on_paper, none)')
        else: soorten.append(INLEVER[v.lower()])
    soorten = list(dict.fromkeys(soorten))
    if not soorten: fouten.append(f'{waar}: geen inlevervorm')
    if len(soorten) > 1 and ({'none', 'on_paper'} & set(soorten)):
        fouten.append(f'{waar}: none en on_paper kun je niet combineren met een andere inlevervorm')
    o = {'soort': 'opdracht', 'id': gid('opdracht|' + k), 'key': k, 't': it['titel'], 'module': mt,
         'b': leeruitkomsten(it.get('leeruitkomsten'), waar) + schoon(h, ctx), 'int': ctx['interne'], 'punten': punten, 'inleveren': soorten,
         'due': deadline(it.get('deadline'), waar), 'pub': m_pub and it.get('gepubliceerd', True)}
    sleutels[('opdracht', k)] = o; opdrachten.append(o)
    return o

def maak_quiz(it, mt, m_pub, ctxmap):
    k = maak_sleutel(it, 'quiz')
    if k is None: return None
    waar = f'Quiz "{it["titel"]}"'
    h = lees_html(it)
    if h is None: return None
    ctx = {'titel': it['titel'], 'interne': set(), 'map': ctxmap}
    soort = it.get('soort', 'toets')
    if soort not in ('toets', 'oefen'): fouten.append(f'{waar}: soort is "toets" of "oefen", niet "{soort}"')
    pogingen = getal(it.get('pogingen', 1), waar + ', pogingen', geheel=True)
    if pogingen is not None and pogingen != -1 and pogingen < 1:
        fouten.append(f'{waar}: pogingen is 1 of meer, of -1 voor onbeperkt')
    tijd = None
    if it.get('tijdslimiet') not in (None, ''):
        tijd = getal(it['tijdslimiet'], waar + ', tijdslimiet', geheel=True)
        if tijd is not None and tijd <= 0: fouten.append(f'{waar}: tijdslimiet moet groter zijn dan 0 minuten')
    vragen = []
    if not it.get('vragen'): fouten.append(f'{waar}: heeft geen vragen')
    for n, v in enumerate(it.get('vragen', []), 1):
        vw = f'{waar}, vraag {n}'
        vt = v.get('type', 'meerkeuze')
        if vt not in VRAAGTYPES:
            fouten.append(f'{vw}: vraagtype "{vt}" kan niet in een Canvas-quiz. Kies uit {", ".join(VRAAGTYPES)}. '
                          'Sleep-, sorteer- en hotspotvragen blijven op een pagina.'); continue
        if not str(v.get('tekst', '')).strip(): fouten.append(f'{vw}: vraagtekst ontbreekt')
        pt = getal(v.get('punten', 1), vw + ', punten')
        if pt is not None and pt <= 0: fouten.append(f'{vw}: punten moeten groter zijn dan 0')
        opties = v.get('opties')
        if vt == 'juist_onjuist':
            if opties is None:
                if not isinstance(v.get('antwoord'), bool):
                    fouten.append(f'{vw}: juist_onjuist heeft "antwoord": true of false'); continue
                opties = [{'tekst': 'Juist', 'goed': v['antwoord'], 'feedback': v.get('feedback_juist', '')},
                          {'tekst': 'Onjuist', 'goed': not v['antwoord'], 'feedback': v.get('feedback_onjuist', '')}]
            if len(opties) != 2: fouten.append(f'{vw}: juist_onjuist heeft precies 2 opties')
        if vt == 'invullen':
            antw = v.get('antwoorden')
            if isinstance(antw, str): antw = [antw]
            if not antw or not all(isinstance(a, str) and a.strip() for a in antw):
                fouten.append(f'{vw}: invullen heeft "antwoorden": een lijst met goede antwoorden'); continue
            opties = [{'tekst': a.strip(), 'goed': True} for a in antw]
            if len({a.strip().lower() for a in antw}) != len(antw): fouten.append(f'{vw}: een goed antwoord staat er twee keer in')
            if any('<' in a for a in antw): fouten.append(f'{vw}: goede antwoorden bij invullen zijn platte tekst, zonder HTML')
        elif vt == 'open':
            opties = []
            if v.get('opties') or v.get('antwoorden'): waarsch.append(f'{vw}: een open vraag heeft geen antwoordopties; zet een modelantwoord in "feedback"')
        else:
            if not isinstance(opties, list) or len(opties) < 2:
                fouten.append(f'{vw}: minstens 2 antwoordopties nodig'); continue
            goed = sum(1 for o in opties if o.get('goed') is True)
            if vt == 'meerdere_antwoorden':
                if goed < 1: fouten.append(f'{vw}: minstens één optie moet "goed": true hebben')
            elif goed != 1: fouten.append(f'{vw}: precies één optie moet "goed": true hebben (nu {goed})')
        teksten = [tekst(str(o.get('tekst', ''))) for o in opties]
        if any(not t for t in teksten): fouten.append(f'{vw}: een antwoordoptie heeft geen tekst')
        if len(set(teksten)) != len(teksten): fouten.append(f'{vw}: twee antwoordopties zijn gelijk')
        ops = []
        for o in opties:
            antwoord_nr[0] += 1
            t = str(o.get('tekst', '')).strip()
            ops.append({'id': str(antwoord_nr[0]), 'html': als_html(t, ctx) if '<' in t else '', 'tekst': tekst(t),
                        'goed': o.get('goed') is True, 'fb': als_html(o.get('feedback', ''), ctx)})
        vragen.append({'id': gid(f'vraag|{k}|{n}'), 'type': VRAAGTYPES[vt], 'naam': v.get('titel') or f'Vraag {n}',
                       'tekst': als_html(v.get('tekst', ''), ctx), 'punten': pt or 0, 'opties': ops,
                       'fb_goed': als_html(v.get('feedback_goed', ''), ctx), 'fb_fout': als_html(v.get('feedback_fout', ''), ctx),
                       'fb_alg': als_html(v.get('feedback', ''), ctx)})
    q = {'soort': 'quiz', 'id': gid('quiz|' + k), 'meta_id': gid('quizmeta|' + k), 'opdr_id': gid('quizopdracht|' + k),
         'key': k, 't': it['titel'], 'module': mt, 'b': leeruitkomsten(it.get('leeruitkomsten'), waar) + schoon(h, ctx),
         'int': ctx['interne'], 'type': 'assignment' if soort == 'toets' else 'practice_quiz', 'pogingen': pogingen, 'tijd': tijd,
         'schudden': bool(it.get('antwoorden_schudden', False)), 'tonen': bool(it.get('antwoorden_tonen', True)),
         'due': deadline(it.get('deadline'), waar), 'pub': m_pub and it.get('gepubliceerd', True), 'vragen': vragen}
    q['punten'] = sum(v['punten'] for v in vragen)
    sleutels[('quiz', k)] = q; quizzen.append(q)
    return q

heeft_voor = any(it.get('voorpagina') for m in plan['modules'] for it in m.get('items', []))
cursus_lu = leeruitkomsten(plan.get('leeruitkomsten'), 'Cursus')
cursus_lu_geplaatst = not cursus_lu
for mi, m in enumerate(plan['modules'], 1):
    mt = m['titel']; m_pub = m.get('gepubliceerd', True); items = []
    module_lu = leeruitkomsten(m.get('leeruitkomsten'), f'Module "{mt}"')
    for it in m.get('items', []):
        ty = it.get('type', 'pagina')
        if ty == 'kop':
            items.append(('ContextModuleSubHeader', it['titel'], None, None, m_pub, 0)); continue
        if ty == 'link':
            rid = gid('link|' + mt + '|' + it['url'] + it['titel'])
            links.append((rid, it['titel'], it['url']))
            items.append(('ExternalUrl', it['titel'], rid, it['url'], m_pub and it.get('gepubliceerd', True), it.get('inspringen', 1))); continue
        if ty == 'bestand':
            i, p = bestand(it['pad'], it.get('map', m.get('map')))
            if i: items.append(('Attachment', it.get('titel') or os.path.basename(p), i, None, m_pub and it.get('gepubliceerd', True), it.get('inspringen', 1)))
            continue
        if ty in ('opdracht', 'quiz'):
            o = (maak_opdracht if ty == 'opdracht' else maak_quiz)(it, mt, m_pub, it.get('map', m.get('map')))
            if o: items.append(('Assignment' if ty == 'opdracht' else 'Quizzes::Quiz', it['titel'], o['id'], None, o['pub'], it.get('inspringen', 1)))
            continue
        if ty != 'pagina':
            fouten.append(f'Onbekend itemtype "{ty}" in module "{mt}" (kies uit pagina, kop, bestand, link, opdracht, quiz)'); continue
        k = maak_sleutel(it, 'pagina')
        if k is None: continue
        h = lees_html(it)
        if h is None: continue
        ctx = {'titel': it['titel'], 'interne': set(), 'map': it.get('map', m.get('map'))}
        body = leeruitkomsten(it.get('leeruitkomsten'), f'Pagina "{it["titel"]}"') + schoon(h, ctx)
        if module_lu: body = module_lu + body; module_lu = ''
        if not cursus_lu_geplaatst and (it.get('voorpagina') or not heeft_voor):
            body = cursus_lu + body; cursus_lu_geplaatst = True
        if it.get('banner', BANNER):
            label = it.get('label', mt)
            body = banner(TITEL if label == it['titel'] else label, it['titel']) + body
        bron_tekst = it.get('bronvermelding', BRON)
        if bron_tekst: body += f'<div style="font-size: 10pt; color: #595959; margin-top: 24px;">{schoon(bron_tekst, ctx)}</div>'
        pub = m_pub and it.get('gepubliceerd', True)
        pid = gid('pagina|' + k)
        p = {'soort': 'pagina', 'id': pid, 'key': k, 't': it['titel'], 'b': f'<div style="max-width: 960px;">{body}</div>',
             'pub': pub, 'voor': bool(it.get('voorpagina')), 'int': ctx['interne'], 'module': mt}
        sleutels[('pagina', k)] = p; paginas.append(p)
        items.append(('WikiPage', it['titel'], pid, None, pub, it.get('inspringen', 0 if it.get('voorpagina') else 1)))
    if module_lu: fouten.append(f'Module "{mt}" heeft leeruitkomsten maar geen pagina om ze op te zetten')
    modules.append((mt, items, m_pub))
if not cursus_lu_geplaatst: fouten.append('De cursus heeft leeruitkomsten maar geen pagina om ze op te zetten')

NAAM = {'pagina': 'Pagina', 'opdracht': 'Opdracht', 'quiz': 'Quiz'}
for p in paginas + opdrachten + quizzen:
    for soort, k in sorted(p['int']):
        doel = sleutels.get((soort, k))
        if not doel: fouten.append(f'{NAAM[p["soort"]]} "{p["t"]}" linkt naar onbekende {soort} "{k}"')
        elif p['pub'] and not doel['pub']:
            waarsch.append(f'Gepubliceerde {p["soort"]} "{p["t"]}" linkt naar ongepubliceerde {soort} "{k}" (studenten zien een foutmelding)')
if sum(p['voor'] for p in paginas) > 1: fouten.append('Meer dan één pagina heeft "voorpagina": true')
voor = [p for p in paginas if p['voor']]
if voor and not voor[0]['pub']: fouten.append('De voorpagina moet gepubliceerd zijn')
for groep, naam in ((paginas, 'pagina\'s'), (opdrachten, 'opdrachten'), (quizzen, 'quizzen')):
    titels = [p['t'] for p in groep]
    for t in set(titels):
        if titels.count(t) > 1: fouten.append(f'Twee {naam} met dezelfde titel: "{t}" (Canvas maakt daar rommelige adressen van)')
for o in opdrachten + quizzen:
    if not tekst(o['b']): waarsch.append(f'{NAAM[o["soort"]]} "{o["t"]}" heeft geen beschrijving')

if fouten:
    print('NIET GEBOUWD. Los eerst deze fouten op:'); [print(' -', f) for f in fouten]; sys.exit(1)

# ---------------------------------------------------------------- bouwplan voor de API
def schrijf_voorbeeld():
    if not voorbeeld: return
    os.makedirs(voorbeeld, exist_ok=True)
    nav = ''.join(f'<h3>{esc(t)}</h3><ul>' + ''.join(
        (f'<li><a href="#{r}">{esc(tt)}</a>{" (opdracht)" if ty == "Assignment" else " (quiz)" if ty == "Quizzes::Quiz" else ""}</li>' if ty in ('WikiPage', 'Assignment', 'Quizzes::Quiz') else f'<li><em>{esc(tt)}</em> ({ty})</li>')
        for ty, tt, r, u, _, _ in its) + '</ul>' for t, its, _ in modules)
    inhoud = ''.join(f'<section id="{p["id"]}" style="margin:40px 0;border-top:4px dashed #ccc;padding-top:20px">'
                     f'<p style="color:#888">Module: {esc(p["module"])} | Pagina: {esc(p["t"])}{"" if p["pub"] else " | niet gepubliceerd"}</p>'
                     + p['b'] + '</section>' for p in paginas)
    for o in opdrachten:
        inhoud += (f'<section id="{o["id"]}" style="margin:40px 0;border-top:4px dashed #ccc;padding-top:20px">'
                   f'<p style="color:#888">Module: {esc(o["module"])} | Opdracht{"" if o["pub"] else " | niet gepubliceerd"}</p>'
                   f'<h2>{esc(o["t"])}</h2><p><strong>{o["punten"]:g} punten</strong> | inleveren: {esc(", ".join(o["inleveren"]))}'
                   + (f' | deadline {o["due"]} UTC' if o['due'] else '') + f'</p>{o["b"]}</section>')
    for q in quizzen:
        vr = ''.join(f'<div style="border:2px solid #ECE7F9;border-radius:12px;padding:12px 18px;margin:12px 0">'
                     f'<p style="color:#888">{esc(v["naam"])} | {SOORTNAAM[v["type"]]} | {v["punten"]:g} punt(en)</p>{v["tekst"]}'
                     + ('<p><em>De docent beoordeelt het antwoord.</em></p>' if v['type'] == 'essay_question' else '')
                     + ('<p>Goede antwoorden (hoofdletters tellen niet mee):</p>' if v['type'] == 'short_answer_question' else '') + '<ul>'
                     + ''.join(f'<li>{"<strong>✔ " if o["goed"] else ""}{o["html"] or esc(o["tekst"])}{"</strong>" if o["goed"] else ""}'
                               + (f'<br><small>Feedback: {o["fb"]}</small>' if o['fb'] else '') + '</li>' for o in v['opties']) + '</ul>'
                     + ''.join(f'<p><small>{n}: </small></p>{h}' for n, h in (('Feedback bij goed', v['fb_goed']), ('Feedback bij fout', v['fb_fout']), ('Feedback', v['fb_alg'])) if h)
                     + '</div>' for v in q['vragen'])
        inhoud += (f'<section id="{q["id"]}" style="margin:40px 0;border-top:4px dashed #ccc;padding-top:20px">'
                   f'<p style="color:#888">Module: {esc(q["module"])} | {"Toets" if q["type"] == "assignment" else "Oefenquiz"}'
                   f'{"" if q["pub"] else " | niet gepubliceerd"}</p><h2>{esc(q["t"])}</h2>'
                   f'<p><strong>{q["punten"]:g} punten</strong> | pogingen: {"onbeperkt" if q["pogingen"] == -1 else q["pogingen"]}'
                   + (f' | tijdslimiet {q["tijd"]} min' if q['tijd'] else '') + f'</p>{q["b"]}{vr}</section>')
    inhoud = re.sub(r'\$(WIKI_REFERENCE|CANVAS_OBJECT_REFERENCE)\$/(pages|assignments|quizzes)/', '#', inhoud)
    open(os.path.join(voorbeeld, 'voorbeeld.html'), 'w', encoding='utf-8').write(
        '<!doctype html><meta charset="utf-8"><title>Voorbeeld ' + esc(TITEL) + '</title>'
        '<body style="font-family:Lato,Arial,sans-serif;max-width:1000px;margin:0 auto;padding:24px;background:#fff;color:#2d3b45">'
        f'<h1>{esc(TITEL)}</h1><p>Voorbeeld van de Canvas-pagina\'s, opdrachten en quizzen. Bestandslinks werken hier niet.</p>{nav}{inhoud}</body>')
    print('Voorbeeld:', os.path.join(voorbeeld, 'voorbeeld.html'))

if api_uit:
    SOORT = {'WikiPage': 'pagina', 'Assignment': 'opdracht', 'Quizzes::Quiz': 'quiz', 'Attachment': 'bestand',
             'ExternalUrl': 'link', 'ContextModuleSubHeader': 'kop'}
    bp = {
        'bouwplan': 1, 'titel': TITEL,
        'bestanden': [{'sleutel': i, 'canvas_pad': k, 'pad': src} for k, (i, src) in bestanden.items()],
        'paginas': [{'sleutel': p['id'], 'titel': p['t'], 'html': p['b'], 'gepubliceerd': p['pub'], 'voorpagina': p['voor']} for p in paginas],
        'opdrachten': [{'sleutel': o['id'], 'titel': o['t'], 'html': o['b'], 'punten': o['punten'], 'inleveren': o['inleveren'],
                        'deadline': o['due'] and o['due'] + 'Z', 'gepubliceerd': o['pub']} for o in opdrachten],
        'quizzen': [{'sleutel': q['id'], 'titel': q['t'], 'html': q['b'], 'soort': q['type'], 'pogingen': q['pogingen'],
                     'tijdslimiet': q['tijd'], 'schudden': q['schudden'], 'antwoorden_tonen': q['tonen'],
                     'deadline': q['due'] and q['due'] + 'Z', 'gepubliceerd': q['pub'],
                     'vragen': [{'naam': v['naam'], 'type': v['type'], 'tekst': v['tekst'], 'punten': v['punten'],
                                 'feedback_goed': v['fb_goed'], 'feedback_fout': v['fb_fout'], 'feedback': v['fb_alg'],
                                 'opties': [{'tekst': o['tekst'], 'html': o['html'], 'goed': o['goed'], 'feedback': o['fb']} for o in v['opties']]}
                                for v in q['vragen']]} for q in quizzen],
        'modules': [{'titel': t, 'gepubliceerd': pub,
                     'items': [{'soort': SOORT[ty], 'titel': tt, 'ref': ref, 'url': url, 'gepubliceerd': ipub, 'inspringen': ind}
                               for ty, tt, ref, url, ipub, ind in its]} for t, its, pub in modules],
    }
    os.makedirs(os.path.dirname(api_uit), exist_ok=True)
    json.dump(bp, open(api_uit, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'BOUWPLAN KLAAR: {api_uit}')
    print(f'{len(modules)} modules, {len(paginas)} pagina\'s, {len(opdrachten)} opdrachten, {len(quizzen)} quizzen, '
          f'{len(bestanden)} bestanden, {len(links)} externe links')
    if lu_teller[0]: print(f'Leeruitkomsten: {lu_teller[0]} (elk met gedrag, inhoud en context)')
    for w in dict.fromkeys(waarsch): print('LET OP:', w)
    print('Voer het uit met de tool canvas_bouwplan_uitvoeren van de Canvas-MCP-server.')
    schrijf_voorbeeld()
    sys.exit(0)

# ---------------------------------------------------------------- XML
NS = ('xmlns="http://canvas.instructure.com/xsd/cccv1p0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
      'xsi:schemaLocation="http://canvas.instructure.com/xsd/cccv1p0 https://canvas.instructure.com/xsd/cccv1p0.xsd"')
X = '<?xml version="1.0" encoding="UTF-8"?>\n'

def tag(naam, waarde):
    if waarde is None: return ''
    if isinstance(waarde, bool): waarde = 'true' if waarde else 'false'
    return f'<{naam}>{esc(str(waarde), quote=False)}</{naam}>'

def opdracht_velden(titel, due, pub, punten, soorten, positie, quiz_id=None):
    """De velden van <assignment> zoals Canvas ze exporteert (AssignmentResources.create_canvas_assignment)."""
    return (tag('title', titel) + tag('due_at', due) + tag('workflow_state', 'published' if pub else 'unpublished')
            + '<assignment_overrides/>' + tag('quiz_identifierref', quiz_id) + tag('has_group_category', False)
            + tag('points_possible', punten) + tag('grading_type', 'points') + tag('all_day', False)
            + tag('submission_types', ','.join(soorten)) + tag('position', positie)
            + tag('peer_review_count', 0) + tag('peer_reviews', False) + tag('automatic_peer_reviews', False)
            + tag('anonymous_peer_reviews', False) + tag('grade_group_students_individually', False)
            + tag('freeze_on_copy', False) + tag('omit_from_final_grade', False) + tag('intra_group_peer_reviews', False)
            + tag('only_visible_to_overrides', False) + tag('post_to_sis', False) + tag('moderated_grading', False)
            + tag('grader_count', 0) + tag('grader_comments_visible_to_graders', True) + tag('anonymous_grading', False)
            + tag('graders_anonymous_to_graders', False) + tag('grader_names_visible_to_final_grader', True)
            + tag('anonymous_instructor_annotations', False) + '<post_policy><post_manually>false</post_manually></post_policy>')

def opdracht_xml(o, positie):
    return X + f'<assignment identifier="{o["id"]}" {NS}>' + opdracht_velden(o['t'], o['due'], o['pub'], o['punten'], o['inleveren'], positie) + '</assignment>'

def quiz_meta_xml(q, positie):
    """assessment_meta.xml (QtiGenerator.generate_assessment_meta)."""
    s = (X + f'<quiz identifier="{q["id"]}" {NS}>' + tag('title', q['t']) + tag('description', q['b'])
         + tag('due_at', q['due']) + tag('shuffle_answers', q['schudden']) + tag('scoring_policy', 'keep_highest')
         + tag('quiz_type', q['type']) + tag('points_possible', q['punten']) + tag('require_lockdown_browser', False)
         + tag('require_lockdown_browser_for_results', False) + tag('require_lockdown_browser_monitor', False)
         + tag('show_correct_answers', q['tonen']) + tag('anonymous_submissions', False) + tag('could_be_locked', False)
         + tag('time_limit', q['tijd']) + tag('disable_timer_autosubmission', False) + tag('allowed_attempts', q['pogingen'])
         + tag('one_question_at_a_time', False) + tag('cant_go_back', False) + tag('available', q['pub'])
         + tag('one_time_results', False) + tag('show_correct_answers_last_attempt', False)
         + tag('only_visible_to_overrides', False) + tag('module_locked', False))
    if q['type'] == 'assignment':
        s += (f'<assignment identifier="{q["opdr_id"]}">'
              + opdracht_velden(q['t'], q['due'], q['pub'], q['punten'], ['online_quiz'], positie, q['id']) + '</assignment>')
    return s + '<assignment_overrides/></quiz>'

def veld(label, waarde):
    return f'<qtimetadatafield><fieldlabel>{label}</fieldlabel><fieldentry>{esc(str(waarde), quote=False)}</fieldentry></qtimetadatafield>'

def mattext(h, t):
    if h: return f'<mattext texttype="text/html">{esc(h, quote=False)}</mattext>'
    return f'<mattext texttype="text/plain">{esc(t, quote=False)}</mattext>'

CC_PROFIEL = {'multiple_choice_question': 'cc.multiple_choice.v0p1', 'true_false_question': 'cc.true_false.v0p1',
              'multiple_answers_question': 'cc.multiple_response.v0p1', 'short_answer_question': 'cc.fib.v0p1',
              'essay_question': 'cc.essay.v0p1'}

def feedback_cond(linkref, voorwaarde='<other/>'):
    return (f'<respcondition continue="Yes"><conditionvar>{voorwaarde}</conditionvar>'
            f'<displayfeedback feedbacktype="Response" linkrefid="{linkref}"/></respcondition>')

def vraag_qti(v, for_cc):
    """Eén <item>, zoals QtiItems.add_question in Canvas het schrijft."""
    ty = v['type']
    if for_cc:
        meta = veld('cc_profile', CC_PROFIEL[ty]) + (veld('qmd_computerscored', 'No') if ty == 'essay_question' else '')
    else:
        meta = (veld('question_type', ty) + veld('points_possible', v['punten'])
                + veld('original_answer_ids', ','.join(o['id'] for o in v['opties'])))
    s = (f'<item ident="{v["id"]}" title="{esc(v["naam"])}"><itemmetadata><qtimetadata>{meta}</qtimetadata></itemmetadata>'
         f'<presentation><material>{mattext("<div>" + v["tekst"] + "</div>", "")}</material>')
    if ty in KEUZE:
        s += f'<response_lid ident="response1" rcardinality="{"Multiple" if ty == "multiple_answers_question" else "Single"}"><render_choice>'
        for o in v['opties']:
            s += f'<response_label ident="{o["id"]}"><material>{mattext(o["html"], o["tekst"])}</material></response_label>'
        s += '</render_choice></response_lid>'
    else:  # invullen en open vraag: een tekstvak
        s += '<response_str ident="response1" rcardinality="Single"><render_fib><response_label ident="answer1" rshuffle="No"/></render_fib></response_str>'
    s += ('</presentation><resprocessing><outcomes>'
          '<decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/></outcomes>')
    if v['fb_alg']: s += feedback_cond('general_fb')
    for o in v['opties']:
        if o['fb']:
            waarde = esc(o['tekst'], quote=False) if ty == 'short_answer_question' else o['id']
            s += feedback_cond(f'{o["id"]}_fb', f'<varequal respident="response1">{waarde}</varequal>')
    goed_fb = '<displayfeedback feedbacktype="Response" linkrefid="correct_fb"/>' if v['fb_goed'] else ''
    if ty in ('multiple_choice_question', 'true_false_question'):
        goed = next(o for o in v['opties'] if o['goed'])
        voorwaarde = f'<varequal respident="response1">{goed["id"]}</varequal>'
    elif ty == 'multiple_answers_question':
        voorwaarde = '<and>' + ''.join(f'<varequal respident="response1">{o["id"]}</varequal>' if o['goed'] else
                                       f'<not><varequal respident="response1">{o["id"]}</varequal></not>' for o in v['opties']) + '</and>'
    elif ty == 'short_answer_question':
        voorwaarde = ''.join(f'<varequal respident="response1">{esc(o["tekst"], quote=False)}</varequal>' for o in v['opties'])
    if ty == 'essay_question':  # de docent beoordeelt; Canvas schrijft hier alleen een lege voorwaarde
        s += '<respcondition continue="No"><conditionvar><other/></conditionvar></respcondition>'
    else:
        s += (f'<respcondition continue="No"><conditionvar>{voorwaarde}</conditionvar>'
              f'<setvar action="Set" varname="SCORE">100</setvar>{goed_fb}</respcondition>')
        if v['fb_fout']: s += feedback_cond('general_incorrect_fb')
    s += '</resprocessing>'
    for ident, h in (('general_fb', v['fb_alg']), ('correct_fb', v['fb_goed']), ('general_incorrect_fb', v['fb_fout'])):
        if h: s += f'<itemfeedback ident="{ident}"><flow_mat><material>{mattext(h, "")}</material></flow_mat></itemfeedback>'
    for o in v['opties']:
        if o['fb']: s += f'<itemfeedback ident="{o["id"]}_fb"><flow_mat><material>{mattext(o["fb"], "")}</material></flow_mat></itemfeedback>'
    return s + '</item>'

def quiz_qti(q, for_cc):
    """De QTI 1.2-toets (QtiGenerator.generate_assessment); for_cc=False is de Canvas-variant die Canvas importeert."""
    xsd = 'http://www.imsglobal.org/profile/cc/ccv1p1/ccv1p1_qtiasiv1p2p1_v1p0.xsd' if for_cc else 'http://www.imsglobal.org/xsd/ims_qtiasiv1p2p1.xsd'
    meta = (veld('cc_profile', 'cc.exam.v0p1') + veld('qmd_assessmenttype', 'Examination') + veld('qmd_scoretype', 'Percentage')) if for_cc else ''
    if q['tijd']: meta += veld('qmd_timelimit', q['tijd'])
    meta += veld('cc_maxattempts', 'unlimited' if q['pogingen'] == -1 else q['pogingen'])
    return (X + '<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
            f'xsi:schemaLocation="http://www.imsglobal.org/xsd/ims_qtiasiv1p2 {xsd}">'
            f'<assessment ident="{q["id"]}" title="{esc(q["t"])}"><qtimetadata>{meta}</qtimetadata><section ident="root_section">'
            + ''.join(vraag_qti(v, for_cc) for v in q['vragen']) + '</section></assessment></questestinterop>')

def html_bestandsnaam(t):
    return (re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')[:60] or 'opdracht') + '.html'

mm = X + f'<modules {NS}>\n'; org = ''
for pos, (t, its, pub) in enumerate(modules, 1):
    w = 'active' if pub else 'unpublished'; mid = gid('module|' + str(pos) + t)
    mm += (f'<module identifier="{mid}"><title>{esc(t)}</title><workflow_state>{w}</workflow_state><position>{pos}</position>'
           f'<require_sequential_progress>false</require_sequential_progress><locked>false</locked><items>\n')
    org += f'<item identifier="{mid}"><title>{esc(t)}</title>\n'
    for j, (ty, tt, ref, url, ipub, ind) in enumerate(its, 1):
        iid = gid(f'item|{pos}|{j}|{tt}')
        mm += (f'<item identifier="{iid}"><content_type>{ty}</content_type><workflow_state>{"active" if ipub else "unpublished"}</workflow_state>'
               f'<title>{esc(tt)}</title>' + (f'<identifierref>{ref}</identifierref>' if ref else '') +
               (f'<url>{esc(url)}</url>' if url else '') +
               f'<position>{j}</position><new_tab>{"true" if url else "false"}</new_tab><indent>{ind}</indent><link_settings_json>null</link_settings_json></item>\n')
        org += f'<item identifier="{iid}"' + (f' identifierref="{ref}"' if ref else '') + f'><title>{esc(tt)}</title></item>\n'
    mm += '</items></module>\n'; org += '</item>\n'
mm += '</modules>'

res = (f'<resource identifier="{gid("instellingen")}" type="associatedcontent/imscc_xmlv1p1/learning-application-resource" '
       f'href="course_settings/canvas_export.txt"><file href="course_settings/course_settings.xml"/>'
       f'<file href="course_settings/module_meta.xml"/><file href="course_settings/canvas_export.txt"/></resource>\n')
gebruikt = set()
for p in paginas:
    basis = re.sub(r'[^a-z0-9]+', '-', p['t'].lower()).strip('-')[:60] or 'pagina'
    f = f'wiki_content/{basis}.html'; n = 2
    while f in gebruikt: f = f'wiki_content/{basis}-{n}.html'; n += 1
    gebruikt.add(f); p['f'] = f
    res += f'<resource type="webcontent" identifier="{p["id"]}" href="{f}"><file href="{f}"/></resource>\n'
for k, (i, src) in bestanden.items():
    res += f'<resource type="webcontent" identifier="{i}" href="web_resources/{esc(k)}"><file href="web_resources/{esc(k)}"/></resource>\n'
for rid, t, u in links:
    res += f'<resource identifier="{rid}" type="imswl_xmlv1p1"><file href="{rid}.xml"/></resource>\n'
LOR = 'associatedcontent/imscc_xmlv1p1/learning-application-resource'
for o in opdrachten:
    o['f'] = f'{o["id"]}/{html_bestandsnaam(o["t"])}'
    res += (f'<resource identifier="{o["id"]}" type="{LOR}" href="{o["f"]}"><file href="{o["f"]}"/>'
            f'<file href="{o["id"]}/assignment_settings.xml"/></resource>\n')
for q in quizzen:
    res += (f'<resource identifier="{q["id"]}" type="imsqti_xmlv1p2/imscc_xmlv1p1/assessment"><file href="{q["id"]}/assessment_qti.xml"/>'
            f'<dependency identifierref="{q["meta_id"]}"/></resource>\n'
            f'<resource identifier="{q["meta_id"]}" type="{LOR}" href="{q["id"]}/assessment_meta.xml"><file href="{q["id"]}/assessment_meta.xml"/>'
            f'<file href="non_cc_assessments/{q["id"]}.xml.qti"/></resource>\n')

man = X + f'''<manifest identifier="{gid('manifest')}" xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1" xmlns:lom="http://ltsc.ieee.org/xsd/imsccv1p1/LOM/resource" xmlns:lomimscc="http://ltsc.ieee.org/xsd/imsccv1p1/LOM/manifest" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1 http://www.imsglobal.org/profile/cc/ccv1p1/ccv1p1_imscp_v1p2_v1p0.xsd http://ltsc.ieee.org/xsd/imsccv1p1/LOM/resource http://www.imsglobal.org/profile/cc/ccv1p1/LOM/ccv1p1_lomresource_v1p0.xsd http://ltsc.ieee.org/xsd/imsccv1p1/LOM/manifest http://www.imsglobal.org/profile/cc/ccv1p1/LOM/ccv1p1_lommanifest_v1p0.xsd">
<metadata><schema>IMS Common Cartridge</schema><schemaversion>1.1.0</schemaversion><lomimscc:lom><lomimscc:general><lomimscc:title><lomimscc:string>{esc(TITEL)}</lomimscc:string></lomimscc:title></lomimscc:general></lomimscc:lom></metadata>
<organizations><organization identifier="org_1" structure="rooted-hierarchy"><item identifier="LearningModules">
{org}</item></organization></organizations>
<resources>
{res}</resources></manifest>'''
cs = X + (f'<course identifier="{gid("cursus")}" {NS}><title>{esc(TITEL)}</title>'
          + (f'<course_code>{esc(plan["code"])}</course_code>' if plan.get('code') else '')
          + ('<default_view>wiki</default_view>' if voor else '<default_view>modules</default_view>') + '</course>')

os.makedirs(os.path.dirname(UIT), exist_ok=True)
with zipfile.ZipFile(UIT, 'w', zipfile.ZIP_DEFLATED) as Z:
    Z.writestr('imsmanifest.xml', man)
    Z.writestr('course_settings/canvas_export.txt', 'Canvas-cursusexport gemaakt met de skill canvas-cursus-zip.\n')
    Z.writestr('course_settings/course_settings.xml', cs)
    Z.writestr('course_settings/module_meta.xml', mm)
    for p in paginas:
        Z.writestr(p['f'], '<html>\n<head>\n<meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>\n'
                   f'<title>{esc(p["t"])}</title>\n<meta name="identifier" content="{p["id"]}"/>\n<meta name="editing_roles" content="teachers"/>\n'
                   f'<meta name="workflow_state" content="{"active" if p["pub"] else "unpublished"}"/>\n'
                   + ('<meta name="front_page" content="true"/>\n' if p['voor'] else '') + f'</head>\n<body>\n{p["b"]}\n</body>\n</html>')
    for k, (i, src) in bestanden.items():
        Z.write(src, 'web_resources/' + k)
    for rid, t, u in links:
        Z.writestr(f'{rid}.xml', X + f'<webLink xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imswl_v1p1"><title>{esc(t)}</title><url href="{esc(u, quote=True)}" target="_blank"/></webLink>')
    positie = 0
    for o in opdrachten:
        positie += 1
        Z.writestr(o['f'], '<html>\n<head>\n<meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>\n'
                   f'<title>Assignment: {esc(o["t"])}</title>\n</head>\n<body>\n{o["b"]}\n</body>\n</html>')
        Z.writestr(f'{o["id"]}/assignment_settings.xml', opdracht_xml(o, positie))
    for q in quizzen:
        positie += 1
        Z.writestr(f'{q["id"]}/assessment_meta.xml', quiz_meta_xml(q, positie))
        Z.writestr(f'{q["id"]}/assessment_qti.xml', quiz_qti(q, True))
        Z.writestr(f'non_cc_assessments/{q["id"]}.xml.qti', quiz_qti(q, False))

# ---------------------------------------------------------------- controle
Z = zipfile.ZipFile(UIT)
assert Z.testzip() is None, 'zip beschadigd'
N = '{http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1}'
namen = set(Z.namelist())
xml_docs = {}
for n in namen:  # alle XML moet geldig zijn
    if n.endswith(('.xml', '.qti')):
        try: xml_docs[n] = ET.fromstring(Z.read(n))
        except ET.ParseError as e: raise AssertionError(f'ongeldige XML in {n}: {e}')
M = xml_docs['imsmanifest.xml']
rid = [r.get('identifier') for r in M.iter(N + 'resource')]
assert len(rid) == len(set(rid)), 'dubbele identifiers'
for f in M.iter(N + 'file'): assert f.get('href') in namen, 'mist in zip: ' + f.get('href')
for d in M.iter(N + 'dependency'): assert d.get('identifierref') in rid, 'kapotte dependency'
for i in M.iter(N + 'item'): assert not i.get('identifierref') or i.get('identifierref') in rid, 'kapotte verwijzing'
CN = '{http://canvas.instructure.com/xsd/cccv1p0}'
for i in xml_docs['course_settings/module_meta.xml'].iter(CN + 'item'):
    r = i.find(CN + 'identifierref')
    assert r is None or r.text in rid, 'module-item verwijst naar onbekende inhoud'
alle_ids = rid + [m.get('identifier') for m in xml_docs['course_settings/module_meta.xml'].iter() if m.get('identifier')]
for p in paginas + opdrachten + quizzen:
    teksten = [p['b']] + [v['tekst'] + ''.join(o['html'] + o['fb'] for o in v['opties']) + v['fb_goed'] + v['fb_fout'] + v['fb_alg']
                          for v in p.get('vragen', [])]
    for u in re.findall(r'(?:href|src)="([^"]+)"', ''.join(teksten)):
        if u.startswith(('$WIKI_REFERENCE$', '$CANVAS_OBJECT_REFERENCE$')): assert u.rsplit('/', 1)[1] in rid, u
        elif u.startswith('$IMS-CC-FILEBASE$'): assert 'web_resources/' + unquote(u.split('/', 1)[1].split('?')[0]) in namen, u
    if p['soort'] == 'pagina' and len(tekst(p['b'])) < 40: waarsch.append(f'Pagina "{p["t"]}" is (bijna) leeg')
for o in opdrachten:  # opdrachten zoals Canvas ze inleest
    a = xml_docs[f'{o["id"]}/assignment_settings.xml']
    assert a.get('identifier') == o['id'], 'opdracht-id klopt niet'
    assert float(a.find(CN + 'points_possible').text) > 0, f'opdracht {o["t"]}: punten'
    assert all(s in INLEVER.values() for s in a.find(CN + 'submission_types').text.split(',')), f'opdracht {o["t"]}: inlevervorm'
Q = '{http://www.imsglobal.org/xsd/ims_qtiasiv1p2}'
for q in quizzen:  # quizzen zoals Canvas ze inleest: meta-pad = <toets-id>/assessment_meta.xml
    qti = xml_docs[f'non_cc_assessments/{q["id"]}.xml.qti']
    assert qti.find(Q + 'assessment').get('ident') == q['id'], 'quiz-id klopt niet'
    assert xml_docs[f'{q["id"]}/assessment_meta.xml'].get('identifier') == q['id'], 'quiz-meta-id klopt niet'
    idents = [i.get('ident') for i in qti.iter(Q + 'item')]
    assert idents and len(idents) == len(set(idents)), f'quiz {q["t"]}: vraag-id\'s niet uniek'
    alle_ids += idents
    for item in qti.iter(Q + 'item'):
        velden = {f.findtext(Q + 'fieldlabel'): f.findtext(Q + 'fieldentry') for f in item.iter(Q + 'qtimetadatafield')}
        ty = velden['question_type']
        scoren = [c for c in item.iter(Q + 'respcondition') if c.find(Q + 'setvar') is not None]
        if ty in KEUZE:
            labels = [l.get('ident') for l in item.iter(Q + 'response_label')]
            assert len(labels) >= 2 and len(labels) == len(set(labels)), f'quiz {q["t"]}: antwoordopties'
            assert len(scoren) == 1, f'quiz {q["t"]}: één scoreregel per vraag'
            goed = [c.text for c in scoren[0].iter(Q + 'varequal')]
            if ty == 'multiple_answers_question':
                goed = [c.text for c in scoren[0].find(Q + 'conditionvar').find(Q + 'and') if c.tag == Q + 'varequal']
                assert goed, f'quiz {q["t"]}: geen goed antwoord'
            else:
                assert len(goed) == 1, f'quiz {q["t"]}: precies één goed antwoord'
            assert set(goed) <= set(labels), f'quiz {q["t"]}: goed antwoord bestaat niet'
        elif ty == 'short_answer_question':
            assert len(scoren) == 1 and [c.text for c in scoren[0].iter(Q + 'varequal')], f'quiz {q["t"]}: invulvraag zonder goed antwoord'
        else:
            assert ty == 'essay_question' and not scoren, f'quiz {q["t"]}: onbekend vraagtype'
        assert float(velden['points_possible']) > 0, f'quiz {q["t"]}: punten'
        fb = {f.get('ident') for f in item.iter(Q + 'itemfeedback')}
        assert {d.get('linkrefid') for d in item.iter(Q + 'displayfeedback')} <= fb, f'quiz {q["t"]}: feedback ontbreekt'
assert len(alle_ids) == len(set(alle_ids)), 'identifiers zijn niet uniek'
gebruikte_ids = {r for _, its, _ in modules for _, _, r, _, _, _ in its if r}
los = [k for k, (i, _) in bestanden.items() if i not in gebruikte_ids]

grootte = os.path.getsize(UIT)
print(f'GEBOUWD: {UIT}')
print(f'{len(modules)} modules, {len(paginas)} pagina\'s, {len(opdrachten)} opdrachten, {len(quizzen)} quizzen, '
      f'{len(bestanden)} bestanden, {len(links)} externe links, {grootte / 1e6:.1f} MB')
for t, its, pub in modules:
    print(f'  - {t}: {len(its)} items' + ('' if pub else ' (NIET GEPUBLICEERD)'))
if voor: print(f'Voorpagina: {voor[0]["t"]}')
if lu_teller[0]: print(f'Leeruitkomsten: {lu_teller[0]} (elk met gedrag, inhoud en context)')
for o in opdrachten:
    print(f'Opdracht: {o["t"]} ({o["punten"]:g} punten, inleveren: {", ".join(o["inleveren"])}'
          + (f', deadline {o["due"]} UTC' if o['due'] else '') + ('' if o['pub'] else ', niet gepubliceerd') + ')')
for q in quizzen:
    print(f'Quiz: {q["t"]} ({"toets" if q["type"] == "assignment" else "oefenquiz"}, {len(q["vragen"])} vragen, {q["punten"]:g} punten, '
          f'pogingen: {"onbeperkt" if q["pogingen"] == -1 else q["pogingen"]}' + (f', {q["tijd"]} min' if q['tijd'] else '')
          + ('' if q['pub'] else ', niet gepubliceerd') + ')')
if los: print(f'Bestanden die alleen via een link in een pagina bereikbaar zijn: {len(los)}')
if grootte > 500e6: waarsch.append('De zip is groter dan 500 MB; veel Canvas-omgevingen weigeren dat bij importeren')
for w in dict.fromkeys(waarsch): print('LET OP:', w)
print('Controle: zip, XML, verwijzingen, interne links' + (', opdrachten en quizvragen' if opdrachten or quizzen else '') + ' in orde.')

# ---------------------------------------------------------------- voorbeeld
schrijf_voorbeeld()
