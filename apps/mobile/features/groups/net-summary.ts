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

/**
 * Your position across groups, one entry per currency: adding soles to dollars
 * would show a figure nobody owes. The currency of most groups goes first.
 */
export function netByCurrency(
  groups: { currencyCode: string; userBalance: number }[],
): CurrencyNet[] {
  const totals = new Map<string, CurrencyNet & { groups: number }>();
  for (const { currencyCode, userBalance } of groups) {
    const t = totals.get(currencyCode) ?? {
      currency: currencyCode,
      net: 0,
      owed: 0,
      owes: 0,
      groups: 0,
    };
    t.net += userBalance;
    if (userBalance > 0) t.owed += userBalance;
    else t.owes -= userBalance;
    t.groups += 1;
    totals.set(currencyCode, t);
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
