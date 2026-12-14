import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upsertScryfallCache = vi.fn(async (_args: unknown) => {});
const maybeSingle = vi.fn(async () => ({ data: null as { data: unknown } | null }));
const inFn = vi.fn(async () => ({ data: [] as Array<{ scryfall_id: string; data: unknown }> }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: () => maybeSingle() }),
        in: () => inFn(),
      }),
    }),
  },
}));
vi.mock("@/lib/scryfall-cache.functions", () => ({
  upsertScryfallCache: (args: unknown) => upsertScryfallCache(args as never),
}));

const { fetchBySetNumber, fetchByName, fetchById, refreshScryfallBatch, getCachedMany } =
  await import("./scryfall");

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

function notFound(): Response {
  return new Response("not found", { status: 404 });
}

const baseCard = {
  id: "abc-123",
  name: "Lightning Bolt",
  set: "lea",
  collector_number: "161",
  image_uris: { normal: "https://img/normal.jpg" },
};

beforeEach(() => {
  upsertScryfallCache.mockClear();
  maybeSingle.mockReset().mockResolvedValue({ data: null });
  inFn.mockReset().mockResolvedValue({ data: [] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchBySetNumber", () => {
  it("hits /cards/:set/:num and caches the result", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(baseCard));
    vi.stubGlobal("fetch", fetchMock);

    const card = await fetchBySetNumber("LEA", "161");
    expect(card).toEqual(baseCard);

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toBe("https://api.scryfall.com/cards/lea/161");
    expect(upsertScryfallCache).toHaveBeenCalledTimes(1);
  });

  it("appends a language segment when lang !== 'en'", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(baseCard));
    vi.stubGlobal("fetch", fetchMock);
    await fetchBySetNumber("LEA", "161", "ja");
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.scryfall.com/cards/lea/161/ja");
  });

  it("omits the language segment for 'en'", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(baseCard));
    vi.stubGlobal("fetch", fetchMock);
    await fetchBySetNumber("LEA", "161", "en");
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.scryfall.com/cards/lea/161");
  });

  it("URL-encodes the collector number", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(baseCard));
    vi.stubGlobal("fetch", fetchMock);
    await fetchBySetNumber("lea", "161★");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.scryfall.com/cards/lea/" + encodeURIComponent("161★"),
    );
  });

  it("throws when the response is not ok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(notFound()));
    await expect(fetchBySetNumber("LEA", "999")).rejects.toThrow(/not found/i);
    expect(upsertScryfallCache).not.toHaveBeenCalled();
  });
});

describe("fetchByName", () => {
  it("hits /cards/named with fuzzy and caches", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(baseCard));
    vi.stubGlobal("fetch", fetchMock);

    const card = await fetchByName("Lightning Bolt");
    expect(card).toEqual(baseCard);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.scryfall.com/cards/named?fuzzy=" + encodeURIComponent("Lightning Bolt"),
    );
    expect(upsertScryfallCache).toHaveBeenCalledTimes(1);
  });

  it("throws when not found", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(notFound()));
    await expect(fetchByName("Nope")).rejects.toThrow(/not found/i);
  });
});

describe("fetchById", () => {
  it("returns cached data without making a network call", async () => {
    maybeSingle.mockResolvedValueOnce({ data: { data: baseCard } });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const card = await fetchById("abc-123");
    expect(card).toEqual(baseCard);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(upsertScryfallCache).not.toHaveBeenCalled();
  });

  it("falls back to the network and caches the response", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(baseCard));
    vi.stubGlobal("fetch", fetchMock);

    const card = await fetchById("abc-123");
    expect(card).toEqual(baseCard);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.scryfall.com/cards/abc-123");
    expect(upsertScryfallCache).toHaveBeenCalledTimes(1);
  });

  it("throws when the network lookup fails", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(notFound()));
    await expect(fetchById("missing")).rejects.toThrow(/not found/i);
  });
});

describe("getCachedMany", () => {
  it("returns an empty object for an empty id list without querying", async () => {
    const out = await getCachedMany([]);
    expect(out).toEqual({});
    expect(inFn).not.toHaveBeenCalled();
  });

  it("maps cached rows to a record keyed by scryfall_id", async () => {
    inFn.mockResolvedValueOnce({
      data: [
        { scryfall_id: "a", data: { id: "a", name: "A" } },
        { scryfall_id: "b", data: { id: "b", name: "B" } },
      ],
    });
    const out = await getCachedMany(["a", "b"]);
    expect(Object.keys(out).sort()).toEqual(["a", "b"]);
    expect(out.a.name).toBe("A");
  });
});

describe("refreshScryfallBatch", () => {
  it("deduplicates ids and batches them in groups of 75", async () => {
    const ids = Array.from({ length: 80 }, (_, i) => `id-${i}`);
    ids.push("id-0", "id-1"); // duplicates

    const fetchMock = vi.fn().mockImplementation(async (_url, init: RequestInit) => {
      const body = JSON.parse(init.body as string) as { identifiers: Array<{ id: string }> };
      return jsonResponse({
        data: body.identifiers.map((x) => ({
          id: x.id,
          name: x.id,
          set: "lea",
          collector_number: "1",
        })),
        not_found: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const onProgress = vi.fn();
    const result = await refreshScryfallBatch(ids, onProgress);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.updated).toBe(80);
    expect(result.notFound).toBe(0);

    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body) as {
      identifiers: Array<{ id: string }>;
    };
    expect(firstBody.identifiers).toHaveLength(75);

    expect(onProgress).toHaveBeenCalledWith(75, 80);
    expect(onProgress).toHaveBeenLastCalledWith(80, 80);
  });

  it("aggregates not_found counts across batches", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        data: [{ id: "a", name: "A", set: "lea", collector_number: "1" }],
        not_found: [{ id: "x" }, { id: "y" }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const r = await refreshScryfallBatch(["a", "x", "y"]);
    expect(r.updated).toBe(1);
    expect(r.notFound).toBe(2);
  });

  it("throws when a batch request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 500 })));
    await expect(refreshScryfallBatch(["a"])).rejects.toThrow(/batch failed/i);
  });

  it("does not call upsert when a batch returns zero cards", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ data: [], not_found: [{ id: "x" }] })),
    );
    const r = await refreshScryfallBatch(["x"]);
    expect(r.updated).toBe(0);
    expect(r.notFound).toBe(1);
    expect(upsertScryfallCache).not.toHaveBeenCalled();
  });
});
