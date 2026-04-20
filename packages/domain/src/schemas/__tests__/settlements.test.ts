import { describe, it, expect } from "vitest";
import { createSettlementInputSchema } from "../settlements/create-settlement";

describe("createSettlementInputSchema", () => {
  it("accepts well-formed input", () => {
    const result = createSettlementInputSchema.safeParse({
      groupId: "11111111-1111-1111-1111-111111111111",
      debtorId: "22222222-2222-2222-2222-222222222222",
      creditorId: "33333333-3333-3333-3333-333333333333",
      amount: 2500,
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-positive amount", () => {
    const result = createSettlementInputSchema.safeParse({
      groupId: "11111111-1111-1111-1111-111111111111",
      debtorId: "22222222-2222-2222-2222-222222222222",
      creditorId: "33333333-3333-3333-3333-333333333333",
      amount: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty id strings (min length 1)", () => {
    const result = createSettlementInputSchema.safeParse({
      groupId: "",
      debtorId: "22222222-2222-2222-2222-222222222222",
      creditorId: "33333333-3333-3333-3333-333333333333",
      amount: 500,
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const result = createSettlementInputSchema.safeParse({
      debtorId: "22222222-2222-2222-2222-222222222222",
      creditorId: "33333333-3333-3333-3333-333333333333",
      amount: 500,
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-integer amounts", () => {
    const result = createSettlementInputSchema.safeParse({
      groupId: "11111111-1111-1111-1111-111111111111",
      debtorId: "22222222-2222-2222-2222-222222222222",
      creditorId: "33333333-3333-3333-3333-333333333333",
      amount: 500.5,
    });
    expect(result.success).toBe(false);
  });
});
