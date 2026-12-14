export interface ParsedLine {
  raw: string;
  qty: number;
  name?: string;
  set?: string;
  number?: string;
  foil?: boolean;
}

// Plain decklist: "4 Lightning Bolt", "1x LEA 161", "2 Lightning Bolt (LEA) 161"
export function parseDecklist(text: string): ParsedLine[] {
  const out: ParsedLine[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("//") || line.startsWith("#")) continue;
    // qty
    const m = line.match(/^(\d+)\s*x?\s+(.*)$/i);
    if (!m) continue;
    const qty = parseInt(m[1], 10);
    let rest = m[2].trim();

    // "(SET) NUM" form
    const set1 = rest.match(/^(.*?)\s*\(([A-Za-z0-9]{2,5})\)\s*(\S+)?\s*\*?(F|FOIL)?\*?$/i);
    if (set1) {
      out.push({
        raw: line,
        qty,
        name: set1[1].trim() || undefined,
        set: set1[2],
        number: set1[3],
        foil: !!set1[4],
      });
      continue;
    }
    // "SET NUM" form (e.g. "LEA 161")
    const set2 = rest.match(/^([A-Za-z0-9]{2,5})\s+(\S+)$/);
    if (set2) {
      out.push({ raw: line, qty, set: set2[1], number: set2[2] });
      continue;
    }
    // Just a name
    out.push({ raw: line, qty, name: rest });
  }
  return out;
}

// Very loose Delver Lens CSV. Delver columns vary; we accept any header with
// at minimum a Name, plus optional Set/Set Code, Card Number/Collector Number,
// Foil, Quantity/Count.
export function parseCSV(text: string): ParsedLine[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return [];

  const split = (l: string) => {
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
    return cells.map((s) => s.trim());
  };

  const header = split(lines[0]).map((h) => h.toLowerCase());
  const find = (...keys: string[]) => header.findIndex((h) => keys.some((k) => h === k || h.includes(k)));
  const ni = find("name", "card name");
  const si = find("set code", "set");
  const ci = find("card number", "collector number", "collector_number", "number");
  const fi = find("foil");
  const qi = find("quantity", "count", "qty");

  const out: ParsedLine[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = split(lines[i]);
    const qty = qi >= 0 ? parseInt(cells[qi], 10) || 1 : 1;
    const foilCell = fi >= 0 ? cells[fi]?.toLowerCase() : "";
    const foil = foilCell === "foil" || foilCell === "true" || foilCell === "1" || foilCell === "yes";
    out.push({
      raw: lines[i],
      qty,
      name: ni >= 0 ? cells[ni] : undefined,
      set: si >= 0 ? cells[si] : undefined,
      number: ci >= 0 ? cells[ci] : undefined,
      foil,
    });
  }
  return out;
}
