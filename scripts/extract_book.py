from __future__ import annotations

import argparse
import concurrent.futures
import json
import re
from pathlib import Path
import subprocess
import time

import cv2
import numpy as np
from PIL import Image
import pytesseract
from pytesseract import Output

PDF = '/mnt/documents/.lovable/book-source/SKM_C65826122121060.pdf'
ROOT = Path(__file__).resolve().parents[1]
WORK = Path('/tmp/book-work')
RENDER = WORK / 'render'
CROPS = WORK / 'crops'
TEMP_PAGES = WORK / 'pages'
WORDS = WORK / 'words'
FINAL_PAGES = ROOT / 'public/book/pages'
POINTERS = ROOT / 'src/assets/book'
TOTAL = 204


def hex_color(rgb) -> str:
    vals = [max(0, min(255, int(round(float(v))))) for v in rgb[:3]]
    return '#' + ''.join(f'{v:02x}' for v in vals)


def group_positions(indices: np.ndarray, gap: int = 3) -> list[int]:
    if len(indices) == 0:
        return []
    groups = np.split(indices, np.where(np.diff(indices) > gap)[0] + 1)
    return [int(round(float(np.median(g)))) for g in groups if len(g)]


def overlap(a, b) -> float:
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    iw = max(0, min(ax + aw, bx + bw) - max(ax, bx))
    ih = max(0, min(ay + ah, by + bh) - max(ay, by))
    return (iw * ih) / max(1, min(aw * ah, bw * bh))


def merge_regions(regions: list[tuple[int, int, int, int]]) -> list[tuple[int, int, int, int]]:
    merged: list[tuple[int, int, int, int]] = []
    for region in sorted(regions, key=lambda r: (r[1], r[0])):
        x, y, w, h = region
        for i, other in enumerate(merged):
            ox, oy, ow, oh = other
            iw = max(0, min(x + w, ox + ow) - max(x, ox))
            ih = max(0, min(y + h, oy + oh) - max(y, oy))
            if iw * ih > 0:
                nx, ny = min(x, ox), min(y, oy)
                merged[i] = (nx, ny, max(x + w, ox + ow) - nx, max(y + h, oy + oh) - ny)
                break
        else:
            merged.append(region)
    return merged


def is_flipped(page: int) -> bool:
    # The scan alternates: even pages up to 60 and odd pages from 61 are stored upside down.
    return (page <= 60 and page % 2 == 0) or (page >= 61 and page % 2 == 1)


def correct_orientation(image: Image.Image, page: int) -> Image.Image:
    return image.rotate(180) if is_flipped(page) else image


def remove_leaders(image: Image.Image) -> tuple[Image.Image, list[tuple[int, int, int]]]:
    """Erase dotted leader runs (table of contents) so they are not read as letters."""
    rgb = np.array(image)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    binary = (gray < 215).astype(np.uint8)
    count, _, stats, centroids = cv2.connectedComponentsWithStats(binary, 8)
    dots = [(centroids[i][0], centroids[i][1], stats[i]) for i in range(1, count) if stats[i][2] <= 12 and stats[i][3] <= 12 and stats[i][4] >= 3]
    dots.sort(key=lambda d: (round(d[1] / 8), d[0]))
    rows: dict[int, list] = {}
    for dot in dots:
        for key in rows:
            if abs(key - dot[1]) <= 5:
                rows[key].append(dot)
                break
        else:
            rows[int(dot[1])] = [dot]
    leaders = []
    for key, row in rows.items():
        row.sort(key=lambda d: d[0])
        current = [row[0]]
        for dot in row[1:] + [None]:
            if dot is not None and dot[0] - current[-1][0] <= 26:
                current.append(dot)
                continue
            if len(current) >= 8:
                x0 = int(current[0][2][0]) - 1
                x1 = int(current[-1][2][0] + current[-1][2][2]) + 1
                for _, _, st in current:
                    rgb[st[1] - 1:st[1] + st[3] + 1, st[0] - 1:st[0] + st[2] + 1] = 255
                leaders.append((x0, x1, int(np.median([d[1] for d in current]))))
            if dot is not None:
                current = [dot]
    return Image.fromarray(rgb), leaders


def ocr_words(image: Image.Image, scale: float = 1.0) -> list[dict]:
    data = pytesseract.image_to_data(image, lang='eng', config='--psm 3', output_type=Output.DICT)
    words = []
    for i, raw in enumerate(data['text']):
        text = str(raw).strip()
        try:
            confidence = float(data['conf'][i])
        except (TypeError, ValueError):
            confidence = -1
        if not text or confidence < 12:
            continue
        x, y, w, h = (float(data[k][i]) * scale for k in ('left', 'top', 'width', 'height'))
        if w >= 2 and h >= 3:
            words.append({
                'x': x, 'y': y, 'w': w, 'h': h, 'text': text, 'confidence': confidence,
                'line': (int(data['block_num'][i]), int(data['par_num'][i]), int(data['line_num'][i])),
            })
    return words


def color_pixels(rgb: np.ndarray, region) -> str:
    x, y, w, h = [max(0, int(v)) for v in region]
    crop = rgb[y:min(len(rgb), y + h), x:min(rgb.shape[1], x + w)]
    if crop.size == 0:
        return '#555555'
    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)
    pixels = crop[gray <= np.percentile(gray, 28)]
    return hex_color(np.median(pixels, axis=0)) if len(pixels) >= 3 else '#555555'


def detect_screenshots(rgb: np.ndarray, words: list[dict], table_boxes) -> list[tuple[int, int, int, int]]:
    height, width = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    small = [w for w in words if 6 <= w['h'] <= 20 and 100 < w['y'] < height - 170]
    mask = np.where(gray < 246, 255, 0).astype(np.uint8)
    mask[:80, :] = 0
    mask[height - 125:, :] = 0
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (65, 45)))
    mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 7)))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    candidates = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        if w < 150 or h < 35 or y < 90 or y + h > height - 125:
            continue
        contained = [word for word in small if x <= word['x'] + word['w'] / 2 <= x + w and y <= word['y'] + word['h'] / 2 <= y + h]
        if len(contained) < 3:
            continue
        crop = rgb[y:y + h, x:x + w]
        crop_gray = gray[y:y + h, x:x + w]
        nonwhite = float(np.mean(crop_gray < 245))
        chroma = crop.max(axis=2).astype(np.int16) - crop.min(axis=2).astype(np.int16)
        colored = float(np.mean(chroma > 18))
        median_height = float(np.median([word['h'] for word in contained]))
        if nonwhite < 0.025 or (colored < 0.008 and (nonwhite < 0.09 or median_height > 17)):
            continue
        if y > height - 330:
            continue
        left, top = max(0, x - 22), max(80, y - 22)
        right, bottom = min(width, x + w + 22), min(height - 125, y + h + 22)
        candidates.append((left, top, right - left, bottom - top))
    trimmed = []
    for original in merge_regions(candidates):
        regions = [original]
        for tx, ty, tw, th in table_boxes:
            split = []
            for x, y, w, h in regions:
                if overlap((x, y, w, h), (tx, ty, tw, th)) == 0:
                    split.append((x, y, w, h))
                    continue
                if tx <= x + 20 and tx + tw >= x + w - 20 and ty <= y + 20 and ty + th >= y + h - 20:
                    continue
                top_h = ty - 14 - y
                bottom_y = ty + th + 14
                bottom_h = y + h - bottom_y
                if top_h > 40:
                    split.append((x, y, w, top_h))
                if bottom_h > 40:
                    split.append((x, bottom_y, w, bottom_h))
            regions = split
        for x, y, w, h in regions:
            bottom = y + h
            top_words = [word for word in words if x <= word['x'] <= x + w and y <= word['y'] <= y + h * 0.45]
            top_lines = {}
            for word in top_words:
                top_lines.setdefault(word['line'], []).append(word)
            normal_lines = []
            for line in top_lines.values():
                median_size = float(np.median([word['h'] for word in line]))
                content = line_text(line).strip()
                numbered = bool(re.match(r'^(?:[A-Z]\.|\d+(?:\.\d+)*\.?\s|\d+\.\s)', content))
                if median_size > 17 and numbered:
                    normal_lines.append(line)
            if normal_lines:
                new_top = max(max(word['y'] + word['h'] for word in line) for line in normal_lines) + 18
                if new_top < bottom - 40:
                    y = new_top
                    h = bottom - y
            nearby = [word for word in words if x <= word['x'] <= x + w and y + h * 0.45 <= word['y'] <= y + h + 180]
            caption_lines = {}
            for word in nearby:
                caption_lines.setdefault(word['line'], []).append(word)
            caption_tops = [min(word['y'] for word in line) for line in caption_lines.values() if line_text(line).lower().startswith('figure')]
            if caption_tops:
                h = max(35, min(caption_tops) - 14 - y)
            final_words = [word for word in small if x <= word['x'] + word['w'] / 2 <= x + w and y <= word['y'] + word['h'] / 2 <= y + h]
            if len(final_words) >= 3 and w * h < width * height * 0.72 and h > 40:
                if w < 500 and h > 100:
                    left = max(0, x - int(w * 0.45))
                    right = min(width, x + w + int(w * 0.45))
                    x, w = left, right - left
                trimmed.append((x, y, w, h))
    return merge_regions(trimmed)


def detect_tables(rgb: np.ndarray, words: list[dict]) -> list[dict]:
    height, width = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    binary = cv2.threshold(gray, 220, 255, cv2.THRESH_BINARY_INV)[1]
    horizontal = cv2.morphologyEx(binary, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (45, 1)))
    vertical = cv2.morphologyEx(binary, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 35)))
    grid = cv2.dilate(cv2.bitwise_or(horizontal, vertical), cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))
    contours, _ = cv2.findContours(grid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    candidates = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        if w < 210 or h < 48 or w > width * 0.98 or y < 75:
            continue
        vertical_roi = vertical[y:y + h, x:x + w]
        horizontal_roi = horizontal[y:y + h, x:x + w]
        ys = group_positions(np.where(np.sum(horizontal_roi > 0, axis=1) > w * 0.60)[0], 5)
        hough = cv2.HoughLinesP(vertical_roi, 1, np.pi / 720, threshold=40, minLineLength=max(30, int(h * 0.45)), maxLineGap=12)
        vertical_lines = []
        if hough is not None:
            for line in hough.reshape(-1, 4):
                x1, _, x2, y2 = map(int, line)
                dy = y2 - line[1]
                if abs(dy) > h * 0.55 and abs(x2 - x1) <= max(8, abs(dy) * 0.07):
                    vertical_lines.append((x1 + x2) // 2)
        xs = group_positions(np.array(sorted(vertical_lines)), 8)
        color_crop = rgb[y:y + h, x:x + w]
        chroma = color_crop.max(axis=2).astype(np.int16) - color_crop.min(axis=2).astype(np.int16)
        colored_columns = np.mean(chroma > 18, axis=0) > 0.45
        color_runs = np.split(np.where(colored_columns)[0], np.where(np.diff(np.where(colored_columns)[0]) > 5)[0] + 1) if np.any(colored_columns) else []
        color_runs = [run for run in color_runs if len(run) > 45]
        if h < 380 and len(color_runs) == 1 and int(color_runs[0][0]) < 25:
            xs = [int(color_runs[0][-1]) + 1]
        xs = sorted(set([x] + [x + v for v in xs] + [x + w]))
        ys = sorted(set([y] + [y + v for v in ys] + [y + h]))
        xs = [v for i, v in enumerate(xs) if i == 0 or v - xs[i - 1] > 8]
        ys = [v for i, v in enumerate(ys) if i == 0 or v - ys[i - 1] > 8]
        if len(xs) < 2 or len(ys) < 2 or xs[-1] - xs[0] < 180:
            continue
        contained = [word for word in words if xs[0] <= word['x'] + word['w'] / 2 <= xs[-1] and ys[0] <= word['y'] + word['h'] / 2 <= ys[-1]]
        if len(contained) < max(2, (len(xs) - 1) * (len(ys) - 1) // 2):
            continue
        candidates.append({'box': (xs[0], ys[0], xs[-1] - xs[0], ys[-1] - ys[0]), 'xs': xs, 'ys': ys, 'words': contained})
    result = []
    for table in sorted(candidates, key=lambda t: t['box'][2] * t['box'][3], reverse=True):
        if not any(overlap(table['box'], other['box']) > 0.55 for other in result):
            result.append(table)
    return sorted(result, key=lambda t: t['box'][1])


def background_and_text(crop: np.ndarray) -> tuple[str, str]:
    if crop.size == 0:
        return '#ffffff', '#555555'
    pixels = crop.reshape(-1, 3)
    quantized = (pixels // 16) * 16 + 8
    values, counts = np.unique(quantized, axis=0, return_counts=True)
    background = values[int(np.argmax(counts))]
    bg_luma = float(np.dot(background, [0.299, 0.587, 0.114]))
    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)
    mask = gray >= np.percentile(gray, 82) if bg_luma < 155 else gray <= np.percentile(gray, 22)
    selected = crop[mask]
    foreground = np.median(selected, axis=0) if len(selected) else np.array([245, 245, 245] if bg_luma < 155 else [70, 70, 70])
    fg_luma = float(np.dot(foreground, [0.299, 0.587, 0.114]))
    if bg_luma < 155 and fg_luma < 170:
        foreground = np.array([245, 245, 245])
    if bg_luma >= 155 and fg_luma > 150:
        foreground = np.array([75, 75, 75])
    return hex_color(background), hex_color(foreground)


def cell_text(words: list[dict], x0: int, y0: int, x1: int, y1: int) -> tuple[str, list[dict]]:
    inside = [w for w in words if x0 <= w['x'] + w['w'] / 2 < x1 and y0 <= w['y'] + w['h'] / 2 < y1]
    lines = {}
    for word in inside:
        lines.setdefault(tuple(word['line']), []).append(word)
    ordered = sorted(lines.values(), key=lambda line: min(w['y'] for w in line))
    return '\n'.join(' '.join(w['text'] for w in sorted(line, key=lambda w: w['x'])) for line in ordered), inside


def make_tables(rgb: np.ndarray, detected: list[dict]) -> list[dict]:
    tables = []
    for item in detected:
        x, y, w, h = item['box']
        xs, ys = item['xs'], item['ys']
        rows, styles, row_heights, all_sizes = [], [], [], []
        for r in range(len(ys) - 1):
            row, style_row = [], []
            row_heights.append(round((ys[r + 1] - ys[r]) * 100 / h, 3))
            for c in range(len(xs) - 1):
                x0, x1, y0, y1 = xs[c], xs[c + 1], ys[r], ys[r + 1]
                text, inside = cell_text(item['words'], x0, y0, x1, y1)
                crop = rgb[min(y0 + 3, y1):max(min(y0 + 3, y1) + 1, y1 - 3), min(x0 + 3, x1):max(min(x0 + 3, x1) + 1, x1 - 3)]
                background, foreground = background_and_text(crop)
                rgb_values = [int(background[i:i + 2], 16) for i in (1, 3, 5)]
                bg_luma = np.dot(rgb_values, [0.299, 0.587, 0.114])
                row.append(text)
                style_row.append({
                    'background': background, 'color': foreground,
                    'bold': bool(bg_luma < 175 or (r == 0 and h > 300)),
                    'align': 'center' if r == 0 or len(text) < 18 else 'left',
                })
                all_sizes.extend(word['h'] for word in inside)
            rows.append(row)
            styles.append(style_row)
        font_size = round(max(12, min(28, float(np.median(all_sizes)) * 1.15)), 2) if all_sizes else 18
        tables.append({
            'x': x, 'y': y, 'w': w, 'h': h, 'rows': rows,
            'columnWidths': [round((xs[i + 1] - xs[i]) * 100 / w, 3) for i in range(len(xs) - 1)],
            'rowHeights': row_heights, 'styles': styles, 'fontSize': font_size,
        })
    return tables


def detect_rules(rgb: np.ndarray, excluded) -> list[dict]:
    height, _ = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    binary = cv2.threshold(gray, 205, 255, cv2.THRESH_BINARY_INV)[1]
    horizontal = cv2.morphologyEx(binary, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (80, 1)))
    contours, _ = cv2.findContours(horizontal, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    rules = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        if w < 150 or h > 12 or y < 70 or y > height - 70:
            continue
        if any(overlap((x, y, w, max(2, h)), box) > 0.1 for box in excluded):
            continue
        crop = rgb[y:y + max(h, 2), x:x + w]
        gray_crop = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)
        pixels = crop[gray_crop < 205]
        rules.append({'x': x, 'y': y, 'w': w, 'h': max(1, h), 'color': hex_color(np.median(pixels, axis=0)) if len(pixels) else '#777777'})
    return rules


def line_text(line: list[dict]) -> str:
    return ' '.join(word['text'] for word in sorted(line, key=lambda w: w['x']))


DESCENDERS = set('gjpqy,;()[]{}Q/|_')
TALL = set('ABCDEFGHIJKLMNOPRSTUVWXYZbdfhklt0123456789')
BASELINE = 0.9  # Barlow: baseline sits 0.9em below the top of a line-height:1 box
CAP = 0.70


def ink_color(rgb: np.ndarray, region) -> str:
    x, y, w, h = [int(round(v)) for v in region]
    crop = rgb[max(0, y):y + h, max(0, x):x + w]
    if crop.size == 0:
        return '#555555'
    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY).astype(float)
    low = float(gray.min())
    pixels = crop[gray <= low + (255 - low) * 0.3]
    color = np.median(pixels, axis=0) if len(pixels) >= 3 else np.array([85, 85, 85])
    luma = float(np.dot(color, [0.299, 0.587, 0.114]))
    if luma > 150:
        color = color * (150 / luma)
    return hex_color(color)


def stroke_ratio(rgb: np.ndarray, word: dict) -> float:
    x, y, w, h = [int(round(word[k])) for k in ('x', 'y', 'w', 'h')]
    crop = rgb[max(0, y):y + h, max(0, x):x + w]
    if crop.size == 0:
        return 0.0
    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY).astype(float)
    low = float(gray.min())
    ink = np.clip((255 - gray) / max(1.0, 255 - low), 0, 1)
    binary = (ink > 0.45).astype(np.uint8)
    if binary.sum() < 6:
        return 0.0
    distance = cv2.distanceTransform(binary, cv2.DIST_L2, 3)
    return float(ink.sum() / max(1, binary.sum())) * float(np.percentile(distance[binary > 0], 85)) * 2


def segment_metrics(words: list[dict]) -> tuple[float, float]:
    clean = [w for w in words if len(w['text']) > 1 and not (set(w['text']) & DESCENDERS)]
    tall = [w['h'] for w in clean if set(w['text']) & TALL]
    if tall:
        height = float(np.median(tall))
    else:
        tall_any = [w['h'] for w in words if set(w['text']) & TALL]
        height = float(np.median(tall_any)) * 0.8 if tall_any else float(np.median([w['h'] for w in words])) * 1.25
    bottoms = [w['y'] + w['h'] for w in (clean or words)]
    baseline = float(np.median(bottoms)) if clean else float(np.median(bottoms)) - height * 0.25
    return height, baseline


def make_texts(rgb: np.ndarray, words: list[dict], excluded) -> list[dict]:
    page_height, page_width = rgb.shape[:2]
    remaining = []
    for word in words:
        cx, cy = word['x'] + word['w'] / 2, word['y'] + word['h'] / 2
        if cy > page_height - 450 and cx > page_width * 0.7 and word['text'].strip().lower() in {'public', 'عام', '-'}:
            continue
        if cy > page_height - 250 and not word['text'].strip().isdigit():
            continue
        if cy < 60 or word['h'] > 90:
            continue
        if not any(x - 2 <= cx <= x + w + 2 and y - 2 <= cy <= y + h + 2 for x, y, w, h in excluded):
            remaining.append(word)
    lines: dict = {}
    for word in remaining:
        lines.setdefault(tuple(word['line']), []).append(word)
    texts = []
    for line in sorted(lines.values(), key=lambda ln: (min(w['y'] for w in ln), min(w['x'] for w in ln))):
        line.sort(key=lambda w: w['x'])
        height, baseline = segment_metrics(line)
        size = height / CAP
        segments, current = [], [line[0]]
        for word in line[1:]:
            if word['x'] - (current[-1]['x'] + current[-1]['w']) > size * 1.25:
                segments.append(current)
                current = [word]
            else:
                current.append(word)
        segments.append(current)
        for segment in segments:
            if all(len(w['text']) == 1 and not w['text'].isalnum() for w in segment) and segment[0]['text'] not in '-•o':
                continue
            x = min(w['x'] for w in segment)
            x2 = max(w['x'] + w['w'] for w in segment)
            y = min(w['y'] for w in segment)
            y2 = max(w['y'] + w['h'] for w in segment)
            ratios = [stroke_ratio(rgb, w) / size for w in segment]
            flags = [r > BOLD_THRESHOLD or size >= 31 for r in ratios]
            for i, word in enumerate(segment):
                if sum(ch.isalnum() for ch in word['text']) < 3 and len(segment) > 1:
                    neighbours = [flags[j] for j in (i - 1, i + 1) if 0 <= j < len(segment)]
                    flags[i] = all(neighbours) if flags[i] else any(neighbours) and all(neighbours)
            content = ' '.join(w['text'] for w in segment)
            item = {
                'x': round(x, 1), 'y': round(baseline - BASELINE * size, 1), 'w': round(x2 - x, 1), 'h': round(y2 - y, 1),
                'text': content, 'size': round(size, 2), 'color': ink_color(rgb, (x, y, x2 - x, y2 - y)),
                'bold': all(flags),
            }
            if any(flags) and not all(flags):
                runs = []
                for word, flag in zip(segment, flags):
                    if runs and runs[-1]['bold'] == flag:
                        runs[-1]['text'] += ' ' + word['text']
                    else:
                        runs.append({'text': (' ' if runs else '') + word['text'], 'bold': flag})
                item['runs'] = runs
            if content.strip().lower().startswith('figure '):
                item['italic'] = True
            texts.append(item)
    # Snap near-identical sizes on the page so that lines of one paragraph share a size.
    ordered = sorted(texts, key=lambda t: t['size'])
    group: list[dict] = []
    for text in ordered + [None]:
        if text is not None and (not group or text['size'] <= group[0]['size'] * 1.09):
            group.append(text)
            continue
        if group:
            snapped = round(float(np.median([t['size'] for t in group])), 2)
            for member in group:
                baseline = member['y'] + BASELINE * member['size']
                member['size'] = snapped
                member['y'] = round(baseline - BASELINE * snapped, 1)
        group = [text] if text is not None else []
    texts.sort(key=lambda t: (t['y'], t['x']))
    texts.append({
        'x': int(page_width * 0.815), 'y': page_height - 196, 'w': int(page_width * 0.13), 'h': 28,
        'text': 'Public - عام', 'size': 23, 'color': '#66877a', 'bold': False,
    })
    return texts


BOLD_THRESHOLD = 0.137
BIG = 300 / 180


def leader_rules(rgb: np.ndarray, leaders, excluded) -> list[dict]:
    rules = []
    for x0, x1, y in leaders:
        x, w, cy = x0 / BIG, (x1 - x0) / BIG, y / BIG
        if w < 40 or any(bx <= x + w / 2 <= bx + bw and by <= cy <= by + bh for bx, by, bw, bh in excluded):
            continue
        rules.append({'x': round(x, 1), 'y': round(cy - 1.5, 1), 'w': round(w, 1), 'h': 3, 'color': ink_color(rgb, (x, cy - 3, w, 6)), 'dotted': True})
    return rules


def render_page(page: int) -> Path:
    output = RENDER / f'page-{page:03d}'
    result = subprocess.run(['pdftoppm', '-f', str(page), '-l', str(page), '-r', '300', '-singlefile', '-png', PDF, str(output)], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if result.returncode == 0 and output.with_suffix('.png').exists():
        return output.with_suffix('.png')
    raise RuntimeError(result.stderr.strip())


def process_page(page: int) -> dict:
    started = time.time()
    big = correct_orientation(Image.open(render_page(page)).convert('RGB'), page)
    image = big.resize((1489, 2105), Image.LANCZOS)
    image.save(RENDER / f'upright-{page:03d}.png')
    width, height = image.size
    base = {'number': page, 'width': width, 'height': height, 'texts': [], 'images': [], 'rules': [], 'tables': []}
    if page == 1:
        base['elapsed'] = round(time.time() - started, 2)
        return base
    rgb = np.array(image)
    cleaned, leaders = remove_leaders(big)
    words = ocr_words(cleaned, 1 / BIG)
    (WORDS / f'page-{page:03d}.json').write_text(json.dumps({'words': words, 'leaders': leaders}), encoding='utf-8')
    detected_tables = detect_tables(rgb, words)
    initial_boxes = [table['box'] for table in detected_tables]
    screenshots = detect_screenshots(rgb, words, initial_boxes)
    detected_tables = [table for table in detected_tables if not any(overlap(table['box'], shot) > 0.18 for shot in screenshots)]
    tables = make_tables(rgb, detected_tables)
    table_boxes = [table['box'] for table in detected_tables]
    images = []
    for index, box in enumerate(screenshots, 1):
        x, y, w, h = box
        filename = f'page-{page:03d}-image-{index}.png'
        crop_path = CROPS / filename
        image.crop((x, y, x + w, y + h)).save(crop_path, optimize=True)
        caption_words = [word for word in words if y + h <= word['y'] <= y + h + 105 and x - 30 <= word['x'] <= x + w + 30]
        caption_lines = {}
        for word in caption_words:
            caption_lines.setdefault(word['line'], []).append(word)
        caption = next((line_text(line) for line in caption_lines.values() if line_text(line).lower().startswith('figure')), '')
        images.append({
            'x': x, 'y': y, 'w': w, 'h': h, 'url': '',
            'alt': caption or f'Original figure from guide page {page}',
            '_file': str(crop_path), '_pointer': str(POINTERS / f'{filename}.asset.json'),
        })
    excluded = screenshots + table_boxes
    base.update({
        'texts': make_texts(rgb, words, excluded), 'images': images,
        'rules': detect_rules(rgb, excluded) + leader_rules(rgb, leaders, excluded), 'tables': tables,
        'elapsed': round(time.time() - started, 2),
    })
    image.close()
    return base


def upload_images(pages: list[dict]) -> None:
    entries = [{'file': image['_file'], 'pointer': image['_pointer']} for page in pages for image in page['images'] if image.get('_file')]
    if not entries:
        return
    manifest = WORK / f'upload-{pages[0]["number"]:03d}-{pages[-1]["number"]:03d}.json'
    manifest.write_text(json.dumps(entries), encoding='utf-8')
    result = subprocess.run(['lovable-assets', 'create', '--batch', str(manifest)], cwd=ROOT, text=True, capture_output=True)
    if result.returncode != 0:
        raise RuntimeError(f'Asset upload failed: {result.stdout}\n{result.stderr}')
    for page in pages:
        for image in page['images']:
            if '_pointer' not in image:
                continue
            pointer = json.loads(Path(image.pop('_pointer')).read_text(encoding='utf-8'))
            image.pop('_file', None)
            if not pointer.get('url'):
                raise RuntimeError('Missing uploaded asset URL')
            image['url'] = pointer['url']


def save_page(page: dict, final: bool) -> None:
    elapsed = page.pop('elapsed', None)
    destination = FINAL_PAGES if final else TEMP_PAGES
    path = destination / f'page-{page["number"]:03d}.json'
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(page, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    temporary.replace(path)
    if elapsed is not None:
        page['elapsed'] = elapsed


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--pages', default='')
    parser.add_argument('--write-final', action='store_true')
    parser.add_argument('--workers', type=int, default=3)
    args = parser.parse_args()
    for folder in (RENDER, CROPS, TEMP_PAGES, WORDS, FINAL_PAGES, POINTERS):
        folder.mkdir(parents=True, exist_ok=True)
    pages = [int(value) for value in args.pages.split(',')] if args.pages else list(range(1, TOTAL + 1))
    if args.write_final:
        pages = [p for p in pages if not (FINAL_PAGES / f'page-{p:03d}.json').exists()]
    print(f'Processing {len(pages)} pages', flush=True)
    failures = []
    for start in range(0, len(pages), 12):
        batch_numbers = pages[start:start + 12]
        results = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as executor:
            futures = {executor.submit(process_page, page): page for page in batch_numbers}
            for future in concurrent.futures.as_completed(futures):
                page = futures[future]
                try:
                    data = future.result()
                    results.append(data)
                    print(f'Extracted {page}: {len(data["texts"])} texts, {len(data["images"])} images, {len(data["tables"])} tables ({data["elapsed"]}s)', flush=True)
                except Exception as exc:
                    failures.append(page)
                    print(f'FAILED page {page}: {exc}', flush=True)
        results.sort(key=lambda p: p['number'])
        if args.write_final and results:
            upload_images(results)
            for data in results:
                save_page(data, True)
            print(f'Saved batch {results[0]["number"]}-{results[-1]["number"]}', flush=True)
        else:
            for data in results:
                save_page(data, False)
    (WORK / 'failures.json').write_text(json.dumps(failures), encoding='utf-8')
    print(f'Done. Failures: {failures}', flush=True)
    return 1 if failures else 0


if __name__ == '__main__':
    raise SystemExit(main())
