import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useViewport, VIEWPORTS } from "../use-viewport";

type Listener = (event: { matches: boolean }) => void;

function installMatchMedia(initialMatches: boolean) {
  const listeners = new Set<Listener>();
  const mql = {
    matches: initialMatches,
    media: "(min-width: 768px)",
    onchange: null,
    addEventListener: (_: "change", l: Listener) => listeners.add(l),
    removeEventListener: (_: "change", l: Listener) => listeners.delete(l),
    addListener: (l: Listener) => listeners.add(l),
    removeListener: (l: Listener) => listeners.delete(l),
    dispatchEvent: () => true,
  };
  vi.stubGlobal("matchMedia", () => mql);
  return {
    fireChange(matches: boolean) {
      mql.matches = matches;
      for (const l of listeners) l({ matches });
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("VIEWPORTS", () => {
  it("exposes mobile=0 and desktop=768 as min-width thresholds", () => {
    expect(VIEWPORTS).toEqual({ mobile: 0, desktop: 768 });
  });
});

describe("useViewport", () => {
  it("returns 'desktop' once mounted when matchMedia matches min-width 768", () => {
    installMatchMedia(true);
    const { result } = renderHook(() => useViewport());
    expect(result.current).toBe("desktop");
  });

  it("returns 'mobile' once mounted when matchMedia does not match", () => {
    installMatchMedia(false);
    const { result } = renderHook(() => useViewport());
    expect(result.current).toBe("mobile");
  });

  it("updates when the media query changes after mount", () => {
    const { fireChange } = installMatchMedia(false);
    const { result } = renderHook(() => useViewport());
    expect(result.current).toBe("mobile");
    act(() => fireChange(true));
    expect(result.current).toBe("desktop");
  });
});
