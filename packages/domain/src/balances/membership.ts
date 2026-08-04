import type { CurrencyCode } from "../money/currency";
import type { LedgerBalance } from "./simplify";

/**
 * A member can only leave when settled in EVERY currency (doc 04). Returns the
 * currencies where they still have a non-zero balance, so the UI can say
 * "Tienes deudas pendientes en PEN y JPY."
 */
export function pendingCurrencies(
  balances: readonly LedgerBalance[],
  memberId: string,
): CurrencyCode[] {
  return balances
    .filter((b) => b.memberId === memberId && b.amountMinor !== 0)
    .map((b) => b.currency);
}

export function canLeaveGroup(balances: readonly LedgerBalance[], memberId: string): boolean {
  return pendingCurrencies(balances, memberId).length === 0;
}
