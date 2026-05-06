import { implement, ORPCError } from "@orpc/server";
import { Effect, Layer } from "effect";
import { groupsContract } from "../../contract/groups.contract";
import { logError } from "../../utils/log";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  MemberRepoLive,
  PaymentRepoLive,
  SettlementRepoLive,
  GroupRepoLive,
  GroupInviteRepoLive,
  ExpenseRepoLive,
  BalanceRepoLive,
} from "@rakoi/infra-db/layers";
import {
  GroupMemberRepository,
  GroupRepository,
  ExpenseRepository,
  BalanceRepository,
  SettlementRepository,
  PaymentRepository,
} from "@rakoi/infra-db/repositories";
import { authMiddleware } from "../../middleware/auth";
import { env } from "../../env";
import {
  createGroup as createGroupUseCase,
  listGroups as listGroupsUseCase,
  getGroupDetail as getGroupDetailUseCase,
} from "@rakoi/application/groups";
import {
  createExpense as createExpenseUseCase,
  updateExpense as updateExpenseUseCase,
  deleteExpense as deleteExpenseUseCase,
} from "@rakoi/application/expenses";
import { createSettlement as createSettlementUseCase } from "@rakoi/application/settlements";
import { createPayment as createPaymentUseCase } from "@rakoi/application/payments";
import {
  NotMember,
  GroupNotFound,
  SelfSettlement,
  NotParty,
  ExpenseNotFound,
  NotExpenseOwner,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
  SettlementNotFound,
  SettlementOverpaid,
  AlreadySettled,
} from "@rakoi/application/errors";

const db = createDatabaseClient(env.DATABASE_URL);

const appLayer = Layer.mergeAll(
  MemberRepoLive(db),
  PaymentRepoLive(db),
  SettlementRepoLive(db),
  GroupRepoLive(db),
  GroupInviteRepoLive(db),
  ExpenseRepoLive(db),
  BalanceRepoLive(db),
);

// Direct repo instances for getBalances (inline, no use case)
const memberRepo = new GroupMemberRepository(db);
const groupRepo = new GroupRepository(db);
const expenseRepo = new ExpenseRepository(db);
const balanceRepo = new BalanceRepository(db);
const settlementRepo = new SettlementRepository(db);
const paymentRepo = new PaymentRepository(db);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run<T>(effect: Effect.Effect<T, any, never>): Promise<T> {
  return Effect.runPromise(effect);
}

const impl = implement(groupsContract).$context<{ headers: Headers }>();

export const groupsRouter = impl.router({
  createGroup: impl.createGroup.use(authMiddleware).handler(async ({ input, context }) => {
    const { id: userId, name: userName } = context.user;
    let group;
    try {
      group = await run(createGroupUseCase(input, userId, userName).pipe(Effect.provide(appLayer)));
    } catch (e) {
      logError("api:createGroup", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create group" });
    }
    return { data: group, error: null };
  }),

  listGroups: impl.listGroups.use(authMiddleware).handler(async ({ context }) => {
    const userId = context.user.id;
    let groups;
    try {
      groups = await run(listGroupsUseCase(userId).pipe(Effect.provide(appLayer)));
    } catch (e) {
      logError("api:listGroups", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load groups" });
    }
    return { data: groups, error: null };
  }),

  getGroupDetail: impl.getGroupDetail.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId } = input;
    const userId = context.user.id;
    let detail;
    try {
      detail = await run(getGroupDetailUseCase(groupId, userId).pipe(Effect.provide(appLayer)));
    } catch (e) {
      if (e instanceof NotMember || e instanceof GroupNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      logError("api:getGroupDetail", String(e), { userId, groupId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load group" });
    }
    return { data: detail, error: null };
  }),

  getBalances: impl.getBalances.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId } = input;
    const userId = context.user.id;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      logError("api:getBalances", `User ${userId} is not an active member of group ${groupId}`, {
        userId,
        groupId,
      });
      throw new ORPCError("NOT_FOUND", { message: "Not found" });
    }

    const group = await groupRepo.findById(groupId);
    if (!group) {
      logError("api:getBalances", `Group ${groupId} not found`, { userId, groupId });
      throw new ORPCError("NOT_FOUND", { message: "Not found" });
    }

    const expensesRaw = await expenseRepo.findByGroupId(groupId);

    const expenses = await Promise.all(
      expensesRaw.map(async (expense) => {
        const [paidBy, splits] = await Promise.all([
          expenseRepo.getPayersForExpense(expense.id),
          expenseRepo.getSplitsForExpense(expense.id),
        ]);
        return { ...expense, paidBy, splits };
      }),
    );

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const memberIds = activeMembers.map((m) => m.memberId);
    const memberBalances = await balanceRepo.getAllMemberBalances(groupId, memberIds);

    const memberNameMap: Record<string, string> = {};
    const memberBreakdown = activeMembers.map((member) => {
      memberNameMap[member.memberId] = member.displayName;
      const bal = memberBalances[member.memberId]!;
      return {
        memberId: member.memberId,
        displayName: member.displayName,
        isOffline: member.isOffline,
        totalPaid: bal.totalPaid,
        totalOwed: bal.totalOwed,
        balance: bal.balance,
      };
    });

    const simplifiedDebts = computeSimplifiedDebts(memberBreakdown, memberNameMap);

    const settlementsRaw = await settlementRepo.findByGroupId(groupId);
    const nonDeleted = settlementsRaw.filter((s) => !s.deletedAt);

    const settlementRows = await Promise.all(
      nonDeleted.map(async (s) => {
        const payments = await paymentRepo.findBySettlementId(s.id);
        return {
          id: s.id,
          debtorId: s.debtorId,
          debtorName: memberNameMap[s.debtorId] ?? "Unknown",
          creditorId: s.creditorId,
          creditorName: memberNameMap[s.creditorId] ?? "Unknown",
          originalAmount: s.originalAmount,
          remainingAmount: s.remainingAmount,
          status: s.status,
          createdAt: s.createdAt,
          payments: payments.map((p) => ({
            id: p.id,
            amount: p.amount,
            method: p.method,
            status: p.status,
            submittedBy: p.submittedBy,
            submitterName: memberNameMap[p.submittedBy] ?? "Unknown",
            note: p.note,
            disputeReason: p.disputeReason,
            confirmedAt: p.confirmedAt,
            disputedAt: p.disputedAt,
            createdAt: p.createdAt,
          })),
        };
      }),
    );

    const totalExpenses = expensesRaw.reduce((sum, e) => sum + e.amount, 0);

    return {
      data: {
        currencyCode: group.currencyCode,
        totalExpenses,
        expenses,
        memberBreakdown,
        simplifiedDebts,
        settlements: settlementRows,
      },
      error: null,
    };
  }),

  createSettlement: impl.createSettlement
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const { groupId, debtorId, creditorId, amount } = input;
      const userId = context.user.id;
      let settlement;
      try {
        settlement = await run(
          createSettlementUseCase({ groupId, debtorId, creditorId, amount }, userId).pipe(
            Effect.provide(appLayer),
          ),
        );
      } catch (e) {
        if (e instanceof SelfSettlement) {
          throw new ORPCError("BAD_REQUEST", { message: "Cannot settle with yourself" });
        }
        if (e instanceof NotMember || e instanceof NotParty) {
          throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
        }
        logError("api:createSettlement", String(e), { userId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create settlement" });
      }
      return { data: settlement, error: null };
    }),

  createExpense: impl.createExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, splitType, ...rest } = input;
    const userId = context.user.id;
    let expense;
    try {
      expense = await run(
        createExpenseUseCase({ groupId, splitType: splitType ?? "even", ...rest }, userId).pipe(
          Effect.provide(appLayer),
        ),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof GroupNotFound) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      if (e instanceof InvalidPayers || e instanceof InvalidSplits || e instanceof InvalidExtras) {
        throw new ORPCError("BAD_REQUEST", { message: String(e) });
      }
      logError("api:createExpense", String(e), { userId });
      throw new ORPCError("BAD_REQUEST", { message: "Failed to create expense" });
    }
    return { data: expense, error: null };
  }),

  updateExpense: impl.updateExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, expenseId, splitType, ...rest } = input;
    const userId = context.user.id;
    let expense;
    try {
      expense = await run(
        updateExpenseUseCase(
          { groupId, expenseId, splitType: splitType ?? "even", ...rest },
          userId,
        ).pipe(Effect.provide(appLayer)),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof ExpenseNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (e instanceof InvalidPayers || e instanceof InvalidSplits || e instanceof InvalidExtras) {
        throw new ORPCError("BAD_REQUEST", { message: String(e) });
      }
      logError("api:updateExpense", String(e), { userId });
      throw new ORPCError("BAD_REQUEST", { message: "Failed to update expense" });
    }
    return { data: expense, error: null };
  }),

  deleteExpense: impl.deleteExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, expenseId } = input;
    const userId = context.user.id;
    let result;
    try {
      result = await run(
        deleteExpenseUseCase(expenseId, groupId, userId).pipe(Effect.provide(appLayer)),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof ExpenseNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (e instanceof NotExpenseOwner) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      logError("api:deleteExpense", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to delete expense" });
    }
    return { data: result, error: null };
  }),

  createPayment: impl.createPayment.use(authMiddleware).handler(async ({ input, context }) => {
    const { settlementId, amount, method, note } = input;
    const userId = context.user.id;
    let payment;
    try {
      payment = await run(
        createPaymentUseCase({ settlementId, amount, method, note }, userId).pipe(
          Effect.provide(appLayer),
        ),
      );
    } catch (e) {
      if (e instanceof SettlementNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (e instanceof AlreadySettled || e instanceof SettlementOverpaid) {
        throw new ORPCError("BAD_REQUEST", { message: "Failed to create payment" });
      }
      if (e instanceof NotMember || e instanceof NotParty) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      logError("api:createPayment", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create payment" });
    }
    return { data: payment, error: null };
  }),
});

type MemberBreakdown = {
  memberId: string;
  displayName: string;
  isOffline: boolean;
  totalPaid: number;
  totalOwed: number;
  balance: number;
};

function computeSimplifiedDebts(members: MemberBreakdown[], nameMap: Record<string, string>) {
  const debtors: { memberId: string; amount: number }[] = [];
  const creditors: { memberId: string; amount: number }[] = [];

  for (const member of members) {
    if (member.balance < 0) {
      debtors.push({ memberId: member.memberId, amount: Math.abs(member.balance) });
    } else if (member.balance > 0) {
      creditors.push({ memberId: member.memberId, amount: member.balance });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const debts: {
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amount: number;
  }[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i]!.amount, creditors[j]!.amount);
    if (transfer > 0) {
      debts.push({
        fromMemberId: debtors[i]!.memberId,
        fromName: nameMap[debtors[i]!.memberId] ?? "Unknown",
        toMemberId: creditors[j]!.memberId,
        toName: nameMap[creditors[j]!.memberId] ?? "Unknown",
        amount: transfer,
      });
    }
    debtors[i]!.amount -= transfer;
    creditors[j]!.amount -= transfer;
    if (debtors[i]!.amount === 0) i++;
    if (creditors[j]!.amount === 0) j++;
  }

  return debts;
}
