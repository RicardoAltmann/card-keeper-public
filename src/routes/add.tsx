import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Plus, BookOpen } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AppStateProvider, useAppState } from "@/components/app/AppState";
import {
  useCollections,
  addCardToCollection,
  useInvalidateAfterAdd,
  FOIL_OPTIONS,
  CONDITION_OPTIONS,
  type Card,
} from "@/lib/queries";
import { fetchBySetNumber, cardImage } from "@/lib/scryfall";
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
import { cn } from "@/lib/utils";
import { SetCodeAutocomplete } from "@/components/app/SetCodeAutocomplete";

export const Route = createFileRoute("/add")({
  component: AddPage,
  head: () => ({ meta: [{ title: "Add cards — Spellbook" }] }),
});

const LANGUAGES: { value: string; label: string }[] = [
  { value: "en", label: "EN — English" },
  { value: "es", label: "ES — Spanish" },
  { value: "fr", label: "FR — French" },
  { value: "de", label: "DE — German" },
  { value: "it", label: "IT — Italian" },
  { value: "pt", label: "PT — Portuguese" },
  { value: "ja", label: "JA — Japanese" },
  { value: "ko", label: "KO — Korean" },
  { value: "ru", label: "RU — Russian" },
  { value: "zhs", label: "ZHS — Simplified Chinese" },
  { value: "zht", label: "ZHT — Traditional Chinese" },
];

const STORAGE_KEY = "spellbook:add-page:v1";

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

type BatchEntry = {
  key: string;
  number: string;
  setCode: string;
  status: "ok" | "error";
  name?: string;
  image?: string | null;
  error?: string;
};

function AddPage() {
  const { session, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => {
    if (!loading && !session) nav({ to: "/login" });
  }, [session, loading, nav]);
  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  }
  return (
    <AppStateProvider>
      <AddShell />
    </AppStateProvider>
  );
}

function AddShell() {
  const { user } = useAuth();
  const { selectedCollectionId, setSelectedCollectionId } = useAppState();
  const { data: collections = [] } = useCollections();
  const invalidateAfterAdd = useInvalidateAfterAdd();

  const [persisted, setPersisted] = useState<Persisted>(DEFAULTS);
  useEffect(() => {
    setPersisted(loadPersisted());
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      /* noop */
    }
  }, [persisted]);

  // Auto-select first collection if none persisted
  useEffect(() => {
    if (!selectedCollectionId && collections.length > 0) {
      setSelectedCollectionId(collections[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collections.length, selectedCollectionId]);

  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState<BatchEntry[]>([]);

  const collection = collections.find((c) => c.id === selectedCollectionId);
  const readyToAdd = !!persisted.setCode.trim() && !!selectedCollectionId;
  const okCount = batch.filter((b) => b.status === "ok").length;

  const set = <K extends keyof Persisted>(k: K, v: Persisted[K]) =>
    setPersisted((p) => ({ ...p, [k]: v }));

  const addOne = async () => {
    const num = number.trim();
    if (!num || !readyToAdd || !user || !selectedCollectionId) return;
    const key = `${Date.now()}-${num}`;
    const setUsed = persisted.setCode.trim();
    setBusy(true);
    setNumber("");
    try {
      const card = await fetchBySetNumber(setUsed, num, persisted.language);
      await addCardToCollection({
        user_id: user.id,
        collection_id: selectedCollectionId,
        card,
        foil: persisted.foil,
        condition: persisted.condition,
        language: persisted.language,
      });
      setBatch((b) =>
        [
          {
            key,
            number: num,
            setCode: setUsed,
            status: "ok" as const,
            name: card.name,
            image: cardImage(card),
          },
          ...b,
        ].slice(0, 60),
      );
      invalidateAfterAdd();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed";
      setBatch((b) =>
        [{ key, number: num, setCode: setUsed, status: "error" as const, error: msg }, ...b].slice(
          0,
          60,
        ),
      );
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-12 items-center gap-2 border-b bg-card px-3">
        <Link to="/app">
          <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BookOpen className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">Add singles</span>
          {collection && <span className="text-xs text-muted-foreground">· {collection.name}</span>}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-4 lg:p-6">
        {/* Settings row */}
        <section className="rounded-lg border bg-card p-4">
          <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Batch defaults
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Collection</Label>
              <Select
                value={selectedCollectionId ?? undefined}
                onValueChange={(v) => setSelectedCollectionId(v)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent>
                  {collections.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Set code</Label>
              <SetCodeAutocomplete
                value={persisted.setCode}
                onChange={(v) => set("setCode", v)}
                inputClassName="h-9 text-sm"
                ariaLabel="Set code"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Language</Label>
              <Select value={persisted.language} onValueChange={(v) => set("language", v)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => (
                    <SelectItem key={l.value} value={l.value} className="text-xs">
                      {l.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Finish</Label>
              <Select value={persisted.foil} onValueChange={(v) => set("foil", v as Card["foil"])}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FOIL_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value} className="text-xs">
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Condition</Label>
              <Select
                value={persisted.condition}
                onValueChange={(v) => set("condition", v as Card["condition"])}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONDITION_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value} className="text-xs">
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        {/* Collector number input */}
        <section className="mt-4 rounded-lg border bg-card p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addOne();
            }}
            className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">
                Collector number
              </Label>
              <Input
                placeholder="161 — press Enter"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                className="h-14 text-lg font-semibold tabular-nums"
                autoFocus
                disabled={!readyToAdd || busy}
                inputMode="numeric"
                enterKeyHint="send"
                autoComplete="off"
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="h-14 gap-1.5 px-6 text-base sm:w-auto"
              disabled={busy || !readyToAdd || !number.trim()}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add
            </Button>
          </form>
          {!readyToAdd && (
            <p className="mt-2 text-xs text-muted-foreground">
              {!selectedCollectionId
                ? "Select a collection to start adding."
                : "Enter a set code first, then type collector numbers and press Enter."}
            </p>
          )}
        </section>

        {/* Batch grid */}
        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              This session · {okCount} added
            </span>
            {batch.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => setBatch([])}
              >
                Clear log
              </Button>
            )}
          </div>
          {batch.length === 0 ? (
            <div className="rounded-lg border border-dashed bg-card/40 py-12 text-center text-sm text-muted-foreground">
              No cards added in this session yet.
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {batch.map((b) => (
                <li
                  key={b.key}
                  className={cn(
                    "flex flex-col gap-2 rounded-lg border bg-card p-2 text-xs",
                    b.status === "error" && "border-destructive/40 bg-destructive/5",
                  )}
                >
                  <div className="relative aspect-[5/7] overflow-hidden rounded-md bg-muted">
                    {b.image ? (
                      <img
                        src={b.image}
                        alt={b.name ?? ""}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center p-2 text-center text-[10px] text-muted-foreground">
                        {b.setCode.toUpperCase()} #{b.number}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    {b.status === "ok" ? (
                      <>
                        <div className="truncate font-medium">{b.name}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {b.setCode.toUpperCase()} #{b.number}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="truncate font-medium text-destructive">#{b.number}</div>
                        <div className="truncate text-[10px] text-destructive/80" title={b.error}>
                          {b.error}
                        </div>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
