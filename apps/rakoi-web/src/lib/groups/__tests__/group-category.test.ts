import { describe, it, expect } from "vitest";
import { getCategoryIcon, CATEGORY_ICONS } from "../group-category";

describe("getCategoryIcon", () => {
  it("returns the icon entry for a known category", () => {
    expect(getCategoryIcon("travel")).toBe(CATEGORY_ICONS.travel);
  });

  it("falls back to 'other' when category is unknown", () => {
    expect(getCategoryIcon("not-a-real-category")).toBe(CATEGORY_ICONS.other);
  });

  it("falls back to 'other' when category is empty", () => {
    expect(getCategoryIcon("")).toBe(CATEGORY_ICONS.other);
  });

  it("each entry exposes both emoji and bg classes", () => {
    for (const key of Object.keys(CATEGORY_ICONS)) {
      const entry = CATEGORY_ICONS[key as keyof typeof CATEGORY_ICONS];
      expect(entry.emoji.length).toBeGreaterThan(0);
      expect(entry.bg.length).toBeGreaterThan(0);
    }
  });
});
