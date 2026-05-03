import { describe, it, expect } from "vitest";
import { Effect } from "effect";
import { runUseCase } from "../run-use-case";

function failWith(tag: string, extra: Record<string, unknown> = {}) {
  return runUseCase(
    Effect.fail({ _tag: tag, ...extra }) as Effect.Effect<
      never,
      { _tag: string; [k: string]: unknown },
      never
    >,
  );
}

describe("runUseCase — error mapping (rakoi-web)", () => {
  it("maps PaymentNotFound to NOT_FOUND", async () => {
    await expect(failWith("PaymentNotFound", { paymentId: "p1" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("maps SettlementNotFound to NOT_FOUND", async () => {
    await expect(failWith("SettlementNotFound", { settlementId: "s1" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("maps ConfigNotFound to NOT_FOUND", async () => {
    await expect(failWith("ConfigNotFound", { configId: "c1" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("maps NotMember to FORBIDDEN", async () => {
    await expect(failWith("NotMember")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("maps NotCreditor to FORBIDDEN", async () => {
    await expect(failWith("NotCreditor")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("maps NotDebtor to FORBIDDEN", async () => {
    await expect(failWith("NotDebtor")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("maps PaymentNotSubmitted to VALIDATION", async () => {
    await expect(failWith("PaymentNotSubmitted", { status: "CONFIRMED" })).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("maps SettlementOverpaid to VALIDATION", async () => {
    await expect(failWith("SettlementOverpaid")).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("maps ConfigInactive to VALIDATION", async () => {
    await expect(failWith("ConfigInactive")).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("maps unknown error tag to INTERNAL", async () => {
    await expect(failWith("SomeRandomError")).rejects.toMatchObject({ code: "INTERNAL" });
  });
});
