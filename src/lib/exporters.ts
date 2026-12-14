import type { ScryfallCard } from "./scryfall";

export interface ExportRow {
  scryfall_id: string;
  set_code: string;
  collector_number: string;
  quantity: number;
  foil: boolean;
  condition: string;
  language: string;
  notes: string | null;
  card?: ScryfallCard;
}

export function toJSON(rows: ExportRow[]) {
  return JSON.stringify(
    rows.map((r) => ({
      name: r.card?.name,
      set: r.set_code,
      collector_number: r.collector_number,
      scryfall_id: r.scryfall_id,
      quantity: r.quantity,
      foil: r.foil,
      condition: r.condition,
      language: r.language,
      notes: r.notes,
    })),
    null,
    2,
  );
}

export function toCSV(rows: ExportRow[]) {
  const headers = ["name", "set", "collector_number", "quantity", "foil", "condition", "language", "notes"];
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const out = [headers.join(",")];
  for (const r of rows) {
    out.push([r.card?.name ?? "", r.set_code, r.collector_number, r.quantity, r.foil, r.condition, r.language, r.notes ?? ""].map(esc).join(","));
  }
  return out.join("\n");
}

export function toMTGO(rows: ExportRow[]) {
  return rows.map((r) => `${r.quantity} ${r.card?.name ?? `${r.set_code} ${r.collector_number}`}`).join("\n");
}

export function download(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
