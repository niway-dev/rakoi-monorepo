import type { GroupSummary } from "@rakoi/api-contract";

/**
 * Nobody owes me in this group and I owe nobody, in any currency. The server
 * lists only the currencies with a balance; their sum can be zero with debts open.
 */
export function isSettled(group: Pick<GroupSummary, "userBalancesByCurrency">): boolean {
  return group.userBalancesByCurrency.length === 0;
}
