import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cn, timeAgo } from "./utils";

describe("cn", () => {
  it("joins multiple class strings", () => {
    expect(cn("a", "b", "c")).toBe("a b c");
  });

  it("filters falsy values", () => {
    expect(cn("a", null, undefined, false, "b")).toBe("a b");
  });

  it("merges conflicting tailwind classes (last wins)", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(cn("text-sm text-lg")).toBe("text-lg");
  });

  it("supports conditional object syntax from clsx", () => {
    expect(cn({ "is-active": true, "is-hidden": false })).toBe("is-active");
  });

  it("returns empty string for no args", () => {
    expect(cn()).toBe("");
  });
});

describe("timeAgo", () => {
  const NOW = new Date("2026-01-15T12:00:00Z").getTime();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns "—" for null', () => {
    expect(timeAgo(null)).toBe("—");
  });

  it('returns "—" for undefined', () => {
    expect(timeAgo(undefined)).toBe("—");
  });

  it('returns "—" for empty string', () => {
    expect(timeAgo("")).toBe("—");
  });

  it('returns "—" for invalid date strings', () => {
    expect(timeAgo("not-a-date")).toBe("—");
  });

  it("clamps very recent dates to a minimum of 1 second", () => {
    expect(timeAgo(new Date(NOW).toISOString())).toBe("1s ago");
    expect(timeAgo(new Date(NOW + 5_000).toISOString())).toBe("1s ago");
  });

  it("returns seconds for < 1 minute", () => {
    expect(timeAgo(new Date(NOW - 30_000).toISOString())).toBe("30s ago");
  });

  it("returns minutes for < 1 hour", () => {
    expect(timeAgo(new Date(NOW - 5 * 60_000).toISOString())).toBe("5m ago");
    expect(timeAgo(new Date(NOW - 59 * 60_000).toISOString())).toBe("59m ago");
  });

  it("returns hours for < 1 day", () => {
    expect(timeAgo(new Date(NOW - 3 * 3_600_000).toISOString())).toBe("3h ago");
  });

  it("returns days for < 30 days", () => {
    expect(timeAgo(new Date(NOW - 2 * 86_400_000).toISOString())).toBe("2d ago");
  });

  it("returns months for < 12 months", () => {
    expect(timeAgo(new Date(NOW - 60 * 86_400_000).toISOString())).toBe("2mo ago");
  });

  it("returns years for >= 12 months", () => {
    expect(timeAgo(new Date(NOW - 400 * 86_400_000).toISOString())).toBe("1y ago");
    expect(timeAgo(new Date(NOW - 800 * 86_400_000).toISOString())).toBe("2y ago");
  });
});
