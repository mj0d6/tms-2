"""Independent second reading: Tesseract on the 300dpi scan of each reviewed table, compared word by word
with the reviewed transcription. Prints only the differences, numbers first.
Usage: python3 scripts/book_review/second_read.py <n> [...]"""
from __future__ import annotations
import json, re, sys
from collections import Counter
from pathlib import Path
import pytesseract
sys.path.insert(0, str(Path(__file__).resolve().parent))
from crop import original, BIG, ROOT

TAG = re.compile(r'</?[biu]>|\n~[\d.]+(?=\n)')
WORD = re.compile(r"[A-Za-z0-9]+(?:[-/.'][A-Za-z0-9]+)*")


def words(text: str) -> Counter:
    return Counter(w.lower() for w in WORD.findall(text))


for n in [int(v) for v in sys.argv[1:]]:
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
