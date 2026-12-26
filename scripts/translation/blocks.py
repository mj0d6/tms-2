"""Turn the positioned English pages into ordered semantic blocks, the unit the Arabic edition translates."""
from __future__ import annotations
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PAGES = ROOT / 'public/book/pages'
MARKER = re.compile(r'^(\d{1,2}\.|[A-Ca-c]\.|-)\s+(.*)$', re.S)
SIDE = ('Pending record warning', 'Dependent records notification', 'Duplicate session warning', 'Merchant deactivation confirmation', 'Merchant deletion confirmation')
BREAK = re.compile(r'^(Add|Edit|Edit & Update|Delete|Download|Set & Update|Daily|History|A\.|B\.)(:| )')


def load(n: int) -> dict:
    return json.loads((PAGES / f'page-{n:03d}.json').read_text())


def toc() -> dict[str, tuple[str, str]]:
    out = {}
    for n in range(3, 8):
        for line in load(n)['contentsLines']:
            out[f"{line['number']} {line['title']}".strip().rstrip(':')] = (line['number'], line['title'])
    return out


TOC = toc()


def squash(text: str) -> str:
    return re.sub(r'\s+', ' ', text).strip()


def cell_paragraphs(cell: str) -> list[str]:
    """Undo the original line wrapping while keeping real paragraphs and list items."""
    parts: list[str] = []
    fresh = True
    for raw in cell.split('\n'):
        if raw == '' or re.fullmatch(r'~[\d.]+', raw):
            fresh = True
            continue
        line = raw.strip()
        plain = re.sub(r'</?[biu]>', '', line)
        if fresh or raw.startswith('- ') or BREAK.match(plain):
            parts.append(line)
        elif re.search(r'[-/]$', parts[-1]) or plain.startswith('/'):
            parts[-1] += line
        else:
            parts[-1] += ' ' + line
        fresh = False
    out = []
    carry: list[str] = []
    for part in parts:  # emphasis that spans paragraphs is closed and reopened
        text = ''.join(f'<{t}>' for t in carry) + part
        carry = []
        for close, tag in re.findall(r'<(/?)([biu])>', text):
            if close:
                carry.remove(tag)
            else:
                carry.append(tag)
        out.append(squash(text + ''.join(f'</{t}>' for t in reversed(carry))))
    return out


def table_block(table: dict) -> dict:
    rows = [[cell_paragraphs(cell) for cell in row] for row in table['rows']]
    if len(rows) == 1 and len(rows[0]) == 1 and rows[0][0][0].startswith('Part '):
        return {'t': 'part', 'text': rows[0][0][0]}
    if len(rows[0]) == 1:
        body = rows[-1][0]
        kind = 'result'
        if len(rows) == 1 and not body[0].startswith('A.'):
            kind = 'grid'
        if kind == 'result':
            return {'t': 'result', 'title': rows[0][0][0] if len(rows) == 2 else '', 'items': body}
    kind = 'info' if rows[0][0] == ['Objective'] else 'grid'
    block = {'t': kind, 'widths': table['columnWidths'], 'rows': rows}
    if table.get('rowSpans'):
        block['spans'] = table['rowSpans']
    return block


def page_blocks(n: int) -> list[dict]:
    page = load(n)
    icon_y = [i['y'] for i in page['images'] if i['alt'] == 'Notes icon']
    pieces, items = [], []
    for text in page['texts']:
        if text['text'] in ('Notes', str(n)):
            continue
        pieces.append({'x': text['x'], 'y': text['y'], 'text': text['text'], 'size': text['size']})
    for image in page['images']:
        if image['alt'] == 'Notes icon':
            continue
        if image['w'] < 40 and image['alt'].endswith('icon'):
            pieces.append({'x': image['x'], 'y': image['y'], 'text': '{icon}', 'size': 28, 'icon': image['url']})
        elif image['alt'] in SIDE:
            items.append({'y': image['y'], 't': 'side', 'image': {k: image[k] for k in ('url', 'w', 'h')}})
        else:
            items.append({'y': image['y'], 't': 'figure', 'image': {k: image[k] for k in ('url', 'w', 'h')}})
    for table in page['tables']:
        items.append({'y': table['y'], **table_block(table)})
    # fragments printed on one line belong together
    pieces.sort(key=lambda p: p['y'])
    lines: list[list[dict]] = []
    for piece in pieces:
        if lines and abs(piece['y'] - lines[-1][0]['y']) < 15:
            lines[-1].append(piece)
        else:
            lines.append([piece])
    previous = None
    for group in lines:
        group.sort(key=lambda p: p['x'])
        text = squash(' '.join(p['text'] for p in group))
        text = re.sub(r'\{icon\} \.', '{icon}.', text)
        x, y = group[0]['x'], min(p['y'] for p in group if 'icon' not in p)
        icon = next((p['icon'] for p in group if 'icon' in p), None)
        note = any(abs(y - i) < 330 for i in icon_y) and 248 <= x <= 296 and not MARKER.match(text)
        key = text.rstrip(':')
        between = previous and any(previous['last'] < item['y'] < y for item in items if item['t'] not in ('side', 'line', 'note'))
        if key in TOC and group[0]['size'] > 28.2:
            number, title = TOC[key]
            block = {'t': 'heading', 'level': 1 if re.fullmatch(r'\d+\.|Appendix|', number) else 3 if number.count('.') >= 2 else 2, 'number': number, 'text': title}
        elif re.match(r'Figure \d+\. ', text):
            number, caption = re.match(r'Figure (\d+)\. (.*)', text).groups()
            block = {'t': 'caption', 'number': int(number), 'text': caption}
        elif re.match(r'Part \d: ', text):
            block = {'t': 'part', 'text': text}
        else:
            match = MARKER.match(text)
            joined = previous and previous['t'] in ('line',) and not match and not between and previous['note'] == note and (
                y - previous['last'] <= 50 or (y - previous['last'] <= 62 and not re.search(r'[.:?]$', previous['text'])))
            if joined and previous['marker'] == '-' and x < previous['x'] + 20:
                joined = False
            if joined and re.search(r'[.:”]$', previous['text']) and re.match(r'(Aggregator Records|In case of failure|Note:|For rejection|To apply)', text):
                joined = False
            if joined and previous['text'] in ('Access Request Form', 'Approval Requirements'):
                joined = False
            if joined and re.match(r'(By (Maker|Checker) User)', text):
                joined = False
            if joined:
                previous['text'] = previous['text'] + ('' if previous['text'].endswith('de-') else ' ') + text
                previous['last'] = y
                continue
            block = {'t': 'line', 'marker': match[1] if match else '', 'text': match[2] if match else text, 'x': x, 'note': note}
            if icon:
                block['icon'] = icon
        block['y'] = y
        block['last'] = y
        items.append(block)
        previous = block
    items.sort(key=lambda b: b['y'])
    return items


if __name__ == '__main__':
    import sys
    for n in range(int(sys.argv[1]), int(sys.argv[2]) + 1):
        print('==', n)
        for b in page_blocks(n):
            print({k: v for k, v in b.items() if k not in ('last', 'image', 'widths', 'spans')} if b['t'] != 'grid' else ('grid', len(b['rows'])))
