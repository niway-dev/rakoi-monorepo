import { describe, expect, it } from "vitest";

import { resolveLocale } from "./locale-preference";

describe("resolveLocale", () => {
  it("lets a stored choice win over the phone's language", () => {
    expect(resolveLocale("en", "es-PE")).toBe("en");
    expect(resolveLocale("es", "en-US")).toBe("es");
  });

  it("uses English when the phone speaks English", () => {
    expect(resolveLocale(null, "en")).toBe("en");
    expect(resolveLocale(null, "en-US")).toBe("en");
    expect(resolveLocale(null, "EN-gb")).toBe("en");
  });

  it("falls back to Spanish for anything else", () => {
    expect(resolveLocale(null, "es-PE")).toBe("es");
    expect(resolveLocale(null, "fr-FR")).toBe("es");
    expect(resolveLocale(null, undefined)).toBe("es");
    expect(resolveLocale("pt", "es-PE")).toBe("es");
  });
});
