const KEYWORDS: Array<readonly [string, string]> = [
  ["pizza", "🍕"],
  ["taxi", "🚕"],
  ["uber", "🚕"],
  ["cab", "🚕"],
  ["cerveza", "🍺"],
  ["beer", "🍺"],
  ["hostal", "🏨"],
  ["hotel", "🏨"],
  ["airbnb", "🏨"],
  ["desayuno", "🥐"],
  ["breakfast", "🥐"],
  ["almuerzo", "🍽️"],
  ["lunch", "🍽️"],
  ["cena", "🍽️"],
  ["dinner", "🍽️"],
  ["helado", "🍦"],
  ["ice cream", "🍦"],
  ["café", "☕"],
  ["cafe", "☕"],
  ["coffee", "☕"],
  ["super", "🛒"],
  ["mercado", "🛒"],
  ["supermarket", "🛒"],
  ["grocer", "🛒"],
  ["combustible", "⛽"],
  ["gasolina", "⛽"],
  ["gas", "⛽"],
];

export function expenseEmoji(description: string): string {
  const lower = description.toLowerCase();
  for (const [needle, emoji] of KEYWORDS) {
    if (lower.includes(needle)) return emoji;
  }
  return "💸";
}
