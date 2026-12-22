from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

from extract_book import FINAL_PAGES, RENDER, line_text, make_tables, make_texts, ocr_words, correct_orientation, render_page, save_page


def has_figure_caption(page: dict, image: dict) -> bool:
    return any(
        text['text'].lower().startswith('figure')
        and image['y'] + image['h'] * 0.45 <= text['y'] <= image['y'] + image['h'] + 180
        for text in page['texts']
    )


def main() -> None:
    RENDER.mkdir(parents=True, exist_ok=True)
    pages = {
        number: json.loads((FINAL_PAGES / f'page-{number:03d}.json').read_text(encoding='utf-8'))
        for number in range(2, 205)
    }
    affected = []
    for number, page in pages.items():
        page['texts'] = [
            text for text in page['texts']
            if not (text['text'].strip().lower() == 'public' and text['y'] > page['height'] * 0.75)
        ]
        remove = [
            image for image in page['images']
            if not has_figure_caption(page, image) and (image['h'] < 240 or number in {8, 16})
        ]
        if remove:
            affected.append(number)
        else:
            save_page(page, True)
    print(f'Refining {len(affected)} pages with text-only crops', flush=True)
    for number in affected:
        page = pages[number]
        kept = [
            image for image in page['images']
            if has_figure_caption(page, image) or (image['h'] >= 240 and number not in {8, 16})
        ]
        source = Image.open(render_page(number)).convert('RGB')
        source = correct_orientation(source, number)
        rgb = np.array(source)
        words = ocr_words(source)
        if number == 2:
            detected = {
                'box': (115, 400, 1263, 184),
                'xs': [115, 255, 448, 1025, 1378],
                'ys': [400, 460, 584],
                'words': words,
            }
            revision_table = make_tables(rgb, [detected])[0]
            for style in revision_table['styles'][0]:
                style['bold'] = True
            page['tables'] = sorted(page['tables'] + [revision_table], key=lambda table: table['y'])
        excluded = [(image['x'], image['y'], image['w'], image['h']) for image in kept]
        excluded += [(table['x'], table['y'], table['w'], table['h']) for table in page['tables']]
        page['images'] = kept
        page['texts'] = make_texts(rgb, words, excluded)
        save_page(page, True)
        print(f'Refined {number}: {len(page["texts"])} selectable lines, {len(kept)} original images', flush=True)
        source.close()


if __name__ == '__main__':
    main()
