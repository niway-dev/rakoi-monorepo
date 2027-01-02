import { filterGroups } from "./filter-groups";
import { groupBalanceLines, type GroupBalanceSource } from "./net-summary";

/** Nothing pending in any currency: amounts of two currencies never cancel out. */
export function isSettled(group: GroupBalanceSource): boolean {
  return groupBalanceLines(group).every((line) => line.amountMinor === 0);
}

export interface GroupSections<T> {
  active: T[];
  settled: T[];
  /** Whether the settled rows are shown. */
  open: boolean;
  /** False when the list is open for a reason of its own, so there is nothing to toggle. */
  canToggle: boolean;
}

/** What Grupos lists: the groups the search matches, with the settled ones apart. */
export function groupSections<T extends GroupBalanceSource & { name: string }>({
  groups,
  query,
  chosenOpen,
}: {
  /** Every group of the person, not only the matches. */
  groups: T[];
  query: string;
  /** Whether the person last left the settled list open. */
  chosenOpen: boolean;
}): GroupSections<T> {
  const matches = filterGroups(groups, query);
  // With no active group a closed list would leave the screen looking empty, and
  // a closed one while searching would hide a match.
  const forced = groups.every(isSettled) || !!query.trim();
  return {
    active: matches.filter((group) => !isSettled(group)),
    settled: matches.filter(isSettled),
    open: forced || chosenOpen,
    canToggle: !forced,
  };
}
