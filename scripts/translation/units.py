"""Every distinct English unit of the book, in reading order."""
from blocks import page_blocks, TOC


def units_of(block: dict):
    kind = block['t']
    if kind in ('line', 'caption', 'heading', 'part'):
        yield block['text']
    elif kind == 'result':
        if block['title']:
            yield block['title']
        yield from block['items']
    elif kind in ('info', 'grid'):
        for row in block['rows']:
            for cell in row:
                yield from cell


def all_units() -> dict[str, int]:
    seen: dict[str, int] = {}
    for n in range(2, 205):
        for block in page_blocks(n):
            for text in units_of(block):
                seen.setdefault(text, n)
    for number, title in TOC.values():
        seen.setdefault(title, 3)
    return seen


if __name__ == '__main__':
    import sys
    a, b = int(sys.argv[1]), int(sys.argv[2])
    U = all_units()
    print(len(U), sum(len(u.split()) for u in U))
    for u, n in U.items():
        if a <= n <= b:
            print(n, u, sep='\t')
