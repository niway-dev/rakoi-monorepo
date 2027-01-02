import { RECURRING_FREQUENCIES } from "@rakoi/domain/constants";

import type { Catalog } from "@/i18n";

/** The words for how often something repeats; null for a frequency the app does not know. */
export function frequencyLabel(frequency: string, t: Catalog): string | null {
  switch (frequency) {
    case RECURRING_FREQUENCIES.WEEKLY:
      return t.wallet.frequencies.weekly;
    case RECURRING_FREQUENCIES.BIWEEKLY:
      return t.wallet.frequencies.biweekly;
    case RECURRING_FREQUENCIES.MONTHLY:
      return t.wallet.frequencies.monthly;
    case RECURRING_FREQUENCIES.YEARLY:
      return t.wallet.frequencies.yearly;
    default:
      return null;
  }
}
