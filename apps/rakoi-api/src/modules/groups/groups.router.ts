import { implement, ORPCError } from "@orpc/server";
import { groupsContract } from "../../contract/groups.contract";
import { logError } from "../../utils/log";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
  ExpenseRepository,
  SettlementRepository,
  BalanceRepository,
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
import { generateInviteCode } from "@rakoi/domain/constants";

const db = createDatabaseClient(env.DATABASE_URL);
const groupRepo = new GroupRepository(db);
const memberRepo = new GroupMemberRepository(db);
const inviteRepo = new GroupInviteRepository(db);
const expenseRepo = new ExpenseRepository(db);
const settlementRepo = new SettlementRepository(db);
const balanceRepo = new BalanceRepository(db);
const paymentRepo = new PaymentRepository(db);

const impl = implement(groupsContract).$context<{ headers: Headers }>();

export const groupsRouter = impl.router({
  createGroup: impl.createGroup.use(authMiddleware).handler(async ({ input, context }) => {
    const result = await createGroupUseCase(
      { groupRepo, memberRepo },
      input,
      context.user.id,
      context.user.name,
    );

    if (result.error) {
      logError("api:createGroup", result.error.message, { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create group" });
    }

    await inviteRepo.create({
      groupId: result.data.id,
      code: generateInviteCode(),
      createdBy: context.user.id,
    });

    return { data: result.data, error: null };
  }),

  listGroups: impl.listGroups.use(authMiddleware).handler(async ({ context }) => {
    const userId = context.user.id;

    const result = await listGroupsUseCase(
      { groupRepo, memberRepo, balanceRepo, expenseRepo },
      userId,
    );

    if (result.error) {
      logError("api:listGroups", result.error.message, { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load groups" });
    }

    return { data: result.data, error: null };
  }),

  getGroupDetail: impl.getGroupDetail.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId } = input;
    const userId = context.user.id;

    const result = await getGroupDetailUseCase(
      { groupRepo, memberRepo, balanceRepo, expenseRepo, inviteRepo },
      groupId,
      userId,
    );

    if (result.error) {
      logError("api:getGroupDetail", result.error.message, { userId: context.user.id, groupId });
      throw new ORPCError("NOT_FOUND", { message: "Not found" });
    }

    return { data: result.data, error: null };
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

      const result = await createSettlementUseCase(
        { memberRepo, settlementRepo },
        { groupId, debtorId, creditorId, amount },
        userId,
      );

      if (result.error) {
        const code = result.error.code;
        logError("api:createSettlement", result.error.message, { userId: context.user.id, code });
        if (code === "SELF_SETTLEMENT") {
          throw new ORPCError("BAD_REQUEST", { message: "Cannot settle with yourself" });
        }
        if (code === "NOT_MEMBER" || code === "NOT_PARTY") {
          throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
        }
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create settlement" });
      }

      return { data: result.data, error: null };
    }),

  createExpense: impl.createExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, splitType, ...rest } = input;
    const userId = context.user.id;

    const result = await createExpenseUseCase(
      { groupRepo, memberRepo, expenseRepo },
      { groupId, splitType: splitType ?? "even", ...rest },
      userId,
    );

    if (result.error) {
      logError("api:createExpense", result.error.message, { userId: context.user.id });
      throw new ORPCError("BAD_REQUEST", { message: "Failed to create expense" });
    }

    return { data: result.data, error: null };
  }),

  updateExpense: impl.updateExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, expenseId, splitType, ...rest } = input;
    const userId = context.user.id;

    const result = await updateExpenseUseCase(
      { memberRepo, expenseRepo },
      { groupId, expenseId, splitType: splitType ?? "even", ...rest },
      userId,
    );

    if (result.error) {
      logError("api:updateExpense", result.error.message, { userId: context.user.id });
      throw new ORPCError("BAD_REQUEST", { message: "Failed to update expense" });
    }

    return { data: result.data, error: null };
  }),

  deleteExpense: impl.deleteExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, expenseId } = input;
    const userId = context.user.id;

    const result = await deleteExpenseUseCase(
      { memberRepo, expenseRepo },
      { expenseId, groupId },
      userId,
    );

    if (result.error) {
      const code = result.error.code;
      logError("api:deleteExpense", result.error.message, { userId: context.user.id, code });
      if (code === "NOT_MEMBER" || code === "EXPENSE_NOT_FOUND") {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (code === "FORBIDDEN") {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to delete expense" });
    }

    return { data: result.data, error: null };
  }),

  createPayment: impl.createPayment.use(authMiddleware).handler(async ({ input, context }) => {
    const { settlementId, amount, method, note } = input;
    const userId = context.user.id;

    const result = await createPaymentUseCase(
      { memberRepo, settlementRepo, paymentRepo },
      { settlementId, amount, method, note },
      userId,
    );

    if (result.error) {
      const code = result.error.code;
      logError("api:createPayment", result.error.message, { userId: context.user.id, code });
      if (code === "SETTLEMENT_NOT_FOUND" || code === "SETTLEMENT_DELETED") {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (code === "ALREADY_SETTLED" || code === "AMOUNT_EXCEEDS_REMAINING") {
        throw new ORPCError("BAD_REQUEST", { message: "Failed to create payment" });
      }
      if (code === "NOT_MEMBER" || code === "NOT_PARTY") {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create payment" });
    }

    return { data: result.data, error: null };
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
