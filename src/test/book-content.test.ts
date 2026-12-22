import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGE_NUMBERS, type BookPage } from '@/lib/book';

const directory = resolve(process.cwd(), 'public/book/pages');
const pages = PAGE_NUMBERS.map((number) => JSON.parse(readFileSync(resolve(directory, `page-${String(number).padStart(3, '0')}.json`), 'utf8')) as BookPage);

describe('Complete original book', () => {
  it('preserves all 204 pages in their original order', () => {
    expect(readdirSync(directory).filter((name) => name.endsWith('.json'))).toHaveLength(204);
    expect(pages.map((page) => page.number)).toEqual(Array.from({ length: 204 }, (_, index) => index + 1));
  });

  it('does not replace any page with a whole-page image', () => {
    for (const page of pages) {
      for (const image of page.images) {
        expect(image.w * image.h / (page.width * page.height)).toBeLessThan(0.72);
      }
    }
  });

  it('keeps the introduction and its audience paragraph as selectable text', () => {
    const introduction = pages.find((page) => page.number === 8);
    expect(introduction?.images).toHaveLength(0);
    expect(introduction?.texts.map((text) => text.text).join(' ')).toContain('This version of the document is intended for external TMS2 users');
  });

  it('preserves table rows as cells with the matching column count', () => {
    for (const page of pages) {
      for (const table of page.tables) {
        for (const row of table.rows) expect(row).toHaveLength(table.columnWidths.length);
      }
    }
    const revision = pages.find((page) => page.number === 2)?.tables.find((table) => table.columnWidths.length === 4);
    expect(revision?.rows).toHaveLength(2);
  });

  it('keeps all three approval columns and the original Yes and No values', () => {
    const approval = pages.find((page) => page.number === 204)?.tables[0];
    expect(approval?.rows).toEqual([
      ['Type of Access', 'Business Manager Approval', 'Compliance / Information\nSecurity Manager Approval'],
      ['TMS II – Create Account', 'Yes', 'Yes'],
      ['TMS II – Reset & Delete Account', 'Yes', 'No'],
    ]);
  });
});