import { describe, expect, it } from 'vitest';
import { fitTextScale } from '@/lib/book-layout';

describe('Natural book lettering', () => {
  it('never stretches a short title to fill an unreliable OCR box', () => {
    expect(fitTextScale(1208, 210)).toBe(1);
  });
  it('never compresses a line into an unreliable tiny box', () => {
    expect(fitTextScale(110, 600)).toBe(1);
  });
  it('allows only a small correction when the source width is close', () => {
    expect(fitTextScale(1050, 1000)).toBe(1.05);
    expect(fitTextScale(950, 1000)).toBe(0.95);
  });
});