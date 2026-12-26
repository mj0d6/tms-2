"""Build the complete Arabic edition in public/book/ar/pages from the corrected English pages.
A sentence without a translation, a changed number or an ambiguous key stops the build."""
from __future__ import annotations
import json, re, sys
from pathlib import Path
from blocks import ROOT, TOC, load, page_blocks
from glossary import GLOSSARY
from patterns import by_pattern
from units import all_units

HERE = Path(__file__).resolve().parent
OUT = ROOT / 'public/book/ar/pages'
DIAGRAMS = {(11, 1): 'model-1', (12, 2): 'model-2', (12, 3): 'model-3', (13, 4): 'model-4', (13, 5): 'model-5', (14, 6): 'choose-model', (33, 26): 'parameters'}


def numbers(text: str) -> list[str]:
    return sorted(set(re.findall(r'\d+', re.sub(r'</?[biu]>|TMS2', '', text))))


def sentence_map(units: dict[str, int]) -> dict[str, str]:
    out: dict[str, str] = {}
    for raw in (HERE / 'sentences.txt').read_text().splitlines():
        if not raw.strip() or raw.startswith('# '):
            continue
        key, arabic = raw.split(' => ', 1)
        if key in units:
            found = [key]
        elif key.startswith('='):
            found = [key[1:]] if key[1:] in units else []
        elif key.startswith('~'):
            found = [u for u in units if key[1:] in u]
        else:
            found = [u for u in units if u.startswith(key)]
        found = [u for u in found if u not in out]
        if len(found) != 1:
            raise SystemExit(f'{len(found)} matches for: {key}\n' + '\n'.join(found[:5]))
        out[found[0]] = arabic.strip()
    return out


def expand(text: str) -> str:
    """{Approve} -> <b>Approve</b> (اعتماد). A name already explained in the sentence is not explained again."""
    shown: set[str] = set()

    def put(match: re.Match) -> str:
        term = match[1]
        if term == 'icon':
            return '{icon}'
        if term == 'MSP':
            return 'MSP'
        if term not in GLOSSARY:
            raise SystemExit(f'not in the glossary: {term} in {text}')
        if term in shown:
            return f'<b>{term}</b>'
        shown.add(term)
        return f'<b>{term}</b> ({GLOSSARY[term]})'
    keep: list[str] = []

    def hide(match: re.Match) -> str:
        keep.append(match[0])
        return f'\0{len(keep) - 1}\0'
    text = text.replace('“', '«').replace('”', '»')
    text = re.sub(r'\[\[.*?\]\]', hide, text)
    text = re.sub(r'\{([^{}]+)\}', put, text)
    return re.sub('\0(\\d+)\0', lambda m: keep[int(m[1])], text)


class Translator:
    def __init__(self) -> None:
        self.units = all_units()
        self.sentences = sentence_map(self.units)
        self.missing: set[str] = set()
        self.wrong: list[str] = []

    def __call__(self, text: str, page: int = 0) -> str:
        if text in self.sentences:
            arabic = self.sentences[text]
        elif re.fullmatch(r'[\d.✓]+', text):
            return text
        elif by_pattern(text):
            arabic = by_pattern(text)
        elif text in GLOSSARY:
            arabic = '{' + text + '}'
        else:
            self.missing.add(text)
            return text
        out = expand(arabic)
        want, have = numbers(text), numbers(out)
        if want != have and not (text.startswith('<i>(First two') and have == ['2']):
            self.wrong.append(f'numbers differ on page {page}: {want} {have}\n{text}\n{out}')
        return out


def number_label(marker: str) -> str:
    return {'A.': 'أ.', 'B.': 'ب.', 'C.': 'ج.', 'a.': 'أ.', 'b.': 'ب.', 'c.': 'ج.', '-': '•'}.get(marker, marker)


def section(number: str) -> str:
    return re.sub(r'^([ABC])\.', lambda m: {'A': 'أ', 'B': 'ب', 'C': 'ج'}[m[1]] + '.', number)


def arabic_page(n: int, tr: Translator) -> dict:
    blocks: list[dict] = []
    source = page_blocks(n)
    side = [b['image'] for b in source if b['t'] == 'side']
    pending: list[dict] = []
    has_letters = any(b.get('marker') in ('A.', 'B.', 'C.') for b in source)
    for b in source:
        kind = b['t']
        if kind == 'side':
            continue
        if kind == 'figure':
            pending.append(b['image'])
            continue
        if kind == 'caption':
            block = {'t': 'figure', 'number': b['number'], 'caption': tr(b['text'], n)}
            if (n, b['number']) in DIAGRAMS:
                block['diagram'] = DIAGRAMS[(n, b['number'])]
            else:
                # the source prints the captions of figures 170 and 172 at the top of the following page
                assert pending or b['number'] in (170, 172), f'page {n}: figure {b["number"]} has no picture'
                block['images'] = pending
            pending = []
            blocks.append(block)
        elif kind == 'heading':
            blocks.append({'t': 'heading', 'level': b['level'], 'number': section(b['number']), 'text': tr(b['text'], n)})
        elif kind == 'part':
            blocks.append({'t': 'part', 'text': tr(b['text'], n)})
        elif kind == 'line' and b['note']:
            if blocks and blocks[-1]['t'] == 'note':
                blocks[-1]['items'].append(tr(b['text'], n))
            else:
                blocks.append({'t': 'note', 'items': [tr(b['text'], n)], **({'image': side.pop(0)} if side else {})})
        elif kind == 'line':
            marker = b['marker']
            x = b['x']
            depth = 0 if not marker else 1 if x < 172 else 2 if x < 215 else 3
            if marker in ('A.', 'B.', 'C.'):
                depth = 0
            hint = not marker and x > 175
            block = {'t': 'text', 'text': tr(b['text'], n)}
            if marker:
                block['marker'] = number_label(marker)
            if depth or hint:
                block['depth'] = depth or 2
            if 'icon' in b:
                block['icon'] = b['icon']
            blocks.append(block)
        elif kind == 'result':
            blocks.append({'t': 'result', 'title': tr(b['title'], n) if b['title'] else '', 'items': [tr(i, n) for i in b['items']]})
        else:
            rows = [[[tr(p, n) for p in cell] for cell in row] for row in b['rows']]
            block = {'t': kind, 'widths': b['widths'], 'rows': rows}
            if 'spans' in b:
                block['spans'] = b['spans']
            blocks.append(block)
    if pending and n in (134, 135):
        blocks.append({'t': 'figure', 'number': 0, 'caption': '', 'images': pending})
        pending = []
    assert not pending, f'page {n}: picture without a caption'
    assert not side, f'page {n}: note picture without a note'
    return {'number': n, 'blocks': blocks}


def main() -> None:
    tr = Translator()
    pages = [arabic_page(n, tr) for n in range(2, 205)]
    lines = {}
    for number, title in TOC.values():
        lines[number or 'Appendix'] = tr(title)
    if tr.missing:
        print('\n'.join(sorted(tr.missing)))
        raise SystemExit(f'{len(tr.missing)} sentences have no translation')
    if tr.wrong:
        raise SystemExit('\n'.join(tr.wrong))
    OUT.mkdir(parents=True, exist_ok=True)
    for page in pages:
        n = page['number']
        if 3 <= n <= 7:
            page['blocks'] += [{'t': 'contents', 'lines': [
                {'number': section(line['number']), 'title': lines[line['number'] or 'Appendix'], 'page': line['page'], 'level': 1 if not line['number'].strip('.').count('.') and not re.match(r'[ABC]', line['number']) else 2 if line['number'].strip('.').count('.') == 1 or re.fullmatch(r'[ABC]\.', line['number']) else 3}
                for line in load(n)['contentsLines']]}]
        (OUT / f'page-{n:03d}.json').write_text(json.dumps(page, ensure_ascii=False, separators=(',', ':')))
    (OUT / 'page-001.json').write_text(json.dumps({'number': 1, 'blocks': [{'t': 'cover'}]}, ensure_ascii=False))
    titles = {title.rstrip(':'): re.sub(r'<[^>]+>|\[\[|\]\]', '', tr(title)).rstrip(':') for _, title in TOC.values()}
    (ROOT / 'src/lib/book-ar-titles.json').write_text(json.dumps(titles, ensure_ascii=False, indent=1) + '\n')
    print('Arabic pages', len(list(OUT.glob('page-*.json'))), 'sentences', len(tr.units))


if __name__ == '__main__':
    main()
