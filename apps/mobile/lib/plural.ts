import type { Locale } from "@/lib/locale-preference";

const ENGLISH_ES = /(s|x|z|ch|sh)$/;
const ENGLISH_CONSONANT_Y = /[^aeiou]y$/;

function englishPlural(noun: string): string {
  if (ENGLISH_CONSONANT_Y.test(noun)) return `${noun.slice(0, -1)}ies`;
  if (ENGLISH_ES.test(noun)) return `${noun}es`;
  return `${noun}s`;
}

/** "1 persona", "4 personas"; "1 expense", "4 expenses". */
export function plural(locale: Locale, count: number, noun: string): string {
  if (count === 1) return `${count} ${noun}`;
  const plural = locale === "en" ? englishPlural(noun) : `${noun}s`;
  return `${count} ${plural}`;
}
