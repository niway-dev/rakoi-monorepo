import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createSettlement } from "../create-settlement";
import { MemberRepo, SettlementRepo } from "../../services";
import { mockMemberRepo, mockSettlementRepo } from "../../__tests__/mocks/repos";
import {
  SelfSettlement,
  NotMember,
  NotParty,
  InternalError,
  InvalidCrossSettlement,
} from "../../errors";
import { makeSettlement } from "@rakoi/domain/testing";

const BASE_INPUT = { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 2500 };

function makeLayer(
  overrides: {
    member?: ReturnType<typeof mockMemberRepo>;
    settlement?: ReturnType<typeof mockSettlementRepo>;
  } = {},
) {
  const member = overrides.member ?? mockMemberRepo();
  const settlement = overrides.settlement ?? mockSettlementRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, member),
      Layer.succeed(SettlementRepo, settlement),
    ),
    member,
    settlement,
  };
}

function run<A, E>(
  effect: Effect.Effect<A, E, MemberRepo | SettlementRepo>,
  layer: Layer.Layer<MemberRepo | SettlementRepo>,
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

describe("createSettlement", () => {
  it("fails with SelfSettlement when debtorId === creditorId", async () => {
    const { layer } = makeLayer();

    await expect(
      run(
        createSettlement({ groupId: "g1", debtorId: "m1", creditorId: "m1", amount: 100 }, "u1"),
        layer,
      ),
    ).rejects.toBeInstanceOf(SelfSettlement);
  });

  it("fails with NotMember when user has no active membership", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });

  it("fails with NotParty when user is a member but not debtor or creditor", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m9",
      role: "member",
    } as never);

    await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotParty);
  });

  it("creates settlement when user is the debtor", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.create).mockResolvedValue(
      makeSettlement({ groupId: "g1", debtorId: "m1", creditorId: "m2" }),
    );

    const result = await run(createSettlement(BASE_INPUT, "u1"), layer);

    expect(result).toBeDefined();
    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({ originalAmount: 2500, remainingAmount: 2500 }),
    );
  });

  it("reuses existing open settlement for the same pair instead of creating a new one", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    const existing = makeSettlement({
      id: "s-existing",
      groupId: "g1",
      debtorId: "m1",
      creditorId: "m2",
      originalAmount: 2500,
      remainingAmount: 2500,
      status: "pending",
    });
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(existing);

    const result = await run(createSettlement(BASE_INPUT, "u1"), layer);

    expect(result).toBe(existing);
    expect(settlement.findOpenByPair).toHaveBeenCalledWith("g1", "m1", "m2");
    expect(settlement.create).not.toHaveBeenCalled();
  });

  it("persists cross-currency fields when settling a ¥ debt paid in S/", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

    // Debt: ¥10,000 (fromCurrency). Paid: S/246.50 (toCurrency) @ 0.02465 — coherent.
    await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 10000,
          fromCurrency: "JPY",
          toCurrency: "PEN",
          rate: "0.02465000",
          amountToMinor: 24650,
        },
        "u1",
      ),
      layer,
    );

    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        originalAmount: 10000, // debt stays in fromCurrency
        remainingAmount: 10000,
        fromCurrency: "JPY",
        toCurrency: "PEN",
        rate: "0.02465000",
        rateSource: "manual",
      }),
    );
  });

  it("rejects an incoherent cross-currency amount (amountTo off by more than ±1)", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    await expect(
      run(
        createSettlement(
          {
            groupId: "g1",
            debtorId: "m1",
            creditorId: "m2",
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
            rate: "0.02465000",
            amountToMinor: 30000, // should be ~24650
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidCrossSettlement);
  });

  it("rejects a cross-currency settlement missing the rate", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    await expect(
      run(
        createSettlement(
          {
            groupId: "g1",
            debtorId: "m1",
            creditorId: "m2",
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidCrossSettlement);
  });

  it("keeps same-currency settlements with NULL cross fields (legacy path)", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

    await run(createSettlement(BASE_INPUT, "u1"), layer);

    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        fromCurrency: null,
        toCurrency: null,
        rate: null,
        rateSource: null,
      }),
    );
  });

  it("fails with InternalError when repo throws", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockRejectedValue(new Error("db down"));

    await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });
});
