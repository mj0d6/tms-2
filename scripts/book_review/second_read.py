"""Independent second reading: Tesseract on the 300dpi scan of each reviewed table, compared word by word
with the reviewed transcription. Prints only the differences, numbers first.
Usage: python3 scripts/book_review/second_read.py <n> [...]"""
from __future__ import annotations
import json, re, sys, os
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import pytesseract
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).resolve().parent))
from crop import original, BIG, ROOT

TAG = re.compile(r'</?[biu]>|\n~[\d.]+(?=\n)')
WORD = re.compile(r"[A-Za-z0-9]+(?:[-/.'][A-Za-z0-9]+)*")


def words(text: str) -> Counter:
    return Counter(w.lower() for w in WORD.findall(text))


def compare(n: int) -> dict:
    page = json.loads((ROOT / f'public/book/pages/page-{n:03d}.json').read_text())
    scan = Path(f'/tmp/scan/p{n}.png')
    if scan.exists():
        image = Image.open(scan).convert('RGB')
        from crop import flipped
        if flipped(n):
            image = image.rotate(180)
    else:
        image = original(n)
    scale = image.width / page['width']
    draw = ImageDraw.Draw(image)
    for region in page['images']:
        draw.rectangle(tuple(int(v * scale) for v in (region['x'], region['y'], region['x'] + region['w'], region['y'] + region['h'])), fill='white')
    ocr = words(pytesseract.image_to_string(image, config='--psm 4'))
    content = [text['text'] for text in page['texts']]
    for line in page.get('contentsLines', []):
        content += [str(line['number']), line['title'], str(line['page'])]
    for table in page['tables']:
        content += [' '.join(row) for row in table['rows']]
    mine = words(TAG.sub('', ' '.join(content)))
    only_ocr, only_mine = ocr - mine, mine - ocr
    digits = lambda c: {k: v for k, v in c.items() if any(ch.isdigit() for ch in k)}
    result = {'page': n, 'shared': sum((ocr & mine).values()), 'numbers_only_ocr': digits(only_ocr), 'numbers_only_book': digits(only_mine), 'words_only_ocr': dict(only_ocr), 'words_only_book': dict(only_mine), 'automatic_only': True}
    return result


if __name__ == '__main__' and '--all' in sys.argv:
    os.environ['OMP_THREAD_LIMIT'] = '1'
    output = Path(sys.argv[sys.argv.index('--all') + 1])
    with ProcessPoolExecutor(max_workers=2) as pool:
        results = []
        for result in pool.map(compare, range(1, 205)):
            results.append(result)
            print('second reading', result['page'], 'shared', result['shared'], flush=True)
    output.write_text(json.dumps(results, ensure_ascii=False, indent=1))

for n in ([] if '--all' in sys.argv else [int(v) for v in sys.argv[1:]]):
    page = json.loads((ROOT / f'public/book/pages/page-{n:03d}.json').read_text())
    image = original(n)
    for t, table in enumerate(page['tables']):
        if not table.get('rich'):
            continue
        box = tuple(int(v * BIG) for v in (table['x'], table['y'], table['x'] + table['w'], table['y'] + table['h']))
        ocr = words(pytesseract.image_to_string(image.crop(box), config='--psm 6'))
        mine = words(TAG.sub('', '\n'.join(' '.join(row) for row in table['rows'])).replace('\n', ' '))
        only_ocr = ocr - mine
        only_mine = mine - ocr
        digits = lambda c: {k: v for k, v in c.items() if any(ch.isdigit() for ch in k)}
        print(f'page {n} t{t}: shared {sum((ocr & mine).values())} | numbers only-ocr {digits(only_ocr)} only-reviewed {digits(only_mine)}')
        print('   words only-ocr:', dict(only_ocr - Counter(digits(only_ocr))))
        print('   words only-reviewed:', dict(only_mine - Counter(digits(only_mine))))
