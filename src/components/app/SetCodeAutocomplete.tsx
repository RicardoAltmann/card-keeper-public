import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { fetchAllSets, type ScryfallSet } from "@/lib/scryfall";

type Props = {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  maxLength?: number;
  ariaLabel?: string;
};

export function SetCodeAutocomplete({
  value,
  onChange,
  placeholder = "LEA",
  className,
  inputClassName,
  maxLength = 6,
  ariaLabel,
}: Props) {
  const [sets, setSets] = useState<ScryfallSet[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAllSets()
      .then((s) => { if (alive) setSets(s); })
      .catch(() => { /* noop */ });
    return () => { alive = false; };
  }, []);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const q = value.trim().toLowerCase();
  const suggestions = useMemo(() => {
    if (!sets.length) return [];
    const base = sets.filter((s) => !s.digital);
    if (!q) {
      // Show most recent paper sets
      return [...base]
        .sort((a, b) => (b.released_at ?? "").localeCompare(a.released_at ?? ""))
        .slice(0, 8);
    }
    const scored = base
      .map((s) => {
        const code = s.code.toLowerCase();
        const name = s.name.toLowerCase();
        let score = -1;
        if (code === q) score = 100;
        else if (code.startsWith(q)) score = 90;
        else if (name.startsWith(q)) score = 70;
        else if (name.includes(q)) score = 50;
        else if (code.includes(q)) score = 40;
        return { s, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (b.s.released_at ?? "").localeCompare(a.s.released_at ?? ""))
      .slice(0, 8)
      .map((x) => x.s);
    return scored;
  }, [sets, q]);

  useEffect(() => { setActive(0); }, [q, open]);

  const pick = (s: ScryfallSet) => {
    onChange(s.code.toUpperCase());
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className={cn("relative", className)}>
      <Input
        placeholder={placeholder}
        value={value}
        onChange={(e) => { onChange(e.target.value.toUpperCase()); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            setOpen(true);
            return;
          }
          if (!open || suggestions.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % suggestions.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a - 1 + suggestions.length) % suggestions.length);
          } else if (e.key === "Enter") {
            const s = suggestions[active];
            if (s && s.code.toLowerCase() !== q) {
              e.preventDefault();
              pick(s);
            }
          } else if (e.key === "Escape") {
            setOpen(false);
          } else if (e.key === "Tab") {
            const s = suggestions[active];
            if (s) pick(s);
          }
        }}
        className={cn("uppercase tabular-nums", inputClassName)}
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={maxLength}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-label={ariaLabel}
      />
      {open && suggestions.length > 0 && (
        <ul
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 max-h-72 min-w-[14rem] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
          role="listbox"
        >
          {suggestions.map((s, i) => (
            <li key={s.code} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); pick(s); }}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs",
                  i === active ? "bg-accent text-accent-foreground" : "hover:bg-accent/60",
                )}
              >
                {s.icon_svg_uri ? (
                  <img src={s.icon_svg_uri} alt="" className="h-4 w-4 shrink-0 opacity-80 dark:invert" />
                ) : (
                  <span className="h-4 w-4 shrink-0" />
                )}
                <span className="w-12 shrink-0 font-mono text-[10px] font-semibold uppercase tabular-nums text-muted-foreground">
                  {s.code.toUpperCase()}
                </span>
                <span className="flex-1 truncate">{s.name}</span>
                {s.released_at && (
                  <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                    {s.released_at.slice(0, 4)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
