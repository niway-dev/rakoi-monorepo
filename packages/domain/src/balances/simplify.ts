import type { CurrencyCode } from "../money/currency";

/** A member's net balance in a single currency: + creditor, − debtor. */
export interface CurrencyBalance {
  memberId: string;
  amountMinor: number;
}

/** A member's net balance in a specific currency (ledger projection). */
export interface LedgerBalance extends CurrencyBalance {
  currency: CurrencyCode;
}

export interface DebtSuggestion {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

export interface CurrencyDebtSuggestion extends DebtSuggestion {
  currency: CurrencyCode;
}

/**
 * Greedy debt minimization within ONE currency (D4, unchanged algorithm): match
 * the largest debtor against the largest creditor, repeat. Never nets across
 * currencies (that would require an implicit rate — D1).
 */
export function greedyMinimize(balances: readonly CurrencyBalance[]): DebtSuggestion[] {
  const debtors = balances
    .filter((b) => b.amountMinor < 0)
    .map((b) => ({ id: b.memberId, amt: -b.amountMinor }))
    .sort((a, b) => b.amt - a.amt);
  const creditors = balances
    .filter((b) => b.amountMinor > 0)
    .map((b) => ({ id: b.memberId, amt: b.amountMinor }))
    .sort((a, b) => b.amt - a.amt);

  const out: DebtSuggestion[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i]!.amt, creditors[j]!.amt);
    if (transfer > 0) {
      out.push({
        fromMemberId: debtors[i]!.id,
        toMemberId: creditors[j]!.id,
        amountMinor: transfer,
      });
    }
    debtors[i]!.amt -= transfer;
    creditors[j]!.amt -= transfer;
    if (debtors[i]!.amt === 0) i++;
    if (creditors[j]!.amt === 0) j++;
  }
  return out;
}

/**
 * Simplify debts across a multi-currency ledger: run the greedy per currency in
 * isolation and tag each suggestion with its currency (doc 04). Produces
 * independent debts like "owes S/45 AND ¥3,200 to Majo" — never a cross-currency
 * net.
 */
export function simplifyByCurrency(balances: readonly LedgerBalance[]): CurrencyDebtSuggestion[] {
  const byCurrency = new Map<CurrencyCode, CurrencyBalance[]>();
  for (const b of balances) {
    const list = byCurrency.get(b.currency) ?? [];
    list.push({ memberId: b.memberId, amountMinor: b.amountMinor });
    byCurrency.set(b.currency, list);
  }
  const out: CurrencyDebtSuggestion[] = [];
  for (const [currency, subset] of byCurrency) {
    for (const s of greedyMinimize(subset)) out.push({ ...s, currency });
  }
  return out;
}
