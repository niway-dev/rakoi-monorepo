import type { Locale } from "@/lib/locale-preference";

export interface NounForms {
  one: string;
  other: string;
}

/** "1 persona", "4 personas"; "1 person", "4 people". */
export function plural(locale: Locale, count: number, forms: NounForms): string {
  const form = new Intl.PluralRules(locale).select(count) === "one" ? forms.one : forms.other;
  return `${count} ${form}`;
}
