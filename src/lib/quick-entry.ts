export const LANGUAGES = [
  { value: "en", label: "ENG" }, { value: "es", label: "SPA" },
  { value: "fr", label: "FRA" }, { value: "de", label: "DEU" },
  { value: "it", label: "ITA" }, { value: "pt", label: "POR" },
  { value: "ja", label: "JPN" }, { value: "ko", label: "KOR" },
  { value: "ru", label: "RUS" }, { value: "zhs", label: "ZHS" },
  { value: "zht", label: "ZHT" },
] as const;
const languages = new Map<string, string>(
  LANGUAGES.flatMap(({ value, label }) => [[value, value], [label.toLowerCase(), value]] as [string,string][]),
);
export const languageLabel = (value: string) => LANGUAGES.find((l) => l.value === value)?.label ?? value.toUpperCase();

type Finish = "normal" | "foil" | "etched";
type Condition = "mint" | "near_mint" | "lightly_played" | "moderately_played" | "heavily_played" | "damaged";
export type EntryDefaults = { setCode: string; language: string; foil: Finish; condition: Condition };
export type Printing = { setCode: string; number: string };
export type QuickEntry = EntryDefaults & Printing & { quantity: number; alternate?: Printing };
const FOIL_TOKENS: Record<string, Finish> = {
  foil: "foil", f: "foil",
  etched: "etched", e: "etched",
  normal: "normal", nonfoil: "normal", n: "normal",
};
const CONDITION_TOKENS: Record<string, Condition> = {
  m: "mint", mt: "mint", mint: "mint",
  nm: "near_mint", "near-mint": "near_mint",
  lp: "lightly_played", "lightly-played": "lightly_played",
  mp: "moderately_played", "moderately-played": "moderately_played",
  hp: "heavily_played", "heavily-played": "heavily_played",
  dmg: "damaged", damaged: "damaged", d: "damaged",
};


const listCodes = new Set(["plst","plist","list","thelist","the-list"]);

export function parseFreeInput(raw: string, defaults: EntryDefaults): QuickEntry | null {
  const tokens = raw.trim().toLowerCase().replace(/\bthe[\s-]+list\b/g, "plst").replace(/[\/:]/g, " ").split(/\s+/);
  const out: QuickEntry = { ...defaults, setCode: defaults.setCode.trim().toLowerCase(), number: "", quantity: 1 };
  const list = tokens.some((t) => listCodes.has(t));
  let prefix = "", composite: Printing | undefined;
  for (const tok of tokens) {
    if (listCodes.has(tok)) continue;
    const qty = tok.match(/^[x*×](\d+)$/);
    if (qty) {
      out.quantity = Number(qty[1]);
      if (!Number.isSafeInteger(out.quantity) || out.quantity < 1) return null;
      continue;
    }
    if (Object.hasOwn(FOIL_TOKENS,tok)) { out.foil = FOIL_TOKENS[tok]; continue; }
    if (out.number && languages.has(tok)) { out.language = languages.get(tok)!; continue; }
    if (out.number && Object.hasOwn(CONDITION_TOKENS,tok)) { out.condition = CONDITION_TOKENS[tok]; continue; }
    const joined = tok.match(/^#?([a-z0-9]{2,6})-(\d+[a-z★]?)$/);
    if (joined && /[a-z]/.test(joined[1]) && !out.number && !prefix) {
      composite = { setCode: joined[1], number: joined[2] };
      out.number = joined[2]; continue;
    }
    if (/^#?\d+[a-z★]?$/.test(tok) && !out.number) { out.number = tok.replace(/^#/, ""); continue; }
    if (!out.number && !prefix && /^[a-z0-9]{2,6}$/.test(tok)) { prefix = tok; continue; }
    return null;
  }
  if (!out.number || (list && prefix)) return null;
  if (composite) {
    const listNumber = `${composite.setCode.toUpperCase()}-${composite.number}`;
    if (list || out.setCode === "plst") { out.setCode = "plst"; out.number = listNumber; }
    else { out.setCode = composite.setCode; out.alternate = { setCode: "plst", number: listNumber }; }
  } else {
    out.setCode = list ? "plst" : prefix || out.setCode;
  }
  return out;
}

export async function resolvePrintings<T>(entry: QuickEntry, find: (p: Printing) => Promise<T | null>) {
  const printings: Printing[] = [{ setCode: entry.setCode, number: entry.number }];
  if (entry.alternate) printings.push(entry.alternate);
  const found: Array<{ printing: Printing; card: T }> = [];
  for (const printing of printings) {
    const card = await find(printing);
    if (card !== null) found.push({ printing, card });
  }
  return found;
}
