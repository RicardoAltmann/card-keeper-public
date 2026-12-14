import { describe, expect, it, vi } from "vitest";
import { isMoxfieldCSV, parseMoxfieldCSV, resolveMoxfieldCSV } from "./moxfield";
import type { ScryfallCard } from "./scryfall";

const header = '"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified","Collector Number","Alter","Proxy","Purchase Price"';
const list = '2,1,"Burrenton Forge-Tender",plst,NM,English,Normal,"keep,trade",2026-01-01,LRW-7,false,false,';
const local = '3,0,"Cartas, ""Edición""",mh2,MP,SPA,Foil Etched,"line 1\nline 2",2026-01-01,101,true,false,';
const listCard: ScryfallCard = { id:"34aa30a7-c414-4ccd-a2dc-1fcd0cb5a1ce", name:"Burrenton Forge-Tender",
  set:"plst", set_name:"The List", collector_number:"LRW-7", lang:"en", finishes:["nonfoil"] };
const localCard: ScryfallCard = { id:"1bbda8eb-1835-4130-912f-2a242d8d8504", name:"Cartas",
  set:"mh2", collector_number:"101", lang:"es", finishes:["etched"] };

describe("Moxfield collection CSV", () => {
  it("recognizes provider headings, not ManaBox", () => {
    expect(isMoxfieldCSV("\uFEFF" + header + "\r\n" + list)).toBe(true);
    expect(isMoxfieldCSV("Name,Set code,Collector number,Quantity,Scryfall ID")).toBe(false);
  });
  it("keeps quotes, accented text, embedded newlines and physical collection quantity", () => {
    const p = parseMoxfieldCSV(`${header}\r\n${list}\r\n${local}`);
    expect(p.candidates.map(({ line, row }) => [line,row.name,row.quantity,row.foil,row.condition,row.language,row.altered]))
      .toEqual([[2,"Burrenton Forge-Tender",2,"normal","near_mint","en",false],[3,'Cartas, "Edición"',3,"etched","moderately_played","es",true]]);
  });
  it("reports proxy and unknown metadata instead of silently importing", () => {
    const p = parseMoxfieldCSV([header,list.replace("false,false,","false,true,"), list.replace("English","???"),list.replace(/^2/,"2.5")].join("\n"));
    expect(p.candidates).toEqual([]);
    expect(p.warnings).toEqual([expect.stringMatching(/Line 2.*proxy/),expect.stringMatching(/Line 3.*unknown/),expect.stringMatching(/Line 4.*quantity/)]);
  });
  it("deduplicates lookups, preserves The List number, and verifies exact locale and finish", async () => {
    const resolver = { batch:vi.fn(async () => [listCard]), localized:vi.fn(async () => localCard) };
    const result = await resolveMoxfieldCSV(parseMoxfieldCSV([header,list,list,local].join("\n")),resolver);
    expect(resolver.batch).toHaveBeenCalledWith([{ set:"plst",collector_number:"LRW-7" }]);
    expect(resolver.localized).toHaveBeenCalledWith("mh2","101","es");
    expect(result.warnings).toEqual([]);
    expect(result.rows.map((r) => [r.scryfall_id,r.foil,r.quantity])).toEqual([
      [listCard.id,"normal",2],[listCard.id,"normal",2],[localCard.id,"etched",3],
    ]);
  });
  it("does not silently substitute English, digital, or the wrong finish", async () => {
    const resolver = { batch:vi.fn(async () => [{ ...listCard, digital:true }]),
      localized:vi.fn(async () => ({ ...localCard, lang:"en", finishes:["foil"] })) };
    const result = await resolveMoxfieldCSV(parseMoxfieldCSV([header,list,local].join("\n")),resolver);
    expect(result.rows).toEqual([]);
    expect(result.warnings).toHaveLength(2);
  });
  it("prefers supplied IDs but still rejects inconsistent edition metadata", async () => {
    const resolver = { batch:vi.fn(async () => [{ ...listCard, set:"lrw" }]), localized:vi.fn() };
    const result = await resolveMoxfieldCSV(parseMoxfieldCSV(`${header},Scryfall ID\n${list},${listCard.id}`),resolver);
    expect(resolver.batch).toHaveBeenCalledWith([{ id:listCard.id }]);
    expect(result.rows).toEqual([]);
    expect(result.warnings[0]).toMatch(/Line 2.*no exact paper match/);
  });
});
