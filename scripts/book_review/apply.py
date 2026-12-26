"""Apply the source-reviewed corrections in scripts/book_review/pages to public/book/pages
and rebuild scripts/book_review/ledger.json. Run after any regeneration of the book pages.

Page file: {"checks": {"text","numbers","tables","shape": "matched"|"corrected"|"pending"},
            "pending": ["unreadable spot ..."], "notes": "...",
            "tables": {"0": {"rows": [[...]], "align": ["left",...], "fontSize": 21, "rowHeights": [...]}},
            "texts": {"3": {"text": "..."}}, "dropTexts": [5]}"""
from __future__ import annotations
import difflib
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
PAGES = HERE.parents[1] / 'public/book/pages'
LEDGER = HERE / 'ledger.json'
CHECKS = ('text', 'numbers', 'tables', 'shape')
FOOTER_REFERENCE = 1934
SOURCE_FIXES = HERE / 'source_fixes.json'
# Scan misreadings that repeat across the book; each was checked against the source pages.
COMMON = [
    (re.compile(r'["“]Pending["”]{1,2}'), '“Pending”'),
    (re.compile(r' — (?=Click|Select)'), ' → '),
    (re.compile(r'(Part \d: (?:Maker|Checker) User) ?[-—~] ?'), r'\1 – '),
    (re.compile(r'"([^"“”]+)["”]'), r'“\1”'),
    (re.compile(r'“([^"“”]+)"'), r'“\1”'),
    (re.compile(r'^(\d), (?=[A-Z])'), r'\1. '),
    (re.compile(r'^(Figure \d+), '), r'\1. '),
    (re.compile(r'Refe?ction|Refjection'), 'Rejection'),
    (re.compile(r'\brefecting\b'), 'rejecting'),
    (re.compile(r'\bPOl\b'), 'POI'),
    (re.compile(r'(?m)^\. If (Approved)'), r'A. If \1'),
    (re.compile(r'(?m)^\. If (Rejected)'), r'B. If \1'),
]


def apply_page(n: int, review: dict) -> int:
    file = PAGES / f'page-{n:03d}.json'
    page = json.loads(file.read_text())
    changed = 0
    for key, patch in review.get('tables', {}).items():
        table = page['tables'][int(key)]
        rows = patch['rows']
        width = len(table['columnWidths'])
        assert all(len(row) == width for row in rows), f'page {n} table {key}: column count'
        old = table['rows']
        for r, row in enumerate(rows):
            for c, cell in enumerate(row):
                if r >= len(old) or c >= len(old[r]) or old[r][c] != cell:
                    changed += 1
        table['rows'] = rows
        table['rich'] = True
        styles = table.get('styles') or []
        if styles:
            body = styles[1] if len(styles) > 1 else styles[0]
            body = [{k: v for k, v in cell.items() if k != 'valign'} for cell in body]
            styles = [styles[0]] + [[dict(cell) for cell in body] for _ in rows[1:]]
            for row in styles[1:]:
                for c, align in enumerate(patch.get('align', [])):
                    row[c]['align'] = align
            for row in styles[1:]:
                for cell in row:
                    for field in ('color', 'background'):
                        if field in patch:
                            cell[field] = patch[field]
            for r, aligns in patch.get('valign', {}).items():
                for c, value in enumerate(aligns):
                    styles[int(r)][c]['valign'] = value
            table['styles'] = styles
        for field in ('fontSize', 'rowHeights', 'h', 'y'):
            if field in patch:
                table[field] = patch[field]
        if 'rowHeights' in table:
            assert len(table['rowHeights']) == len(rows), f'page {n} table {key}: row heights'
    for key, patch in review.get('texts', {}).items():
        text = page['texts'][int(key)]
        if any(text.get(k) != v for k, v in patch.items()):
            changed += 1
        text.update(patch)
        if 'text' in patch and 'runs' not in patch:
            text.pop('runs', None)
    if 'replaceTables' in review and page['tables'] != review['replaceTables']:
        changed += len(page['tables'])
        page['tables'] = review['replaceTables']
    if 'replaceRules' in review:
        page['rules'] = review['replaceRules']
    drop = set(review.get('dropTextsMatching', []))
    kept = [text for text in page['texts'] if text['text'] not in drop]
    changed += len(page['texts']) - len(kept)
    page['texts'] = kept
    for text in review.get('addTexts', []):
        if not any(old['text'] == text['text'] and abs(old['x'] - text['x']) < 2 and abs(old['y'] - text['y']) < 2 for old in page['texts']):
            page['texts'].append(text)
            changed += 1
    if 'images' in review:
        images = []
        for image in review['images']:
            pointer = json.loads((HERE.parents[1] / image['pointer']).read_text())
            images.append({k: image[k] for k in ('x', 'y', 'w', 'h', 'alt')} | {'url': pointer['url']})
        if images != page['images']:
            changed += 1
            page['images'] = images
    if 'replaceTexts' in review and page['texts'] != review['replaceTexts']:
        changed += 1
        page['texts'] = review['replaceTexts']
    file.write_text(json.dumps(page, ensure_ascii=False, separators=(',', ':')))
    return changed


def corrected(value: str, pairs: list[list[str]]) -> str:
    for old, new in pairs:
        if not (old in new and new in value):
            value = value.replace(old, new)
    for pattern, new in COMMON:
        value = pattern.sub(new, value)
    return value


def move_runs(runs: list[dict], old: str, new: str) -> list[dict]:
    """Keep the emphasis boundaries of a line whose wording was corrected."""
    if ''.join(run['text'] for run in runs) != old:
        return []
    cuts, position = [], 0
    for run in runs:
        position += len(run['text'])
        cuts.append(position)
    moved = []
    for cut in cuts:
        target = len(new)
        for tag, a0, a1, b0, b1 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
            if a0 <= cut < a1 or (cut == a0 == a1):
                target = b0 + (cut - a0 if tag == 'equal' else 0)
                break
        moved.append(target)
    moved[-1] = len(new)
    starts = [0] + moved[:-1]
    return [{'text': new[a:b], 'bold': run['bold']} for run, a, b in zip(runs, starts, moved) if b > a]


def apply_source_fixes(n: int, fixes: dict) -> int:
    file = PAGES / f'page-{n:03d}.json'
    page = json.loads(file.read_text())
    before = json.dumps(page, ensure_ascii=False)
    pairs = fixes.get('replace', [])
    drop = set(fixes.get('drop', []))
    added = fixes.get('add', [])
    texts = [t for t in page['texts'] if t['text'] not in drop and not any(t['text'] == a['text'] and abs(t['y'] - a['y']) < 2 and abs(t['x'] - a['x']) < 2 for a in added)]
    seen = set()
    page['texts'] = []
    for text in texts:
        value = corrected(text['text'], pairs)
        if value != text['text']:
            if 'runs' in text:
                text['runs'] = move_runs(text['runs'], text['text'], value) or text['runs']
                if ''.join(run['text'] for run in text['runs']) != value:
                    text.pop('runs')
            text['text'] = value
        key = (value, round(text['x']), round(text['y']))
        if key not in seen:
            seen.add(key)
            page['texts'].append(text)
    page['texts'] += added
    for table in fixes.get('addTables', []):
        if not any(old['y'] == table['y'] for old in page['tables']):
            page['tables'].append(table)
    for table in page['tables']:
        table['rows'] = [[corrected(cell, pairs) for cell in row] for row in table['rows']]
        rows = table['rows']
        if len(rows) == 2 and len(rows[0]) == 1 and 'successfully' in rows[1][0].replace('\n', ' '):
            rows[0] = ['Result']
        if len(rows) == 3 and rows[0][0] == 'Objective':
            rows[2][0] = 'Navigation'
            if rows[2][1].startswith('Menu ->'):
                rows[2][1] = '“Onboarding” ' + rows[2][1]
    if 'images' in fixes:
        page['images'] = [{k: image[k] for k in ('x', 'y', 'w', 'h', 'alt')} | {'url': json.loads((HERE.parents[1] / image['pointer']).read_text())['url']} for image in fixes['images']]
    captions = sorted((t['y'], t['text']) for t in page['texts'] if re.match(r'Figure \d+\. ', t['text']))
    for image in page['images']:
        if image['w'] > 440 and image['h'] > 60 and (image['alt'].startswith('Figure') or image['alt'].startswith('Original diagram')):
            image['alt'] = next((text for y, text in captions if y > image['y']), image['alt'])
    after = json.dumps(page, ensure_ascii=False)
    if after != before:
        file.write_text(json.dumps(page, ensure_ascii=False, separators=(',', ':')))
    return after != before


def place_footer(n: int, detected: int | None) -> None:
    """The scan shifts some sheets vertically; the ornament and page number follow the scanned position."""
    file = PAGES / f'page-{n:03d}.json'
    page = json.loads(file.read_text())
    shift = 0 if detected is None else detected - FOOTER_REFERENCE
    if abs(shift) <= 3:
        shift = 0
    page.pop('footerShift', None)
    if shift:
        page['footerShift'] = shift
    for text in page['texts']:
        if text['text'] == str(n) and text['x'] == 105:
            text['y'] = 1880 + shift
    file.write_text(json.dumps(page, ensure_ascii=False, separators=(',', ':')))


def main() -> None:
    footers = json.loads((HERE / 'footer.json').read_text())
    for n in range(2, 205):
        place_footer(n, footers.get(str(n)))
    ledger = json.loads(LEDGER.read_text()) if LEDGER.exists() else {}
    source_fixes = json.loads(SOURCE_FIXES.read_text())
    for n in range(1, 205):
        entry = ledger.get(str(n), {'corrections': 0})
        file = HERE / 'pages' / f'{n:03d}.json'
        if file.exists():
            review = json.loads(file.read_text())
            entry['corrections'] = entry.get('corrections', 0) + apply_page(n, review)
            entry['checks'] = {name: review.get('checks', {}).get(name, 'pending') for name in CHECKS}
            entry['pending'] = review.get('pending', [])
            if review.get('notes'):
                entry['notes'] = review['notes']
            entry['approved'] = all(v in ('matched', 'corrected') for v in entry['checks'].values()) and not entry['pending']
        else:
            entry.update({'checks': {name: 'not reviewed' for name in CHECKS}, 'pending': [], 'approved': False})
        if apply_source_fixes(n, source_fixes.get(str(n), {})):
            entry['corrections'] = entry.get('corrections', 0) + 1
        ledger[str(n)] = entry
    LEDGER.write_text(json.dumps(ledger, ensure_ascii=False, indent=1))
    approved = [n for n, e in ledger.items() if e['approved']]
    print('approved', len(approved), 'corrections', sum(e['corrections'] for e in ledger.values()))


if __name__ == '__main__':
    main()
