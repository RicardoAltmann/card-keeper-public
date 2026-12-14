import { describe, expect, it } from "vitest";
import { parseCSV, parseDecklist } from "./parsers";

describe("parseDecklist", () => {
  it("returns empty array for empty input", () => {
    expect(parseDecklist("")).toEqual([]);
  });

  it("parses plain name lines", () => {
    expect(parseDecklist("4 Lightning Bolt")).toEqual([
      { raw: "4 Lightning Bolt", qty: 4, name: "Lightning Bolt" },
    ]);
  });

  it("supports 'x' suffix on the quantity", () => {
    expect(parseDecklist("1x Lightning Bolt")).toEqual([
      { raw: "1x Lightning Bolt", qty: 1, name: "Lightning Bolt" },
    ]);
  });

  it("treats a 2-5 char first token + second token as SET NUM (not name)", () => {
    expect(parseDecklist("1 Sol Ring")).toEqual([
      { raw: "1 Sol Ring", qty: 1, set: "Sol", number: "Ring" },
    ]);
  });

  it("parses 'SET NUM' shorthand", () => {
    const [row] = parseDecklist("1 LEA 161");
    expect(row).toEqual({ raw: "1 LEA 161", qty: 1, set: "LEA", number: "161" });
    expect(row.name).toBeUndefined();
  });

  it("parses 'Name (SET) NUM' form", () => {
    expect(parseDecklist("2 Lightning Bolt (LEA) 161")).toEqual([
      {
        raw: "2 Lightning Bolt (LEA) 161",
        qty: 2,
        name: "Lightning Bolt",
        set: "LEA",
        number: "161",
        foil: false,
      },
    ]);
  });

  it("captures foil markers in the (SET) NUM form", () => {
    const [row] = parseDecklist("1 Lightning Bolt (LEA) 161 *F*");
    expect(row.foil).toBe(true);
    expect(row.set).toBe("LEA");
    expect(row.number).toBe("161");
  });

  it("allows the (SET) form without a collector number", () => {
    const [row] = parseDecklist("3 Lightning Bolt (LEA)");
    expect(row).toMatchObject({ qty: 3, name: "Lightning Bolt", set: "LEA" });
    expect(row.number).toBeUndefined();
  });

  it("skips blank lines and comments", () => {
    const text = [
      "",
      "// a comment",
      "# another comment",
      "4 Lightning Bolt",
      "",
      "2 Counterspell",
    ].join("\n");
    const rows = parseDecklist(text);
    expect(rows.map((r) => r.name)).toEqual(["Lightning Bolt", "Counterspell"]);
  });

  it("skips lines without a leading quantity", () => {
    expect(parseDecklist("Lightning Bolt")).toEqual([]);
  });

  it("handles CRLF line endings", () => {
    expect(parseDecklist("4 Lightning Bolt\r\n2 Counterspell\r\n")).toHaveLength(2);
  });

  it("trims whitespace around the line", () => {
    expect(parseDecklist("   4 Lightning Bolt   ")).toEqual([
      { raw: "4 Lightning Bolt", qty: 4, name: "Lightning Bolt" },
    ]);
  });
});

describe("parseCSV", () => {
  it("returns empty array for empty input", () => {
    expect(parseCSV("")).toEqual([]);
    expect(parseCSV("   \n  ")).toEqual([]);
  });

  it("parses a basic header + row", () => {
    const csv = "Name,Set,Card Number,Foil,Quantity\nLightning Bolt,LEA,161,No,4";
    expect(parseCSV(csv)).toEqual([
      {
        raw: "Lightning Bolt,LEA,161,No,4",
        qty: 4,
        name: "Lightning Bolt",
        set: "LEA",
        number: "161",
        foil: false,
      },
    ]);
  });

  it("defaults quantity to 1 when missing or unparseable", () => {
    const csv = "Name\nLightning Bolt";
    expect(parseCSV(csv)[0].qty).toBe(1);

    const csv2 = "Name,Quantity\nLightning Bolt,abc";
    expect(parseCSV(csv2)[0].qty).toBe(1);
  });

  it("treats truthy foil strings as foil", () => {
    const csv = "Name,Foil\nA,Foil\nB,true\nC,1\nD,Yes\nE,No";
    const rows = parseCSV(csv);
    expect(rows.map((r) => r.foil)).toEqual([true, true, true, true, false]);
  });

  it("handles quoted cells with commas and escaped quotes", () => {
    const csv = `Name,Set\n"Bolt, the Great",LEA\n"He said ""hi""",LEB`;
    const rows = parseCSV(csv);
    expect(rows[0].name).toBe("Bolt, the Great");
    expect(rows[1].name).toBe('He said "hi"');
  });

  it("matches headers case-insensitively and via substring", () => {
    const csv = "CARD NAME,SET CODE,COLLECTOR_NUMBER,COUNT\nBolt,lea,161,3";
    expect(parseCSV(csv)).toEqual([
      {
        raw: "Bolt,lea,161,3",
        qty: 3,
        name: "Bolt",
        set: "lea",
        number: "161",
        foil: false,
      },
    ]);
  });

  it("leaves missing columns undefined", () => {
    const csv = "Name\nLightning Bolt";
    const row = parseCSV(csv)[0];
    expect(row.set).toBeUndefined();
    expect(row.number).toBeUndefined();
  });
});
