import { Effect } from "effect";
import {
  MemberRepo,
  GroupRepo,
  ExpenseRepo,
  BalanceRepo,
  SettlementRepo,
  PaymentRepo,
} from "../services";
import { GroupNotFound, NotMember, InternalError } from "../errors";
import type { Settlement, Payment } from "@rakoi/domain/types";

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
  totalSent: number;
  totalReceived: number;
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

export type GroupBalancesResult = {
  currentMemberId: string;
  currencyCode: string;
  totalExpenses: number;
  expenses: ExpenseRow[];
  memberBreakdown: MemberBreakdown[];
  simplifiedDebts: SimplifiedDebt[];
  settlements: SettlementRow[];
};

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

function buildSettlementRow(
  s: Settlement,
  payments: Payment[],
  memberNameMap: Record<string, string>,
): SettlementRow {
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
}

export const getGroupBalances = (
  groupId: string,
  userId: string,
): Effect.Effect<
  GroupBalancesResult,
  NotMember | GroupNotFound | InternalError,
  MemberRepo | GroupRepo | ExpenseRepo | BalanceRepo | SettlementRepo | PaymentRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const expenseRepo = yield* ExpenseRepo;
    const balanceRepo = yield* BalanceRepo;
    const settlementRepo = yield* SettlementRepo;
    const paymentRepo = yield* PaymentRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, userId),
      catch: () => new InternalError({ operation: "getGroupBalances.verifyActiveMembership" }),
    });
    if (!membership) yield* Effect.fail(new NotMember());

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(groupId),
      catch: () => new InternalError({ operation: "getGroupBalances.findById" }),
    });
    if (!group) yield* Effect.fail(new GroupNotFound());

    const expensesRaw = yield* Effect.tryPromise({
      try: () => expenseRepo.findByGroupId(groupId),
      catch: () => new InternalError({ operation: "getGroupBalances.findByGroupId" }),
    });
    const expenseIds = expensesRaw.map((e) => e.id);

    const [allPayers, allSplits] = yield* Effect.all(
      [
        Effect.tryPromise({
          try: () => expenseRepo.getPayersForExpenses(expenseIds),
          catch: () => new InternalError({ operation: "getGroupBalances.getPayersForExpenses" }),
        }),
        Effect.tryPromise({
          try: () => expenseRepo.getSplitsForExpenses(expenseIds),
          catch: () => new InternalError({ operation: "getGroupBalances.getSplitsForExpenses" }),
        }),
      ],
      { concurrency: "unbounded" },
    );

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
      id: expense.id,
      description: expense.description,
      amount: expense.amount,
      splitType: expense.splitType,
      createdAt: expense.createdAt,
      paidBy: payersByExpense.get(expense.id) ?? [],
      splits: splitsByExpense.get(expense.id) ?? [],
    }));

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembers(groupId),
      catch: () => new InternalError({ operation: "getGroupBalances.getActiveMembers" }),
    });
    const memberIds = activeMembers.map((m) => m.memberId);

    const memberBalances = yield* Effect.tryPromise({
      try: () => balanceRepo.getAllMemberBalances(groupId, memberIds),
      catch: () => new InternalError({ operation: "getGroupBalances.getAllMemberBalances" }),
    });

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
        totalSent: bal.totalSent,
        totalReceived: bal.totalReceived,
        balance: bal.balance,
      });
    }

    const settlementsRaw = yield* Effect.tryPromise({
      try: () => settlementRepo.findByGroupId(groupId),
      catch: () => new InternalError({ operation: "getGroupBalances.settlementFindByGroupId" }),
    });

    const nonDeletedSettlements = settlementsRaw.filter((s) => !s.deletedAt);

    const settlementRows = yield* Effect.all(
      nonDeletedSettlements.map((s) =>
        Effect.tryPromise({
          try: async () => {
            const payments = await paymentRepo.findBySettlementId(s.id);
            return buildSettlementRow(s, payments, memberNameMap);
          },
          catch: () => new InternalError({ operation: "getGroupBalances.settlements" }),
        }),
      ),
      { concurrency: "unbounded" },
    );

    const simplifiedDebts = computeSimplifiedDebts(memberBreakdown, memberNameMap);
    const totalExpenses = expensesRaw.reduce((sum, e) => sum + e.amount, 0);

    return {
      currentMemberId: membership!.id,
      currencyCode: group!.currencyCode,
      totalExpenses,
      expenses,
      memberBreakdown,
      simplifiedDebts,
      settlements: settlementRows,
    };
  });
