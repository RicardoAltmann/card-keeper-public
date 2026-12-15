import { describe, expect, it } from "vitest";
import { parseMoxfieldText } from "./moxfield-text";

const defaults = { language: "en", condition: "near_mint", finish: "normal" } as const;

describe("Copy for Moxfield", () => {
  it("keeps set, collector number, count and explicit foil or etched", () => {
    const p = parseMoxfieldText("1 Lightning Bolt (PLST) M10-146\r\n3x Sol Ring (C21) 263 *F*\n2 Thought Vessel (CMM) 410 *E*", defaults);
    expect(p.warnings).toEqual([]);
    expect(p.candidates.map(({ row }) => [row.name,row.set_code,row.collector_number,row.quantity,row.foil]))
      .toEqual([["Lightning Bolt","plst","M10-146",1,"normal"],["Sol Ring","c21","263",3,"foil"],["Thought Vessel","cmm","410",2,"etched"]]);
  });
  it("does not infer a printing from plain text or a finish from an unmarked line", () => {
    const p = parseMoxfieldText("2 Lightning Bolt\n1 Sol Ring (C21) 263\n1 Sol Ring (C21) 263 *F*", { ...defaults, finish: "" });
    expect(p.candidates.map(({ row }) => row.foil)).toEqual(["foil"]);
    expect(p.warnings).toEqual([expect.stringMatching(/Line 1.*set and collector/),expect.stringMatching(/Line 2.*no finish/)]);
  });
  it("requires explicit language and condition", () => {
    expect(() => parseMoxfieldText("1 Sol Ring (C21) 263", { ...defaults, language: "" })).toThrow(/Choose/);
    expect(() => parseMoxfieldText("1 Sol Ring (C21) 263", { ...defaults, condition: "" })).toThrow(/Choose/);
  });
  it("warns about maybeboard lines, but permits an explicit sideboard", () => {
    const p = parseMoxfieldText("Commander\n1 Sol Ring (C21) 263\nMaybeboard\n1 Forest (LTR) 271\nSideboard\n2 Island (LTR) 267", defaults);
    expect(p.candidates.map((x) => x.row.name)).toEqual(["Sol Ring", "Island"]);
    expect(p.warnings[0]).toMatch(/Line 4.*skipped/);
  });
});
