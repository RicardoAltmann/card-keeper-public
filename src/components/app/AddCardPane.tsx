import { useEffect, useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useAppState } from "@/components/app/AppState";
import {
  useCollections,
  addCardToCollection,
  useInvalidateAfterAdd,
  FOIL_OPTIONS,
  CONDITION_OPTIONS,
  type Card,
} from "@/lib/queries";
import { fetchBySetNumber, cardImage, ScryfallNotFound } from "@/lib/scryfall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { toast } from "sonner";
import { SetCodeAutocomplete } from "@/components/app/SetCodeAutocomplete";

import { LANGUAGES, languageLabel, parseFreeInput, resolvePrintings } from "@/lib/quick-entry";

const STORAGE_KEY = "spellbook:add-pane:v1";

type Persisted = {
  setCode: string;
  language: string;
  foil: Card["foil"];
  condition: Card["condition"];
};

const DEFAULTS: Persisted = {
  setCode: "",
  language: "en",
  foil: "normal",
  condition: "near_mint",
};

function load(): Persisted {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULTS;
  }
}

export function AddCardPane() {
  const { user } = useAuth();
  const { selectedCollectionId } = useAppState();
  const { data: collections = [] } = useCollections();
  const invalidateAfterAdd = useInvalidateAfterAdd();

  const [persisted, setPersisted] = useState<Persisted>(DEFAULTS);
  useEffect(() => { setPersisted(load()); }, []);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted)); } catch { /* noop */ }
  }, [persisted]);

  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ name: string; image: string | null; key: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ready = !!selectedCollectionId;

  // Auto-focus on mount (desktop only — avoid popping the mobile keyboard).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      inputRef.current?.focus();
    }
  }, []);

  // Re-focus after each add finishes so burst entry just keeps going.
  useEffect(() => {
    if (!busy && ready) inputRef.current?.focus();
  }, [busy, ready, last]);

  const set = <K extends keyof Persisted>(k: K, v: Persisted[K]) =>
    setPersisted((p) => ({ ...p, [k]: v }));

  const parsed = parseFreeInput(number, persisted);
  const canSubmit = ready && !busy && !!parsed && !!parsed.setCode && !!parsed.number;

  const addOne = async () => {
    if (!canSubmit || !user || !selectedCollectionId || !parsed) return;
    setBusy(true);
    try {
      const matches = await resolvePrintings(parsed, async (p) => {
        try { return await fetchBySetNumber(p.setCode, p.number, parsed.language); }
        catch (e) { if (e instanceof ScryfallNotFound) return null; throw e; }
      });
      if (!matches.length) throw new Error("No printing found for that collector number and language.");
      if (matches.length > 1) {
        throw new Error(`Two printings match. Use ${parsed.setCode.toUpperCase()} ${parsed.number} for the regular set, or PLST ${parsed.alternate!.number} for The List.`);
      }
      const { card, printing } = matches[0];
      if (card.finishes && !card.finishes.includes(parsed.foil === "normal" ? "nonfoil" : parsed.foil)) {
        throw new Error("That printing does not come in the selected finish.");
      }
      await addCardToCollection({
        user_id: user.id,
        collection_id: selectedCollectionId,
        card,
        quantity: parsed.quantity,
        foil: parsed.foil,
        condition: parsed.condition,
        language: parsed.language,
      });
      // Persist set if the input updated it, so the next add keeps it
      if (printing.setCode !== persisted.setCode) set("setCode", printing.setCode);
      setNumber("");
      setLast({
        name: parsed.quantity > 1 ? `${card.name} ×${parsed.quantity}` : card.name,
        image: cardImage(card),
        key: `${Date.now()}`,
      });
      invalidateAfterAdd();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const collection = collections.find((c) => c.id === selectedCollectionId);

  return (
    <div className="flex flex-col gap-3 p-3">
      {collection && (
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Adding to · <span className="text-foreground">{collection.name}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] uppercase text-muted-foreground">Set</Label>
          <SetCodeAutocomplete
            value={persisted.setCode}
            onChange={(v) => set("setCode", v)}
            inputClassName="h-9 text-sm font-semibold"
            ariaLabel="Set code"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] uppercase text-muted-foreground">Language</Label>
          <Select value={persisted.language} onValueChange={(v) => set("language", v)}>
            <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LANGUAGES.map((l) => (
                <SelectItem key={l.value} value={l.value} className="text-xs">{l.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] uppercase text-muted-foreground">Finish</Label>
          <Select value={persisted.foil} onValueChange={(v) => set("foil", v as Card["foil"])}>
            <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {FOIL_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-xs">{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] uppercase text-muted-foreground">Condition</Label>
          <Select value={persisted.condition} onValueChange={(v) => set("condition", v as Card["condition"])}>
            <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CONDITION_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-xs">{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); addOne(); }}
        className="flex items-end gap-2"
      >
        <div className="flex-1 space-y-1">
          <Label className="text-[10px] uppercase text-muted-foreground">
            Quick add <span className="ml-1 normal-case tracking-normal text-muted-foreground/70">— e.g. <code>dsk 161 x4 foil SPA</code></span>
          </Label>
          <Input
            ref={inputRef}
            placeholder="dsk 161 x4 foil SPA — Enter"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            className="h-11 text-base font-semibold"
            enterKeyHint="send"
            autoComplete="off"
            spellCheck={false}
            disabled={!ready || busy}
          />
        </div>
        <Button type="submit" className="h-11 gap-1.5 px-4" disabled={!canSubmit}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add
        </Button>
      </form>

      {number.trim() && parsed && (
        <div className="flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
          <span className="font-mono uppercase text-foreground">{parsed.setCode || "?"}</span>
          <span>·</span>
          <span className="font-mono tabular-nums text-foreground">#{parsed.number}</span>
          {parsed.quantity > 1 && (
            <span className="rounded bg-primary/15 px-1 font-bold text-primary">×{parsed.quantity}</span>
          )}
          {parsed.foil !== "normal" && (
            <span className="rounded bg-fuchsia-500/15 px-1 font-semibold uppercase text-fuchsia-700 dark:text-fuchsia-300">{parsed.foil}</span>
          )}
          {parsed.setCode === "plst" && (
            <span className="rounded bg-emerald-500/15 px-1 font-bold uppercase text-emerald-700 dark:text-emerald-300">The List</span>
          )}
          {parsed.language !== "en" && (
            <span className="rounded bg-amber-500/15 px-1 font-semibold uppercase text-amber-700 dark:text-amber-300">{parsed.language}</span>
          )}
          {parsed.condition !== "near_mint" && (
            <span className="rounded bg-muted px-1 uppercase">{parsed.condition.replace("_", " ")}</span>
          )}
          {!parsed.setCode && <span className="text-destructive">· set required</span>}
        </div>
      )}

      {number.trim() && !parsed && (
        <p className="text-[11px] text-destructive">Check the collector number, set, language code or condition.</p>
      )}

      {!ready && (
        <p className="text-xs text-muted-foreground">
          {!selectedCollectionId ? "Select a collection first." : "Type a set + number to begin."}
        </p>
      )}

      {last && (
        <div className="flex items-center gap-2 rounded-md border bg-card/60 p-2 text-xs">
          {last.image && (
            <img src={last.image} alt="" className="h-10 w-7 shrink-0 rounded object-cover" />
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{last.name}</div>
            <div className="text-[10px] text-muted-foreground">Added</div>
          </div>
        </div>
      )}
    </div>
  );
}
