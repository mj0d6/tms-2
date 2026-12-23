import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
const pages = JSON.parse(readFileSync("scripts/knowledge/reviewed.json", "utf8")) as {
  page: number;
  section: string;
  content: string;
}[];
describe("Source-reviewed TMS2 knowledge", () => {
  it("keeps Maker and Checker responsibilities distinct", () => {
    const text = pages.find((x) => x.page === 17)!.content;
    expect(text).toContain("Maker user is responsible for creating, modifying, or deleting");
    expect(text).toContain("Checker user is responsible for reviewing");
  });
  it("retains the 100-record mass approval limit from the source", () =>
    expect(pages.find((x) => x.page === 20)!.content).toContain("Up to 100 records"));
  it("preserves the Parameter Mapping approval exception", () =>
    expect(pages.find((x) => x.page === 152)!.content).toContain(
      "does not require a checker approval/rejection",
    ));
  it("retains mandatory Merchant Group Name validation", () =>
    expect(pages.find((x) => x.page === 182)!.content).toContain("Alphanumeric with length 3-35"));
});
