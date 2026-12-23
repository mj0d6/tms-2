"""Measure layout facts from the scan for the fidelity review: table row boundaries and the footer position.
Usage: python3 scripts/book_review/measure.py rows <n> [...]   -> writes y/h/rowHeights into the page review file
       python3 scripts/book_review/measure.py footer            -> rewrites footer.json for all pages"""
from __future__ import annotations
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RENDER = Path('/tmp/book-work/render')


def scan(n: int) -> np.ndarray:
    return np.array(Image.open(RENDER / f'upright-{n:03d}.png').convert('RGB')).astype(int)


def row_bounds(a: np.ndarray, table: dict) -> list[int]:
    x0, x1 = int(table['x']) + 4, int(table['x'] + table['w']) - 4
    y0, y1 = int(table['y']) - 12, int(table['y'] + table['h']) + 12
    lum = a[y0:y1, x0:x1].mean(axis=2)
    white = np.percentile(lum, 90)
    dark = (lum < white - 45).mean(axis=1)
    line = dark > 0.55
    groups, start = [], None
    for i, flag in enumerate(line):
        if flag and start is None:
            start = i
        if not flag and start is not None:
            groups.append((start, i - 1)); start = None
    if start is not None:
        groups.append((start, len(line) - 1))
    bounds = []
    for s, e in groups:
        if e - s > 12:  # the filled header: its top and bottom are both boundaries
            bounds += [s + y0, e + y0]
        else:
            bounds.append((s + e) // 2 + y0)
    return bounds


def footer_y(a: np.ndarray) -> int | None:
    sub = a[1700:2060, 60:1430]
    colour = (sub.max(axis=2) - sub.min(axis=2) > 9) & (sub.min(axis=2) < 248)
    frac = colour.mean(axis=1)
    rows = np.where(frac > 0.3)[0]
    if len(rows) < 6:
        return None
    best, cur = [], [rows[0]]
    for r in rows[1:]:
        if r - cur[-1] <= 6:
            cur.append(r)
        else:
            if len(cur) > len(best): best = cur
            cur = [r]
    if len(cur) > len(best): best = cur
    return int((best[0] + best[-1]) / 2) + 1700


def main() -> None:
    if sys.argv[1] == 'footer':
        out = {str(n): footer_y(scan(n)) for n in range(2, 205)}
        (HERE / 'footer.json').write_text(json.dumps(out))
        print({k: v for k, v in out.items() if int(k) >= 180})
        return
    for n in [int(v) for v in sys.argv[2:]]:
        file = HERE / 'pages' / f'{n:03d}.json'
        review = json.loads(file.read_text())
        page = json.loads((ROOT / f'public/book/pages/page-{n:03d}.json').read_text())
        a = scan(n)
        for key, patch in review['tables'].items():
            bounds = row_bounds(a, page['tables'][int(key)])
            rows = len(patch['rows'])
            if len(bounds) != rows + 1:
                print(n, key, 'MISMATCH', len(bounds), 'bounds for', rows, 'rows', bounds)
                continue
            total = bounds[-1] - bounds[0]
            patch['y'], patch['h'] = bounds[0], total
            patch['rowHeights'] = [round((b - a_) / total * 100, 3) for a_, b in zip(bounds, bounds[1:])]
            print(n, key, 'ok', bounds[0], total)
        file.write_text(json.dumps(review, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
