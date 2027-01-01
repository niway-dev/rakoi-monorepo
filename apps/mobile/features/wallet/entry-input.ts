import { CURRENCIES, LEDGER_CATEGORY, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import type { LedgerEntryType } from "@rakoi/domain/constants";

import type { Catalog } from "@/i18n";
import { isoDay } from "@/lib/dates";
import { parseAmountToCents } from "@/lib/format";
import type { CreateEntryInput } from "./types";

/**
 * Build the payload of a new wallet entry. The mobile sheet asks only for the
 * type, the amount and a description, so the category is the generic one.
 */
export function buildEntryInput(
  i: {
    type: LedgerEntryType;
    amount: string;
    description: string;
    today?: Date;
  },
  t: Catalog,
): { input: CreateEntryInput; error?: never } | { input?: never; error: string } {
  const amount = parseAmountToCents(i.amount) ?? 0;
  if (amount <= 0) return { error: t.wallet.amountInvalid };
  const description = i.description.trim();
  if (!description) return { error: t.wallet.descriptionRequired };
  return {
    input: {
      type: i.type,
      amount,
      currency: CURRENCIES.PEN,
      category:
        i.type === LEDGER_ENTRY_TYPE.INCOME
          ? LEDGER_CATEGORY.INCOME_OTHER
          : LEDGER_CATEGORY.EXPENSE_OTHER,
      description,
      date: isoDay(i.today),
    },
  };
}
