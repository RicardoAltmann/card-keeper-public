import { describe, expect, it } from "vitest";
import { toCSV, toJSON, toMTGO, type ExportRow } from "./exporters";
import type { ScryfallCard } from "./scryfall";

function card(name: string): ScryfallCard {
  return {
    id: "scry-id",
    name,
    set: "lea",
    collector_number: "161",
  };
}

const baseRow: ExportRow = {
  scryfall_id: "abc-123",
  set_code: "lea",
  collector_number: "161",
  quantity: 4,
  foil: false,
  condition: "near_mint",
  language: "en",
  notes: null,
  card: card("Lightning Bolt"),
};

describe("toJSON", () => {
  it("returns a parseable, pretty-printed JSON array", () => {
    const text = toJSON([baseRow]);
    expect(text).toContain("\n");
    const parsed = JSON.parse(text);
    expect(parsed).toEqual([
      {
        name: "Lightning Bolt",
        set: "lea",
        collector_number: "161",
        scryfall_id: "abc-123",
        quantity: 4,
        foil: false,
        condition: "near_mint",
        language: "en",
        notes: null,
      },
    ]);
  });

  it("returns '[]' for empty input", () => {
    expect(JSON.parse(toJSON([]))).toEqual([]);
  });

  it("omits name when card is absent (undefined)", () => {
    const parsed = JSON.parse(toJSON([{ ...baseRow, card: undefined }]));
    expect(parsed[0].name).toBeUndefined();
  });
});

describe("toCSV", () => {
  it("writes a header row first", () => {
    const lines = toCSV([]).split("\n");
    expect(lines[0]).toBe("name,set,collector_number,quantity,foil,condition,language,notes");
    expect(lines).toHaveLength(1);
  });

  it("writes a basic data row", () => {
    const lines = toCSV([baseRow]).split("\n");
    expect(lines[1]).toBe("Lightning Bolt,lea,161,4,false,near_mint,en,");
  });

  it("escapes commas, quotes, and newlines", () => {
    const csv = toCSV([
      {
        ...baseRow,
        card: card('Bolt, "the" Great'),
        notes: "first line\nsecond line",
      },
    ]);
    expect(csv).toContain('"Bolt, ""the"" Great"');
    expect(csv).toContain('"first line\nsecond line"');
  });

  it("renders missing card name and null notes as empty cells", () => {
    const line = toCSV([{ ...baseRow, card: undefined, notes: null }]).split("\n")[1];
    const cells = line.split(",");
    expect(cells[0]).toBe("");
    expect(cells[7]).toBe("");
  });
});

describe("toMTGO", () => {
  it("formats as 'qty name' per line", () => {
    expect(toMTGO([baseRow])).toBe("4 Lightning Bolt");
  });

  it("joins multiple rows with newlines", () => {
    const out = toMTGO([baseRow, { ...baseRow, quantity: 1, card: card("Sol Ring") }]);
    expect(out).toBe("4 Lightning Bolt\n1 Sol Ring");
  });

  it("falls back to 'set collector_number' when no card is present", () => {
    expect(toMTGO([{ ...baseRow, card: undefined }])).toBe("4 lea 161");
  });

  it("returns an empty string for empty input", () => {
    expect(toMTGO([])).toBe("");
  });
});
