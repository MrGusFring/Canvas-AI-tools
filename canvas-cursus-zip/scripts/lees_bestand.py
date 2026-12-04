#!/usr/bin/env python3
"""
Leest Word (.docx) en PowerPoint (.pptx) zonder extra pakketten en drukt de tekst af
als eenvoudige Markdown: koppen (#), opsommingen (-), tabellen (|) en links.
Voor .html, .htm, .md en .txt drukt het de tekst af. Een PDF lees je beter direct in.

Gebruik:
    python3 lees_bestand.py bestand.docx [meer bestanden of mappen ...]
Een map wordt in zijn geheel doorlopen (alle ondersteunde bestanden, op naam gesorteerd).
"""
import html, os, re, sys, zipfile
import xml.etree.ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
PR = '{http://schemas.openxmlformats.org/package/2006/relationships}'

def rels(z, pad):
    try:
        x = ET.fromstring(z.read(pad))
        return {r.get('Id'): r.get('Target') for r in x.iter(PR + 'Relationship')}
    except KeyError:
        return {}

def run_tekst(el, rl):
    uit = []
    for c in el:
        if c.tag == W + 'r':
            for t in c:
                if t.tag == W + 't': uit.append(t.text or '')
                elif t.tag in (W + 'br', W + 'cr'): uit.append(' ')
                elif t.tag == W + 'tab': uit.append(' ')
        elif c.tag == W + 'hyperlink':
            tt = run_tekst(c, rl); u = rl.get(c.get(R + 'id'), '')
            uit.append(f'[{tt}]({u})' if u.startswith('http') else tt)
        elif c.tag in (W + 'ins', W + 'smartTag', W + 'sdt', W + 'sdtContent', W + 'fldSimple'):
            uit.append(run_tekst(c, rl))
    return ''.join(uit)

def docx(pad):
    z = zipfile.ZipFile(pad); rl = rels(z, 'word/_rels/document.xml.rels')
    body = ET.fromstring(z.read('word/document.xml')).find(W + 'body')
    uit = []
    def para(p):
        t = run_tekst(p, rl).strip()
        if not t: return
        st = p.find(f'{W}pPr/{W}pStyle'); st = st.get(W + 'val', '') if st is not None else ''
        m = re.search(r'(?:Heading|Kop)(\d)', st, re.I)
        if m: uit.append('#' * min(int(m[1]) + 1, 6) + ' ' + t)
        elif re.search(r'^Title$|^Titel$', st, re.I): uit.append('# ' + t)
        elif p.find(f'{W}pPr/{W}numPr') is not None or re.search(r'List|Lijst', st, re.I): uit.append('- ' + t)
        else: uit.append(t)
    def walk(el):
        for c in el:
            if c.tag == W + 'p': para(c)
            elif c.tag == W + 'tbl':
                rows = []
                for tr in c.iter(W + 'tr'):
                    cells = [' / '.join(x for x in (run_tekst(p, rl).strip() for p in tc.iter(W + 'p')) if x) for tc in tr.findall(W + 'tc')]
                    rows.append('| ' + ' | '.join(cells) + ' |')
                if rows: uit.append('\n'.join([rows[0], '|' + ' --- |' * rows[0].count(' | ') + ' --- |'] + rows[1:]))
            elif c.tag in (W + 'sdt', W + 'sdtContent'): walk(c)
    walk(body)
    return '\n\n'.join(uit)

def pptx(pad):
    z = zipfile.ZipFile(pad)
    dia = sorted((n for n in z.namelist() if re.match(r'ppt/slides/slide\d+\.xml$', n)), key=lambda n: int(re.findall(r'\d+', n)[-1]))
    uit = []
    for i, n in enumerate(dia, 1):
        x = ET.fromstring(z.read(n)); regels = []
        for p in x.iter(A + 'p'):
            t = ''.join(r.text or '' for r in p.iter(A + 't')).strip()
            if t: regels.append(t)
        rl = rels(z, n.replace('slides/', 'slides/_rels/') + '.rels')
        notities = ''
        for tgt in rl.values():
            if 'notesSlide' in tgt:
                np_ = os.path.normpath(os.path.join('ppt/slides', tgt)).replace('\\', '/')
                try:
                    nx = ET.fromstring(z.read(np_))
                    notities = ' '.join(t for t in (''.join(r.text or '' for r in p.iter(A + 't')).strip() for p in nx.iter(A + 'p')) if t and not t.isdigit())
                except KeyError: pass
        uit.append(f'## Dia {i}' + (f': {regels[0]}' if regels else '') + '\n' + '\n'.join('- ' + r for r in regels[1:]) + (f'\n\nNotities: {notities}' if notities else ''))
    return '\n\n'.join(uit)

def platte_html(pad):
    h = open(pad, encoding='utf-8', errors='replace').read()
    h = re.sub(r'(?is)<(script|style).*?</\1>', '', h)
    h = re.sub(r'(?i)<h([1-6])[^>]*>', lambda m: '\n\n' + '#' * int(m[1]) + ' ', h)
    h = re.sub(r'(?i)<li[^>]*>', '\n- ', h)
    h = re.sub(r'(?i)<(p|div|br|tr|table)[^>]*>', '\n', h)
    return re.sub(r'\n\s*\n+', '\n\n', html.unescape(re.sub(r'<[^>]+>', '', h))).strip()

def lees(pad):
    ext = os.path.splitext(pad)[1].lower()
    if ext == '.docx': return docx(pad)
    if ext == '.pptx': return pptx(pad)
    if ext in ('.html', '.htm'): return platte_html(pad)
    if ext in ('.md', '.txt'): return open(pad, encoding='utf-8', errors='replace').read()
    return None

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    paden = []
    for a in sys.argv[1:]:
        if os.path.isdir(a):
            for d, _, fs in os.walk(a):
                paden += [os.path.join(d, f) for f in sorted(fs) if not f.startswith(('.', '~$'))]
        else: paden.append(a)
    for p in paden:
        try: t = lees(p)
        except Exception as e: t = f'(kon niet lezen: {e})'
        if t is None:
            print(f'\n===== {p} =====\n(niet ondersteund door dit script; lees dit bestand op een andere manier)'); continue
        print(f'\n===== {p} =====\n{t}')

if __name__ == '__main__':
    main()
