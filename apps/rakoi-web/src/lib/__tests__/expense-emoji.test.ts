import { describe, it, expect } from "vitest";
import { expenseEmoji } from "../expense-emoji";

describe("expenseEmoji", () => {
  it("matches known keywords case-insensitively", () => {
    expect(expenseEmoji("Pizza Margherita")).toBe("🍕");
    expect(expenseEmoji("UBER ride")).toBe("🚕");
    expect(expenseEmoji("Cervezas y maní")).toBe("🍺");
  });

  it("falls back to a generic emoji for unknown descriptions", () => {
    expect(expenseEmoji("Random thing")).toBe("💸");
    expect(expenseEmoji("")).toBe("💸");
  });
});
