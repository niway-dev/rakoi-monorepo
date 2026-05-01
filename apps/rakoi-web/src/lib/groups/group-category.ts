export type CategoryIcon = { emoji: string; bg: string };

export const CATEGORY_ICONS = {
  travel: { emoji: "✈️", bg: "bg-blue-950/40" },
  home: { emoji: "🏠", bg: "bg-orange-950/40" },
  food: { emoji: "🍽️", bg: "bg-amber-950/40" },
  beach: { emoji: "🏖️", bg: "bg-cyan-950/40" },
  grocery: { emoji: "🛒", bg: "bg-green-950/40" },
  other: { emoji: "💰", bg: "bg-zinc-800/60" },
} as const satisfies Record<string, CategoryIcon>;

export function getCategoryIcon(category: string): CategoryIcon {
  return (CATEGORY_ICONS as Record<string, CategoryIcon>)[category] ?? CATEGORY_ICONS.other;
}
