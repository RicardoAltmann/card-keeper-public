import { useEffect, useRef, useState } from "react";
import { ChevronUp, Loader2, Plus, Zap, Check, X } from "lucide-react";

import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useAppState } from "@/components/app/AppState";
import { addCardToCollection, useInvalidateAfterAdd, FOIL_OPTIONS, CONDITION_OPTIONS, type Card } from "@/lib/queries";
import { fetchBySetNumber, cardImage } from "@/lib/scryfall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { SetCodeAutocomplete } from "@/components/app/SetCodeAutocomplete";

const STORAGE_KEY = "spellbook:mobile-add:v1";

type Persisted = {
  setCode: string;
  language: string;
  foil: Card["foil"];
  condition: Card["condition"];
  burst: boolean;
};

const DEFAULTS: Persisted = {
  setCode: "",
  language: "en",
  foil: "normal",
  condition: "near_mint",
  burst: true,
};

const LANGS = ["en", "es", "fr", "de", "it", "pt", "ja"] as const;

function loadPersisted(): Persisted {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULTS;
  }
}

function vibrate(ms: number) {
  try { (navigator as Navigator & { vibrate?: (p: number) => boolean }).vibrate?.(ms); } catch { /* noop */ }
}

export function MobileAddBar() {
  const { selectedCollectionId } = useAppState();
  const { user } = useAuth();
  const invalidateAfterAdd = useInvalidateAfterAdd();

  const [persisted, setPersisted] = useState<Persisted>(DEFAULTS);
  useEffect(() => { setPersisted(loadPersisted()); }, []);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted)); } catch { /* noop */ }
  }, [persisted]);

  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [number, setNumber] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [lastAdded, setLastAdded] = useState<{ name: string; image: string | null; key: string } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastScrollY = useRef(0);
  const lastScrollAt = useRef(0);

  // Auto-minimize to FAB when scrolling down inside any scrollable container.
  useEffect(() => {
    const onScroll = (e: Event) => {
      const target = e.target as HTMLElement | Document | null;
      const top =
        target instanceof Document
          ? window.scrollY
          : target instanceof HTMLElement
            ? target.scrollTop
            : 0;
      const now = Date.now();
      const dy = top - lastScrollY.current;
      // throttle: ignore tiny moves
      if (Math.abs(dy) < 6) return;
      lastScrollY.current = top;
      lastScrollAt.current = now;
      if (dy > 0 && top > 80) {
        setMinimized(true);
        setExpanded(false);
      } else if (dy < 0) {
        setMinimized(false);
      }
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  const ready = !!persisted.setCode.trim() && !!selectedCollectionId;
  const canSubmit = ready && !!number.trim() && !busy;

  const addOne = async () => {
    if (!canSubmit || !user || !selectedCollectionId) return;
    const num = number.trim();
    const n = Math.max(1, Math.min(99, qty));
    setBusy(true);
    setNumber("");
    try {
      const card = await fetchBySetNumber(persisted.setCode.trim(), num, persisted.language);
      await addCardToCollection({
        user_id: user.id,
        collection_id: selectedCollectionId,
        card,
        quantity: n,
        foil: persisted.foil,
        condition: persisted.condition,
        language: persisted.language,
      });
      vibrate(15);
      setLastAdded({ name: card.name, image: cardImage(card), key: `${Date.now()}` });
      invalidateAfterAdd();
      if (persisted.burst) {
        setQty(1);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    } catch (e) {
      vibrate(40);
      toast.error(e instanceof Error ? e.message : "Failed to add card");
    } finally {
      setBusy(false);
    }
  };

  // Auto-hide last-added toast after 4s
  useEffect(() => {
    if (!lastAdded) return;
    const t = setTimeout(() => setLastAdded(null), 4000);
    return () => clearTimeout(t);
  }, [lastAdded]);

  const set = <K extends keyof Persisted>(k: K, v: Persisted[K]) =>
    setPersisted((p) => ({ ...p, [k]: v }));

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 lg:hidden">
      {/* Last-added flash */}
      {lastAdded && (
        <div className="pointer-events-auto mx-3 mb-2 flex animate-in slide-in-from-bottom-2 items-center gap-3 rounded-lg border bg-card/95 p-2.5 shadow-lg backdrop-blur">
          {lastAdded.image ? (
            <img src={lastAdded.image} alt="" className="h-12 w-8 rounded object-cover" />
          ) : (
            <div className="flex h-12 w-8 items-center justify-center rounded bg-primary/15 text-primary">
              <Check className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0 flex-1 text-sm">
            <div className="truncate font-medium">Added · {lastAdded.name}</div>
            <div className="text-xs text-muted-foreground">
              {persisted.setCode.toUpperCase()} · {persisted.foil} · {persisted.condition.replace("_", " ")}
            </div>
          </div>
          <button
            onClick={() => setLastAdded(null)}
            className="rounded p-1.5 text-muted-foreground hover:bg-accent"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {minimized ? (
        <div className="pointer-events-auto flex justify-end px-4 pb-[max(env(safe-area-inset-bottom),12px)]">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-1 ring-primary/30 active:scale-95"
            aria-label="Show add card form"
          >
            <Plus className="h-7 w-7" />
          </button>
        </div>
      ) : (
      <div className="pointer-events-auto border-t bg-card/95 px-3 pb-[env(safe-area-inset-bottom)] pt-3 shadow-[0_-4px_20px_-8px_rgba(0,0,0,0.3)] backdrop-blur">
        {/* Expanded options */}
        {expanded && (
          <div className="mb-3 space-y-3 px-1">
            {/* Finish chips */}
            <ChipRow
              label="Finish"
              options={FOIL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={persisted.foil}
              onChange={(v) => set("foil", v as Card["foil"])}
            />
            {/* Condition chips */}
            <ChipRow
              label="Condition"
              options={CONDITION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={persisted.condition}
              onChange={(v) => set("condition", v as Card["condition"])}
            />
            {/* Language chips */}
            <ChipRow
              label="Language"
              options={LANGS.map((l) => ({ value: l, label: l.toUpperCase() }))}
              value={persisted.language}
              onChange={(v) => set("language", v)}
            />
            {/* Burst toggle */}
            <button
              onClick={() => set("burst", !persisted.burst)}
              className={cn(
                "flex w-full items-center justify-between rounded-md border px-3.5 py-3 text-sm",
                persisted.burst ? "border-primary/60 bg-primary/10" : "border-border",
              )}
            >
              <span className="flex items-center gap-2">
                <Zap className={cn("h-4 w-4", persisted.burst && "text-primary")} />
                Burst mode
                <span className="text-xs text-muted-foreground">— refocus after add</span>
              </span>
              <span className={cn("text-xs font-semibold uppercase", persisted.burst ? "text-primary" : "text-muted-foreground")}>
                {persisted.burst ? "ON" : "OFF"}
              </span>
            </button>
          </div>
        )}

        {/* Main row */}
        <form
          onSubmit={(e) => { e.preventDefault(); addOne(); }}
          className="flex items-center gap-2"
        >
          {/* Expand chevron + summary */}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex h-14 shrink-0 flex-col items-center justify-center rounded-md border bg-background px-2.5 text-[10px] leading-tight text-muted-foreground"
            aria-label="Toggle options"
          >
            <ChevronUp className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
            <span className="mt-1 uppercase tabular-nums">
              {persisted.foil === "normal" ? "" : persisted.foil === "etched" ? "ET·" : "FL·"}
              {persisted.condition === "near_mint" ? "NM" :
                persisted.condition === "lightly_played" ? "LP" :
                persisted.condition === "moderately_played" ? "MP" :
                persisted.condition === "heavily_played" ? "HP" : "DMG"}
              ·{persisted.language.toUpperCase()}
            </span>
          </button>

          {/* SET */}
          <SetCodeAutocomplete
            value={persisted.setCode}
            onChange={(v) => set("setCode", v)}
            className="w-[96px] shrink-0"
            inputClassName="h-14 px-2 text-center text-base font-semibold"
            ariaLabel="Set code"
          />

          {/* Number */}
          <Input
            ref={inputRef}
            placeholder="№"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            className="h-14 min-w-0 flex-1 px-2 text-center text-lg font-semibold tabular-nums"
            inputMode="numeric"
            enterKeyHint="send"
            autoComplete="off"
            disabled={!ready}
          />

          {/* Qty stepper */}
          <div className="flex h-14 shrink-0 items-stretch overflow-hidden rounded-md border">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="w-9 text-lg text-muted-foreground hover:bg-accent disabled:opacity-40"
              disabled={qty <= 1}
              aria-label="Decrease quantity"
            >−</button>
            <span className="flex w-8 items-center justify-center text-base font-semibold tabular-nums">{qty}</span>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(99, q + 1))}
              className="w-9 text-lg text-muted-foreground hover:bg-accent"
              aria-label="Increase quantity"
            >+</button>
          </div>

          {/* Submit */}
          <Button
            type="submit"
            size="icon"
            className="h-14 w-14 shrink-0"
            disabled={!canSubmit}
            aria-label="Add card"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-6 w-6" />}
          </Button>
        </form>

        {!selectedCollectionId && (
          <p className="mt-2 px-1 text-center text-xs text-muted-foreground">
            Select a collection to start adding cards.
          </p>
        )}
      </div>
      )}
    </div>
  );
}

function ChipRow({
  label, options, value, onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              "h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors",
              value === o.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
