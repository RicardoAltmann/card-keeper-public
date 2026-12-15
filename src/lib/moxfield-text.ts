import type { ManaBoxRow } from "./manabox";
import { LANGUAGES } from "./quick-entry";

export const MOX_TEXT_CONDITIONS = {
  mint: "Mint", near_mint: "Near Mint", lightly_played: "Lightly Played",
  moderately_played: "Moderately Played", heavily_played: "Heavily Played", damaged: "Damaged",
} satisfies Record<ManaBoxRow["condition"], string>;
export const MOX_TEXT_FINISHES = { normal: "Normal", foil: "Foil", etched: "Etched" } satisfies Record<ManaBoxRow["foil"], string>;

type Defaults = { language: string; condition: ManaBoxRow["condition"] | ""; finish: ManaBoxRow["foil"] | "" };

export function parseMoxfieldText(text: string, defaults: Defaults) {
  if (!LANGUAGES.some(({ value }) => value === defaults.language) || !Object.hasOwn(MOX_TEXT_CONDITIONS, defaults.condition))
    throw new Error("Choose the language and condition first.");
  const candidates: Array<{ line: number; row: ManaBoxRow }> = [];
  const warnings: string[] = [];
  let excluded = false;
  for (const [i, raw] of text.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    const line = i + 1;
    const value = raw.trim();
    if (!value) continue;
    if (/^(?:maybeboard|considering|wishlist):?$/i.test(value)) { excluded = true; continue; }
    if (/^(?:deck|commander|sideboard|mainboard|companions?):?$/i.test(value)) { excluded = false; continue; }
    if (excluded) { warnings.push(`Line ${line}: not in the deck (skipped)`); continue; }
    const match = /^(\d+)[x×]?\s+(.+?)\s+\(([a-z\d]{2,12})\)\s+([^\s*]{1,32})(?:\s+\*(F|E)\*)?$/i.exec(value);
    const quantity = Number(match?.[1]);
    if (!match || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2147483647 || match[2].length > 200) {
      warnings.push(`Line ${line}: exact set and collector number required. Use Copy for Moxfield, not Copy Plain Text.`);
      continue;
    }
    const marker = match[5]?.toUpperCase();
    const finish = marker === "F" ? "foil" : marker === "E" ? "etched" : defaults.finish;
    if (!finish || !Object.hasOwn(MOX_TEXT_FINISHES, finish)) {
      warnings.push(`Line ${line}: no finish specified. Choose a finish for unmarked cards.`);
      continue;
    }
    candidates.push({ line, row: {
      name: match[2], set_code: match[3].toLowerCase(), collector_number: match[4], quantity,
      foil: finish, language: defaults.language, condition: defaults.condition as ManaBoxRow["condition"],
      scryfall_id: "", set_name: "", rarity: "", manabox_id: null, misprint: false, altered: false,
      purchase_price: null, purchase_price_currency: null,
    } });
  }
  return { candidates, warnings };
}
