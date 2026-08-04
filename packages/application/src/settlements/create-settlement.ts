import { Effect } from "effect";
import type { Settlement } from "@rakoi/domain/types";
import { isSupportedCurrency } from "@rakoi/domain/money";
import { validateCrossSettlement } from "@rakoi/domain/settlement";
import { MemberRepo, SettlementRepo } from "../services";
import { InternalError, NotMember } from "../errors/payment.errors";
import { SelfSettlement, NotParty, InvalidCrossSettlement } from "../errors/settlements.errors";

export type CreateSettlementInput = {
  groupId: string;
  debtorId: string;
  creditorId: string;
  /** Debt amount to settle, in `fromCurrency` (the debt's currency). */
  amount: number;
  // Cross-currency (doc 05). Omit for same-currency (the majority case).
  fromCurrency?: string;
  toCurrency?: string;
  rate?: string;
  /** What the user actually paid in `toCurrency` — validated for coherence, not persisted. */
  amountToMinor?: number;
};

export const createSettlement = (
  data: CreateSettlementInput,
  userId: string,
): Effect.Effect<
  Settlement,
  SelfSettlement | NotMember | NotParty | InvalidCrossSettlement | InternalError,
  MemberRepo | SettlementRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const settlementRepo = yield* SettlementRepo;

    const { groupId, debtorId, creditorId, amount } = data;

    if (debtorId === creditorId) {
      yield* Effect.fail(new SelfSettlement());
      return undefined as never;
    }

    // Cross-currency coherence (doc 05/07). Same-currency (or unspecified) keeps
    // the legacy path with rate NULL. All amounts stay in `fromCurrency`.
    const isCross =
      !!data.fromCurrency && !!data.toCurrency && data.fromCurrency !== data.toCurrency;
    let crossFields: {
      fromCurrency: string | null;
      toCurrency: string | null;
      rate: string | null;
      rateSource: string | null;
    } = { fromCurrency: null, toCurrency: null, rate: null, rateSource: null };

    if (isCross) {
      const from = data.fromCurrency!;
      const to = data.toCurrency!;
      const rate = data.rate;
      if (!isSupportedCurrency(from) || !isSupportedCurrency(to)) {
        yield* Effect.fail(new InvalidCrossSettlement({ reason: "unsupported_currency" }));
        return undefined as never;
      }
      if (!rate || !(Number(rate) > 0)) {
        yield* Effect.fail(new InvalidCrossSettlement({ reason: "missing_or_invalid_rate" }));
        return undefined as never;
      }
      // The user signs the final destination amount; allow ±1 minor unit of
      // rounding slack, reject anything larger (doc 07).
      if (data.amountToMinor !== undefined) {
        const check = validateCrossSettlement(amount, from, to, rate, data.amountToMinor);
        if (!check.valid) {
          yield* Effect.fail(new InvalidCrossSettlement({ reason: "amount_rate_mismatch" }));
          return undefined as never;
        }
      }
      crossFields = { fromCurrency: from, toCurrency: to, rate, rateSource: "manual" };
    }

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, userId),
      catch: () => new InternalError({ operation: "createSettlement.verifyMembership" }),
    });

    if (!membership) {
      yield* Effect.fail(new NotMember());
      return undefined as never;
    }

    if (membership.id !== debtorId && membership.id !== creditorId) {
      yield* Effect.fail(new NotParty());
      return undefined as never;
    }

    const existing = yield* Effect.tryPromise({
      try: () => settlementRepo.findOpenByPair(groupId, debtorId, creditorId),
      catch: () => new InternalError({ operation: "createSettlement.findOpenByPair" }),
    });

    if (existing) {
      return existing;
    }

    const settlement = yield* Effect.tryPromise({
      try: () =>
        settlementRepo.create({
          groupId,
          debtorId,
          creditorId,
          originalAmount: amount,
          remainingAmount: amount,
          fromCurrency: crossFields.fromCurrency,
          toCurrency: crossFields.toCurrency,
          rate: crossFields.rate,
          rateSource: crossFields.rateSource,
        }),
      catch: () => new InternalError({ operation: "createSettlement.create" }),
    });

    return settlement;
  });
