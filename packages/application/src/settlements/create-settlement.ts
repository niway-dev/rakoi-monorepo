import { Effect } from "effect";
import type { Settlement } from "@rakoi/domain/types";
import { isSupportedCurrency } from "@rakoi/domain/money";
import { isCrossCurrency, validateCrossSettlement } from "@rakoi/domain/settlement";
import { computeCurrencyBalances } from "@rakoi/domain/balances";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import { MemberRepo, SettlementRepo, GroupRepo, ExpenseRepo, PaymentRepo } from "../services";
import { InternalError, NotMember } from "../errors/payment.errors";
import { MemberNotFound } from "../errors/groups.errors";
import { SelfSettlement, NotParty, InvalidCrossSettlement } from "../errors/settlements.errors";

export type CreateSettlementInput = {
  groupId: string;
  debtorId: string;
  creditorId: string;
  /** Debt amount to settle, in `fromCurrency` (the debt's currency). */
  amount: number;
  // Multi-currency (doc 05). Omit all for the legacy path (group currency).
  // `fromCurrency` alone (or equal to `toCurrency`) = same-currency settlement
  // of a debt in that currency; `toCurrency` requires `fromCurrency`.
  fromCurrency?: string;
  toCurrency?: string;
  rate?: string;
  /** What the user actually paid in `toCurrency`; stored as `to_amount`. */
  amountToMinor?: number;
};

export const createSettlement = (
  data: CreateSettlementInput,
  userId: string,
): Effect.Effect<
  Settlement,
  SelfSettlement | NotMember | NotParty | MemberNotFound | InvalidCrossSettlement | InternalError,
  MemberRepo | SettlementRepo | GroupRepo | ExpenseRepo | PaymentRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const settlementRepo = yield* SettlementRepo;
    const groupRepo = yield* GroupRepo;

    const { groupId, debtorId, creditorId, amount } = data;

    if (debtorId === creditorId) {
      yield* Effect.fail(new SelfSettlement());
      return undefined as never;
    }

    // Currency fields (doc 05/07). Legacy path: none sent → the group's
    // currency, written explicitly in both columns so no writer leaves NULL.
    // Whenever `fromCurrency` is sent it is validated and persisted — it is the
    // currency whose debt this settlement reduces. All amounts stay in
    // `fromCurrency`.
    if (data.toCurrency && !data.fromCurrency) {
      yield* Effect.fail(
        new InvalidCrossSettlement({ reason: "to_currency_without_from_currency" }),
      );
      return undefined as never;
    }
    const isCross =
      !!data.fromCurrency && !!data.toCurrency && data.fromCurrency !== data.toCurrency;
    const hasExplicitCurrency = data.fromCurrency !== undefined;
    let crossFields: {
      fromCurrency: string;
      toCurrency: string;
      rate: string | null;
      rateSource: string | null;
      toAmount: number | null;
    };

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
      // The user signs the final destination amount; reject anything outside
      // the rounding tolerance (doc 07).
      if (data.amountToMinor !== undefined) {
        const check = validateCrossSettlement(amount, from, to, rate, data.amountToMinor);
        if (!check.valid) {
          yield* Effect.fail(new InvalidCrossSettlement({ reason: "amount_rate_mismatch" }));
          return undefined as never;
        }
      }
      crossFields = {
        fromCurrency: from,
        toCurrency: to,
        rate,
        rateSource: "manual",
        toAmount: data.amountToMinor ?? null,
      };
    } else if (data.fromCurrency) {
      // Explicit same-currency (doc 05: fromCurrency == toCurrency, rate NULL,
      // amountFrom == amountTo).
      const from = data.fromCurrency;
      if (!isSupportedCurrency(from)) {
        yield* Effect.fail(new InvalidCrossSettlement({ reason: "unsupported_currency" }));
        return undefined as never;
      }
      if (data.amountToMinor !== undefined && data.amountToMinor !== amount) {
        yield* Effect.fail(new InvalidCrossSettlement({ reason: "amount_rate_mismatch" }));
        return undefined as never;
      }
      crossFields = {
        fromCurrency: from,
        toCurrency: from,
        rate: null,
        rateSource: null,
        toAmount: null,
      };
    } else {
      // Filled with the group's currency once the group is loaded.
      crossFields = {
        fromCurrency: "",
        toCurrency: "",
        rate: null,
        rateSource: null,
        toAmount: null,
      };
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

    // Both sides must be members of this group. Members who left stay valid:
    // they can still owe.
    const parties = yield* Effect.tryPromise({
      try: () => Promise.all([memberRepo.findById(debtorId), memberRepo.findById(creditorId)]),
      catch: () => new InternalError({ operation: "createSettlement.findParties" }),
    });

    if (parties.some((party) => !party || party.groupId !== groupId)) {
      yield* Effect.fail(new MemberNotFound());
      return undefined as never;
    }

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(groupId),
      catch: () => new InternalError({ operation: "createSettlement.findGroup" }),
    });
    if (!group) {
      yield* Effect.fail(new InternalError({ operation: "createSettlement.findGroup" }));
      return undefined as never;
    }
    if (!hasExplicitCurrency) {
      crossFields.fromCurrency = group.currencyCode;
      crossFields.toCurrency = group.currencyCode;
    }

    // Look for an open settlement in the same debt currency first. Cross
    // settlements never reuse an open row: one cross settlement is one payment.
    const lookupCurrency = data.fromCurrency ?? null;
    const existing = yield* Effect.tryPromise({
      try: () => settlementRepo.findOpenByPair(groupId, debtorId, creditorId, lookupCurrency),
      catch: () => new InternalError({ operation: "createSettlement.findOpenByPair" }),
    });

    // Defence in depth against an adapter ignoring the currency argument:
    // legacy NULL rows are in the group currency, and cross rows are excluded.
    const wantedCurrency = lookupCurrency ?? group.currencyCode;
    const existingCurrency = existing?.fromCurrency ?? group.currencyCode;
    const existingMatches =
      existing &&
      !isCrossCurrency(existing.fromCurrency, existing.toCurrency) &&
      existingCurrency === wantedCurrency;
    if (!isCross && existingMatches) {
      return existing;
    }

    // An explicit currency must be one the pair actually owes in, and the
    // amount cannot exceed the open balance there minus payments already
    // submitted on the pair's settlements in that currency (doc 05: a
    // settlement resolves a debt, it never creates one).
    if (hasExplicitCurrency) {
      const open = yield* openPairBalance(
        group,
        groupId,
        debtorId,
        creditorId,
        crossFields.fromCurrency,
      );
      if (!open.currencyInGroup) {
        yield* Effect.fail(new InvalidCrossSettlement({ reason: "currency_not_owed" }));
        return undefined as never;
      }
      if (amount > open.maxAmount) {
        yield* Effect.fail(new InvalidCrossSettlement({ reason: "amount_exceeds_open_balance" }));
        return undefined as never;
      }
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
          toAmount: crossFields.toAmount,
        }),
      catch: () => new InternalError({ operation: "createSettlement.create" }),
    });

    return settlement;
  });

/**
 * Open balance between `debtorId` and `creditorId` in `currency`, from the
 * per-currency ledger engine (doc 04) — same inputs as `getBalances` — minus
 * payments already submitted on that pair's settlements in the currency
 * (cross and same-currency alike). `maxAmount` = open debt − submitted.
 */
const openPairBalance = (
  group: { id: string; currencyCode: string },
  groupId: string,
  debtorId: string,
  creditorId: string,
  currency: string,
): Effect.Effect<
  { currencyInGroup: boolean; maxAmount: number },
  InternalError,
  ExpenseRepo | SettlementRepo | PaymentRepo
> =>
  Effect.gen(function* () {
    const expenseRepo = yield* ExpenseRepo;
    const settlementRepo = yield* SettlementRepo;
    const paymentRepo = yield* PaymentRepo;

    const load = <A>(operation: string, f: () => Promise<A>) =>
      Effect.tryPromise({
        try: f,
        catch: () => new InternalError({ operation: `createSettlement.${operation}` }),
      });

    const expenses = yield* load("findExpenses", () => expenseRepo.findByGroupId(groupId));
    const ids = expenses.map((e) => e.id);
    const [payers, splits] =
      ids.length === 0
        ? [[], []]
        : yield* load("findPayersAndSplits", () =>
            Promise.all([
              expenseRepo.getPayersForExpenses(ids),
              expenseRepo.getSplitsForExpenses(ids),
            ]),
          );
    const settlements = (yield* load("findSettlements", () =>
      settlementRepo.findByGroupId(groupId),
    )).filter((s) => !s.deletedAt);
    const payments = yield* load("findPayments", () =>
      Promise.all(settlements.map((s) => paymentRepo.findBySettlementId(s.id))),
    );

    const currencies = new Set<string>([
      group.currencyCode,
      ...expenses.map((e) => e.currencyCode),
    ]);
    const balances = computeCurrencyBalances(
      expenses.map((e) => ({
        currencyCode: e.currencyCode,
        paidBy: payers.filter((p) => p.expenseId === e.id),
        splits: splits.filter((s) => s.expenseId === e.id),
      })),
      settlements.map((s, i) => ({
        debtorId: s.debtorId,
        creditorId: s.creditorId,
        currency: s.fromCurrency ?? group.currencyCode,
        payments: payments[i] ?? [],
      })),
    );
    const balanceOf = (memberId: string) =>
      balances.find((b) => b.memberId === memberId && b.currency === currency)?.amountMinor ?? 0;
    const owes = Math.max(0, -balanceOf(debtorId));
    const owed = Math.max(0, balanceOf(creditorId));
    const openDebt = Math.min(owes, owed);
    const submitted = settlements.reduce((sum, s, i) => {
      if (s.debtorId !== debtorId || s.creditorId !== creditorId) return sum;
      if ((s.fromCurrency ?? group.currencyCode) !== currency) return sum;
      const amount = (payments[i] ?? [])
        .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED && !p.deletedAt)
        .reduce((total, p) => total + p.amount, 0);
      return sum + amount;
    }, 0);
    return {
      currencyInGroup: currencies.has(currency),
      maxAmount: Math.max(0, openDebt - submitted),
    };
  });
