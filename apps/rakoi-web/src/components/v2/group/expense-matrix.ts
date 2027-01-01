import type { ExpenseRow, GroupMember } from "@rakoi/api-contract";

export interface MatrixColumn {
  memberId: string;
  name: string;
  isCurrentUser: boolean;
}

export interface MatrixCell {
  /** `null` when the member is not in the split. */
  share: number | null;
  paid: boolean;
}

export interface MatrixRow {
  expense: ExpenseRow;
  currency: string;
  /** In the order of the columns. */
  cells: MatrixCell[];
}

export interface MatrixTotals {
  currency: string;
  /** In the order of the columns. */
  shares: number[];
  paid: number[];
  total: number;
}

export interface ExpenseMatrix {
  columns: MatrixColumn[];
  rows: MatrixRow[];
  totals: MatrixTotals[];
}

type CurrencyBalance = { memberId: string; currency: string; amountMinor: number };

export const currencyOf = (expense: ExpenseRow, groupCurrency: string): string =>
  expense.currencyCode ?? groupCurrency;

/** Every currency spent or owed in the group, the group's own first. */
export function groupCurrencies(
  groupCurrency: string,
  expenses: ReadonlyArray<ExpenseRow>,
  balances: ReadonlyArray<CurrencyBalance> | undefined,
): string[] {
  const found = new Set([
    ...expenses.map((expense) => currencyOf(expense, groupCurrency)),
    ...(balances ?? []).map((balance) => balance.currency),
  ]);
  if (found.size === 0) return [groupCurrency];
  return [...found].sort(
    (a, b) => Number(b === groupCurrency) - Number(a === groupCurrency) || a.localeCompare(b),
  );
}

const sumFor = (parts: ReadonlyArray<{ memberId: string; amount: number }>, memberId: string) =>
  parts.reduce((sum, part) => (part.memberId === memberId ? sum + part.amount : sum), 0);

function buildColumns(
  expenses: ReadonlyArray<ExpenseRow>,
  members: ReadonlyArray<GroupMember>,
  currentMemberId: string,
): MatrixColumn[] {
  const column = (memberId: string, name: string): MatrixColumn => ({
    memberId,
    name,
    isCurrentUser: memberId === currentMemberId,
  });
  const columns = members
    .map((member) => column(member.id, member.displayName))
    .sort((a, b) => Number(b.isCurrentUser) - Number(a.isCurrentUser));

  // Someone who left the group still has shares in old expenses. Without their
  // column the totals would not add up.
  const known = new Set(columns.map((c) => c.memberId));
  for (const expense of expenses) {
    for (const part of [...expense.paidBy, ...expense.splits]) {
      if (known.has(part.memberId)) continue;
      known.add(part.memberId);
      columns.push(column(part.memberId, part.displayName));
    }
  }
  return columns;
}

/** Expenses as rows and people as columns: what each one's share is and who paid. */
export function buildExpenseMatrix({
  expenses,
  members,
  currentMemberId,
  groupCurrency,
}: {
  expenses: ReadonlyArray<ExpenseRow>;
  members: ReadonlyArray<GroupMember>;
  currentMemberId: string;
  groupCurrency: string;
}): ExpenseMatrix {
  const columns = buildColumns(expenses, members, currentMemberId);

  const rows = expenses.map((expense) => ({
    expense,
    currency: currencyOf(expense, groupCurrency),
    cells: columns.map(({ memberId }) => ({
      share: expense.splits.some((s) => s.memberId === memberId)
        ? sumFor(expense.splits, memberId)
        : null,
      paid: sumFor(expense.paidBy, memberId) > 0,
    })),
  }));

  const totals = groupCurrencies(groupCurrency, expenses, undefined).map((currency) => {
    const inCurrency = rows.filter((row) => row.currency === currency);
    return {
      currency,
      shares: columns.map(({ memberId }) =>
        inCurrency.reduce((sum, row) => sum + sumFor(row.expense.splits, memberId), 0),
      ),
      paid: columns.map(({ memberId }) =>
        inCurrency.reduce((sum, row) => sum + sumFor(row.expense.paidBy, memberId), 0),
      ),
      total: inCurrency.reduce((sum, row) => sum + row.expense.amount, 0),
    };
  });

  return { columns, rows, totals };
}

/**
 * The numbers behind "you paid X, your share is Y, so your balance is Z".
 * `payments` is derived: whatever the balance holds beyond paid minus share,
 * which is what settlements already moved. Positive when the member paid
 * someone back, negative when they were paid.
 */
export function explainBalance({
  paid,
  share,
  balance,
}: {
  paid: number;
  share: number;
  balance: number;
}) {
  return { paid, share, balance, payments: balance - (paid - share) };
}
