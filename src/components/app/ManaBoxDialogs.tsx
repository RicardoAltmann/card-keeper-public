import { useRef, useState } from "react";
import { Upload, Loader2, Download } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchById, fetchBySetNumber, fetchPrintingsBatch, ScryfallNotFound } from "@/lib/scryfall";
import { isMoxfieldCSV, parseMoxfieldCSV, resolveMoxfieldCSV } from "@/lib/moxfield";
import { MOX_TEXT_CONDITIONS, MOX_TEXT_FINISHES, parseMoxfieldText } from "@/lib/moxfield-text";
import { LANGUAGES } from "@/lib/quick-entry";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { useAppState } from "@/components/app/AppState";
import { useCollections, useAllCards, useInvalidateCards, type Card } from "@/lib/queries";
import { parseManaBoxCSV, groupManaBoxRows, toManaBoxCSV, type ManaBoxRow } from "@/lib/manabox";
import { download } from "@/lib/exporters";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function ImportManaBoxDialog({
  open: openProp,
  onOpenChange,
  trigger,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
} = {}) {
  const { user } = useAuth();
  const { selectedCollectionId } = useAppState();
  const { data: collections = [] } = useCollections();
  const invalidate = useInvalidateCards();

  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : internalOpen;
  const setOpen = (o: boolean) => {
    if (!isControlled) setInternalOpen(o);
    onOpenChange?.(o);
  };
  const [merge, setMerge] = useState(true);
  const [destId, setDestId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [preview, setPreview] = useState<ManaBoxRow[] | null>(null);
  const [moxfield, setMoxfield] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [language, setLanguage] = useState("");
  const [condition, setCondition] = useState<ManaBoxRow["condition"] | "">("");
  const [finish, setFinish] = useState<ManaBoxRow["foil"] | "">("");
  const [resolving, setResolving] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const effectiveDest = destId ?? selectedCollectionId ?? collections[0]?.id ?? null;

  const resolveEntries = (parsed: ReturnType<typeof parseMoxfieldCSV>) => {
    return resolveMoxfieldCSV(parsed, {
      batch: fetchPrintingsBatch,
      localized: async (set, number, language) => {
        try {
          return await fetchBySetNumber(set, number, language);
        } catch (error) {
          if (error instanceof ScryfallNotFound) return null;
          throw error;
        }
      },
    });
  };

  const resetPreview = () => { setPreview(null); setWarnings([]); };

  const checkPaste = async () => {
    if (paste === null || !paste.trim() || !language || !condition || resolving || busy) return;
    resetPreview();
    setMoxfield(true);
    setResolving(true);
    try {
      if (paste.length > 250_000) throw new Error("Pasted text is too long; split the list and try again.");
      const result = await resolveEntries(parseMoxfieldText(paste, { language, condition, finish }));
      setPreview(result.rows);
      setWarnings(result.warnings);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not check printings.");
    } finally {
      setResolving(false);
    }
  };

  const handleFile = async (file: File) => {
    if (busy || resolving) return;
    setResolving(true);
    setPaste(null);
    resetPreview();
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("CSV files must be 5 MB or smaller.");
      const text = await file.text();
      const mox = isMoxfieldCSV(text);
      setMoxfield(mox);
      if (mox) {
        const result = await resolveEntries(parseMoxfieldCSV(text));
        setPreview(result.rows);
        setWarnings(result.warnings);
      } else {
        const { rows, missingHeaders } = parseManaBoxCSV(text);
        if (rows.length === 0) throw new Error("No valid rows found. Choose a ManaBox or Moxfield collection CSV.");
        setWarnings(missingHeaders.length ? [`Missing columns: ${missingHeaders.join(", ")}`] : []);
        setPreview(rows);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the CSV");
    } finally {
      setResolving(false);
    }
  };

  const runImport = async () => {
    if (!user || !preview || !effectiveDest) return;
    setBusy(true);
    try {
      const rows = merge ? groupManaBoxRows(preview) : preview;

      // Prefetch + cache Scryfall data (throttled inside fetchById)
      if (!moxfield) {
        setProgress({ done: 0, total: rows.length });
        for (let i = 0; i < rows.length; i++) {
          try {
            await fetchById(rows[i].scryfall_id);
          } catch {
            /* keep going */
          }
          setProgress({ done: i + 1, total: rows.length });
        }
      }

      // Build rows. If merging, also merge with existing identical rows in DB.
      const inserts = rows.map((r) => ({
        user_id: user.id,
        collection_id: effectiveDest,
        name: r.name,
        set_code: r.set_code,
        set_name: r.set_name,
        collector_number: r.collector_number,
        scryfall_id: r.scryfall_id,
        quantity: r.quantity,
        foil: r.foil,
        rarity: r.rarity,
        condition: r.condition,
        language: r.language,
        manabox_id: r.manabox_id,
        misprint: r.misprint,
        altered: r.altered,
      }));

      if (merge) {
        // Pull existing matches once, then upsert in JS
        const existing: { id: string; quantity: number; scryfall_id: string; foil: string; condition: string; language: string }[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase.from("cards")
            .select("id, quantity, scryfall_id, foil, condition, language")
            .eq("collection_id", effectiveDest).order("id").range(offset, offset + 499);
          if (error) throw error;
          existing.push(...(data ?? []));
          if (!data || data.length < 500) break;
        }
        const key = (r: {
          scryfall_id: string;
          foil: string;
          condition: string;
          language: string;
        }) => [r.scryfall_id, r.foil, r.condition, r.language].join("|");
        const existingMap = new Map((existing ?? []).map((e) => [key(e), e]));

        const toUpdate: { id: string; quantity: number; name: string; set_name: string; rarity: string }[] = [];
        const toInsert: typeof inserts = [];
        for (const ins of inserts) {
          const hit = existingMap.get(key(ins));
          if (hit) toUpdate.push({ id: hit.id, quantity: hit.quantity + ins.quantity, name: ins.name, set_name: ins.set_name, rarity: ins.rarity });
          else toInsert.push(ins);
        }

        for (const u of toUpdate) {
          const { error } = await supabase.from("cards").update({ quantity: u.quantity, name: u.name, set_name: u.set_name, rarity: u.rarity }).eq("id", u.id);
          if (error) throw error;
        }
        for (let i = 0; i < toInsert.length; i += 500) {
          const { error } = await supabase.from("cards").insert(toInsert.slice(i, i + 500));
          if (error) throw error;
        }
        toast.success(
          `Imported ${rows.length} rows (${toUpdate.length} merged, ${toInsert.length} new).`,
        );
      } else {
        // Insert in chunks of 500
        const chunkSize = 500;
        for (let i = 0; i < inserts.length; i += chunkSize) {
          const { error } = await supabase.from("cards").insert(inserts.slice(i, i + chunkSize));
          if (error) throw error;
        }
        toast.success(`Inserted ${rows.length} rows.`);
      }

      invalidate();
      setOpen(false);
      resetPreview();
      setPaste(null);
      setProgress(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && (resolving || busy)) return;
        setOpen(o);
        if (!o) {
          resetPreview();
          setPaste(null);
          setProgress(null);
        }
      }}
    >
      {trigger !== undefined ? (
        trigger ? (
          <DialogTrigger asChild>{trigger}</DialogTrigger>
        ) : null
      ) : (
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs">
            <Upload className="h-3.5 w-3.5" /> Import
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import a collection</DialogTitle>
          <DialogDescription>
            Choose a ManaBox or Moxfield CSV, or paste an exact deck list from Moxfield. Review the cards before adding them.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            <Label className="text-xs">Destination collection</Label>
            <Select value={effectiveDest ?? undefined} onValueChange={setDestId} disabled={busy || resolving}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select…" />
              </SelectTrigger>
              <SelectContent>
                {collections.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-md border p-2.5">
            <div>
              <Label htmlFor="merge" className="text-xs font-medium">
                Merge identical rows
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Sum quantities when scryfall id, finish, condition, and language match.
              </p>
            </div>
            <Switch id="merge" checked={merge} onCheckedChange={setMerge} disabled={busy || resolving} />
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              if (fileRef.current) fileRef.current.value = "";
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy || resolving} onClick={() => fileRef.current?.click()}>
              <Upload className="mr-2 h-3.5 w-3.5" /> Choose CSV file
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={busy || resolving} onClick={() => {
              if (paste === null) { resetPreview(); setPaste(""); }
            }}>Paste from Moxfield</Button>
          </div>
          {paste !== null && <div className="space-y-2">
            <Label htmlFor="moxfield-paste">Text from Copy for Moxfield</Label>
            <p className="text-xs text-muted-foreground">In Moxfield: More → Download / Export → Copy for Moxfield.</p>
            <Textarea id="moxfield-paste" value={paste} disabled={busy || resolving}
              placeholder="1 Card Name (SET) 123" onChange={(e) => { resetPreview(); setPaste(e.target.value); }} />
            <p className="text-xs text-muted-foreground">Choose values only if they apply to your list. For mixed languages or conditions, paste those groups separately.</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="space-y-1">Language
                <select className="w-full rounded border bg-background p-1" disabled={busy || resolving}
                  value={language} onChange={(e) => { resetPreview(); setLanguage(e.target.value); }}>
                  <option value="">Choose…</option>
                  {LANGUAGES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="space-y-1">Condition
                <select className="w-full rounded border bg-background p-1" disabled={busy || resolving}
                  value={condition} onChange={(e) => { resetPreview(); setCondition(e.target.value as typeof condition); }}>
                  <option value="">Choose…</option>
                  {Object.entries(MOX_TEXT_CONDITIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="space-y-1">Unmarked finish
                <select className="w-full rounded border bg-background p-1" disabled={busy || resolving}
                  value={finish} onChange={(e) => { resetPreview(); setFinish(e.target.value as typeof finish); }}>
                  <option value="">Skip unmarked</option>
                  {Object.entries(MOX_TEXT_FINISHES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </div>
            <Button type="button" variant="secondary" disabled={!paste.trim() || !language || !condition || busy || resolving}
              onClick={checkPaste}>Check printings</Button>
          </div>}
          {resolving ? (
            <p role="status">Checking exact printings with Scryfall…</p>
          ) : preview ? (
            <div className="rounded-md border p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-medium">{preview.length} ready · {moxfield ? "Moxfield" : "ManaBox"}</div>
              </div>
              <ul className="max-h-36 space-y-1 overflow-auto">
                {preview.slice(0, 50).map((card, i) => (
                  <li key={i}>{card.quantity} × {card.name} ({card.set_code.toUpperCase()} #{card.collector_number}) · {card.language.toUpperCase()} · {card.foil} · {card.condition.replaceAll("_", " ")}</li>
                ))}
              </ul>
              {preview.length > 50 && <p className="text-muted-foreground">Showing the first 50 matched rows.</p>}
              {warnings.length > 0 && <ul className="mt-2 max-h-36 space-y-1 overflow-auto text-muted-foreground">
                {warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>}
              {progress && (
                <div className="mt-2 text-muted-foreground">
                  Fetching Scryfall data… {progress.done}/{progress.total}
                </div>
              )}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy || resolving}>
            Cancel
          </Button>
          <Button onClick={runImport} disabled={!preview?.length || !effectiveDest || busy || resolving}>
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            {moxfield && warnings.length > 0 ? "Import only matched rows" : "Import"}
            {preview?.length ? ` · ${merge ? groupManaBoxRows(preview).length : preview.length} rows` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ExportManaBoxButton() {
  const { data } = useAllCards();
  const [busy, setBusy] = useState(false);

  const handle = () => {
    if (!data) return;
    setBusy(true);
    try {
      const rows = data.cards.map((c: Card) => {
        const s = data.scryfall[c.scryfall_id];
        return {
          name: c.name || s?.name || "",
          set_code: c.set_code,
          set_name: c.set_name || s?.set_name || "",
          collector_number: c.collector_number,
          foil: c.foil,
          rarity: c.rarity || s?.rarity || "",
          quantity: c.quantity,
          manabox_id: c.manabox_id,
          scryfall_id: c.scryfall_id,
          purchase_price: null,
          misprint: c.misprint,
          altered: c.altered,
          condition: c.condition,
          language: c.language,
          purchase_price_currency: null,
        };
      });
      download(
        `spellbook-manabox-${new Date().toISOString().slice(0, 10)}.csv`,
        toManaBoxCSV(rows),
        "text/csv",
      );
      toast.success(`Exported ${rows.length} rows.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-8 gap-1.5 text-xs"
      onClick={handle}
      disabled={busy || !data}
    >
      <Download className="h-3.5 w-3.5" /> Export
    </Button>
  );
}
