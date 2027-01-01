import type { GroupSummary } from "@rakoi/api-contract";

/** Nobody owes me in this group and I owe nobody. */
export function isSettled(group: Pick<GroupSummary, "userBalance">): boolean {
  return group.userBalance === 0;
}
