"""Crop original scan regions for the page-by-page fidelity review.
Usage: python3 scripts/book_review/crop.py tables|page <n> [<n> ...]
Writes PNG bands to /tmp/book-review and prints the current site content beside them."""
from __future__ import annotations
import json, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RENDER = Path('/tmp/book-work/render')
OUT = Path('/tmp/book-review')
BIG = 300 / 180
BAND = 560


def flipped(page: int) -> bool:
    return (page <= 60 and page % 2 == 0) or (page >= 61 and page % 2 == 1)


def original(page: int) -> Image.Image:
    image = Image.open(RENDER / f'page-{page:03d}.png').convert('RGB')
    return image.rotate(180) if flipped(page) else image


def bands(image: Image.Image, x: float, y: float, w: float, h: float, name: str) -> list[str]:
    files = []
    top = y
    index = 0
    while top < y + h:
        bottom = min(top + BAND, y + h)
        box = tuple(int(v * BIG) for v in (max(x - 8, 0), max(top - 8, 0), x + w + 8, bottom + 8))
        file = OUT / f'{name}-{index}.png'
        image.crop(box).save(file)
        files.append(str(file))
        top = bottom - 30 if bottom < y + h else bottom
        index += 1
    return files


def main() -> None:
    mode, pages = sys.argv[1], [int(v) for v in sys.argv[2:]]
    OUT.mkdir(exist_ok=True)
    for n in pages:
        data = json.loads((ROOT / f'public/book/pages/page-{n:03d}.json').read_text())
        image = original(n)
        if mode == 'page':
            print(n, bands(image, 60, 60, data['width'] - 120, data['height'] - 120, f'p{n:03d}'))
            for i, text in enumerate(data['texts']):
                print(f'  T{i} y={text["y"]:.0f} {text["text"]!r}')
        for t, table in enumerate(data['tables']):
            if mode == 'tables':
                print(n, t, bands(image, table['x'], table['y'], table['w'], table['h'], f'p{n:03d}-t{t}'))
            for r, row in enumerate(table['rows']):
                print(f'  t{t} r{r} {json.dumps(row, ensure_ascii=False)}')


if __name__ == '__main__':
    main()
