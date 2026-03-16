import { implement, ORPCError } from "@orpc/server";
import { groupsContract } from "../../contract/groups.contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  SettlementRepository,
  BalanceRepository,
} from "@rakoi/infra-db/repositories";
import { authMiddleware } from "../../middleware/auth";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);
const groupRepo = new GroupRepository(db);
const memberRepo = new GroupMemberRepository(db);
const expenseRepo = new ExpenseRepository(db);
const settlementRepo = new SettlementRepository(db);
const balanceRepo = new BalanceRepository(db);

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

    const activeMembers = await memberRepo.getActiveMembersWithUserInfo(groupId);
    const memberUserIds = activeMembers.map((m) => m.userId);
    const memberBalances = await balanceRepo.getMemberBalances(groupId, memberUserIds);

    const userNameMap: Record<string, string> = {};
    const memberBreakdown = activeMembers.map((member) => {
      userNameMap[member.userId] = member.name;
      const bal = memberBalances[member.userId]!;
      return {
        userId: member.userId,
        name: member.name,
        totalPaid: bal.totalPaid,
        totalOwed: bal.totalOwed,
        balance: bal.balance,
      };
    });

    const simplifiedDebts = computeSimplifiedDebts(memberBreakdown, userNameMap);

    const settlements = await settlementRepo.findByGroupId(groupId);
    const settlementRows = settlements.map((s) => ({
      id: s.id,
      fromUserId: s.fromUserId,
      fromName: userNameMap[s.fromUserId] ?? "Unknown",
      toUserId: s.toUserId,
      toName: userNameMap[s.toUserId] ?? "Unknown",
      amount: s.amount,
      createdAt: s.createdAt,
    }));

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
      const { groupId, fromUserId, toUserId, amount } = input;
      const userId = context.user.id;

      if (fromUserId === toUserId) {
        throw new ORPCError("BAD_REQUEST", { message: "Cannot settle with yourself" });
      }

      const membership = await memberRepo.verifyActiveMembership(groupId, userId);
      if (!membership) {
        throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });
      }

      const settlement = await settlementRepo.create({ groupId, fromUserId, toUserId, amount });

      return { data: settlement, error: null };
    }),
});

type MemberBreakdown = {
  userId: string;
  name: string;
  totalPaid: number;
  totalOwed: number;
  balance: number;
};

function computeSimplifiedDebts(members: MemberBreakdown[], nameMap: Record<string, string>) {
  const debtors: { userId: string; amount: number }[] = [];
  const creditors: { userId: string; amount: number }[] = [];

  for (const member of members) {
    if (member.balance < 0) {
      debtors.push({ userId: member.userId, amount: Math.abs(member.balance) });
    } else if (member.balance > 0) {
      creditors.push({ userId: member.userId, amount: member.balance });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const debts: {
    fromUserId: string;
    fromName: string;
    toUserId: string;
    toName: string;
    amount: number;
  }[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i]!.amount, creditors[j]!.amount);
    if (transfer > 0) {
      debts.push({
        fromUserId: debtors[i]!.userId,
        fromName: nameMap[debtors[i]!.userId] ?? "Unknown",
        toUserId: creditors[j]!.userId,
        toName: nameMap[creditors[j]!.userId] ?? "Unknown",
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
