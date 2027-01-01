const JOINING_WORDS = new Set("a al and de del el en in la las los of the to y".split(" "));

/** Two letters that stand for a person or group: "Viaje a Cusco" → "VC". */
export function getInitials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const meaningful = words.filter((word) => !JOINING_WORDS.has(word.toLowerCase()));
  const [first, second] = meaningful.length > 0 ? meaningful : words;
  if (!first) return "?";
  // Spreading takes code points, so a letter outside the BMP is not cut in half.
  const letters = second ? [...first][0]! + [...second][0]! : [...first].slice(0, 2).join("");
  return letters.toUpperCase();
}
