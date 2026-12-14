import { useMemo } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import type { Card } from "@/lib/queries";
import type { ScryfallCard } from "@/lib/scryfall";

export type ColorMode = "any" | "all" | "exact";
export type Filters = {
  colors: string[]; // W U B R G or ["C"]
  colorMode: ColorMode;
  sets: string[];
  rarities: string[];
  finishes: string[];
  conditions: string[];
};

export const EMPTY_FILTERS: Filters = {
  colors: [], colorMode: "exact", sets: [], rarities: [], finishes: [], conditions: [],
};

const MTG = [
  { id: "W", cls: "bg-mtg-w text-black" },
  { id: "U", cls: "bg-mtg-u text-white" },
  { id: "B", cls: "bg-mtg-b text-white" },
  { id: "R", cls: "bg-mtg-r text-white" },
  { id: "G", cls: "bg-mtg-g text-white" },
];
const RARITIES = ["common", "uncommon", "rare", "mythic"];
const FINISHES = ["normal", "foil", "etched"];
const CONDITIONS = ["mint", "near_mint", "lightly_played", "moderately_played", "heavily_played", "damaged"];
const COND_LABEL: Record<string, string> = {
  mint: "Mint", near_mint: "NM", lightly_played: "LP",
  moderately_played: "MP", heavily_played: "HP", damaged: "DMG",
};

export function applyFilters(
  cards: Card[],
  scry: Record<string, ScryfallCard>,
  f: Filters,
): Card[] {
  return cards.filter((c) => {
    if (f.finishes.length && !f.finishes.includes(c.foil)) return false;
    if (f.conditions.length && !f.conditions.includes(c.condition)) return false;
    if (f.rarities.length && !f.rarities.includes(c.rarity)) return false;
    if (f.sets.length && !f.sets.includes(c.set_code)) return false;
    if (f.colors.length) {
      const colors = scry[c.scryfall_id]?.colors ?? [];
      if (f.colors.includes("C")) {
        if (colors.length !== 0) return false;
      } else if (f.colorMode === "any") {
        if (!f.colors.some((x) => colors.includes(x))) return false;
      } else if (f.colorMode === "all") {
        if (!f.colors.every((x) => colors.includes(x))) return false;
      } else if (f.colorMode === "exact") {
        if (colors.length !== f.colors.length || !f.colors.every((x) => colors.includes(x))) return false;
      }
    }
    return true;
  });
}

export function filtersActive(f: Filters): number {
  return (
    (f.colors.length ? 1 : 0) +
    (f.sets.length ? 1 : 0) +
    (f.rarities.length ? 1 : 0) +
    (f.finishes.length ? 1 : 0) +
    (f.conditions.length ? 1 : 0)
  );
}

export function FilterBar({
  filters, onChange, cards,
}: {
  filters: Filters; onChange: (f: Filters) => void; cards: Card[];
}) {
  const setField = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...filters, [k]: v });

  const toggleColor = (color: string) => {
    if (color === "C") {
      setField("colors", filters.colors.includes("C") ? [] : ["C"]);
      return;
    }
    const withoutC = filters.colors.filter((c) => c !== "C");
    setField("colors", withoutC.includes(color) ? withoutC.filter((c) => c !== color) : [...withoutC, color]);
  };

  const toggleIn = (k: "rarities" | "finishes" | "conditions" | "sets", v: string) => {
    const cur = filters[k];
    setField(k, cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
  };

  const setOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cards) if (!map.has(c.set_code)) map.set(c.set_code, c.set_name ?? c.set_code.toUpperCase());
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [cards]);

  const active = filtersActive(filters);
  const cActive = filters.colors.includes("C");

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b bg-card/40 px-4 py-2">
      {/* Colors */}
      <div className="flex items-center gap-1">
        {MTG.map((c) => {
          const on = filters.colors.includes(c.id);
          return (
            <button
              key={c.id}
              onClick={() => toggleColor(c.id)}
              disabled={cActive}
              className={cn(
                "h-6 w-6 rounded-full border text-[10px] font-bold tabular-nums shadow-sm transition",
                on ? c.cls : "bg-background text-muted-foreground hover:bg-muted",
                cActive && "opacity-30",
              )}
              title={c.id}
            >
              {c.id}
            </button>
          );
        })}
        <span className="mx-0.5 h-4 w-px bg-border" />
        <button
          onClick={() => toggleColor("C")}
          className={cn(
            "h-6 rounded-full border px-2 text-[10px] font-bold transition",
            cActive ? "bg-mtg-c text-black" : "bg-background text-muted-foreground hover:bg-muted",
          )}
          title="Colorless"
        >
          C
        </button>
        {!cActive && filters.colors.length > 1 && (
          <div className="ml-1 inline-flex overflow-hidden rounded-md border text-[10px]">
            {(["any", "all", "exact"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setField("colorMode", m)}
                className={cn(
                  "px-1.5 py-0.5 capitalize",
                  filters.colorMode === m ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      <Divider />

      {/* Set multi-select */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[11px]">
            Sets {filters.sets.length > 0 && <span className="rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground">{filters.sets.length}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-0" align="start">
          <Command>
            <CommandInput placeholder="Search sets…" className="h-8 text-xs" />
            <CommandList className="max-h-72">
              <CommandEmpty>No sets.</CommandEmpty>
              <CommandGroup>
                {setOptions.map(([code, name]) => {
                  const on = filters.sets.includes(code);
                  return (
                    <CommandItem key={code} onSelect={() => toggleIn("sets", code)} className="text-xs">
                      <span className={cn("mr-2 h-3 w-3 rounded-sm border", on && "bg-primary")} />
                      <span className="flex-1 truncate">{name}</span>
                      <span className="ml-2 text-[10px] uppercase text-muted-foreground">{code}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      <Divider />

      {/* Rarity */}
      <div className="flex items-center gap-1">
        {RARITIES.map((r) => (
          <Chip key={r} active={filters.rarities.includes(r)} onClick={() => toggleIn("rarities", r)}>
            {r}
          </Chip>
        ))}
      </div>

      <Divider />

      {/* Finish */}
      <div className="flex items-center gap-1">
        {FINISHES.map((f) => (
          <Chip key={f} active={filters.finishes.includes(f)} onClick={() => toggleIn("finishes", f)}>
            {f}
          </Chip>
        ))}
      </div>

      <Divider />

      {/* Condition */}
      <div className="flex items-center gap-1">
        {CONDITIONS.map((c) => (
          <Chip key={c} active={filters.conditions.includes(c)} onClick={() => toggleIn("conditions", c)}>
            {COND_LABEL[c]}
          </Chip>
        ))}
      </div>

      {active > 0 && (
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-7 gap-1 text-[11px] text-muted-foreground"
          onClick={() => onChange(EMPTY_FILTERS)}
        >
          <X className="h-3 w-3" /> Clear
        </Button>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-6 rounded-md border px-2 text-[10px] font-medium capitalize transition",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="hidden h-5 w-px bg-border md:inline-block" />;
}
