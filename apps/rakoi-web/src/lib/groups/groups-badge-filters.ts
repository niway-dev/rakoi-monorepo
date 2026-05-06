import { CATEGORY_ICONS } from "./group-category";

export type BadgeFilterable = {
  id: string;
  category: string;
  userBalance: number;
  pinnedAt: string | null;
};

export type FixedBadge = { type: "fixed"; value: "all" | "pinned" | "owe" | "owed"; label: string };
export type CategoryBadge = { type: "category"; value: string; label: string; emoji: string };
export type BadgeFilter = FixedBadge["value"] | string;

export const FIXED_BADGES: FixedBadge[] = [
  { type: "fixed", value: "all", label: "All" },
  { type: "fixed", value: "pinned", label: "Pinned" },
  { type: "fixed", value: "owe", label: "You Owe" },
  { type: "fixed", value: "owed", label: "Owed to You" },
];

export function computeDynamicBadges<T extends BadgeFilterable>(
  groups: readonly T[],
): CategoryBadge[] {
  const seen = new Set<string>();
  const badges: CategoryBadge[] = [];
  for (const g of groups) {
    if (g.category === "other" || seen.has(g.category)) continue;
    seen.add(g.category);
    const icon = (CATEGORY_ICONS as Record<string, { emoji: string }>)[g.category];
    badges.push({
      type: "category",
      value: g.category,
      label: g.category,
      emoji: icon?.emoji ?? "💰",
    });
  }
  return badges;
}

export function applyBadgeFilter<T extends BadgeFilterable & { name: string }>(
  groups: readonly T[],
  filter: BadgeFilter,
  search: string,
): T[] {
  const needle = search.trim().toLowerCase();
  return groups.filter((g) => {
    if (filter === "pinned" && !g.pinnedAt) return false;
    if (filter === "owe" && g.userBalance >= 0) return false;
    if (filter === "owed" && g.userBalance <= 0) return false;
    if (filter !== "all" && filter !== "pinned" && filter !== "owe" && filter !== "owed") {
      if (g.category !== filter) return false;
    }
    if (needle && !g.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}

export function sortWithPinnedFirst<T extends BadgeFilterable>(groups: T[]): T[] {
  return [...groups].sort((a, b) => {
    if (a.pinnedAt && !b.pinnedAt) return -1;
    if (!a.pinnedAt && b.pinnedAt) return 1;
    return 0;
  });
}
