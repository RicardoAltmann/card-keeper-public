import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getCachedMany, fetchBySetNumber, type ScryfallCard } from "@/lib/scryfall";
import { useAuth } from "@/lib/auth";

export type Collection = {
  id: string;
  user_id: string;
  name: string;
  parent_id: string | null;
  color: string | null;
  created_at: string;
};

export type FoilKind = "normal" | "foil" | "etched";
export type CardCondition =
  | "mint"
  | "near_mint"
  | "lightly_played"
  | "moderately_played"
  | "heavily_played"
  | "damaged";

export type Card = {
  id: string;
  user_id: string;
  collection_id: string;
  name: string;
  set_code: string;
  set_name: string | null;
  collector_number: string;
  scryfall_id: string;
  manabox_id: number | null;
  foil: FoilKind;
  rarity: string;
  quantity: number;
  condition: CardCondition;
  language: string;
  misprint: boolean;
  altered: boolean;
  added_at: string;
  updated_at: string;
};

export const CONDITION_OPTIONS: { value: CardCondition; label: string }[] = [
  { value: "mint", label: "Mint" },
  { value: "near_mint", label: "Near Mint" },
  { value: "lightly_played", label: "Lightly Played" },
  { value: "moderately_played", label: "Moderately Played" },
  { value: "heavily_played", label: "Heavily Played" },
  { value: "damaged", label: "Damaged" },
];

export const FOIL_OPTIONS: { value: FoilKind; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "foil", label: "Foil" },
  { value: "etched", label: "Etched" },
];

export function useCollections() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["collections", user?.id],
    queryFn: async (): Promise<Collection[]> => {
      const { data, error } = await supabase
        .from("collections")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user,
  });
}

function backfillNames(cards: Card[], scryfall: Record<string, ScryfallCard>) {
  const toFix = cards.filter((c) => !c.name && scryfall[c.scryfall_id]);
  if (!toFix.length) return;
  for (const c of toFix) {
    const sc = scryfall[c.scryfall_id];
    supabase
      .from("cards")
      .update({ name: sc.name, set_name: sc.set_name ?? null, rarity: sc.rarity ?? "common" })
      .eq("id", c.id)
      .then();
  }
}

export function useCards(collectionId: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cards", user?.id, collectionId],
    queryFn: async (): Promise<{ cards: Card[]; scryfall: Record<string, ScryfallCard> }> => {
      if (!collectionId) return { cards: [], scryfall: {} };
      const { data, error } = await supabase
        .from("cards")
        .select("*")
        .eq("collection_id", collectionId)
        .order("added_at", { ascending: false });
      if (error) throw error;
      const cards = (data ?? []) as unknown as Card[];
      const ids = Array.from(new Set(cards.map((c) => c.scryfall_id)));
      let scryfall = await getCachedMany(ids);
      // fetch any missing
      const missing = ids.filter((id) => !scryfall[id]);
      for (const id of missing) {
        const c = cards.find((cc) => cc.scryfall_id === id);
        if (!c) continue;
        try {
          const card = await fetchBySetNumber(c.set_code, c.collector_number);
          scryfall[card.id] = card;
        } catch {/* swallow */}
      }
      backfillNames(cards, scryfall);
      return { cards, scryfall };
    },
    enabled: !!user && !!collectionId,
  });
}

export function useAllCards() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["all-cards", user?.id],
    queryFn: async (): Promise<{ cards: Card[]; scryfall: Record<string, ScryfallCard> }> => {
      const { data, error } = await supabase.from("cards").select("*");
      if (error) throw error;
      const cards = (data ?? []) as unknown as Card[];
      const ids = Array.from(new Set(cards.map((c) => c.scryfall_id)));
      const scryfall = await getCachedMany(ids);
      backfillNames(cards, scryfall);
      return { cards, scryfall };
    },
    enabled: !!user,
  });
}

export function useRecentCards(limit = 10) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["recent-cards", user?.id, limit],
    queryFn: async (): Promise<{ cards: Card[]; scryfall: Record<string, ScryfallCard> }> => {
      const { data, error } = await supabase
        .from("cards")
        .select("*")
        .order("added_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      const cards = (data ?? []) as unknown as Card[];
      const ids = Array.from(new Set(cards.map((c) => c.scryfall_id)));
      const scryfall = await getCachedMany(ids);
      backfillNames(cards, scryfall);
      return { cards, scryfall };
    },
    enabled: !!user,
  });
}

export type PriceSource = "cardkingdom" | "tcgplayer" | "cardmarket";

export const PRICE_SOURCE_LABELS: Record<PriceSource, string> = {
  cardkingdom: "Card Kingdom",
  tcgplayer: "TCGPlayer",
  cardmarket: "Cardmarket",
};

export function usePriceSource() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["price-source", user?.id],
    queryFn: async (): Promise<PriceSource> => {
      const { data } = await supabase
        .from("profiles")
        .select("preferred_price_source")
        .eq("id", user!.id)
        .maybeSingle();
      const v = (data as { preferred_price_source?: string } | null)?.preferred_price_source;
      return (v as PriceSource) ?? "cardkingdom";
    },
    enabled: !!user,
  });
}

export function useSetPriceSource() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return async (source: PriceSource) => {
    await supabase.from("profiles").update({ preferred_price_source: source }).eq("id", user!.id);
    qc.invalidateQueries({ queryKey: ["price-source"] });
    qc.invalidateQueries({ queryKey: ["collection-totals"] });
    qc.invalidateQueries({ queryKey: ["collection-aggregates"] });
  };
}

export type CollectionTotals = {
  card_count: number;
  unique_cards: number;
  market_value_usd: number;
  cards_without_price: number;
  last_card_added_at: string | null;
  oldest_price_at: string | null;
  source_used: PriceSource;
};

export function useCollectionTotals(collectionId: string | null, source: PriceSource = "cardkingdom") {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["collection-totals", user?.id, collectionId, source],
    queryFn: async (): Promise<CollectionTotals> => {
      const { data, error } = await supabase.rpc("collection_totals", {
        p_user_id: user!.id,
        p_collection_id: collectionId ?? undefined,
        p_source: source,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return {
        card_count: Number(row?.card_count ?? 0),
        unique_cards: Number(row?.unique_cards ?? 0),
        market_value_usd: Number(row?.market_value_usd ?? 0),
        cards_without_price: Number(row?.cards_without_price ?? 0),
        last_card_added_at: row?.last_card_added_at ?? null,
        oldest_price_at: row?.oldest_price_at ?? null,
        source_used: (row?.source_used ?? source) as PriceSource,
      };
    },
    enabled: !!user,
  });
}

export type DailyActivityRow = { day: string; unique_added: number; cards_added: number };

export function useDailyActivity() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["daily-activity", user?.id],
    queryFn: async (): Promise<DailyActivityRow[]> => {
      const { data, error } = await supabase.rpc("daily_activity");
      if (error) throw error;
      return (data ?? []).map((r: { day: string; unique_added: number | string; cards_added: number | string }) => ({
        day: r.day,
        unique_added: Number(r.unique_added),
        cards_added: Number(r.cards_added),
      }));
    },
    enabled: !!user,
  });
}

export type CollectionAggregate = { collection_id: string; card_count: number; market_value_usd: number };

export function useCollectionAggregates(source: PriceSource = "cardkingdom") {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["collection-aggregates", user?.id, source],
    queryFn: async (): Promise<Record<string, CollectionAggregate>> => {
      const { data, error } = await supabase
        .from("cards_valued")
        .select("collection_id, quantity, price_ck_usd, price_tcg_usd, price_cm_eur, price_scryfall_usd, price_scryfall_eur")
        .eq("user_id", user!.id);
      if (error) throw error;
      const agg: Record<string, CollectionAggregate> = {};
      type Row = {
        collection_id: string;
        quantity: number;
        price_ck_usd: number | null;
        price_tcg_usd: number | null;
        price_cm_eur: number | null;
        price_scryfall_usd: number | null;
        price_scryfall_eur: number | null;
      };
      for (const r of (data ?? []) as unknown as Row[]) {
        if (!r.collection_id) continue;
        const unit =
          source === "tcgplayer"
            ? r.price_tcg_usd ?? r.price_ck_usd ?? r.price_scryfall_usd
            : source === "cardmarket"
            ? r.price_cm_eur ?? r.price_scryfall_eur
            : r.price_ck_usd ?? r.price_tcg_usd ?? r.price_scryfall_usd;
        const a = agg[r.collection_id] ?? { collection_id: r.collection_id, card_count: 0, market_value_usd: 0 };
        a.card_count += r.quantity ?? 0;
        a.market_value_usd += Number(unit ?? 0) * (r.quantity ?? 0);
        agg[r.collection_id] = a;
      }
      return agg;
    },
    enabled: !!user,
  });
}

export type SyncFreshness = {
  identifiersUpdatedAt: string | null;
  pricesBySource: Record<PriceSource, string | null>;
};

export function useSyncFreshness() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["sync-freshness", user?.id],
    queryFn: async (): Promise<SyncFreshness> => {
      const [ids, prices] = await Promise.all([
        supabase
          .from("card_identifiers")
          .select("updated_at")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("card_prices")
          .select("source, updated_at")
          .order("updated_at", { ascending: false })
          .limit(500),
      ]);
      const bySource: Record<PriceSource, string | null> = {
        cardkingdom: null,
        tcgplayer: null,
        cardmarket: null,
      };
      for (const row of (prices.data ?? []) as Array<{ source: string; updated_at: string }>) {
        const s = row.source as PriceSource;
        if (s in bySource && !bySource[s]) bySource[s] = row.updated_at;
      }
      return {
        identifiersUpdatedAt: ids.data?.updated_at ?? null,
        pricesBySource: bySource,
      };
    },
    enabled: !!user,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

export type CardSourcePrices = {
  cardkingdom: number | null;
  tcgplayer: number | null;
  cardmarket: number | null;
};

export function useCardSourcePrices(scryfallId: string | null | undefined, foil: FoilKind) {
  return useQuery({
    queryKey: ["card-source-prices", scryfallId, foil],
    queryFn: async (): Promise<CardSourcePrices> => {
      const empty: CardSourcePrices = { cardkingdom: null, tcgplayer: null, cardmarket: null };
      if (!scryfallId) return empty;
      const { data: ident } = await supabase
        .from("card_identifiers")
        .select("mtgjson_uuid")
        .eq("scryfall_id", scryfallId)
        .maybeSingle();
      if (!ident?.mtgjson_uuid) return empty;
      const finish = foil === "foil" ? "foil" : foil === "etched" ? "etched" : "normal";
      const { data: prices } = await supabase
        .from("card_prices")
        .select("source, price, finish")
        .eq("mtgjson_uuid", ident.mtgjson_uuid)
        .in("finish", [finish, "normal"]);
      const out = { ...empty };
      // Prefer exact finish; fall back to normal
      for (const want of [finish, "normal"]) {
        for (const r of (prices ?? []) as Array<{ source: string; price: number | null; finish: string }>) {
          if (r.finish !== want) continue;
          const s = r.source as keyof CardSourcePrices;
          if (s in out && out[s] === null && r.price !== null) out[s] = Number(r.price);
        }
      }
      return out;
    },
    enabled: !!scryfallId,
    staleTime: 60_000,
  });
}

export type CardKingdomPrice = { price: number | null; fallback: boolean; source: "cardkingdom" | "tcgplayer" | "cardmarket" | "scryfall" | null };

export function useCardKingdomPrices(cards: Card[], priceSource: PriceSource = "cardkingdom") {
  const { user } = useAuth();
  const ids = cards.map((c) => c.id).sort().join(",");
  return useQuery({
    queryKey: ["card-prices", user?.id, priceSource, ids],
    queryFn: async (): Promise<Record<string, CardKingdomPrice>> => {
      const result: Record<string, CardKingdomPrice> = {};
      if (cards.length === 0 || !user) return result;

      // Pull per-card prices from the cards_valued view (already joined with
      // card_identifiers + card_prices, plus a Scryfall fallback column).
      // Page through to bypass the 1000-row default limit.
      type Row = {
        id: string;
        price_ck_usd: number | string | null;
        price_tcg_usd: number | string | null;
        price_cm_eur: number | string | null;
        price_scryfall_usd: number | string | null;
      };
      const rows: Row[] = [];
      const PAGE = 1000;
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from("cards_valued")
          .select("id, price_ck_usd, price_tcg_usd, price_cm_eur, price_scryfall_usd")
          .eq("user_id", user.id)
          .range(from, from + PAGE - 1);
        if (error || !data || data.length === 0) break;
        rows.push(...(data as Row[]));
        if (data.length < PAGE) break;
      }

      const num = (v: number | string | null): number | null =>
        v === null || v === undefined ? null : Number(v);

      for (const r of rows) {
        const ck = num(r.price_ck_usd);
        const tcg = num(r.price_tcg_usd);
        const cm = num(r.price_cm_eur);
        const sf = num(r.price_scryfall_usd);

        // Match collection_totals RPC coalesce order per source.
        let primary: number | null;
        let primarySource: CardKingdomPrice["source"];
        if (priceSource === "tcgplayer") {
          primary = tcg ?? ck ?? sf;
          primarySource = tcg !== null ? "tcgplayer" : ck !== null ? "cardkingdom" : sf !== null ? "scryfall" : null;
        } else if (priceSource === "cardmarket") {
          primary = cm;
          primarySource = cm !== null ? "cardmarket" : null;
        } else {
          primary = ck ?? tcg ?? sf;
          primarySource = ck !== null ? "cardkingdom" : tcg !== null ? "tcgplayer" : sf !== null ? "scryfall" : null;
        }

        result[r.id] = {
          price: primary,
          fallback: primarySource !== null && primarySource !== priceSource,
          source: primarySource,
        };
      }
      return result;
    },
    enabled: !!user && cards.length > 0,
    staleTime: 60_000,
  });
}

export function useInvalidateCards() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["cards"] });
    qc.invalidateQueries({ queryKey: ["all-cards"] });
    qc.invalidateQueries({ queryKey: ["recent-cards"] });
  };
}

let _totalsTimer: ReturnType<typeof setTimeout> | null = null;

export function useInvalidateAfterAdd() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["cards"] });
    qc.invalidateQueries({ queryKey: ["recent-cards"] });
    if (_totalsTimer) clearTimeout(_totalsTimer);
    _totalsTimer = setTimeout(() => {
      qc.invalidateQueries({ queryKey: ["collection-totals"] });
      qc.invalidateQueries({ queryKey: ["collection-aggregates"] });
      qc.invalidateQueries({ queryKey: ["all-cards"] });
      _totalsTimer = null;
    }, 2000);
  };
}

export function useCreateCollection() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { name: string; parent_id?: string | null; color?: string | null }) => {
      if (!user) throw new Error("Not signed in");
      const { data, error } = await supabase
        .from("collections")
        .insert({ user_id: user.id, name: input.name, parent_id: input.parent_id ?? null, color: input.color ?? null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["collections"] }),
  });
}

export function useUpdateCollection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Collection> & { id: string }) => {
      const { error } = await supabase.from("collections").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["collections"] }),
  });
}

export function useDeleteCollection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("collections").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["collections"] });
      qc.invalidateQueries({ queryKey: ["cards"] });
    },
  });
}

// Add card with upsert-increment behavior
export async function addCardToCollection(opts: {
  user_id: string;
  collection_id: string;
  card: ScryfallCard;
  quantity?: number;
  foil?: FoilKind;
  condition?: CardCondition;
  language?: string;
  manabox_id?: number | null;
  misprint?: boolean;
  altered?: boolean;
}) {
  const { user_id, collection_id, card } = opts;
  const quantity = opts.quantity ?? 1;
  const foil: FoilKind = opts.foil ?? "normal";
  const condition: CardCondition = opts.condition ?? "near_mint";
  const language = opts.language ?? "en";

  // Check existing
  const { data: existing } = await supabase
    .from("cards")
    .select("id, quantity")
    .eq("collection_id", collection_id)
    .eq("scryfall_id", card.id)
    .eq("foil", foil)
    .eq("condition", condition)
    .eq("language", language)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("cards")
      .update({
        quantity: existing.quantity + quantity,
        name: card.name,
        set_name: card.set_name ?? null,
        rarity: card.rarity ?? "common",
      })
      .eq("id", existing.id);
    if (error) throw error;
    return existing.id;
  }
  const { data, error } = await supabase
    .from("cards")
    .insert({
      user_id,
      collection_id,
      name: card.name,
      set_code: card.set,
      set_name: card.set_name ?? null,
      collector_number: card.collector_number,
      scryfall_id: card.id,
      quantity,
      foil,
      rarity: card.rarity ?? "common",
      condition,
      language,
      manabox_id: opts.manabox_id ?? null,
      misprint: opts.misprint ?? false,
      altered: opts.altered ?? false,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

export function useUpdateCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Card> & { id: string }) => {
      const { error } = await supabase.from("cards").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cards"] });
      qc.invalidateQueries({ queryKey: ["all-cards"] });
      qc.invalidateQueries({ queryKey: ["recent-cards"] });
    },
  });
}

export function useDeleteCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("cards").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cards"] });
      qc.invalidateQueries({ queryKey: ["all-cards"] });
      qc.invalidateQueries({ queryKey: ["recent-cards"] });
    },
  });
}
