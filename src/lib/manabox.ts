import type { CardCondition, FoilKind } from "@/lib/queries";

export const MANABOX_HEADERS = [
  "Name",
  "Set code",
  "Set name",
  "Collector number",
  "Foil",
  "Rarity",
  "Quantity",
  "ManaBox ID",
  "Scryfall ID",
  "Purchase price",
  "Misprint",
  "Altered",
  "Condition",
  "Language",
  "Purchase price currency",
] as const;

export interface ManaBoxRow {
  name: string;
  set_code: string;
  set_name: string;
  collector_number: string;
  foil: FoilKind;
  rarity: string;
  quantity: number;
  manabox_id: number | null;
  scryfall_id: string;
  purchase_price: number | null;
  misprint: boolean;
  altered: boolean;
  condition: CardCondition;
  language: string;
  purchase_price_currency: string | null;
}

function splitCSVLine(l: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '"') {
      if (inQ && l[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (c === "," && !inQ) {
      cells.push(cur); cur = "";
    } else cur += c;
  }
  cells.push(cur);
  return cells;
}

function normalizeFoil(v: string): FoilKind {
  const s = v.trim().toLowerCase();
  if (s === "foil") return "foil";
  if (s === "etched") return "etched";
  return "normal";
}

const CONDITION_ALIASES: Record<string, CardCondition> = {
  mint: "mint", m: "mint",
  near_mint: "near_mint", nm: "near_mint", near_mint_or_better: "near_mint",
  lightly_played: "lightly_played", lp: "lightly_played", excellent: "lightly_played", light_played: "lightly_played",
  moderately_played: "moderately_played", mp: "moderately_played", good: "moderately_played", played: "moderately_played",
  heavily_played: "heavily_played", hp: "heavily_played",
  damaged: "damaged", dmg: "damaged",
  poor: "damaged",
};

function normalizeCondition(v: string): CardCondition {
  const s = v.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return CONDITION_ALIASES[s] ?? "near_mint";
}

function asBool(v: string): boolean {
  const s = v.trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes";
}

function asNum(v: string): number | null {
  const s = v.trim();
  if (!s) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parse a ManaBox CSV export. Returns rows + any header issues.
 * Required column: "Scryfall ID". Everything else is best-effort.
 */
export function parseManaBoxCSV(text: string): { rows: ManaBoxRow[]; missingHeaders: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { rows: [], missingHeaders: [...MANABOX_HEADERS] };

  const headers = splitCSVLine(lines[0]).map((h) => h.trim());
  const idx = (name: string) =>
    headers.findIndex((h) => h.toLowerCase() === name.toLowerCase());

  const i = {
    name: idx("Name"),
    set_code: idx("Set code"),
    set_name: idx("Set name"),
    collector_number: idx("Collector number"),
    foil: idx("Foil"),
    rarity: idx("Rarity"),
    quantity: idx("Quantity"),
    manabox_id: idx("ManaBox ID"),
    scryfall_id: idx("Scryfall ID"),
    purchase_price: idx("Purchase price"),
    misprint: idx("Misprint"),
    altered: idx("Altered"),
    condition: idx("Condition"),
    language: idx("Language"),
    purchase_price_currency: idx("Purchase price currency"),
  };

  const missingHeaders = MANABOX_HEADERS.filter(
    (h) => idx(h) === -1,
  );

  const rows: ManaBoxRow[] = [];
  for (let li = 1; li < lines.length; li++) {
    const cells = splitCSVLine(lines[li]).map((c) => c.trim());
    const get = (k: number) => (k >= 0 ? cells[k] ?? "" : "");
    const scryfall_id = get(i.scryfall_id);
    if (!scryfall_id) continue;

    rows.push({
      name: get(i.name),
      set_code: get(i.set_code).toLowerCase(),
      set_name: get(i.set_name),
      collector_number: get(i.collector_number),
      foil: normalizeFoil(get(i.foil)),
      rarity: get(i.rarity).toLowerCase(),
      quantity: Math.max(1, parseInt(get(i.quantity), 10) || 1),
      manabox_id: asNum(get(i.manabox_id)),
      scryfall_id,
      purchase_price: asNum(get(i.purchase_price)),
      misprint: asBool(get(i.misprint)),
      altered: asBool(get(i.altered)),
      condition: normalizeCondition(get(i.condition)),
      language: get(i.language) || "en",
      purchase_price_currency: get(i.purchase_price_currency) || null,
    });
  }

  return { rows, missingHeaders };
}

/**
 * Group rows by (scryfall_id, foil, condition, language). Sums quantities.
 * Keeps first-seen metadata for the grouped row.
 */
export function groupManaBoxRows(rows: ManaBoxRow[]): ManaBoxRow[] {
  const out = new Map<string, ManaBoxRow>();
  for (const r of rows) {
    const key = [r.scryfall_id, r.foil, r.condition, r.language].join("|");
    const existing = out.get(key);
    if (existing) {
      existing.quantity += r.quantity;
    } else {
      out.set(key, { ...r });
    }
  }
  return [...out.values()];
}

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const CONDITION_TO_MANABOX: Record<CardCondition, string> = {
  mint: "Mint",
  near_mint: "Near Mint",
  lightly_played: "Lightly Played",
  moderately_played: "Moderately Played",
  heavily_played: "Heavily Played",
  damaged: "Damaged",
};

export interface ManaBoxExportInput {
  name?: string;
  set_code: string;
  set_name?: string;
  collector_number: string;
  foil: FoilKind;
  rarity?: string;
  quantity: number;
  manabox_id?: number | null;
  scryfall_id: string;
  purchase_price?: number | null;
  misprint?: boolean;
  altered?: boolean;
  condition: CardCondition;
  language: string;
  purchase_price_currency?: string | null;
}

/** Round-trip safe ManaBox CSV. Same header order as their export. */
export function toManaBoxCSV(rows: ManaBoxExportInput[]): string {
  const out = [MANABOX_HEADERS.join(",")];
  for (const r of rows) {
    out.push(
      [
        r.name ?? "",
        (r.set_code ?? "").toLowerCase(),
        r.set_name ?? "",
        r.collector_number,
        r.foil,
        r.rarity ?? "",
        r.quantity,
        r.manabox_id ?? "",
        r.scryfall_id,
        r.purchase_price ?? "",
        r.misprint ? "true" : "false",
        r.altered ? "true" : "false",
        CONDITION_TO_MANABOX[r.condition] ?? r.condition,
        r.language || "en",
        r.purchase_price_currency ?? "",
      ].map(csvEscape).join(","),
    );
  }
  return out.join("\n");
}
