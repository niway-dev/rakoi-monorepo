import { RECURRING_FREQUENCIES } from "@rakoi/domain/constants";

import type { GroupMember, RecurringConfig } from "@/features/expenses/types";
import type { Catalog } from "@/i18n";
import { formatAmount } from "@/lib/format";
import { shortNames } from "@/lib/names";

import { isGroupAdmin } from "./permissions";

/** How many expenses a group with fixed ones shows before "Ver los N". */
const RECENT_EXPENSES = 3;

export interface FixedRow {
  id: string;
  title: string;
  caption: string;
  active: boolean;
  /** Label of the switch; null when you cannot pause or resume the item. */
  toggleLabel: string | null;
}

function frequencyLabel(frequency: string, t: Catalog): string {
  const labels: Record<string, string> = {
    [RECURRING_FREQUENCIES.WEEKLY]: t.wallet.frequencies.weekly,
    [RECURRING_FREQUENCIES.BIWEEKLY]: t.wallet.frequencies.biweekly,
    [RECURRING_FREQUENCIES.MONTHLY]: t.wallet.frequencies.monthly,
    [RECURRING_FREQUENCIES.YEARLY]: t.wallet.frequencies.yearly,
  };
  return labels[frequency] ?? frequency;
}

/** The rows of a group's "Fijos". Only admins get a switch: the API refuses anyone else. */
export function fixedRows(input: {
  configs: RecurringConfig[];
  members: GroupMember[];
  currentMemberId: string;
  /** A fixed expense has no currency of its own: it is the group's. */
  currency: string;
  t: Catalog;
}): FixedRow[] {
  const { configs, members, currentMemberId, currency, t } = input;
  const admin = isGroupAdmin(members, currentMemberId);
  const names = shortNames(members, currentMemberId, t);

  const captionOf = (config: RecurringConfig) => {
    if (!config.isActive) return t.group.fixedPaused;
    const frequency = frequencyLabel(config.frequency, t);
    // A member id, not a user id.
    if (config.payerId === currentMemberId) return t.group.fixedYouPay(frequency);
    const payer = names[config.payerId];
    return payer ? t.group.fixedMemberPays(frequency, payer) : frequency;
  };

  return configs.map((config) => {
    const title = `${config.name}, ${formatAmount(config.amount, currency)}`;
    return {
      id: config.id,
      title,
      caption: captionOf(config),
      active: config.isActive,
      toggleLabel: admin ? t.wallet.fixedToggleLabel(title) : null,
    };
  });
}

/**
 * Which expenses the group screen lists, newest first as the API sends them, and
 * what its heading offers. A group with fixed expenses shows the most recent ones
 * until expanded, so "Fijos" is not buried under the whole history.
 */
export function expensesShown<T>(input: {
  expenses: T[];
  /** How many fixed expenses the group has; undefined until that list arrives. */
  fixed: number | undefined;
  expanded: boolean;
}): { rows: T[]; action: "seeAll" | "whereItWent" | null } {
  const { expenses, fixed, expanded } = input;
  if (!expanded && fixed && expenses.length > RECENT_EXPENSES) {
    return { rows: expenses.slice(0, RECENT_EXPENSES), action: "seeAll" };
  }
  return { rows: expenses, action: expenses.length > 0 ? "whereItWent" : null };
}

/** Whether "Fijos" has to say it could not be read, or not refreshed. */
export function fixedListFailed(query: {
  data: unknown;
  isError: boolean;
  fetchStatus: "fetching" | "paused" | "idle";
}): boolean {
  // Offline, a first request waits without ever failing.
  return query.isError || (query.data === undefined && query.fetchStatus === "paused");
}
