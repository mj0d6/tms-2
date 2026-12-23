import { describe, expect, it } from "vitest";
import { groundedResult, validCitations, NO_ANSWER } from "@/lib/assistant";
const sources = [
  { id: "tms2-17", source: "TMS2", page: 17, section: "Maker & Checker", book: true },
];
describe("TMS2 source rules", () => {
  it("rejects invented reference IDs", () =>
    expect(validCitations(["tms2-999"], sources)).toEqual([]));
  it("refuses an answer with no verified source", () =>
    expect(groundedResult("اختلق إجراءً", ["tms2-999"], sources)).toEqual({
      answer: NO_ANSWER,
      sources: [],
    }));
  it("preserves the exact verified page reference", () =>
    expect(groundedResult("Maker ينشئ السجل", ["tms2-17"], sources).sources[0]?.page).toBe(17));
});
