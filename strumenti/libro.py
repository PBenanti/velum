"""Produce il PDF della guida: apre libro.html in Chrome, lo stampa, legge a che pagina cade ogni capitolo
e lo ristampa con i numeri nell'indice. Uso: python3 strumenti/libro.py (dalla radice del repository)."""
import asyncio, json, os, re, subprocess, sys, tempfile
from PIL import Image
from pypdf import PdfReader
from playwright.async_api import async_playwright

RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
USCITA = os.path.join(RADICE, 'guida', 'L-ordine-e-lo-scarto.pdf')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

def prepara_immagini():
    """Copie ridotte per il PDF (lato lungo 1400 pixel) e dimensioni nel manifesto, che la pagina usa per le linee."""
    im = json.load(open(os.path.join(RADICE, 'guida', 'immagini.json')))
    for m in im.values():
        if m.get('file'):
            with Image.open(os.path.join(RADICE, 'guida', m['file'])) as i: m['w'], m['h'] = i.size
    json.dump(im, open(os.path.join(RADICE, 'guida', 'immagini.json'), 'w'), ensure_ascii=False, indent=1)
    d = os.path.join(RADICE, 'guida', '_pdf', 'tavole'); os.makedirs(d, exist_ok=True)
    for m in im.values():
        if m.get('file'):
            with Image.open(os.path.join(RADICE, 'guida', m['file'])) as i:
                i = i.convert('RGB'); i.thumbnail((1400, 1400), Image.LANCZOS); i.save(os.path.join(d, os.path.basename(m['file'])), quality=82, optimize=True)

async def stampa(pagina, url, dove):
    await pagina.goto(url); await pagina.wait_for_selector('html[data-pronto]', timeout=120000); await pagina.wait_for_timeout(800)
    await pagina.pdf(path=dove, prefer_css_page_size=True, print_background=True)

def trova_pagine(pdf):
    """Pagina su cui cade ogni capitolo, la premessa e l'elenco: si riconoscono dalle intestazioni."""
    r = PdfReader(pdf); esito = {}
    for n, p in enumerate(r.pages, 1):
        t = re.sub(r'\s+', ' ', p.extract_text() or '')
        testa = re.sub(r'^\s*\d+\s*', '', t)[:60]          # senza il numero di pagina, che l'estrazione mette per primo
        m = re.search(r'\bcapitolo (\d+)\b', testa, re.I)
        if m and f'{int(m.group(1)):02d}' not in esito: esito[f'{int(m.group(1)):02d}'] = n
        if testa.lower().startswith('come leggere questa guida') and 'pre' not in esito: esito['pre'] = n
        if testa.lower().startswith('elenco delle tavole') and 'tav' not in esito: esito['tav'] = n
    return esito, len(r.pages)

async def main():
    prepara_immagini()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8799', '--directory', RADICE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); await asyncio.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            pg = await b.new_page(); base = 'http://localhost:8799/libro.html?tavole=guida/_pdf/'
            bozza = os.path.join(tempfile.gettempdir(), 'libro-bozza.pdf')
            await stampa(pg, base, bozza); pagine, tot = trova_pagine(bozza); print('prima passata:', tot, 'pagine;', len(pagine), 'segni trovati')
            await stampa(pg, base + '&pagine=' + ','.join(f'{k}:{v}' for k, v in pagine.items()), USCITA)
            dopo, tot2 = trova_pagine(USCITA); print('seconda passata:', tot2, 'pagine; indice stabile:', dopo == pagine)
            await b.close()
    finally: srv.terminate()
    print(USCITA, round(os.path.getsize(USCITA) / 1e6, 1), 'MB')

asyncio.run(main())
