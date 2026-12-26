import { contents } from '@/lib/book';
import titles from '@/lib/book-ar-titles.json';
import heights from '@/lib/book-ar-heights.json';

export type BookLanguage = 'en' | 'ar';

/** Text may carry <b>, <i> and <u> emphasis, [[left-to-right]] literals and one {icon}. */
export interface ArabicImage { url: string; w: number; h: number }
export type ArabicBlock =
  | { t: 'cover' }
  | { t: 'heading'; level: 1 | 2 | 3; number: string; text: string }
  | { t: 'text'; text: string; marker?: string; depth?: number; icon?: string }
  | { t: 'part'; text: string }
  | { t: 'note'; items: string[]; image?: ArabicImage }
  | { t: 'figure'; number: number; caption: string; images?: ArabicImage[]; diagram?: string }
  | { t: 'result'; title: string; items: string[] }
  | { t: 'info' | 'grid'; widths: number[]; rows: string[][][]; spans?: number[][] }
  | { t: 'contents'; lines: { number: string; title: string; page: number; level: number }[] };
export interface ArabicPage { number: number; blocks: ArabicBlock[] }

export const ARABIC_COVER: ArabicPage = { number: 1, blocks: [{ t: 'cover' }] };
export const PAPER_WIDTH = 1489;
export const PAPER_HEIGHT = 2105;

/** Arabic pages grow downwards when the text is longer; the measured heights keep scrolling steady before a page loads. */
export function arabicPageHeight(number: number): number {
  return Math.max(PAPER_HEIGHT, (heights as number[])[number - 1] ?? PAPER_HEIGHT);
}

const translate = (title: string) => (titles as Record<string, string>)[title] ?? title;
export const arabicContents = contents.map((item) => ({ ...item, title: translate(item.title), children: item.children.map((child) => ({ ...child, title: translate(child.title) })) }));

export interface ArabicRun { text: string; bold: boolean; italic: boolean; underline: boolean; ltr: boolean; icon: boolean }

const WORD = "[A-Za-z0-9](?:[A-Za-z0-9\\-&/.'’:+_]*[A-Za-z0-9])?";
const LATIN = new RegExp(`${WORD}(?: (?:[&–-] )?${WORD})*`, 'g');

/** Splits a translated sentence into runs; English names, codes and ranges are isolated so Arabic order never flips them. */
export function arabicRuns(source: string): ArabicRun[] {
  const runs: ArabicRun[] = [];
  let bold = 0;
  let italic = 0;
  let underline = 0;
  const push = (text: string, ltr: boolean, icon = false) => {
    if (text || icon) runs.push({ text, bold: bold > 0, italic: italic > 0, underline: underline > 0, ltr, icon });
  };
  for (const part of source.split(/(<\/?[biu]>|\[\[.*?\]\](?!\])|\{icon\})/)) {
    if (part === '<b>') bold += 1;
    else if (part === '</b>') bold -= 1;
    else if (part === '<i>') italic += 1;
    else if (part === '</i>') italic -= 1;
    else if (part === '<u>') underline += 1;
    else if (part === '</u>') underline -= 1;
    else if (part === '{icon}') push('', false, true);
    else if (part.startsWith('[[') && part.endsWith(']]')) push(part.slice(2, -2), true);
    else {
      let last = 0;
      for (const match of part.matchAll(LATIN)) {
        push(part.slice(last, match.index), false);
        push(match[0], true);
        last = match.index + match[0].length;
      }
      push(part.slice(last), false);
    }
  }
  return runs;
}
