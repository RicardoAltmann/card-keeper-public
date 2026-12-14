import { describe, expect, it } from "vitest";
import { parseFreeInput, resolvePrintings, type EntryDefaults } from "./quick-entry";
const defaults: EntryDefaults = {setCode:"dsk",language:"en",foil:"normal",condition:"near_mint"};
describe("quick entry", () => {
  it("handles the owner's three-letter shorthand without changing stored codes", () => {
    expect(parseFreeInput("123 etched SPA NM", defaults)).toMatchObject({setCode:"dsk",number:"123",language:"es",foil:"etched",condition:"near_mint"});
    expect(parseFreeInput("123 normal jpn lp", defaults)).toMatchObject({language:"ja",condition:"lightly_played"});
    expect(parseFreeInput("123 normal es", defaults)?.language).toBe("es");
  });
  it("routes explicit The List without querying a regular printing", () => {
    const e = parseFreeInput("The List LRW-7 normal ENG NM", defaults)!;
    expect(e).toMatchObject({setCode:"plst",number:"LRW-7",language:"en",foil:"normal"});
    expect(e.alternate).toBeUndefined();
  });
  it("returns both variants for a hyphenated collision, but preserves a single match", async () => {
    const e = parseFreeInput("LRW-7 ENG NM", defaults)!;
    expect(await resolvePrintings(e, async p => p.setCode)).toHaveLength(2);
    expect(await resolvePrintings(e, async p => p.setCode === "plst" ? p.number : null)).toHaveLength(1);
    expect(await resolvePrintings(parseFreeInput("DSK-161 SPA", defaults)!, async p => p.setCode === "dsk" ? p.number : null)).toHaveLength(1);
  });
  it("does not treat an upstream error as a missing printing", async () => {
    await expect(resolvePrintings(parseFreeInput("LRW-7", defaults)!, async () => {throw new Error("429");})).rejects.toThrow("429");
  });
  it("does not silently ignore unrecognized modifiers", () => {
    expect(parseFreeInput("123 SPN NM", defaults)).toBeNull();
    expect(parseFreeInput("123 ENG x0", defaults)).toBeNull();
  });
});
