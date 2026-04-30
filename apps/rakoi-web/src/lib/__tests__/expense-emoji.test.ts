import { describe, it, expect } from "vitest";
import { expenseEmoji } from "../expense-emoji";

describe("expenseEmoji", () => {
  it("matches known keywords case-insensitively", () => {
    expect(expenseEmoji("Pizza Margherita")).toBe("🍕");
    expect(expenseEmoji("UBER ride")).toBe("🚕");
    expect(expenseEmoji("Cervezas y maní")).toBe("🍺");
  });

  it("matches expanded Spanish food keywords", () => {
    expect(expenseEmoji("cevichon jp pago")).toBe("🐟");
    expect(expenseEmoji("pollo a la brasa")).toBe("🍗");
    expect(expenseEmoji("bebidas gaseosasa")).toBe("🥤");
    expect(expenseEmoji("tambo chicos")).toBe("🛒");
    expect(expenseEmoji("compra luchito")).toBe("🛍️");
  });

  it("returns a deterministic emoji from the fallback pool for unknowns", () => {
    const a = expenseEmoji("Random thing");
    const b = expenseEmoji("Random thing");
    expect(a).toBe(b);
    expect(a).not.toBe("💸");
  });

  it("gives different emojis for different unknown descriptions", () => {
    const results = new Set([
      expenseEmoji("xyzzy one"),
      expenseEmoji("xyzzy two"),
      expenseEmoji("xyzzy three"),
      expenseEmoji("xyzzy four"),
    ]);
    expect(results.size).toBeGreaterThan(1);
  });

  it("returns a receipt emoji for empty descriptions", () => {
    expect(expenseEmoji("")).toBe("🧾");
    expect(expenseEmoji("   ")).toBe("🧾");
  });
});
