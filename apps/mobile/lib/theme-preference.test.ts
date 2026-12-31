import { describe, expect, it } from "vitest";

import { parseThemePreference, resolveScheme } from "./theme-preference";

describe("parseThemePreference", () => {
  it("reads a stored choice", () => {
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("light")).toBe("light");
  });

  it("follows the system when nothing valid is stored", () => {
    expect(parseThemePreference(null)).toBe("system");
    expect(parseThemePreference("purple")).toBe("system");
  });
});

describe("resolveScheme", () => {
  it("lets the user's choice win over the system", () => {
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });

  it("uses the system scheme, light when it is unknown", () => {
    expect(resolveScheme("system", "dark")).toBe("dark");
    expect(resolveScheme("system", "unspecified")).toBe("light");
    expect(resolveScheme("system", null)).toBe("light");
  });
});
