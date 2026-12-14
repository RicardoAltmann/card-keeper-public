import type { ManaBoxRow } from "./manabox";
import type { PrintingIdentifier, ScryfallCard } from "./scryfall";
import { LANGUAGES } from "./quick-entry";

type Candidate = { line: number; row: ManaBoxRow };
type Parsed = { candidates: Candidate[]; warnings: string[] };

function csvRecords(text: string): Array<{ line: number; cells: string[] }> {
  const rows = [];
  let cells: string[] = [], value = "", quoted = false, line = 1, start = 1;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { value += '"'; i++; }
      else if (quoted || !value.trim()) quoted = !quoted;
      else value += char;
    } else if (char === "," && !quoted) {
      cells.push(value.trim()); value = "";
    } else if (char === "\n") {
      if (quoted) value += char;
      else {
        cells.push(value.trim());
        if (cells.some(Boolean)) rows.push({ line: start, cells });
        cells = []; value = ""; start = line + 1;
      }
      line++;
    } else value += char;
  }
  if (quoted) throw new Error(`CSV line ${start}: unclosed quote`);
  cells.push(value.trim());
  if (cells.some(Boolean)) rows.push({ line: start, cells });
  return rows;
}

const header = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, "");
const token = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");
const languages = new Map<string, string>(LANGUAGES.flatMap(({ value, label }) =>
  [[value, value], [label.toLowerCase(), value]] as Array<[string, string]>));
for (const [name, code] of Object.entries({
  english: "en", spanish: "es", french: "fr", german: "de", italian: "it", portuguese: "pt",
  japanese: "ja", korean: "ko", russian: "ru", simplified_chinese: "zhs", traditional_chinese: "zht",
  chinese_simplified: "zhs", chinese_traditional: "zht", latin: "la", ancient_greek: "grc",
  arabic: "ar", sanskrit: "sa", hebrew: "he", phyrexian: "ph",
})) { languages.set(name, code); languages.set(code, code); }
const conditions: Record<string, ManaBoxRow["condition"]> = {
  mint: "mint", m: "mint", near_mint: "near_mint", nm: "near_mint", near_mint_or_better: "near_mint",
  lightly_played: "lightly_played", light_played: "lightly_played", lp: "lightly_played",
  moderately_played: "moderately_played", moderate_played: "moderately_played", mp: "moderately_played",
  heavily_played: "heavily_played", heavy_played: "heavily_played", hp: "heavily_played", damaged: "damaged", dmg: "damaged",
};
const finishes: Record<string, ManaBoxRow["foil"]> = {
  normal: "normal", nonfoil: "normal", non_foil: "normal", false: "normal", no: "normal", "0": "normal",
  foil: "foil", true: "foil", yes: "foil", "1": "foil", etched: "etched", foil_etched: "etched", etched_foil: "etched",
};
const yes = (s: string) => ["yes", "true", "1", "y"].includes(token(s));
const idPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export const isMoxfieldCSV = (text: string) => {
  const h = new Set((text.split(/\r?\n/, 1)[0] ?? "").replace(/^\uFEFF/, "").replaceAll('"', "").split(",").map(header));
  return h.has("count") && h.has("edition") && h.has("collectornumber");
};

export function parseMoxfieldCSV(text: string): Parsed {
  const [first, ...records] = csvRecords(text);
  const headers = first?.cells.map(header) ?? [];
  for (const field of ["count", "edition", "collectornumber", "condition", "language", "foil"]) {
    if (!headers.includes(field)) throw new Error(`Missing Moxfield CSV column: ${field}`);
  }
  const candidates: Candidate[] = [];
  const warnings: string[] = [];
  for (const { line, cells } of records) {
    const get = (s: string) => cells[headers.indexOf(s)] ?? "";
    const fail = (message: string) => warnings.push(`Line ${line}: ${message}`);
    if (cells.length !== headers.length) { fail("wrong number of columns"); continue; }
    if (yes(get("proxy"))) { fail("proxy skipped (not counted as an owned card)"); continue; }
    const quantity = Number(get("count"));
    const set_code = get("edition").toLowerCase();
    const collector_number = get("collectornumber");
    const scryfall_id = get("scryfallid").toLowerCase();
    const language = languages.get(token(get("language")));
    const condition = conditions[token(get("condition"))];
    const foil = finishes[token(get("foil"))];
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2147483647) { fail("invalid quantity"); continue; }
    if (!language || !condition || !foil) { fail("unknown language, condition or finish"); continue; }
    if (scryfall_id && !idPattern.test(scryfall_id)) { fail("invalid Scryfall ID"); continue; }
    if (!scryfall_id && (!/^[a-z0-9]{2,12}$/.test(set_code) || !collector_number || collector_number.length > 32)) {
      fail("missing set code or collector number"); continue;
    }
    candidates.push({ line, row: {
      name: get("name"), set_code, collector_number, scryfall_id, quantity, foil, condition, language,
      set_name: "", rarity: "", manabox_id: null, misprint: yes(get("misprint")), altered: yes(get("alter") || get("altered")),
      purchase_price: null, purchase_price_currency: null,
    } });
  }
  return { candidates, warnings };
}

type Resolver = {
  batch: (ids: PrintingIdentifier[]) => Promise<ScryfallCard[]>;
  localized: (set: string, number: string, language: string) => Promise<ScryfallCard | null>;
};
const printingKey = (set: string, number: string) => `${set}/${number.toLowerCase()}`;
const localizedKey = (r: ManaBoxRow) => `${printingKey(r.set_code, r.collector_number)}/${r.language}`;

export async function resolveMoxfieldCSV(parsed: Parsed, resolver: Resolver) {
  const identifiers = new Map<string, PrintingIdentifier>();
  const localized = new Map<string, ManaBoxRow>();
  for (const { row: r } of parsed.candidates) {
    if (r.scryfall_id) identifiers.set(r.scryfall_id, { id: r.scryfall_id });
    else if (r.language === "en") identifiers.set(printingKey(r.set_code, r.collector_number),
      { set: r.set_code, collector_number: r.collector_number });
    else localized.set(localizedKey(r), r);
  }
  if (localized.size > 100) throw new Error("More than 100 distinct non-English printings without IDs. Split the CSV or supply Scryfall IDs.");
  const cards = identifiers.size ? await resolver.batch([...identifiers.values()]) : [];
  const byId = new Map(cards.map((card) => [card.id, card]));
  const byPrinting = new Map(cards.filter((c) => c.lang === "en")
    .map((card) => [printingKey(card.set, card.collector_number), card]));
  const foreign = new Map<string, ScryfallCard | null>();
  for (const [key, r] of localized) foreign.set(key, await resolver.localized(r.set_code, r.collector_number, r.language));
  const warnings = [...parsed.warnings];
  const rows: ManaBoxRow[] = [];
  for (const { row: r, line } of parsed.candidates) {
    const card = r.scryfall_id ? byId.get(r.scryfall_id)
      : r.language === "en" ? byPrinting.get(printingKey(r.set_code, r.collector_number))
      : foreign.get(localizedKey(r));
    if (!card || card.lang !== r.language || (r.set_code && card.set !== r.set_code)
      || (r.collector_number && card.collector_number.toLowerCase() !== r.collector_number.toLowerCase())
      || card.digital === true || !card.finishes?.includes(r.foil === "normal" ? "nonfoil" : r.foil)) {
      warnings.push(`Line ${line}: no exact paper match for ${r.name || r.scryfall_id} (${r.set_code} #${r.collector_number}, ${r.language}, ${r.foil})`);
      continue;
    }
    rows.push({ ...r, name: card.name, set_code: card.set, set_name: card.set_name ?? "",
      collector_number: card.collector_number, scryfall_id: card.id, rarity: card.rarity ?? "" });
  }
  return { rows, warnings };
}
