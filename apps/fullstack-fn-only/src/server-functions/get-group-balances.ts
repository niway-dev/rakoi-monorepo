import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@raiko/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  SettlementRepository,
  BalanceRepository,
} from "@raiko/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export type ExpenseRow = {
  id: string;
  description: string;
  amount: number;
  createdAt: Date;
  paidBy: { userId: string; name: string; amount: number }[];
  splits: { userId: string; name: string; amount: number }[];
};

export type MemberBreakdown = {
  userId: string;
  name: string;
  totalPaid: number;
  totalOwed: number;
  balance: number;
};

export type SimplifiedDebt = {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amount: number;
};

export type SettlementRow = {
  id: string;
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amount: number;
  createdAt: Date;
};

export const getGroupBalances = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const { groupId } = ctx.data;
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const expenseRepo = new ExpenseRepository(db);
    const settlementRepo = new SettlementRepository(db);
    const balanceRepo = new BalanceRepository(db);

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { message: "Not found" } };
    }

    const group = await groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { message: "Not found" } };
    }

    // All expenses with payer/split details
    const expensesRaw = await expenseRepo.findByGroupId(groupId);

    const expenses: ExpenseRow[] = [];
    for (const expense of expensesRaw) {
      const [paidBy, splits] = await Promise.all([
        expenseRepo.getPayersForExpense(expense.id),
        expenseRepo.getSplitsForExpense(expense.id),
      ]);
      expenses.push({ ...expense, paidBy, splits });
    }

    // Member breakdown
    const activeMembers = await memberRepo.getActiveMembersWithUserInfo(groupId);
    const memberUserIds = activeMembers.map((m) => m.userId);
    const memberBalances = await balanceRepo.getMemberBalances(groupId, memberUserIds);

    const userNameMap: Record<string, string> = {};
    const memberBreakdown: MemberBreakdown[] = [];

    for (const member of activeMembers) {
      userNameMap[member.userId] = member.name;
      const bal = memberBalances[member.userId]!;
      memberBreakdown.push({
        userId: member.userId,
        name: member.name,
        totalPaid: bal.totalPaid,
        totalOwed: bal.totalOwed,
        balance: bal.balance,
      });
    }

    // Simplified debts
    const simplifiedDebts = computeSimplifiedDebts(memberBreakdown, userNameMap);

    // Settlement history
    const settlements = await settlementRepo.findByGroupId(groupId);
    const settlementRows: SettlementRow[] = settlements.map((s) => ({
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
  });

function computeSimplifiedDebts(
  members: MemberBreakdown[],
  nameMap: Record<string, string>,
): SimplifiedDebt[] {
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

  const debts: SimplifiedDebt[] = [];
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
