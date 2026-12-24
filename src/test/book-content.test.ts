import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGE_NUMBERS, type BookPage } from '@/lib/book';

const directory = resolve(process.cwd(), 'public/book/pages');
const pages = PAGE_NUMBERS.map((number) => JSON.parse(readFileSync(resolve(directory, `page-${String(number).padStart(3, '0')}.json`), 'utf8')) as BookPage);

describe('Complete original book', () => {
  it('keeps all five original contents pages with readable titles and page numbers', () => {
    expect(pages.slice(2, 7).map((p) => p.contentsLines?.length)).toEqual([28, 30, 30, 30, 14]);
    const lines = pages.slice(2, 7).flatMap((p) => p.contentsLines ?? []);
    expect(lines.find((line) => line.number === '3.3')?.title).toBe('Search, Filter & Sort');
    expect(lines.find((line) => line.number === '7.3.1')).toMatchObject({ title: 'List & View EMV Terminal Data', page: 51 });
    expect(lines.find((line) => line.number === '8.2.3')).toMatchObject({ title: 'Delete Merchant Group', page: 77 });
    expect(lines.find((line) => line.number === 'C.')).toMatchObject({ title: 'User Access Form & Standards', page: 203 });
  });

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
describe("Page-by-page conformity ledger", () => {
  const ledger = JSON.parse(readFileSync("scripts/book_review/ledger.json", "utf8")) as Record<
    string,
    { approved: boolean; pending: string[]; checks: Record<string, string> }
  >;
  const cells = (n: number) =>
    (JSON.parse(readFileSync(`public/book/pages/page-${String(n).padStart(3, "0")}.json`, "utf8")) as {
      tables: { rows: string[][] }[];
    }).tables.flatMap((t) => t.rows.flat().map((c) => c.replace(/\s+/g, " ")));
  it("tracks all 204 pages and approves a page only when its four checks are closed", () => {
    expect(Object.keys(ledger)).toHaveLength(204);
    for (const entry of Object.values(ledger)) {
      const closed = ["text", "numbers", "tables", "shape"].every((k) =>
        ["matched", "corrected"].includes(entry.checks[k]!),
      );
      expect(entry.approved).toBe(closed && entry.pending.length === 0);
    }
  });
  it("keeps the source validation limits of the fields appendix", () => {
    expect(cells(182)).toContain("Alphanumeric with length 3-35");
    expect(cells(183).some((c) => c.includes("characters with length 3-48"))).toBe(true);
    expect(cells(199).filter((c) => c === "Numeric without all zeros with length 3")).toHaveLength(2);
    expect(cells(199).filter((c) => c === "Numeric with length 1-2")).toHaveLength(2);
  });
  it("never approves a page with an unresolved source detail", () => {
    for (const entry of Object.values(ledger)) {
      if (entry.pending.length > 0) expect(entry.approved).toBe(false);
    }
    expect(ledger['28']?.pending.length).toBeGreaterThan(0);
  });
  it('excludes every unresolved page from assistant knowledge', () => {
    const reviewed = JSON.parse(readFileSync('scripts/knowledge/reviewed.json', 'utf8')) as { page: number }[];
    for (const row of reviewed) expect(ledger[String(row.page)]?.approved).toBe(true);
    expect(reviewed.some((row) => row.page === 28)).toBe(false);
    expect(reviewed.some((row) => row.page === 200)).toBe(true);
  });
  it("preserves the restored steps as selectable text", () => {
    const text = (n: number) => pages[n - 1]?.texts.map((item) => item.text).join(' ') ?? '';
    expect(text(90)).toContain('3.');
    expect(text(106)).toContain('1.');
    expect(text(142)).toContain('4.');
    expect(text(112)).toContain('Choose File');
    expect(pages[177]?.images.length).toBeGreaterThan(0);
  });
  it("keeps the source figure numbers after screenshot recovery", () => {
    expect(pages[97]?.texts.some((item) => item.text === 'Figure 115. Merchant Mass Approval/Rejection Screen 2')).toBe(true);
    expect(pages[118]?.texts.some((item) => item.text === 'Figure 147. Department Upload Screen 1')).toBe(true);
  });
  it("keeps the approval requirements table of the last page", () =>
    expect(cells(204)).toEqual(
      expect.arrayContaining(["TMS II – Create Account", "TMS II – Reset & Delete Account", "Yes", "No"]),
    ));
  it("preserves the source access checks for EMV Terminal Data and Google Map", () => {
    const emv = pages[199]?.tables[0]?.rows.find((row) => row[1] === "EMV Terminal Data");
    const map = pages[200]?.tables[0]?.rows.find((row) => row[1] === "Google Map");
    expect(emv?.slice(3)).toEqual(["✓", "✓", "", "", ""]);
    expect(map?.slice(3)).toEqual(["✓", "✓", "", "", "✓"]);
    expect(pages[199]?.tables[0]?.rows[36]?.[1]).toBe("");
    expect(pages[200]?.tables[0]?.rows[1]?.[0]).toBe("");
  });
});
