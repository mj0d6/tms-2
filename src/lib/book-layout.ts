/** An unreliable OCR box must never stretch a line across the page. */
export function fitTextScale(targetWidth: number, naturalWidth: number): number {
  if (!Number.isFinite(targetWidth) || !Number.isFinite(naturalWidth) || naturalWidth <= 0) return 1;
  const ratio = targetWidth / naturalWidth;
  return ratio >= 0.9 && ratio <= 1.1 ? ratio : 1;
}