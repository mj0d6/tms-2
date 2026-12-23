/** An unreliable OCR box must never stretch a line across the page. */
export function fitTextScale(targetWidth: number, naturalWidth: number): number {
  if (!Number.isFinite(targetWidth) || !Number.isFinite(naturalWidth) || naturalWidth <= 0) return 1;
  const ratio = targetWidth / naturalWidth;
  return ratio >= 0.9 && ratio <= 1.1 ? ratio : 1;
}

export interface CellRun { text: string; bold: boolean; italic: boolean; underline: boolean }
export interface CellLine { runs: CellRun[]; item: boolean; indent: boolean; last: boolean; gap: number; lead: boolean }

/** Reviewed table cells mark the original emphasis with <b>, <i> and <u>; a "- " line is a list item. */
export function cellLines(cell: string): CellLine[] {
  let bold = false;
  let italic = false;
  let underline = false;
  const lines: CellLine[] = cell.split('\n').map((raw) => {
    if (raw === '' || /^~[\d.]+$/.test(raw)) return { runs: [], item: false, indent: false, last: true, gap: raw ? Number(raw.slice(1)) : 2.2, lead: false };
    const item = raw.startsWith('- ');
    const indent = raw.startsWith('  ');
    const runs: CellRun[] = [];
    for (const part of (item || indent ? raw.slice(2) : raw).split(/(<\/?[biu]>)/)) {
      if (part === '<b>') bold = true;
      else if (part === '</b>') bold = false;
      else if (part === '<i>') italic = true;
      else if (part === '</i>') italic = false;
      else if (part === '<u>') underline = true;
      else if (part === '</u>') underline = false;
      else if (part) runs.push({ text: part, bold, italic, underline });
    }
    return { runs, item, indent, last: true, gap: 0, lead: false };
  });
  lines.forEach((line, index) => {
    const next = lines[index + 1];
    line.last = !next || next.runs.length === 0 || next.item;
    const previous = lines[index - 1];
    line.lead = line.item && !!previous && previous.runs.length > 0 && !previous.item && !previous.indent;
  });
  return lines;
}

export function plainCell(cell: string): string {
  return cell.replace(/<\/?[biu]>/g, '').replace(/\n~[\d.]+(?=\n)/g, '\n');
}
