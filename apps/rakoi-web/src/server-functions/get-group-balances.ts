import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  SettlementRepository,
  BalanceRepository,
  PaymentRepository,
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

export type PaymentRow = {
  id: string;
  amount: number;
  method: string;
  status: string;
  submittedBy: string;
  submitterName: string;
  note: string | null;
  disputeReason: string | null;
  confirmedAt: Date | null;
  disputedAt: Date | null;
  createdAt: Date;
};

export type SettlementRow = {
  id: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  originalAmount: number;
  remainingAmount: number;
  status: string;
  createdAt: Date;
  payments: PaymentRow[];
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
    const paymentRepo = new PaymentRepository(db);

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

    // Settlements with payments (fetch before simplified debts so we can adjust balances)
    const settlementsRaw = await settlementRepo.findByGroupId(groupId);
    const nonDeletedSettlements = settlementsRaw.filter((s) => !s.deletedAt);

    const settlementRows: SettlementRow[] = await Promise.all(
      nonDeletedSettlements.map(async (s) => {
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

    // Sum confirmed payments per member to adjust balances before computing simplified debts
    // When debtor pays creditor, debtor's effective debt decreases and creditor's effective credit decreases
    const confirmedPaymentAdjustments = new Map<string, number>();
    for (const settlement of settlementRows) {
      for (const payment of settlement.payments) {
        if (payment.status === "confirmed") {
          const debtorAdj = confirmedPaymentAdjustments.get(settlement.debtorId) ?? 0;
          confirmedPaymentAdjustments.set(settlement.debtorId, debtorAdj + payment.amount);
          const creditorAdj = confirmedPaymentAdjustments.get(settlement.creditorId) ?? 0;
          confirmedPaymentAdjustments.set(settlement.creditorId, creditorAdj - payment.amount);
        }
      }
    }

    // Adjust member balances by confirmed payments
    const adjustedBreakdown = memberBreakdown.map((m) => ({
      ...m,
      balance: m.balance + (confirmedPaymentAdjustments.get(m.memberId) ?? 0),
    }));

    // Simplified debts (using adjusted balances that account for confirmed payments)
    const simplifiedDebts = computeSimplifiedDebts(adjustedBreakdown, memberNameMap);

    const totalExpenses = expensesRaw.reduce((sum, e) => sum + e.amount, 0);

    // Privacy filtering
    const isOwnerOrAdmin = group.createdById === userId || membership.role === "admin";
    const isPrivate = group.privacyMode === "private";

    let filteredDebts = simplifiedDebts;
    let filteredSettlements = settlementRows;
    let filteredBreakdown = memberBreakdown;
    let filteredExpenses = expenses;

    if (isPrivate && !isOwnerOrAdmin) {
      // Only show debts involving the current member
      filteredDebts = simplifiedDebts.filter(
        (d) => d.fromMemberId === membership.id || d.toMemberId === membership.id,
      );
      // Only show settlements involving the current member
      filteredSettlements = settlementRows.filter(
        (s) => s.debtorId === membership.id || s.creditorId === membership.id,
      );
      // Only show own breakdown
      filteredBreakdown = memberBreakdown.filter((m) => m.memberId === membership.id);
      // Only show expenses where current user paid or is in splits
      filteredExpenses = expenses.filter(
        (e) =>
          e.paidBy.some((p) => p.memberId === membership.id) ||
          e.splits.some((s) => s.memberId === membership.id),
      );
      // Anonymize names in visible debts/settlements
      const anonName = (id: string, realName: string) =>
        id === membership.id ? realName : "Miembro";
      filteredDebts = filteredDebts.map((d) => ({
        ...d,
        fromName: anonName(d.fromMemberId, d.fromName),
        toName: anonName(d.toMemberId, d.toName),
      }));
      filteredSettlements = filteredSettlements.map((s) => ({
        ...s,
        debtorName: anonName(s.debtorId, s.debtorName),
        creditorName: anonName(s.creditorId, s.creditorName),
      }));
    }

    return {
      data: {
        currentMemberId: membership.id,
        currencyCode: group.currencyCode,
        totalExpenses,
        expenses: filteredExpenses,
        memberBreakdown: filteredBreakdown,
        simplifiedDebts: filteredDebts,
        settlements: filteredSettlements,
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
