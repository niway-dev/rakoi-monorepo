export type ShareCurrencyAmount = { currency: string; amountMinor: number };

export type ShareBalanceRow = {
  member_id: string;
  currency: string;
  amountMinor: number;
};

export type ShareDebtRow = {
  from_member_id: string;
  from_name: string;
  to_member_id: string;
  to_name: string;
  currency: string;
  amountMinor: number;
};

export interface ShareSummaryData {
  group_name: string;
  currency: string;
  total_expenses: number;
  total_expenses_by_currency?: ShareCurrencyAmount[];
  members: Array<{
    member_id: string;
    display_name: string;
    is_offline: boolean;
    total_paid: number;
    total_owed: number;
    balance: number;
  }>;
  settlements: Array<{
    from_member_id: string;
    from_name: string;
    to_member_id: string;
    to_name: string;
    amount: number;
  }>;
  balances_by_currency?: ShareBalanceRow[];
  simplified_debts_by_currency?: ShareDebtRow[];
  generated_at: string;
  view_count: number;
}

export type ShareMemberBalance = {
  member_id: string;
  display_name: string;
  balances: ShareCurrencyAmount[];
};

/** The group's own currency first, then the rest in a stable order. */
function inCurrencyOrder(base: string) {
  return (a: { currency: string }, b: { currency: string }) =>
    Number(b.currency === base) - Number(a.currency === base) ||
    a.currency.localeCompare(b.currency);
}

/**
 * Totals per currency. A snapshot stored before the per-currency fields uses
 * the legacy total in the group's currency.
 */
export function shareTotals(
  data: Pick<ShareSummaryData, "currency" | "total_expenses" | "total_expenses_by_currency">,
): ShareCurrencyAmount[] {
  const rows =
    data.total_expenses_by_currency && data.total_expenses_by_currency.length > 0
      ? data.total_expenses_by_currency
      : [{ currency: data.currency, amountMinor: data.total_expenses }];
  return [...rows].sort(inCurrencyOrder(data.currency));
}

/** Debts per currency, or the legacy list in the group's currency. */
export function shareDebts(
  data: Pick<ShareSummaryData, "currency" | "settlements" | "simplified_debts_by_currency">,
): ShareDebtRow[] {
  if (data.simplified_debts_by_currency !== undefined) {
    return [...data.simplified_debts_by_currency].sort(inCurrencyOrder(data.currency));
  }
  return data.settlements.map((settlement) => ({
    ...settlement,
    currency: data.currency,
    amountMinor: settlement.amount,
  }));
}

/** Member balances per currency, or the legacy single balance per member. */
export function shareBalances(
  data: Pick<ShareSummaryData, "currency" | "members" | "balances_by_currency">,
): ShareMemberBalance[] {
  if (data.balances_by_currency !== undefined) {
    return data.members.map((member) => ({
      member_id: member.member_id,
      display_name: member.display_name,
      balances: data
        .balances_by_currency!.filter(
          (row) => row.member_id === member.member_id && row.amountMinor !== 0,
        )
        .map(({ currency, amountMinor }) => ({ currency, amountMinor }))
        .sort(inCurrencyOrder(data.currency)),
    }));
  }
  return data.members.map((member) => ({
    member_id: member.member_id,
    display_name: member.display_name,
    balances:
      member.balance === 0 ? [] : [{ currency: data.currency, amountMinor: member.balance }],
  }));
}
