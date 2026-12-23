from __future__ import annotations
import json
import re
import hashlib
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import numpy as np
import pytesseract
from pytesseract import Output
from extract_book import TEMP_PAGES, FINAL_PAGES, RENDER, WORDS, BIG, make_texts, upload_images, leader_rules, save_page, cell_text, segment_metrics, ink_color, make_tables
from book_contents import contents_lines
from book_matrix import build_matrix


def one(n: int):
    old = json.loads((FINAL_PAGES / f'page-{n:03d}.json').read_text())
    fresh = json.loads((TEMP_PAGES / f'page-{n:03d}.json').read_text())
    if n == 1:
        return old
    rgb = np.array(Image.open(RENDER / f'upright-{n:03d}.png').convert('RGB'))
    meta = json.loads((WORDS / f'page-{n:03d}.json').read_text())
    fresh['images'] = old['images']
    if 21 <= n <= 181:
        # Crop each figure between the last prose line and its caption. Tiny screenshot labels
        # must remain inside original artwork, never become stretched pseudo-prose.
        lines = {}
        for word in meta['words']:
            lines.setdefault(tuple(word['line']), []).append(word)
        ordered = sorted(lines.values(), key=lambda line: min(w['y'] for w in line))
        caps = [(min(w['y'] for w in line), ' '.join(w['text'] for w in sorted(line, key=lambda w:w['x']))) for line in ordered if ' '.join(w['text'] for w in sorted(line, key=lambda w:w['x'])).lower().startswith('figure')]
        images = []
        previous = 100
        for i,(cy,caption) in enumerate(caps):
            normal = [line for line in ordered if previous < min(w['y'] for w in line) < cy - 25 and 19.4 <= np.median([w['h'] for w in line]) <= 38 and re.match(r'^(?:[0-9]+\.\s|[A-Z]\.\s|Once |Note:|In case |If |The |Bank |Merchant |Store |Department |Terminal )', ' '.join(w['text'] for w in sorted(line, key=lambda w:w['x'])))]
            top = max([max(w['y'] + w['h'] for w in line) + 12 for line in normal] + [previous])
            small = [word for word in meta['words'] if top <= word['y'] < cy - 12 and word['h'] < 18 and 110 < word['x'] < 1390]
            if cy-top > 70 and len(small) >= 3:
                x,y,w,h=110,int(top),1280,int(cy-10-top)
                file=Path(f'/tmp/book-work/crops/revised-{n:03d}-{i}.png')
                Image.fromarray(rgb).crop((x,y,x+w,y+h)).save(file)
                digest=hashlib.sha256(file.read_bytes()).hexdigest()[:12]
                pointer=Path(f'src/assets/book/revised-{n:03d}-{i}-{digest}.png.asset.json').resolve()
                im={'x':x,'y':y,'w':w,'h':h,'alt':caption,'url':''}
                if pointer.exists(): im['url']=json.loads(pointer.read_text())['url']
                else: im.update({'_file':str(file),'_pointer':str(pointer)})
                images.append(im)
            previous = cy+35
        if images:
            fresh['images'] = images
            # Keep uncaptained original diagrams outside the new figures.
            for im in old['images']:
                if not any(abs(im['y']+im['h']-(new['y']+new['h']))<100 or (new['y'] <= im['y'] < new['y']+new['h']) for new in images) and 'Original figure' not in im['alt']:
                    fresh['images'].append(im)
    if n in {12,13,14}:
        boxes={12:[(300,420,950,310),(480,1160,530,335)],13:[(300,475,970,410),(315,1170,975,300)],14:[(430,470,650,960)]}[n]
        fresh['images']=[]
        for i,(x,y,w,h) in enumerate(boxes):
            file=Path(f'/tmp/book-work/crops/diagram-{n}-{i}.png')
            Image.fromarray(rgb).crop((x,y,x+w,y+h)).save(file)
            digest=hashlib.sha256(file.read_bytes()).hexdigest()[:12]
            pointer=Path(f'src/assets/book/diagram-{n}-{i}-{digest}.png.asset.json').resolve()
            im={'x':x,'y':y,'w':w,'h':h,'alt':f'Original diagram from page {n}','url':''}
            if pointer.exists():im['url']=json.loads(pointer.read_text())['url']
            else:im.update({'_file':str(file),'_pointer':str(pointer)})
            fresh['images'].append(im)
    if n not in {184, 189, 198, 200}:
        fresh['tables'] = old['tables']
    if n in {12,13,14}: fresh['tables']=[]
    if 21 <= n <= 181:
        fresh['tables'] = [t for t in fresh['tables'] if not any(im['y'] <= t['y'] + t['h']/2 <= im['y']+im['h'] for im in fresh['images'])]
    if n == 2:
        fresh['tables'][0]['rows'] = [['Revision History']]
        fresh['tables'][0]['fontSize'] = 24
        fresh['tables'][0]['styles'][0][0].update({'background':'#42786f','color':'#ffffff','bold':True,'align':'left'})
        table=fresh['tables'][1]
        table['rows']=[['Version#','Date','Description','Author'],['1.0','9-Apr-26','First final version of the TMS2 user guide\nfor externals.','Reem I. Almousa']]
        table['fontSize']=22
        table['h']=124
        table['rowHeights']=[40,60]
    if n in {37,44}:
        table=fresh['tables'][0]
        table['rows']=[['Result'],['A. If Approved by Checker User --> Supported Card Scheme has been added successfully.' if n==37 else 'A. If Approved by Checker User --> Supported Card Scheme has been updated successfully.', 'B. If Rejected by Checker User --> Rejected Supported Card Scheme record in the Pending list with rejected status and rejection reason in the remark field.']]
        table['rows'][1]=['\n\n'.join(table['rows'][1])]
        table['rowHeights']=[12,88]
    if n == 196:
        table = fresh['tables'][0]
        table['columnWidths'] = [18.489, 10.45, 17.122, 53.939]
        table['rows'] = [[''] * 4 for row in table['rows']]
        table['styles'] = [[row[0], row[0], row[1], row[2]] for row in table['styles']]
    # Refresh text inside the original semantic table geometry, not the shape of the table.
    for table in fresh['tables']:
        xs = [table['x']]
        for width in table['columnWidths']:
            xs.append(xs[-1] + table['w'] * width / 100)
        ys = [table['y']]
        for height in table.get('rowHeights', [100 / len(table['rows'])] * len(table['rows'])):
            ys.append(ys[-1] + table['h'] * height / 100)
        sizes = []
        for r, row in enumerate(table['rows']):
            for c, previous in enumerate(row):
                text, inside = cell_text(meta['words'], xs[c], ys[r], xs[c + 1], ys[r + 1])
                if text and n not in {2,37,44,204}:
                    row[c] = text
                if inside:
                    height, _ = segment_metrics(inside)
                    sizes.append(height / 0.70)
        if sizes:
            table['fontSize'] = round(max(12, min(28, float(np.median(sizes)))), 2)
    for table in fresh['tables']:
        if 182 <= n <= 199 and len(table['columnWidths']) == 4:
            table['rows'][0] = ['Field Name', 'Mandatory/\nOptional', 'Validation', 'Description']
    if n in {200, 201, 202}:
        box = {200: (104, 352, 1205, 1485), 201: (114, 213, 1208, 1556), 202: (102, 284, 1205, 175)}[n]
        fresh['tables'] = [build_matrix(n, box)]
    # Restore a known missing heading cell in chapter overview tables.
    for table in fresh['tables']:
        if len(table['rows']) == 3 and len(table['columnWidths']) == 2 and not any(row[0].strip() for row in table['rows']):
            for row, title in zip(table['rows'], ['Objective', 'Audience', 'Navigation']):
                row[0] = title
    excluded = [(im['x'], im['y'], im['w'], im['h']) for im in fresh['images']]
    excluded += [(t['x'], t['y'], t['w'], t['h']) for t in fresh['tables']]
    fresh['texts'] = make_texts(rgb, meta['words'], excluded)
    # Re-read isolated prose blocks at line level. This avoids page segmentation joining distant captions.
    for text in fresh['texts']:
        text['size'] = max(12, text['size'])
    if 3 <= n <= 7:
        fresh['contentsLines'] = contents_lines(n)
        fresh['images'] = []
        fresh['texts'] = [t for t in fresh['texts'] if t['y'] > 1850 or (n == 3 and t['y'] < 370)]
        fresh['rules'] = [r for r in fresh['rules'] if not r.get('dotted')]
    fresh['rules']=[r for r in fresh['rules'] if r['y'] < 1850]
    fresh['texts']=[t for t in fresh['texts'] if t['size'] <= 50 and t['text'] != 'Public - عام']
    # Each scanned page has a printed page number even when OCR misses it.
    fresh['texts'] = [t for t in fresh['texts'] if not(t['y'] > 1770 and t['x'] < 200)]
    fresh['texts'].append({'x':105,'y':1880,'w':65,'h':24,'text':str(n),'size':22,'color':'#667077','bold':False})
    fresh.pop('elapsed', None)
    return fresh


def main():
    with ThreadPoolExecutor(3) as ex:
        pages = list(ex.map(one, range(1, 205)))
    for start in range(0, 204, 12):
        batch = pages[start:start+12]
        upload_images(batch)
        for page in batch:
            save_page(page, True)
        print(f"Saved {batch[0]['number']}–{batch[-1]['number']}", flush=True)


if __name__ == '__main__':
    main()
