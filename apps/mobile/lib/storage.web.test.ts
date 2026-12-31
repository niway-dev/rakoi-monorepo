import { afterEach, describe, expect, it, vi } from "vitest";

import { storage } from "./storage.web";

afterEach(() => vi.unstubAllGlobals());

describe("web storage", () => {
  it("reads and writes the browser's storage", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    });
    storage.set("theme", "dark");
    expect(storage.get("theme")).toBe("dark");
    expect(storage.get("other")).toBeNull();
  });

  it("keeps the app working when the browser blocks storage", () => {
    const refuse = () => {
      throw new Error("SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
    expect(storage.get("theme")).toBeNull();
    expect(() => storage.set("theme", "dark")).not.toThrow();
  });

  it("has nothing to read while the page renders on the server", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(storage.get("theme")).toBeNull();
  });
});
