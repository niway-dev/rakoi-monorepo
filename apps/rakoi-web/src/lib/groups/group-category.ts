export type CategoryIcon = { emoji: string; bg: string };

export const CATEGORY_ICONS = {
  travel: { emoji: "✈️", bg: "bg-blue-100 dark:bg-blue-950/40" },
  home: { emoji: "🏠", bg: "bg-orange-100 dark:bg-orange-950/40" },
  food: { emoji: "🍽️", bg: "bg-amber-100 dark:bg-amber-950/40" },
  beach: { emoji: "🏖️", bg: "bg-cyan-100 dark:bg-cyan-950/40" },
  grocery: { emoji: "🛒", bg: "bg-green-100 dark:bg-green-950/40" },
  other: { emoji: "💰", bg: "bg-surface-raised" },
} as const satisfies Record<string, CategoryIcon>;

export function getCategoryIcon(category: string): CategoryIcon {
  return (CATEGORY_ICONS as Record<string, CategoryIcon>)[category] ?? CATEGORY_ICONS.other;
}
