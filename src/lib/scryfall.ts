import { supabase } from "@/integrations/supabase/client";
import { upsertScryfallCache } from "@/lib/scryfall-cache.functions";

export interface ScryfallCard {
  id: string;
  oracle_id?: string;
  lang?: string;
  digital?: boolean;
  name: string;
  mana_cost?: string;
  cmc?: number;
  type_line?: string;
  oracle_text?: string;
  colors?: string[];
  color_identity?: string[];
  set: string;
  set_name?: string;
  collector_number: string;
  finishes?: string[];
  rarity?: string;
  image_uris?: { small?: string; normal?: string; large?: string; png?: string };
  card_faces?: Array<{ image_uris?: { small?: string; normal?: string } }>;
  prices?: { usd?: string | null; usd_foil?: string | null; eur?: string | null; eur_foil?: string | null };
  legalities?: Record<string, string>;
  scryfall_uri?: string;
}

export interface ScryfallSet {
  code: string;
  name: string;
  released_at?: string;
  set_type?: string;
  card_count?: number;
  icon_svg_uri?: string;
  parent_set_code?: string;
  digital?: boolean;
}

const SETS_STORAGE_KEY = "spellbook:scryfall-sets:v1";
const SETS_TTL_MS = 24 * 60 * 60 * 1000; // 24h
let setsPromise: Promise<ScryfallSet[]> | null = null;
let setsCache: ScryfallSet[] | null = null;

export async function fetchAllSets(): Promise<ScryfallSet[]> {
  if (setsCache) return setsCache;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(SETS_STORAGE_KEY);
      if (raw) {
        const { at, data } = JSON.parse(raw) as { at: number; data: ScryfallSet[] };
        if (Array.isArray(data) && Date.now() - at < SETS_TTL_MS) {
          setsCache = data;
          return data;
        }
      }
    } catch { /* noop */ }
  }
  if (setsPromise) return setsPromise;
  setsPromise = (async () => {
    await throttle();
    const r = await fetch("https://api.scryfall.com/sets");
    if (!r.ok) throw new Error("Failed to load sets");
    const json = (await r.json()) as { data: ScryfallSet[] };
    const data = (json.data ?? []).map((s) => ({
      code: s.code,
      name: s.name,
      released_at: s.released_at,
      set_type: s.set_type,
      card_count: s.card_count,
      icon_svg_uri: s.icon_svg_uri,
      parent_set_code: s.parent_set_code,
      digital: s.digital,
    }));
    setsCache = data;
    if (typeof window !== "undefined") {
      try { localStorage.setItem(SETS_STORAGE_KEY, JSON.stringify({ at: Date.now(), data })); } catch { /* noop */ }
    }
    return data;
  })();
  try {
    return await setsPromise;
  } finally {
    setsPromise = null;
  }
}

let lastCall = 0;
async function throttle() {
  const now = Date.now();
  const slot = Math.max(now, lastCall + 110);
  lastCall = slot;
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
}

function imageOf(card: ScryfallCard): string | null {
  return (
    card.image_uris?.normal ||
    card.image_uris?.large ||
    card.card_faces?.[0]?.image_uris?.normal ||
    null
  );
}

async function cacheStore(card: ScryfallCard) {
  await upsertScryfallCache({
    data: {
      rows: [
        {
          scryfall_id: card.id,
          data: card as unknown,
          image_url: imageOf(card),
        },
      ],
    },
  });
}

export async function getCached(scryfall_id: string): Promise<ScryfallCard | null> {
  const { data } = await supabase
    .from("scryfall_cache")
    .select("data")
    .eq("scryfall_id", scryfall_id)
    .maybeSingle();
  return (data?.data as unknown as ScryfallCard) ?? null;
}

export async function getCachedMany(ids: string[]): Promise<Record<string, ScryfallCard>> {
  if (ids.length === 0) return {};
  const { data } = await supabase
    .from("scryfall_cache")
    .select("scryfall_id, data")
    .in("scryfall_id", ids);
  const out: Record<string, ScryfallCard> = {};
  for (const row of data ?? []) out[row.scryfall_id] = row.data as unknown as ScryfallCard;
  return out;
}

export class ScryfallNotFound extends Error {}

export async function fetchBySetNumber(set: string, number: string, lang?: string): Promise<ScryfallCard> {
  await throttle();
  const langSeg = lang && lang !== "en" ? `/${encodeURIComponent(lang)}` : "";
  const url = `https://api.scryfall.com/cards/${encodeURIComponent(set.toLowerCase())}/${encodeURIComponent(number)}${langSeg}`;
  const r = await fetch(url);
  if (r.status === 404) throw new ScryfallNotFound(`Card ${set.toUpperCase()} #${number} not found`);
  if (!r.ok) throw new Error(`Scryfall is temporarily unavailable (${r.status}). Nothing was added.`);
  const card = (await r.json()) as ScryfallCard;
  cacheStore(card).catch(() => {});
  return card;
}

export async function fetchByName(name: string): Promise<ScryfallCard> {
  await throttle();
  const url = `https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(name)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Card "${name}" not found`);
  const card = (await r.json()) as ScryfallCard;
  cacheStore(card).catch(() => {});
  return card;
}

export async function fetchById(scryfall_id: string): Promise<ScryfallCard> {
  const cached = await getCached(scryfall_id);
  if (cached) return cached;
  await throttle();
  const r = await fetch(`https://api.scryfall.com/cards/${encodeURIComponent(scryfall_id)}`);
  if (!r.ok) throw new Error(`Scryfall id ${scryfall_id} not found`);
  const card = (await r.json()) as ScryfallCard;
  await cacheStore(card);
  return card;
}

export type PrintingIdentifier = { id: string } | { set: string; collector_number: string };

export async function fetchPrintingsBatch(identifiers: PrintingIdentifier[]): Promise<ScryfallCard[]> {
  const cards: ScryfallCard[] = [];
  for (let i = 0; i < identifiers.length; i += 75) {
    await throttle();
    const response = await fetch("https://api.scryfall.com/cards/collection", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: identifiers.slice(i, i + 75) }),
    });
    if (!response.ok) throw new Error(`Scryfall is unavailable (${response.status}). Nothing was imported.`);
    const result = (await response.json()) as { data: ScryfallCard[] };
    cards.push(...result.data);
    // Cache resolved artwork when the installation enables its optional shared cache.
    if (result.data.length) await upsertScryfallCache({ data: { rows: result.data.map((card) => ({
      scryfall_id: card.id, data: card, image_url: imageOf(card),
    })) } }).catch(() => {});
  }
  return cards;
}

export function cardImage(card: ScryfallCard | null | undefined): string | null {
  if (!card) return null;
  return imageOf(card);
}

export function cardPriceUSD(card: ScryfallCard | null | undefined, foil: boolean | string = false): number {
  if (!card?.prices) return 0;
  const isFoil = typeof foil === "string" ? foil !== "normal" : foil;
  const raw = isFoil ? card.prices.usd_foil : card.prices.usd;
  return raw ? parseFloat(raw) : 0;
}

/**
 * Refresh Scryfall data (including prices) for a set of scryfall_ids in
 * batches of 75 via POST /cards/collection. Re-caches every returned card.
 * Returns { updated, notFound }.
 */
export async function refreshScryfallBatch(
  ids: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ updated: number; notFound: number }> {
  const unique = Array.from(new Set(ids));
  let updated = 0;
  let notFound = 0;
  for (let i = 0; i < unique.length; i += 75) {
    const chunk = unique.slice(i, i + 75);
    await throttle();
    const r = await fetch("https://api.scryfall.com/cards/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: chunk.map((id) => ({ id })) }),
    });
    if (!r.ok) throw new Error(`Scryfall batch failed: ${r.status}`);
    const json = (await r.json()) as { data: ScryfallCard[]; not_found?: Array<{ id: string }> };
    notFound += json.not_found?.length ?? 0;
    if (json.data.length > 0) {
      const rows = json.data.map((card) => ({
        scryfall_id: card.id,
        data: card as unknown,
        image_url: imageOf(card),
        fetched_at: new Date().toISOString(),
      }));
      // Chunk to respect server validator max of 200
      for (let j = 0; j < rows.length; j += 200) {
        await upsertScryfallCache({ data: { rows: rows.slice(j, j + 200) } });
      }
      updated += json.data.length;
    }
    onProgress?.(Math.min(i + 75, unique.length), unique.length);
  }
  return { updated, notFound };
}
