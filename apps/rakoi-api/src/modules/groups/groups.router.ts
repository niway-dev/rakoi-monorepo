import { implement, ORPCError } from "@orpc/server";
import { groupsContract } from "../../contract/groups.contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  SettlementRepository,
  BalanceRepository,
  PaymentRepository,
} from "@rakoi/infra-db/repositories";
import { authMiddleware } from "../../middleware/auth";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);
const groupRepo = new GroupRepository(db);
const memberRepo = new GroupMemberRepository(db);
const expenseRepo = new ExpenseRepository(db);
const settlementRepo = new SettlementRepository(db);
const balanceRepo = new BalanceRepository(db);
const paymentRepo = new PaymentRepository(db);

const impl = implement(groupsContract).$context<{ headers: Headers }>();

export const groupsRouter = impl.router({
  getBalances: impl.getBalances.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId } = input;
    const userId = context.user.id;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      throw new ORPCError("NOT_FOUND", { message: "Not found" });
    }

    const group = await groupRepo.findById(groupId);
    if (!group) {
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

      if (debtorId === creditorId) {
        throw new ORPCError("BAD_REQUEST", { message: "Cannot settle with yourself" });
      }

      const membership = await memberRepo.verifyActiveMembership(groupId, userId);
      if (!membership) {
        throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });
      }

      const settlement = await settlementRepo.create({
        groupId,
        debtorId,
        creditorId,
        originalAmount: amount,
        remainingAmount: amount,
      });

      return { data: settlement, error: null };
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
