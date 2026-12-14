import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { LogOut, Moon, Sun, Search, Plus, Loader2, Trash2, Minus, AlertTriangle, Activity, X, BookOpen, RefreshCw, Menu, Upload } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { AppStateProvider, useAppState } from "@/components/app/AppState";
import { CollectionsSidebar } from "@/components/app/CollectionsSidebar";
import { ImportManaBoxDialog, ExportManaBoxButton } from "@/components/app/ManaBoxDialogs";
import { MobileAddBar } from "@/components/app/MobileAddBar";
import { AddCardPane } from "@/components/app/AddCardPane";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  useCards, useCollections, useAllCards,
  useUpdateCard, useDeleteCard, useCollectionTotals,
  usePriceSource, useSetPriceSource, PRICE_SOURCE_LABELS, type PriceSource,
  useCardSourcePrices, useCardKingdomPrices, type CardKingdomPrice,
  FOIL_OPTIONS, CONDITION_OPTIONS, type Card,
} from "@/lib/queries";
import { cardImage, cardPriceUSD, refreshScryfallBatch, fetchBySetNumber, type ScryfallCard } from "@/lib/scryfall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn, timeAgo } from "@/lib/utils";

import { FilterBar, applyFilters, EMPTY_FILTERS, type Filters, type ColorMode } from "@/components/app/FilterBar";

type AppSearch = {
  day?: string;
  colors?: string;
  colorMode?: ColorMode;
  sets?: string;
  rarities?: string;
  finishes?: string;
  conditions?: string;
};

const parseList = (v: unknown): string[] =>
  typeof v === "string" && v.length > 0 ? v.split(",").filter(Boolean) : [];

export const Route = createFileRoute("/app")({
  component: AppPage,
  head: () => ({ meta: [{ title: "Spellbook" }] }),
  validateSearch: (s: Record<string, unknown>): AppSearch => ({
    day: typeof s.day === "string" ? s.day : undefined,
    colors: typeof s.colors === "string" ? s.colors : undefined,
    colorMode: s.colorMode === "all" || s.colorMode === "exact" ? s.colorMode : undefined,
    sets: typeof s.sets === "string" ? s.sets : undefined,
    rarities: typeof s.rarities === "string" ? s.rarities : undefined,
    finishes: typeof s.finishes === "string" ? s.finishes : undefined,
    conditions: typeof s.conditions === "string" ? s.conditions : undefined,
  }),
});

function AppPage() {
  const { session, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => { if (!loading && !session) nav({ to: "/login" }); }, [session, loading, nav]);
  if (loading || !session) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading…</div>;
  }
  return (
    <AppStateProvider>
      <DayFilterSync />
      <Shell />
    </AppStateProvider>
  );
}

function DayFilterSync() {
  const { day } = Route.useSearch();
  const { setDayFilter } = useAppState();
  useEffect(() => { setDayFilter(day ?? null); }, [day, setDayFilter]);
  return null;
}

function useFiltersFromSearch(): [Filters, (f: Filters) => void] {
  const search = Route.useSearch();
  const nav = useNavigate();
  const filters: Filters = useMemo(() => ({
    colors: parseList(search.colors),
    colorMode: (search.colorMode ?? "exact") as ColorMode,
    sets: parseList(search.sets),
    rarities: parseList(search.rarities),
    finishes: parseList(search.finishes),
    conditions: parseList(search.conditions),
  }), [search.colors, search.colorMode, search.sets, search.rarities, search.finishes, search.conditions]);

  const setFilters = (f: Filters) => {
    nav({
      to: "/app",
      search: (prev: AppSearch) => ({
        ...prev,
        colors: f.colors.length ? f.colors.join(",") : undefined,
        colorMode: f.colorMode !== "exact" ? f.colorMode : undefined,
        sets: f.sets.length ? f.sets.join(",") : undefined,
        rarities: f.rarities.length ? f.rarities.join(",") : undefined,
        finishes: f.finishes.length ? f.finishes.join(",") : undefined,
        conditions: f.conditions.length ? f.conditions.join(",") : undefined,
      }),
      replace: true,
    });
  };
  return [filters, setFilters];
}

function Shell() {
  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <Header />
      <div className="flex min-h-0 flex-1">
        <CollectionsSidebar />
        <CenterView />
        <RightPanel />
      </div>
      <Footer />
      <MobileAddBar />
    </div>
  );
}

function Header() {
  const { user, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const nav = useNavigate();
  const [importOpen, setImportOpen] = useState(false);
  return (
    <header className="flex h-12 items-center justify-between border-b bg-card px-3">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <BookOpen className="h-4 w-4" />
        </div>
        <span className="text-sm font-semibold tracking-tight">Card Keeper</span>
      </div>
      <div className="flex items-center gap-1">
        <RefreshPricesButton />
        <Link to="/add">
          <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Add singles
          </Button>
        </Link>
        <ExportManaBoxButton />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="h-8 w-8" title="More">
              <Menu className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onSelect={() => nav({ to: "/activity" })}>
              <Activity className="mr-2 h-3.5 w-3.5" /> Activity
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setImportOpen(true); }}>
              <Upload className="mr-2 h-3.5 w-3.5" /> Import
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <ImportManaBoxDialog open={importOpen} onOpenChange={setImportOpen} trigger={null} />
        <span className="mx-1 hidden text-xs text-muted-foreground sm:inline">{user?.email}</span>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={toggle} title="Toggle theme">
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={signOut} title="Sign out">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}

function RefreshPricesButton() {
  const qc = useQueryClient();
  const { data } = useAllCards();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const refresh = async () => {
    const ids = Array.from(new Set((data?.cards ?? []).map((c) => c.scryfall_id)));
    if (ids.length === 0) {
      toast.info("No cards to refresh");
      return;
    }
    setBusy(true);
    setProgress({ done: 0, total: ids.length });
    try {
      const { updated, notFound } = await refreshScryfallBatch(ids, (done, total) =>
        setProgress({ done, total }),
      );
      toast.success(
        `Refreshed ${updated} card${updated === 1 ? "" : "s"}${notFound > 0 ? ` (${notFound} not found)` : ""}`,
      );
      qc.invalidateQueries({ queryKey: ["cards"] });
      qc.invalidateQueries({ queryKey: ["all-cards"] });
      qc.invalidateQueries({ queryKey: ["collection-totals"] });
      qc.invalidateQueries({ queryKey: ["collection-aggregates"] });
      qc.invalidateQueries({ queryKey: ["recent-cards"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Refresh failed");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-xs" onClick={refresh} disabled={busy} title="Refresh prices from Scryfall">
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
      {busy && progress ? `${progress.done}/${progress.total}` : "Prices"}
    </Button>
  );
}

function Footer() {
  return (
    <footer className="border-t bg-card px-3 py-1.5 text-center text-[10px] text-muted-foreground">
      Card data from{" "}
      <a href="https://scryfall.com" target="_blank" rel="noreferrer" className="underline hover:text-foreground">
        Scryfall
      </a>{" "}
      — Card Keeper is not affiliated with Wizards of the Coast.
    </footer>
  );
}


function CenterView() {
  const { selectedCollectionId, selectedCardId, setSelectedCardId, globalSearch, setGlobalSearch, dayFilter, setDayFilter } = useAppState();
  const nav = useNavigate();
  const { data: collections = [] } = useCollections();
  const { data, isLoading } = useCards(selectedCollectionId);
  const { data: priceSource = "cardkingdom" } = usePriceSource();
  const setPriceSource = useSetPriceSource();
  const { data: totals } = useCollectionTotals(selectedCollectionId, priceSource);
  const [zoom, setZoom] = useState(180);
  const [sort, setSort] = useState<"name" | "set" | "cmc" | "price" | "added">("name");
  const [filters, setFilters] = useFiltersFromSearch();

  const collection = collections.find((c) => c.id === selectedCollectionId);
  const cards = data?.cards ?? [];
  const scry = data?.scryfall ?? {};
  const { data: ckPrices } = useCardKingdomPrices(cards, priceSource);

  const filtered = useMemo(() => {
    let list = cards;
    if (dayFilter) list = list.filter((c) => c.added_at.slice(0, 10) === dayFilter);
    list = applyFilters(list, scry, filters);
    if (globalSearch.trim()) {
      const q = globalSearch.toLowerCase();
      list = list.filter((c) => {
        const s = scry[c.scryfall_id];
        return (
          s?.name?.toLowerCase().includes(q) ||
          c.set_code.toLowerCase().includes(q) ||
          s?.type_line?.toLowerCase().includes(q)
        );
      });
    }
      return [...list].sort((a, b) => {
        const sa = scry[a.scryfall_id]; const sb = scry[b.scryfall_id];
        if (sort === "name") return (sa?.name ?? "").localeCompare(sb?.name ?? "");
        if (sort === "set") return a.set_code.localeCompare(b.set_code);
        if (sort === "cmc") return (sa?.cmc ?? 0) - (sb?.cmc ?? 0);
        if (sort === "price") {
          const pa = ckPrices?.[a.id]?.price ?? cardPriceUSD(sa, a.foil);
          const pb = ckPrices?.[b.id]?.price ?? cardPriceUSD(sb, b.foil);
          return pb - pa;
        }
        if (sort === "added") return new Date(b.added_at).getTime() - new Date(a.added_at).getTime();
        return 3.0;
      });
  }, [cards, scry, globalSearch, sort, dayFilter, filters]);

  const clearDay = () => {
    setDayFilter(null);
    nav({ to: "/app", search: (prev: AppSearch) => ({ ...prev, day: undefined }), replace: true });
  };

  if (!selectedCollectionId) {
    return (
      <main className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Select or create a collection to get started.
      </main>
    );
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <div className="border-b bg-card/50 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{collection?.name ?? "Collection"}</div>
            <div className="text-[11px] text-muted-foreground">
              {totals?.card_count ?? 0} card{totals?.card_count === 1 ? "" : "s"} · {totals?.unique_cards ?? 0} unique
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search cards…"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                className="h-8 w-56 pl-7 text-xs"
              />
            </div>
            <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
              <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="set">Set</SelectItem>
                <SelectItem value="cmc">CMC</SelectItem>
                <SelectItem value="price">Price</SelectItem>
                <SelectItem value="added">Added</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-muted-foreground">Zoom</span>
              <Slider value={[zoom]} min={110} max={260} step={10} onValueChange={([v]) => setZoom(v)} className="w-24" />
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatChip
            label={`Value (${PRICE_SOURCE_LABELS[priceSource]})`}
            value={`${priceSource === "cardmarket" ? "€" : "$"}${(totals?.market_value_usd ?? 0).toFixed(2)}`}
          />
          <StatChip label="Last added" value={timeAgo(totals?.last_card_added_at)} />
          <StatChip label="Prices updated" value={timeAgo(totals?.oldest_price_at)} />
          <Select value={priceSource} onValueChange={(v) => setPriceSource(v as PriceSource)}>
            <SelectTrigger className="h-6 w-auto gap-1 border-border/60 bg-card/40 text-[10px] uppercase tracking-wide">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cardkingdom">Card Kingdom (USD)</SelectItem>
              <SelectItem value="tcgplayer">TCGPlayer (USD)</SelectItem>
              <SelectItem value="cardmarket">Cardmarket (EUR)</SelectItem>
            </SelectContent>
          </Select>
          {totals && totals.cards_without_price > 0 && (
            <Badge variant="outline" className="h-6 gap-1 border-amber-500/60 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3" />
              {totals.cards_without_price} card{totals.cards_without_price === 1 ? "" : "s"} without price
            </Badge>
          )}
          {dayFilter && (
            <Badge variant="secondary" className="h-6 gap-1 text-[10px]">
              Added on {dayFilter}
              <button onClick={clearDay} className="-mr-1 ml-0.5 rounded hover:bg-background/60" aria-label="Clear day filter">
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
        </div>
      </div>

      <FilterBar filters={filters} onChange={setFilters} cards={cards} />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-40 lg:pb-4">

        {isLoading ? (
          <div className="flex h-40 items-center justify-center text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading cards…
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            {cards.length === 0 ? "No cards yet — add one from the right panel." : "No matches."}
          </div>
        ) : (
          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${zoom}px, 1fr))` }}
          >
            {filtered.map((c) => (
              <CardTile
                key={c.id}
                card={c}
                scry={scry[c.scryfall_id]}
                selected={selectedCardId === c.id}
                onSelect={() => setSelectedCardId(c.id)}
                ckPrice={ckPrices?.[c.id]}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function CardTile({ card, scry, selected, onSelect, ckPrice }: { card: Card; scry?: ScryfallCard; selected: boolean; onSelect: () => void; ckPrice?: CardKingdomPrice }) {
  const img = cardImage(scry);
  const priceLabel = ckPrice && ckPrice.price !== null ? `$${ckPrice.price.toFixed(2)}` : null;
  return (
    <button
      onClick={onSelect}
      className={cn(
        "relative aspect-[5/7] overflow-hidden rounded-lg border bg-muted text-left card-lift",
        selected && "ring-2 ring-primary",
      )}
      title={
        scry?.name
          ? `${scry.name}${priceLabel ? ` — CK ${priceLabel}${ckPrice?.fallback ? " (EN)" : ""}` : ""}`
          : `${card.set_code.toUpperCase()} #${card.collector_number}`
      }
    >
      {img ? (
        <img src={img} alt={scry?.name ?? ""} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center p-2 text-center text-[10px] text-muted-foreground">
          {card.set_code.toUpperCase()} #{card.collector_number}
        </div>
      )}
      {card.foil !== "normal" && <div className="foil-shimmer absolute inset-0" />}
      {card.quantity > 1 && (
        <span className="absolute right-1.5 top-1.5 rounded-md bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shadow">
          ×{card.quantity}
        </span>
      )}
      {card.foil !== "normal" && (
        <span className="absolute left-1.5 top-1.5 rounded-md bg-gradient-to-r from-fuchsia-500 to-cyan-400 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
          {card.foil === "etched" ? "ETCHED" : "FOIL"}
        </span>
      )}
      {card.set_code.toLowerCase() === "plst" && (
        <span
          className="absolute right-1.5 bottom-1.5 rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-bold text-white shadow"
          title="The List"
        >
          LIST
        </span>
      )}
      {priceLabel && (
        <span
          className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground shadow"
          title={`${ckPrice?.source ?? ""}${ckPrice?.fallback ? " (fallback)" : ""}`}
        >
          {priceLabel}
          {ckPrice?.fallback && ckPrice.source && (
            <span className="rounded bg-amber-500/20 px-1 text-[8px] font-bold uppercase text-amber-700 dark:text-amber-300">
              {ckPrice.source === "tcgplayer" ? "TCG" : ckPrice.source === "scryfall" ? "SF" : ckPrice.source === "cardmarket" ? "CM" : "CK"}
            </span>
          )}
        </span>
      )}
    </button>
  );
}

function RightPanel() {
  const { selectedCardId, setSelectedCardId } = useAppState();
  return (
    <aside className="hidden h-full w-96 flex-col border-l bg-card lg:flex xl:w-[28rem]">
      {selectedCardId ? (
        <ResizablePanelGroup
          orientation="vertical"
          className="h-full"
        >
          <ResizablePanel defaultSize={45} minSize={28} className="flex min-h-0 flex-col">
            <div className="flex shrink-0 items-center justify-between border-b px-3 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Add card
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <AddCardPane />
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={55} minSize={28} className="flex min-h-0 flex-col">
            <div className="flex shrink-0 items-center justify-between border-b px-3 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Card detail
              </span>
              <button
                onClick={() => setSelectedCardId(null)}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Close detail"
                title="Close detail"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <CardDetail cardId={selectedCardId} />
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <AddCardPane />
      )}
    </aside>
  );
}

function CardDetail({ cardId }: { cardId: string }) {
  const { selectedCollectionId, setSelectedCardId } = useAppState();
  const { data } = useCards(selectedCollectionId);
  const { data: collections = [] } = useCollections();
  const { data: priceSource = "cardkingdom" } = usePriceSource();
  const update = useUpdateCard();
  const remove = useDeleteCard();
  const card = data?.cards.find((c) => c.id === cardId);
  const scry = card ? data?.scryfall[card.scryfall_id] : undefined;
  const { data: srcPrices } = useCardSourcePrices(card?.scryfall_id ?? null, (card?.foil ?? "normal") as "normal" | "foil" | "etched");

  if (!card) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted-foreground">
        Card not found.
        <Button variant="ghost" size="sm" onClick={() => setSelectedCardId(null)}>Back</Button>
      </div>
    );
  }

  const inc = (delta: number) => {
    const q = Math.max(1, card.quantity + delta);
    update.mutate({ id: card.id, quantity: q });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Card details</div>
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelectedCardId(null)}>Close</Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {cardImage(scry) && (
          <img src={cardImage(scry)!} alt={scry?.name ?? ""} className="mx-auto mb-3 w-full max-w-xs rounded-lg" />
        )}
        <div className="space-y-1">
          <div className="text-base font-semibold">{scry?.name ?? `${card.set_code.toUpperCase()} #${card.collector_number}`}</div>
          {scry?.mana_cost && <div className="text-xs text-muted-foreground">{scry.mana_cost}</div>}
          {scry?.type_line && <div className="text-xs">{scry.type_line}</div>}
        </div>
        {scry?.oracle_text && (
          <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted p-2 text-xs leading-relaxed">{scry.oracle_text}</p>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
          {scry?.rarity && <Badge variant="outline">{scry.rarity}</Badge>}
          <Badge variant="outline">{card.set_code.toUpperCase()} #{card.collector_number}</Badge>
          {card.set_code.toLowerCase() === "plst" && (
            <Badge className="bg-emerald-500/90 text-white hover:bg-emerald-500/90">The List</Badge>
          )}
        </div>
        <PrintSourceControl card={card} />
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
          {(["cardkingdom", "tcgplayer", "cardmarket"] as const).map((src) => {
            const v = srcPrices?.[src] ?? null;
            const isPreferred = src === priceSource;
            const symbol = src === "cardmarket" ? "€" : "$";
            return (
              <div
                key={src}
                className={cn(
                  "flex items-center justify-between rounded-md border px-2 py-1",
                  isPreferred ? "border-primary/60 bg-primary/5" : "border-border",
                )}
                title={isPreferred ? `${PRICE_SOURCE_LABELS[src]} (preferred)` : PRICE_SOURCE_LABELS[src]}
              >
                <span className="text-muted-foreground">{PRICE_SOURCE_LABELS[src]}</span>
                <span className="font-medium tabular-nums">
                  {v !== null ? `${symbol}${v.toFixed(2)}` : "—"}
                </span>
              </div>
            );
          })}
          {scry?.prices?.usd && (
            <div className="flex items-center justify-between rounded-md border border-dashed px-2 py-1" title="Scryfall (fallback)">
              <span className="text-muted-foreground">Scryfall</span>
              <span className="tabular-nums">${scry.prices.usd}</span>
            </div>
          )}
        </div>


        <div className="mt-4 space-y-3 border-t pt-4">
          <div className="flex items-center justify-between">
            <Label className="text-xs">Quantity</Label>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => inc(-1)}><Minus className="h-3 w-3" /></Button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums">{card.quantity}</span>
              <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => inc(1)}><Plus className="h-3 w-3" /></Button>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Finish</Label>
            <Select value={card.foil} onValueChange={(v) => update.mutate({ id: card.id, foil: v as Card["foil"] })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {FOIL_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Condition</Label>
            <Select value={card.condition} onValueChange={(v) => update.mutate({ id: card.id, condition: v as Card["condition"] })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CONDITION_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Move to</Label>
            <Select value={card.collection_id} onValueChange={(v) => update.mutate({ id: card.id, collection_id: v })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {collections.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <Button
            variant="destructive"
            size="sm"
            className="w-full"
            onClick={() => {
              if (confirm("Delete this card from the collection?")) {
                remove.mutate(card.id, {
                  onSuccess: () => { toast.success("Deleted"); setSelectedCardId(null); },
                });
              }
            }}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      </div>
    </div>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex h-6 items-center gap-1.5 rounded-md border bg-background/60 px-2 text-[10px]">
      <span className="uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function PrintSourceControl({ card }: { card: Card }) {
  const update = useUpdateCard();
  const [busy, setBusy] = useState(false);
  const isList = card.set_code.toLowerCase() === "plst";

  const swap = async (targetSet: string) => {
    if (!targetSet || targetSet.toLowerCase() === card.set_code.toLowerCase()) return;
    setBusy(true);
    try {
      const sc = await fetchBySetNumber(targetSet, card.collector_number, card.language);
      update.mutate(
        {
          id: card.id,
          scryfall_id: sc.id,
          set_code: sc.set,
          set_name: sc.set_name ?? null,
          collector_number: sc.collector_number,
        },
        {
          onSuccess: () => toast.success(`Switched to ${sc.set.toUpperCase()} #${sc.collector_number}`),
          onError: (e) => toast.error(e instanceof Error ? e.message : "Update failed"),
        },
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not find that print");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 rounded-md border border-dashed p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Print source</Label>
        {busy && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
      </div>
      {isList ? (
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground flex-1">Currently The List (plst).</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px]"
            disabled={busy}
            onClick={() => {
              const s = window.prompt("Switch to which set code? (e.g. dsk, mh3)");
              if (s) swap(s.trim().toLowerCase());
            }}
          >
            Switch to standard print…
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground flex-1">Standard print ({card.set_code.toUpperCase()}).</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px]"
            disabled={busy}
            onClick={() => swap("plst")}
          >
            Mark as The List
          </Button>
        </div>
      )}
    </div>
  );
}
