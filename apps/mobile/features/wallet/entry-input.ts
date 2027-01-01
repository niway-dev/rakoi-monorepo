import type { LedgerEntryType } from "@rakoi/domain/constants";
import { CURRENCY_EXPONENT } from "@rakoi/domain/money";
import type { CurrencyCode } from "@rakoi/domain/money";

import type { Catalog } from "@/i18n";
import { parseAmountToCents } from "@/lib/format";
import type { CreateEntryInput } from "./types";

/** Build the payload of a new wallet entry, validated for its currency. */
export function buildEntryInput(
  i: {
    type: LedgerEntryType;
    amount: string;
    currency: string;
    category: string;
    description: string;
    /** Date-only value of the chosen day (UTC midnight). */
    date: string;
  },
  t: Catalog,
): { input: CreateEntryInput; error?: never } | { input?: never; error: string } {
  const exponent = CURRENCY_EXPONENT[i.currency as CurrencyCode] ?? 2;
  const amount = parseAmountToCents(i.amount, exponent) ?? 0;
  if (amount <= 0) return { error: t.add.amountInvalid };
  const description = i.description.trim();
  if (!description) return { error: t.add.descriptionRequired };
  return {
    input: {
      type: i.type,
      amount,
      currency: i.currency,
      category: i.category,
      description,
      date: i.date,
    },
  };
}
