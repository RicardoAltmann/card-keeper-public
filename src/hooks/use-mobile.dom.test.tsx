// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useIsMobile } from "./use-mobile";

type MqlListener = (e: MediaQueryListEvent) => void;

interface FakeMql {
  matches: boolean;
  media: string;
  addEventListener: (type: "change", cb: MqlListener) => void;
  removeEventListener: (type: "change", cb: MqlListener) => void;
  // legacy API some libs use:
  addListener: (cb: MqlListener) => void;
  removeListener: (cb: MqlListener) => void;
  onchange: null;
  dispatchEvent: () => boolean;
}

const listeners: MqlListener[] = [];

function setInnerWidth(w: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
}

beforeEach(() => {
  listeners.length = 0;
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((media: string): FakeMql => {
      return {
        matches: window.innerWidth < 768,
        media,
        addEventListener: (_, cb) => listeners.push(cb),
        removeEventListener: (_, cb) => {
          const i = listeners.indexOf(cb);
          if (i >= 0) listeners.splice(i, 1);
        },
        addListener: (cb) => listeners.push(cb),
        removeListener: (cb) => {
          const i = listeners.indexOf(cb);
          if (i >= 0) listeners.splice(i, 1);
        },
        onchange: null,
        dispatchEvent: () => true,
      };
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useIsMobile", () => {
  it("returns true when innerWidth is below 768", () => {
    setInnerWidth(500);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  it("returns false when innerWidth is 768 or above", () => {
    setInnerWidth(1024);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it("reacts to media-query change events", () => {
    setInnerWidth(1024);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    act(() => {
      setInnerWidth(500);
      for (const cb of listeners) cb({} as MediaQueryListEvent);
    });
    expect(result.current).toBe(true);
  });

  it("removes its listener on unmount", () => {
    setInnerWidth(500);
    const { unmount } = renderHook(() => useIsMobile());
    expect(listeners.length).toBeGreaterThan(0);
    unmount();
    expect(listeners.length).toBe(0);
  });
});
