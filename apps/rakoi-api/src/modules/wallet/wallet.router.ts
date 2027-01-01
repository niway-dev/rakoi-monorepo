import { implement, ORPCError } from "@orpc/server";
import { Effect, Layer } from "effect";
import { eq } from "drizzle-orm";
import { walletContract } from "@rakoi/api-contract";
import { logError } from "../../utils/log";
import {
  createDatabaseClient,
  createTransactionalClient,
  type DatabaseClient,
} from "@rakoi/infra-db/client";
import {
  LedgerEntryRepoLive,
  RecurringBillRepoLive,
  MemberRepoLive,
  GroupRepoLive,
  RecurringConfigRepoLive,
} from "@rakoi/infra-db/layers";
import {
  LedgerEntryRepository,
  RecurringBillRepository,
  ExpenseRepository,
  GroupMemberRepository,
} from "@rakoi/infra-db/repositories";
import { expenseTable } from "@rakoi/infra-db/schemas";
import {
  createLedgerEntry,
  confirmLedgerEntry,
  createRecurringBill as createRecurringBillUseCase,
  createPaidRecurringBill,
  getGroupRecurring,
  syncLedgerEntry,
  skipBillEntry,
  unskipBillEntry,
  updateRecurringBill,
  ensureMonthlyBillEntries,
  getWalletDashboard,
  unconfirmBillEntry,
  updateBillEntryOverride,
  EntryNotFound,
  EntryAlreadyConfirmed,
  EntryNotSkipped,
  BillNotFound,
  BillEntryNotFound,
  InvalidAmount,
} from "@rakoi/application/wallet";
import { authMiddleware } from "../../middleware/auth";
import { env } from "../../env";
import { LEDGER_ENTRY_TYPE, type Currency, type LedgerCategory } from "@rakoi/domain/constants";
import { currentMonth, isMonthCurrentInAnyTimezone } from "./month";

const db = createDatabaseClient(env.DATABASE_URL);

const appLayer = Layer.mergeAll(
  LedgerEntryRepoLive(db),
  RecurringBillRepoLive(db),
  MemberRepoLive(db),
  GroupRepoLive(db),
  RecurringConfigRepoLive(db),
);

const ledgerRepo = new LedgerEntryRepository(db);
const billRepo = new RecurringBillRepository(db);
const expenseRepo = new ExpenseRepository(db);
const memberRepo = new GroupMemberRepository(db);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run<T>(effect: Effect.Effect<T, any, never>): Promise<T> {
  return Effect.runPromise(effect);
}

const impl = implement(walletContract).$context<{ headers: Headers }>();

export const walletRouter = impl.router({
  getGroupRecurring: impl.getGroupRecurring.use(authMiddleware).handler(async ({ context }) => {
    const userId = context.user.id;
    try {
      const items = await run(getGroupRecurring(userId).pipe(Effect.provide(appLayer)));
      return { data: items, error: null };
    } catch (e) {
      logError("api:getGroupRecurring", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to load group recurring",
      });
    }
  }),

  getDashboard: impl.getDashboard.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const month = input.month ?? currentMonth();
    try {
      if (isMonthCurrentInAnyTimezone(month, new Date())) {
        // Only believed when some time zone is in it.
        const callerMonth =
          input.currentMonth && isMonthCurrentInAnyTimezone(input.currentMonth, new Date())
            ? input.currentMonth
            : undefined;
        await run(
          ensureMonthlyBillEntries(userId, month, { currentMonth: callerMonth }).pipe(
            Effect.provide(appLayer),
          ),
        ).catch((e) => {
          logError("api:getDashboard:ensureBillEntries", String(e), { userId, month });
        });
      }

      const dashboard = await run(getWalletDashboard(userId, month).pipe(Effect.provide(appLayer)));
      return { data: dashboard, error: null };
    } catch (e) {
      logError("api:getDashboard", String(e), { userId, month });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load wallet dashboard" });
    }
  }),

  listEntries: impl.listEntries.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { month, limit, offset } = input;
    try {
      const entries = await ledgerRepo.findByUserId(userId, { month, limit, offset });
      return { data: entries, error: null };
    } catch (e) {
      logError("api:listEntries", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load entries" });
    }
  }),

  createEntry: impl.createEntry.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    try {
      const entry = await run(
        createLedgerEntry(
          {
            type: input.type,
            amount: input.amount,
            currency: input.currency,
            category: input.category as LedgerCategory,
            description: input.description,
            date: input.date,
            note: input.note,
            receiptUrl: input.receiptUrl,
          },
          userId,
        ).pipe(Effect.provide(appLayer)),
      );
      return { data: entry, error: null };
    } catch (e) {
      logError("api:createEntry", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create entry" });
    }
  }),

  confirmEntry: impl.confirmEntry.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id, amount, note, receiptUrl } = input;
    try {
      const entry = await run(
        confirmLedgerEntry({ entryId: id, amount, note, receiptUrl }, userId).pipe(
          Effect.provide(appLayer),
        ),
      );
      return { data: entry, error: null };
    } catch (e) {
      if (e instanceof EntryNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Entry not found" });
      }
      if (e instanceof EntryAlreadyConfirmed) {
        throw new ORPCError("BAD_REQUEST", { message: "Entry is already confirmed" });
      }
      logError("api:confirmEntry", String(e), { userId, entryId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to confirm entry" });
    }
  }),

  syncEntry: impl.syncEntry.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id } = input;
    try {
      // Find the entry to verify ownership and get sourceId (expenseId)
      const entry = await ledgerRepo.findById(id);
      if (!entry || entry.userId !== userId) {
        throw new ORPCError("NOT_FOUND", { message: "Entry not found" });
      }
      if (!entry.sourceId) {
        throw new ORPCError("BAD_REQUEST", { message: "Entry has no source to sync with" });
      }

      // Look up the expense to get groupId
      const [expenseRow] = await db
        .select({ groupId: expenseTable.groupId, currencyCode: expenseTable.currencyCode })
        .from(expenseTable)
        .where(eq(expenseTable.id, entry.sourceId))
        .limit(1);

      if (!expenseRow) {
        throw new ORPCError("NOT_FOUND", { message: "Source expense not found" });
      }

      // Find the user's membership in the group
      const membership = await memberRepo.verifyActiveMembership(expenseRow.groupId, userId);
      if (!membership) {
        throw new ORPCError("FORBIDDEN", { message: "Not a member of the group" });
      }

      // Get the current split amount for this member
      const splits = await expenseRepo.getSplitsForExpense(entry.sourceId);
      const splitRow = splits.find((s) => s.memberId === membership.id);
      // Amount and currency must travel together: without a split row the
      // entry keeps its own amount and currency instead of taking the expense's.
      const newAmount = splitRow?.amount ?? entry.amount;
      const currency = splitRow
        ? (expenseRow.currencyCode as Currency)
        : (entry.currency as Currency);

      const updated = await run(
        syncLedgerEntry({ entryId: id, newAmount, currency }, userId).pipe(
          Effect.provide(appLayer),
        ),
      );
      return { data: updated, error: null };
    } catch (e) {
      if (e instanceof ORPCError) throw e;
      logError("api:syncEntry", String(e), { userId, entryId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to sync entry" });
    }
  }),

  listBills: impl.listBills.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const type = input.type ?? LEDGER_ENTRY_TYPE.EXPENSE;
    try {
      const bills = await billRepo.findAllBillsByUserId(userId, { type });
      return { data: bills, error: null };
    } catch (e) {
      logError("api:listBills", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load bills" });
    }
  }),

  createBill: impl.createBill.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const billData = {
      name: input.name,
      amount: input.amount,
      currency: input.currency,
      category: input.category,
      ...(input.type !== undefined && { type: input.type }),
      dueDayOfMonth: input.dueDayOfMonth,
      active: input.active,
    };
    const paidOn = input.paidOn;
    try {
      if (paidOn) {
        const { db: txDb, pool } = createTransactionalClient(env.DATABASE_URL);
        try {
          const bill = await txDb.transaction(async (tx) => {
            const txClient = tx as unknown as DatabaseClient;
            const txLayer = Layer.mergeAll(
              LedgerEntryRepoLive(txClient),
              RecurringBillRepoLive(txClient),
            );
            return run(
              createPaidRecurringBill({ ...billData, paidOn }, userId).pipe(
                Effect.provide(txLayer),
              ),
            );
          });
          return { data: bill, error: null };
        } finally {
          await pool.end();
        }
      }

      const bill = await run(
        createRecurringBillUseCase(billData, userId).pipe(Effect.provide(appLayer)),
      );
      return { data: bill, error: null };
    } catch (e) {
      logError("api:createBill", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create bill" });
    }
  }),

  updateBill: impl.updateBill.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id, ...updates } = input;
    try {
      const bill = await run(
        updateRecurringBill({ billId: id, ...updates }, userId).pipe(Effect.provide(appLayer)),
      );
      return { data: bill, error: null };
    } catch (e) {
      if (e instanceof BillNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Bill not found" });
      }
      logError("api:updateBill", String(e), { userId, billId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update bill" });
    }
  }),

  skipEntry: impl.skipEntry.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id } = input;
    try {
      const entry = await run(skipBillEntry(id, userId).pipe(Effect.provide(appLayer)));
      return { data: entry, error: null };
    } catch (e) {
      if (e instanceof EntryNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Entry not found" });
      }
      if (e instanceof EntryAlreadyConfirmed) {
        throw new ORPCError("BAD_REQUEST", { message: "Entry cannot be skipped" });
      }
      logError("api:skipEntry", String(e), { userId, entryId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to skip entry" });
    }
  }),

  unskipEntry: impl.unskipEntry.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id } = input;
    try {
      const entry = await run(unskipBillEntry(id, userId).pipe(Effect.provide(appLayer)));
      return { data: entry, error: null };
    } catch (e) {
      if (e instanceof EntryNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Entry not found" });
      }
      if (e instanceof EntryNotSkipped) {
        throw new ORPCError("BAD_REQUEST", { message: "Entry is not skipped" });
      }
      logError("api:unskipEntry", String(e), { userId, entryId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to unskip entry" });
    }
  }),

  deleteBill: impl.deleteBill.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id } = input;
    try {
      const bill = await billRepo.findBillById(id);
      if (!bill || bill.userId !== userId) {
        throw new ORPCError("NOT_FOUND", { message: "Bill not found" });
      }
      await billRepo.softDeleteBill(id, userId);
      const { ids: billEntryIds } = await billRepo.softDeleteBillEntries(id);
      await ledgerRepo.softDeletePendingEntriesForBillEntries(billEntryIds);
      return { data: { ok: true }, error: null };
    } catch (e) {
      if (e instanceof ORPCError) throw e;
      logError("api:deleteBill", String(e), { userId, billId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to delete bill" });
    }
  }),

  deleteEntry: impl.deleteEntry.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id } = input;
    try {
      const entry = await ledgerRepo.findById(id);
      if (!entry || entry.userId !== userId || entry.source !== "manual") {
        throw new ORPCError("NOT_FOUND", { message: "Entry not found" });
      }
      await ledgerRepo.deleteLedgerEntry(id, userId);
      return { data: { ok: true }, error: null };
    } catch (e) {
      if (e instanceof ORPCError) throw e;
      logError("api:deleteEntry", String(e), { userId, entryId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to delete entry" });
    }
  }),

  updateEntry: impl.updateEntry.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { id, ...fields } = input;
    try {
      const entry = await ledgerRepo.findById(id);
      if (!entry || entry.userId !== userId || entry.source !== "manual") {
        throw new ORPCError("NOT_FOUND", { message: "Entry not found" });
      }
      const updated = await ledgerRepo.update(id, fields);
      return { data: updated, error: null };
    } catch (e) {
      if (e instanceof ORPCError) throw e;
      logError("api:updateEntry", String(e), { userId, entryId: id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update entry" });
    }
  }),

  unconfirmBillEntry: impl.unconfirmBillEntry
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      const { id } = input;
      try {
        await run(unconfirmBillEntry({ entryId: id, userId }).pipe(Effect.provide(appLayer)));
        return { data: { ok: true }, error: null };
      } catch (e) {
        if (e instanceof BillEntryNotFound) {
          throw new ORPCError("NOT_FOUND", { message: "Bill entry not found" });
        }
        logError("api:unconfirmBillEntry", String(e), { userId, entryId: id });
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to unconfirm bill entry" });
      }
    }),

  updateBillEntryOverride: impl.updateBillEntryOverride
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      const { id, amountOverride, note } = input;
      try {
        const entry = await run(
          updateBillEntryOverride({ billEntryId: id, userId, amountOverride, note }).pipe(
            Effect.provide(appLayer),
          ),
        );
        return { data: entry, error: null };
      } catch (e) {
        if (e instanceof BillEntryNotFound) {
          throw new ORPCError("NOT_FOUND", { message: "Bill entry not found" });
        }
        if (e instanceof InvalidAmount) {
          throw new ORPCError("BAD_REQUEST", { message: "Amount must be positive" });
        }
        logError("api:updateBillEntryOverride", String(e), { userId, billEntryId: id });
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to update bill entry override",
        });
      }
    }),
});
