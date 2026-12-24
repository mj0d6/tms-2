"""Adds every ledger-approved page to scripts/knowledge/reviewed.json so the assistant may answer from it.
Pages already transcribed by hand in reviewed.json are replaced by the approved page content."""
from __future__ import annotations
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TAG = re.compile(r'</?[biu]>|\n~[\d.]+(?=\n)')
HEADING = re.compile(r'^(?:[A-C]\.(?:\d+\.)?|\d+(?:\.\d+)*\.?)\s+\S')
ledger = json.loads((ROOT / 'scripts/book_review/ledger.json').read_text())
target = ROOT / 'scripts/knowledge/reviewed.json'
reviewed = {row['page']: row for row in json.loads(target.read_text())}
section = ''
for n in range(2, 205):
    page = json.loads((ROOT / f'public/book/pages/page-{n:03d}.json').read_text())
    texts = [t['text'] for t in sorted(page['texts'], key=lambda t: (t['y'], t['x'])) if t['text'] != str(n)]
    headings = [t for t in texts if HEADING.match(t)]
    if headings:
        section = headings[-1]
    if not ledger[str(n)]['approved']:
        continue
    parts = [' '.join(texts)] if texts else []
    parts += [f"{line['number']} {line['title']} — page {line['page']}" for line in page.get('contentsLines', [])]
    for table in page['tables']:
        head = [TAG.sub('', c).replace('\n', ' ') for c in table['rows'][0]]
        parts.append(' | '.join(head))
        for row in table['rows'][1:]:
            cells = [re.sub(r'\s+', ' ', TAG.sub('', c)).strip() for c in row]
            parts.append('; '.join(f'{h}: {c}' for h, c in zip(head, cells) if c))
    parts += [f"[{image['alt']}]" for image in page['images'] if image['alt'].startswith('Figure')]
    reviewed[n] = {'page': n, 'section': headings[0] if headings else section, 'content': '\n'.join(parts)}
target.write_text(json.dumps([reviewed[k] for k in sorted(reviewed)], ensure_ascii=False, indent=1))
print('reviewed pages', len(reviewed))
