import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useAllCards, useDailyActivity, type Card } from "@/lib/queries";
import { cardImage, type ScryfallCard } from "@/lib/scryfall";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/activity")({
  component: ActivityPage,
  head: () => ({ meta: [{ title: "Activity — Spellbook" }] }),
});

function ActivityPage() {
  const { session, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => { if (!loading && !session) nav({ to: "/login" }); }, [session, loading, nav]);

  const { data: activity, isLoading: actLoading } = useDailyActivity();
  const { data: all, isLoading: cardsLoading } = useAllCards();

  const byDay = useMemo(() => {
    const map = new Map<string, Card[]>();
    for (const c of all?.cards ?? []) {
      const day = c.added_at.slice(0, 10);
      const arr = map.get(day) ?? [];
      arr.push(c);
      map.set(day, arr);
    }
    return map;
  }, [all]);

  if (loading || !session) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading…</div>;
  }

  const rows = activity ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-12 items-center gap-2 border-b bg-card px-3">
        <Link to="/app">
          <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
        </Link>
        <h1 className="text-sm font-semibold tracking-tight">Activity — last 90 days</h1>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 p-6">
        {actLoading || cardsLoading ? (
          <div className="flex h-40 items-center justify-center text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
            No cards added in the last 90 days.
          </div>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <DayRow
                key={row.day}
                day={row.day}
                unique={row.unique_added}
                total={row.cards_added}
                cards={byDay.get(row.day) ?? []}
                scry={all?.scryfall ?? {}}
              />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

function DayRow({
  day, unique, total, cards, scry,
}: {
  day: string; unique: number; total: number;
  cards: Card[]; scry: Record<string, ScryfallCard>;
}) {
  const date = new Date(day + "T00:00:00");
  const label = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const thumbs = cards.slice(0, 5);
  const more = Math.max(0, cards.length - thumbs.length);

  return (
    <li>
      <Link
        to="/app"
        search={{ day }}
        className="group flex items-center gap-4 rounded-lg border bg-card p-3 hover:bg-accent"
      >
        <div className="min-w-32 flex-shrink-0">
          <div className="text-sm font-semibold">{label}</div>
          <div className="text-[11px] text-muted-foreground">
            {unique} unique · {total} card{total === 1 ? "" : "s"}
          </div>
        </div>
        <div className="flex flex-1 items-center gap-1.5 overflow-hidden">
          {thumbs.map((c) => {
            const img = cardImage(scry[c.scryfall_id]);
            return img ? (
              <img
                key={c.id}
                src={img}
                alt=""
                loading="lazy"
                className="h-14 w-10 flex-shrink-0 rounded object-cover shadow-sm"
              />
            ) : (
              <div key={c.id} className="flex h-14 w-10 flex-shrink-0 items-center justify-center rounded bg-muted text-[8px] text-muted-foreground">
                {c.set_code.toUpperCase()}
              </div>
            );
          })}
          {more > 0 && (
            <span className="ml-1 text-[11px] font-medium text-muted-foreground group-hover:text-foreground">
              +{more} more
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}
