import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useViewMode } from "../use-view-mode";

describe("useViewMode", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to detailed when nothing is stored", () => {
    const { result } = renderHook(() => useViewMode("g1"));
    expect(result.current[0]).toBe("detailed");
  });

  it("hydrates from localStorage", () => {
    window.localStorage.setItem("rakoi:settlements-view:g1", "optimized");
    const { result } = renderHook(() => useViewMode("g1"));
    expect(result.current[0]).toBe("optimized");
  });

  it("persists changes to localStorage", () => {
    const { result } = renderHook(() => useViewMode("g1"));
    act(() => result.current[1]("optimized"));
    expect(window.localStorage.getItem("rakoi:settlements-view:g1")).toBe("optimized");
    expect(result.current[0]).toBe("optimized");
  });

  it("uses different keys per group", () => {
    window.localStorage.setItem("rakoi:settlements-view:g1", "optimized");
    const { result: r1 } = renderHook(() => useViewMode("g1"));
    const { result: r2 } = renderHook(() => useViewMode("g2"));
    expect(r1.current[0]).toBe("optimized");
    expect(r2.current[0]).toBe("detailed");
  });
});
