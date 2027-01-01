import { Effect } from "effect";
import { LEDGER_ENTRY_STATUS, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import {
  FriendshipRepo,
  GroupRepo,
  LedgerEntryRepo,
  MemberRepo,
  PaymentRepo,
  RecurringBillRepo,
} from "../services";
import { InternalError } from "../errors";
import { ensureMonthlyBillEntries } from "../wallet/ensure-monthly-bill-entries";
import { isMonthCurrentInAnyTimezone, utcMonthKey } from "../wallet/month";

const read = <T>(step: string, query: () => Promise<T>) =>
  Effect.tryPromise({
    try: query,
    catch: () => new InternalError({ operation: `getPendingCount:${step}` }),
  });

const monthBefore = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  return utcMonthKey(new Date(Date.UTC(year!, number! - 2, 1)));
};

/** Payments people say they made to me, in groups I am still in and have not archived. */
const paymentsToConfirm = (userId: string) =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const paymentRepo = yield* PaymentRepo;

    const memberships = yield* read("memberships", () => memberRepo.getGroupIdsForUser(userId));
    const groups = yield* read("groups", () =>
      groupRepo.findByIds(memberships.map((m) => m.groupId)),
    );
    const open = new Set(groups.filter((group) => !group.archivedAt).map((group) => group.id));

    return yield* read("payments", () =>
      paymentRepo.countAwaitingConfirmation(
        memberships.filter((m) => open.has(m.groupId)).map((m) => m.memberId),
      ),
    );
  });

/** My expense bills of this month and the one before that are due and not paid. */
const billsDue = (userId: string, today: string, now: Date) =>
  Effect.gen(function* () {
    const billRepo = yield* RecurringBillRepo;
    const thisMonth = today.slice(0, 7);
    // Only believed when some time zone is in it, as the wallet does.
    const currentMonth = isMonthCurrentInAnyTimezone(thisMonth, now) ? thisMonth : undefined;

    const due = new Set<string>();
    for (const month of [monthBefore(thisMonth), thisMonth]) {
      if (isMonthCurrentInAnyTimezone(month, now)) {
        // As the wallet does: without them, the entries that exist still count.
        yield* ensureMonthlyBillEntries(userId, month, { currentMonth }).pipe(
          Effect.catch((error) =>
            Effect.logError("getPendingCount:ensureBillEntries", error.operation, month),
          ),
        );
      }
      const pending = yield* read("pendingBills", () =>
        billRepo.findPendingBillCardsForMonth(userId, month, { type: LEDGER_ENTRY_TYPE.EXPENSE }),
      );
      for (const bill of pending) {
        if (bill.status !== LEDGER_ENTRY_STATUS.PENDING) continue;
        if (bill.dueDate.toISOString().slice(0, 10) > today) continue;
        due.add(`${bill.billId}:${month}`);
      }
    }
    return due.size;
  });

/**
 * How many things are waiting on the person: the rows the Inbox lists under
 * "Your turn now". Everything is looked up from their own id, so they can only
 * count what is theirs. `today` is their day as "YYYY-MM-DD".
 */
export const getPendingCount = (
  userId: string,
  today: string,
  now: Date = new Date(),
): Effect.Effect<
  number,
  InternalError,
  MemberRepo | GroupRepo | PaymentRepo | LedgerEntryRepo | RecurringBillRepo | FriendshipRepo
> =>
  Effect.gen(function* () {
    const friendshipRepo = yield* FriendshipRepo;

    const [payments, bills, requests] = yield* Effect.all(
      [
        paymentsToConfirm(userId),
        billsDue(userId, today, now),
        read("requests", () => friendshipRepo.getPendingReceived(userId)),
      ],
      { concurrency: "unbounded" },
    );

    return payments + bills + requests.length;
  });
