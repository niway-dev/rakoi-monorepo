export interface NounForms {
  one: string;
  other: string;
}

/**
 * "1 persona", "4 personas"; "1 person", "4 people". Both languages use the singular only for one,
 * and Hermes has no `Intl.PluralRules`.
 */
export function plural(count: number, forms: NounForms): string {
  return `${count} ${count === 1 ? forms.one : forms.other}`;
}
