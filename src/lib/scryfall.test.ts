import { describe, expect, it, vi } from "vitest";

// scryfall.ts pulls in the Supabase client at import time. Stub those modules
// so the pure helpers (cardImage, cardPriceUSD) can be tested in isolation.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
  },
}));
vi.mock("@/lib/scryfall-cache.functions", () => ({
  upsertScryfallCache: async () => {},
}));

const mod = await import("./scryfall");
const { cardImage, cardPriceUSD } = mod;
type ScryfallCard = import("./scryfall").ScryfallCard;

function makeCard(over: Partial<ScryfallCard> = {}): ScryfallCard {
  return { id: "x", name: "Card", set: "lea", collector_number: "1", ...over };
}

describe("cardImage", () => {
  it("returns null for null/undefined cards", () => {
    expect(cardImage(null)).toBeNull();
    expect(cardImage(undefined)).toBeNull();
  });

  it("returns null for cards with no image data", () => {
    expect(cardImage(makeCard())).toBeNull();
  });

  it("prefers image_uris.normal", () => {
    expect(
      cardImage(
        makeCard({
          image_uris: { normal: "N", large: "L" },
          card_faces: [{ image_uris: { normal: "FN" } }],
        }),
      ),
    ).toBe("N");
  });

  it("falls back to image_uris.large when normal is missing", () => {
    expect(cardImage(makeCard({ image_uris: { large: "L" } }))).toBe("L");
  });

  it("falls back to the first card face when image_uris is empty", () => {
    expect(cardImage(makeCard({ card_faces: [{ image_uris: { normal: "FN" } }] }))).toBe("FN");
  });
});

describe("cardPriceUSD", () => {
  it("returns 0 for null/undefined cards", () => {
    expect(cardPriceUSD(null)).toBe(0);
    expect(cardPriceUSD(undefined)).toBe(0);
  });

  it("returns 0 when prices block is missing", () => {
    expect(cardPriceUSD(makeCard())).toBe(0);
  });

  it("returns the non-foil price by default", () => {
    expect(cardPriceUSD(makeCard({ prices: { usd: "1.50", usd_foil: "9.99" } }))).toBe(1.5);
  });

  it("returns the foil price when foil=true", () => {
    expect(cardPriceUSD(makeCard({ prices: { usd: "1.50", usd_foil: "9.99" } }), true)).toBe(9.99);
  });

  it("treats any FoilKind string other than 'normal' as foil", () => {
    const c = makeCard({ prices: { usd: "1.50", usd_foil: "9.99" } });
    expect(cardPriceUSD(c, "normal")).toBe(1.5);
    expect(cardPriceUSD(c, "foil")).toBe(9.99);
    expect(cardPriceUSD(c, "etched")).toBe(9.99);
  });

  it("returns 0 when the requested price is null", () => {
    expect(cardPriceUSD(makeCard({ prices: { usd: null, usd_foil: null } }))).toBe(0);
  });
});
