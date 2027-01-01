import { Effect } from "effect";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import { computeCurrencyBalances } from "@rakoi/domain/balances";
import { isCrossCurrency } from "@rakoi/domain/settlement";
import { ExpenseRepo, PaymentRepo, SettlementRepo } from "../services";
import { InternalError } from "../errors/payment.errors";

export type OpenPairBalanceOptions = {
  /** Subtract submitted payments on the pair's settlements in this currency. */
  subtractSubmitted?: boolean;
  /** Ignore this payment when summing submitted payments (it is being confirmed). */
  excludePaymentId?: string;
};

/**
 * Open balance between `debtorId` and `creditorId` in `currency`, from the
 * per-currency ledger engine (doc 04) — same inputs as `getBalances` — minus
 * payments already submitted on that pair's settlements in the currency
 * (cross and same-currency alike) when `subtractSubmitted` is true.
 * `crossInvolved` reports whether the pair has a live, non-disputed,
 * non-deleted payment on a cross settlement in that currency.
 */
export const openPairBalance = (
  group: { id: string; currencyCode: string },
  groupId: string,
  debtorId: string,
  creditorId: string,
  currency: string,
  options: OpenPairBalanceOptions = {},
): Effect.Effect<
  { currencyInGroup: boolean; maxAmount: number; crossInvolved: boolean },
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
        catch: () => new InternalError({ operation: `openPairBalance.${operation}` }),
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
        payments: (payments[i] ?? []).filter((p) => !p.deletedAt),
      })),
    );
    const balanceOf = (memberId: string) =>
      balances.find((b) => b.memberId === memberId && b.currency === currency)?.amountMinor ?? 0;
    const owes = Math.max(0, -balanceOf(debtorId));
    const owed = Math.max(0, balanceOf(creditorId));
    const openDebt = Math.min(owes, owed);

    const excludePaymentId = options.excludePaymentId;
    const isExcluded = (paymentId: string) =>
      excludePaymentId !== undefined && paymentId === excludePaymentId;
    const crossInvolved = settlements.some((s, i) => {
      if (s.debtorId !== debtorId || s.creditorId !== creditorId) return false;
      if ((s.fromCurrency ?? group.currencyCode) !== currency) return false;
      if (!isCrossCurrency(s.fromCurrency, s.toCurrency)) return false;
      return (payments[i] ?? []).some(
        (p) => !p.deletedAt && p.status !== PAYMENT_STATUSES.DISPUTED && !isExcluded(p.id),
      );
    });

    const submitted = options.subtractSubmitted
      ? settlements.reduce((sum, s, i) => {
          if (s.debtorId !== debtorId || s.creditorId !== creditorId) return sum;
          if ((s.fromCurrency ?? group.currencyCode) !== currency) return sum;
          const amount = (payments[i] ?? [])
            .filter(
              (p) =>
                !isExcluded(p.id) &&
                p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED &&
                !p.deletedAt,
            )
            .reduce((total, p) => total + p.amount, 0);
          return sum + amount;
        }, 0)
      : 0;

    return {
      currencyInGroup: currencies.has(currency),
      maxAmount: Math.max(0, openDebt - submitted),
      crossInvolved,
    };
  });
