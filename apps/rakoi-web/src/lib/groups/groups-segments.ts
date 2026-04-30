export type GroupSegmentable = { id: string; name: string; userBalance: number };

export type GroupsFilter = "all" | "owe" | "owed";

export type GroupsSegments<T extends GroupSegmentable> = {
  actionNeeded: T[];
  theyOweYou: T[];
  settled: T[];
};

export function segmentGroups<T extends GroupSegmentable>(groups: readonly T[]): GroupsSegments<T> {
  const actionNeeded: T[] = [];
  const theyOweYou: T[] = [];
  const settled: T[] = [];
  for (const g of groups) {
    if (g.userBalance < 0) actionNeeded.push(g);
    else if (g.userBalance > 0) theyOweYou.push(g);
    else settled.push(g);
  }
  return { actionNeeded, theyOweYou, settled };
}

export function applyGroupsFilter<T extends GroupSegmentable>(
  groups: readonly T[],
  filter: GroupsFilter,
  search: string,
): T[] {
  const needle = search.trim().toLowerCase();
  return groups.filter((g) => {
    if (filter === "owe" && g.userBalance >= 0) return false;
    if (filter === "owed" && g.userBalance <= 0) return false;
    if (needle && !g.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}
