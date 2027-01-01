import { CURRENCIES } from "@rakoi/domain/constants";

import type { Catalog } from "@/i18n";

export interface CurrencyNet {
  currency: string;
  net: number;
  /** What others owe you. */
  owed: number;
  /** What you owe, as a positive amount. */
  owes: number;
}

export interface GroupCurrencyBalance {
  currency: string;
  amountMinor: number;
}

export interface GroupBalanceSource {
  currencyCode: string;
  userBalance: number;
  userBalancesByCurrency?: GroupCurrencyBalance[];
}

/** Every currency a group holds for you, group currency first; legacy answers fall back. */
export function groupCurrencyBalances(group: GroupBalanceSource): GroupCurrencyBalance[] {
  const entries = group.userBalancesByCurrency
    ? group.userBalancesByCurrency.length > 0
      ? group.userBalancesByCurrency
      : [{ currency: group.currencyCode, amountMinor: 0 }]
    : [{ currency: group.currencyCode, amountMinor: group.userBalance }];
  return [...entries].sort(
    (a, b) =>
      Number(b.currency === group.currencyCode) - Number(a.currency === group.currencyCode) ||
      a.currency.localeCompare(b.currency),
  );
}

/** What a group row shows: each non-zero currency, or one settled line. */
export function groupBalanceLines(group: GroupBalanceSource): GroupCurrencyBalance[] {
  const nonZero = groupCurrencyBalances(group).filter((entry) => entry.amountMinor !== 0);
  return nonZero.length > 0 ? nonZero : [{ currency: group.currencyCode, amountMinor: 0 }];
}

/**
 * Your position across groups, one entry per currency: adding soles to dollars
 * would show a figure nobody owes. The currency of most groups goes first.
 */
export function netByCurrency(groups: GroupBalanceSource[]): CurrencyNet[] {
  const totals = new Map<string, CurrencyNet & { groups: number }>();
  for (const group of groups) {
    for (const { currency, amountMinor: userBalance } of groupCurrencyBalances(group)) {
      const t = totals.get(currency) ?? {
        currency,
        net: 0,
        owed: 0,
        owes: 0,
        groups: 0,
      };
      t.net += userBalance;
      if (userBalance > 0) t.owed += userBalance;
      else t.owes -= userBalance;
      t.groups += 1;
      totals.set(currency, t);
    }
  }
  if (totals.size === 0) return [{ currency: CURRENCIES.PEN, net: 0, owed: 0, owes: 0 }];

  const isSoles = (c: string) => (c === CURRENCIES.PEN ? 1 : 0);
  return [...totals.values()]
    .sort((a, b) => b.groups - a.groups || isSoles(b.currency) - isSoles(a.currency))
    .map(({ currency, net, owed, owes }) => ({ currency, net, owed, owes }));
}

/** Label of the total across groups. */
export function netLabel(net: number, t: Catalog): string {
  if (net > 0) return t.common.balance.inFavor;
  return net < 0 ? t.common.balance.against : t.common.balance.settled;
}

/** Label of your balance inside one group. */
export function balanceLabel(balance: number, t: Catalog): string {
  if (balance > 0) return t.common.balance.owed;
  return balance < 0 ? t.common.balance.owes : t.common.balance.even;
}
