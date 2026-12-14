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
import { fetchById } from "@/lib/scryfall";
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
  const [warnings, setWarnings] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const effectiveDest = destId ?? selectedCollectionId ?? collections[0]?.id ?? null;

  const handleFile = async (file: File) => {
    const text = await file.text();
    const { rows, missingHeaders } = parseManaBoxCSV(text);
    if (rows.length === 0) {
      toast.error("No valid rows found. Need a 'Scryfall ID' column.");
      return;
    }
    setWarnings(missingHeaders.length ? [`Missing columns: ${missingHeaders.join(", ")}`] : []);
    setPreview(rows);
  };

  const runImport = async () => {
    if (!user || !preview || !effectiveDest) return;
    setBusy(true);
    try {
      const rows = merge ? groupManaBoxRows(preview) : preview;

      // Prefetch + cache Scryfall data (throttled inside fetchById)
      setProgress({ done: 0, total: rows.length });
      for (let i = 0; i < rows.length; i++) {
        try {
          await fetchById(rows[i].scryfall_id);
        } catch {
          /* keep going */
        }
        setProgress({ done: i + 1, total: rows.length });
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
        const { data: existing } = await supabase
          .from("cards")
          .select("id, quantity, scryfall_id, foil, condition, language")
          .eq("collection_id", effectiveDest);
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
          await supabase.from("cards").update({ quantity: u.quantity, name: u.name, set_name: u.set_name, rarity: u.rarity }).eq("id", u.id);
        }
        if (toInsert.length) {
          const { error } = await supabase.from("cards").insert(toInsert);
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
      setPreview(null);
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
        setOpen(o);
        if (!o) {
          setPreview(null);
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Import ManaBox CSV</DialogTitle>
          <DialogDescription>
            Drop in your ManaBox export. Each row is matched to Scryfall by ID and added to the
            selected collection.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            <Label className="text-xs">Destination collection</Label>
            <Select value={effectiveDest ?? undefined} onValueChange={setDestId}>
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
            <Switch id="merge" checked={merge} onCheckedChange={setMerge} />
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
          {!preview ? (
            <Button variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
              <Upload className="mr-2 h-3.5 w-3.5" /> Choose CSV file
            </Button>
          ) : (
            <div className="rounded-md border p-3 text-xs">
              <div className="font-medium">{preview.length} rows parsed</div>
              {warnings.map((w) => (
                <div key={w} className="mt-1 text-amber-500">
                  ⚠ {w}
                </div>
              ))}
              {progress && (
                <div className="mt-2 text-muted-foreground">
                  Fetching Scryfall data… {progress.done}/{progress.total}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={runImport} disabled={!preview || !effectiveDest || busy}>
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            Import{" "}
            {preview ? `${merge ? groupManaBoxRows(preview).length : preview.length} rows` : ""}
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
