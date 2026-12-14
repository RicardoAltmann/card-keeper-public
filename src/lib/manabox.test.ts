import { describe, expect, it } from "vitest";
import {
  MANABOX_HEADERS,
  groupManaBoxRows,
  parseManaBoxCSV,
  toManaBoxCSV,
  type ManaBoxRow,
} from "./manabox";

const headerRow = MANABOX_HEADERS.join(",");

function row(values: Record<(typeof MANABOX_HEADERS)[number], string>): string {
  return MANABOX_HEADERS.map((h) => values[h] ?? "").join(",");
}

describe("parseManaBoxCSV", () => {
  it("returns empty rows and all headers missing for empty input", () => {
    const r = parseManaBoxCSV("");
    expect(r.rows).toEqual([]);
    expect(r.missingHeaders).toEqual([...MANABOX_HEADERS]);
  });

  it("reports no missing headers when all are present", () => {
    const csv = `${headerRow}\n`;
    expect(parseManaBoxCSV(csv).missingHeaders).toEqual([]);
  });

  it("reports headers that are missing from the input", () => {
    const csv = "Scryfall ID,Quantity\nabc-123,4";
    const { missingHeaders } = parseManaBoxCSV(csv);
    expect(missingHeaders).toContain("Name");
    expect(missingHeaders).not.toContain("Scryfall ID");
    expect(missingHeaders).not.toContain("Quantity");
  });

  it("requires a Scryfall ID — rows without it are dropped", () => {
    const csv = `${headerRow}\n${row({
      Name: "Bolt",
      "Set code": "LEA",
      "Set name": "Alpha",
      "Collector number": "161",
      Foil: "normal",
      Rarity: "common",
      Quantity: "4",
      "ManaBox ID": "",
      "Scryfall ID": "",
      "Purchase price": "",
      Misprint: "false",
      Altered: "false",
      Condition: "near_mint",
      Language: "en",
      "Purchase price currency": "USD",
    })}`;
    expect(parseManaBoxCSV(csv).rows).toEqual([]);
  });

  it("parses a fully-populated row and lowercases set_code/rarity", () => {
    const csv = `${headerRow}\n${row({
      Name: "Lightning Bolt",
      "Set code": "LEA",
      "Set name": "Limited Edition Alpha",
      "Collector number": "161",
      Foil: "Foil",
      Rarity: "Common",
      Quantity: "3",
      "ManaBox ID": "42",
      "Scryfall ID": "abc-123",
      "Purchase price": "1.50",
      Misprint: "false",
      Altered: "true",
      Condition: "NM",
      Language: "en",
      "Purchase price currency": "USD",
    })}`;
    const [r] = parseManaBoxCSV(csv).rows;
    expect(r).toEqual({
      name: "Lightning Bolt",
      set_code: "lea",
      set_name: "Limited Edition Alpha",
      collector_number: "161",
      foil: "foil",
      rarity: "common",
      quantity: 3,
      manabox_id: 42,
      scryfall_id: "abc-123",
      purchase_price: 1.5,
      misprint: false,
      altered: true,
      condition: "near_mint",
      language: "en",
      purchase_price_currency: "USD",
    });
  });

  it("normalizes etched and unknown foil values", () => {
    const make = (foil: string) =>
      `${headerRow}\n${row({
        Name: "X",
        "Set code": "lea",
        "Set name": "",
        "Collector number": "1",
        Foil: foil,
        Rarity: "",
        Quantity: "1",
        "ManaBox ID": "",
        "Scryfall ID": "id",
        "Purchase price": "",
        Misprint: "",
        Altered: "",
        Condition: "",
        Language: "en",
        "Purchase price currency": "",
      })}`;
    expect(parseManaBoxCSV(make("etched")).rows[0].foil).toBe("etched");
    expect(parseManaBoxCSV(make("FOIL")).rows[0].foil).toBe("foil");
    expect(parseManaBoxCSV(make("")).rows[0].foil).toBe("normal");
    expect(parseManaBoxCSV(make("nonsense")).rows[0].foil).toBe("normal");
  });

  it("maps condition aliases (m, nm, lp, mp, played, hp, dmg, poor, light_played, excellent)", () => {
    const make = (cond: string) =>
      parseManaBoxCSV(
        `${headerRow}\n${row({
          Name: "",
          "Set code": "",
          "Set name": "",
          "Collector number": "",
          Foil: "",
          Rarity: "",
          Quantity: "1",
          "ManaBox ID": "",
          "Scryfall ID": "id",
          "Purchase price": "",
          Misprint: "",
          Altered: "",
          Condition: cond,
          Language: "",
          "Purchase price currency": "",
        })}`,
      ).rows[0].condition;
    expect(make("M")).toBe("mint");
    expect(make("nm")).toBe("near_mint");
    expect(make("LP")).toBe("lightly_played");
    expect(make("Lightly Played")).toBe("lightly_played");
    expect(make("Light Played")).toBe("lightly_played");
    expect(make("light_played")).toBe("lightly_played");
    expect(make("excellent")).toBe("lightly_played");
    expect(make("mp")).toBe("moderately_played");
    expect(make("good")).toBe("moderately_played");
    expect(make("played")).toBe("moderately_played");
    expect(make("HP")).toBe("heavily_played");
    expect(make("Damaged")).toBe("damaged");
    expect(make("poor")).toBe("damaged");
    expect(make("unrecognized")).toBe("near_mint");
  });

  it("clamps quantity to a minimum of 1 and falls back when missing", () => {
    const csv = `Scryfall ID,Quantity\nid,0\nid,abc\nid,`;
    const rows = parseManaBoxCSV(csv).rows;
    expect(rows.map((r) => r.quantity)).toEqual([1, 1, 1]);
  });

  it("defaults language to 'en' when blank", () => {
    const csv = "Scryfall ID,Language\nid,";
    expect(parseManaBoxCSV(csv).rows[0].language).toBe("en");
  });

  it("returns null for blank numeric fields and unparseable numbers", () => {
    const csv = "Scryfall ID,Purchase price,ManaBox ID\nid,,";
    const r = parseManaBoxCSV(csv).rows[0];
    expect(r.purchase_price).toBeNull();
    expect(r.manabox_id).toBeNull();
  });

  it("handles CRLF line endings", () => {
    const csv = `Scryfall ID,Quantity\r\nid,2\r\n`;
    expect(parseManaBoxCSV(csv).rows).toHaveLength(1);
  });
});

describe("groupManaBoxRows", () => {
  const base: ManaBoxRow = {
    name: "Lightning Bolt",
    set_code: "lea",
    set_name: "Alpha",
    collector_number: "161",
    foil: "normal",
    rarity: "common",
    quantity: 1,
    manabox_id: null,
    scryfall_id: "id-a",
    purchase_price: null,
    misprint: false,
    altered: false,
    condition: "near_mint",
    language: "en",
    purchase_price_currency: null,
  };

  it("sums quantities for rows with the same (id, foil, condition, language)", () => {
    const out = groupManaBoxRows([
      { ...base, quantity: 2 },
      { ...base, quantity: 3 },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].quantity).toBe(5);
  });

  it("keeps rows with different scryfall_id separate", () => {
    const out = groupManaBoxRows([
      { ...base, scryfall_id: "a" },
      { ...base, scryfall_id: "b" },
    ]);
    expect(out).toHaveLength(2);
  });

  it("keeps rows with different foil treatments separate", () => {
    const out = groupManaBoxRows([
      { ...base, foil: "normal" },
      { ...base, foil: "foil" },
      { ...base, foil: "etched" },
    ]);
    expect(out).toHaveLength(3);
  });

  it("keeps rows with different conditions or languages separate", () => {
    const out = groupManaBoxRows([
      { ...base, condition: "near_mint", language: "en" },
      { ...base, condition: "lightly_played", language: "en" },
      { ...base, condition: "near_mint", language: "ja" },
    ]);
    expect(out).toHaveLength(3);
  });

  it("does not mutate the input rows", () => {
    const inputs = [
      { ...base, quantity: 2 },
      { ...base, quantity: 3 },
    ];
    const snapshot = JSON.parse(JSON.stringify(inputs));
    groupManaBoxRows(inputs);
    expect(inputs).toEqual(snapshot);
  });
});

describe("toManaBoxCSV", () => {
  const base = {
    name: "Lightning Bolt",
    set_code: "LEA",
    set_name: "Limited Edition Alpha",
    collector_number: "161",
    foil: "foil" as const,
    rarity: "common",
    quantity: 4,
    manabox_id: 42,
    scryfall_id: "abc-123",
    purchase_price: 1.5,
    misprint: false,
    altered: true,
    condition: "near_mint" as const,
    language: "en",
    purchase_price_currency: "USD",
  };

  it("starts with the canonical header row", () => {
    expect(toManaBoxCSV([]).split("\n")[0]).toBe(MANABOX_HEADERS.join(","));
  });

  it("writes a single row with set_code lowercased", () => {
    const lines = toManaBoxCSV([base]).split("\n");
    expect(lines).toHaveLength(2);
    const cells = lines[1].split(",");
    expect(cells[0]).toBe("Lightning Bolt");
    expect(cells[1]).toBe("lea");
    expect(cells[12]).toBe("Near Mint");
  });

  it("renders booleans as 'true'/'false' strings", () => {
    const csv = toManaBoxCSV([{ ...base, misprint: true, altered: false }]);
    const cells = csv.split("\n")[1].split(",");
    expect(cells[10]).toBe("true");
    expect(cells[11]).toBe("false");
  });

  it("renders null numerics and currency as empty cells", () => {
    const csv = toManaBoxCSV([
      { ...base, manabox_id: null, purchase_price: null, purchase_price_currency: null },
    ]);
    const cells = csv.split("\n")[1].split(",");
    expect(cells[7]).toBe("");
    expect(cells[9]).toBe("");
    expect(cells[14]).toBe("");
  });

  it("defaults a missing language to 'en'", () => {
    const csv = toManaBoxCSV([{ ...base, language: "" }]);
    expect(csv.split("\n")[1].split(",")[13]).toBe("en");
  });

  it("CSV-escapes fields with commas, quotes, or newlines", () => {
    const csv = toManaBoxCSV([{ ...base, name: 'Bolt, "the" Great', set_name: "line\nbreak" }]);
    expect(csv).toContain('"Bolt, ""the"" Great"');
    expect(csv).toContain('"line\nbreak"');
  });

  it("is round-trippable through parseManaBoxCSV", () => {
    const csv = toManaBoxCSV([base]);
    const { rows, missingHeaders } = parseManaBoxCSV(csv);
    expect(missingHeaders).toEqual([]);
    expect(rows[0]).toMatchObject({
      name: base.name,
      set_code: "lea",
      collector_number: base.collector_number,
      foil: base.foil,
      quantity: base.quantity,
      scryfall_id: base.scryfall_id,
      condition: base.condition,
      language: base.language,
    });
  });
});
