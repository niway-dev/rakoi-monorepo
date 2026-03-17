import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  SettlementRepository,
  BalanceRepository,
} from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export type ExpenseRow = {
  id: string;
  description: string;
  amount: number;
  splitType: string;
  createdAt: Date;
  paidBy: { memberId: string; displayName: string; amount: number }[];
  splits: { memberId: string; displayName: string; amount: number; extraAmount: number }[];
};

export type MemberBreakdown = {
  memberId: string;
  displayName: string;
  isOffline: boolean;
  totalPaid: number;
  totalOwed: number;
  balance: number;
};

export type SimplifiedDebt = {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amount: number;
};

export type SettlementRow = {
  id: string;
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amount: number;
  status: string;
  method: string | null;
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

    // All expenses with payer/split details (batch to avoid N+1)
    const expensesRaw = await expenseRepo.findByGroupId(groupId);
    const expenseIds = expensesRaw.map((e) => e.id);

    const [allPayers, allSplits] = await Promise.all([
      expenseRepo.getPayersForExpenses(expenseIds),
      expenseRepo.getSplitsForExpenses(expenseIds),
    ]);

    const payersByExpense = new Map<string, ExpenseRow["paidBy"]>();
    for (const p of allPayers) {
      const list = payersByExpense.get(p.expenseId) ?? [];
      list.push({ memberId: p.memberId, displayName: p.displayName, amount: p.amount });
      payersByExpense.set(p.expenseId, list);
    }

    const splitsByExpense = new Map<string, ExpenseRow["splits"]>();
    for (const s of allSplits) {
      const list = splitsByExpense.get(s.expenseId) ?? [];
      list.push({
        memberId: s.memberId,
        displayName: s.displayName,
        amount: s.amount,
        extraAmount: s.extraAmount,
      });
      splitsByExpense.set(s.expenseId, list);
    }

    const expenses: ExpenseRow[] = expensesRaw.map((expense) => ({
      ...expense,
      paidBy: payersByExpense.get(expense.id) ?? [],
      splits: splitsByExpense.get(expense.id) ?? [],
    }));

    // Member breakdown
    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const memberIds = activeMembers.map((m) => m.memberId);
    const memberBalances = await balanceRepo.getAllMemberBalances(groupId, memberIds);

    const memberNameMap: Record<string, string> = {};
    const memberBreakdown: MemberBreakdown[] = [];

    for (const member of activeMembers) {
      memberNameMap[member.memberId] = member.displayName;
      const bal = memberBalances[member.memberId]!;
      memberBreakdown.push({
        memberId: member.memberId,
        displayName: member.displayName,
        isOffline: member.isOffline,
        totalPaid: bal.totalPaid,
        totalOwed: bal.totalOwed,
        balance: bal.balance,
      });
    }

    // Simplified debts
    const simplifiedDebts = computeSimplifiedDebts(memberBreakdown, memberNameMap);

    // Settlement history
    const settlements = await settlementRepo.findByGroupId(groupId);
    const settlementRows: SettlementRow[] = settlements.map((s) => ({
      id: s.id,
      fromMemberId: s.fromMemberId,
      fromName: memberNameMap[s.fromMemberId] ?? "Unknown",
      toMemberId: s.toMemberId,
      toName: memberNameMap[s.toMemberId] ?? "Unknown",
      amount: s.amount,
      status: s.status,
      method: s.method,
      createdAt: s.createdAt,
    }));

    const totalExpenses = expensesRaw.reduce((sum, e) => sum + e.amount, 0);

    return {
      data: {
        currentMemberId: membership.id,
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

  const debts: SimplifiedDebt[] = [];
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
