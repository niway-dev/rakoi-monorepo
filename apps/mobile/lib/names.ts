import type { Catalog } from "@/i18n";

const LINKING_WORDS = new Set(["a", "al", "de", "del", "el", "en", "la", "las", "los", "y"]);

function words(name: string): string[] {
  const plain = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return plain.trim().split(/\s+/).filter(Boolean);
}

function lettersOf(parts: string[]): string {
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0]!.slice(0, 2) : parts[0]![0]! + parts[1]![0]!;
  return letters.toUpperCase();
}

/** "Andrea Salas" → "AS"; a single name gives its first two letters. */
export function initials(name: string): string {
  return lettersOf(words(name));
}

/** "Viaje a Cusco" → "CU" (the place tells groups apart); "Cenas del viernes" → "CV". */
export function groupInitials(name: string): string {
  const all = words(name);
  const place = all.length > 2 && ["a", "en"].includes(all[all.length - 2]!.toLowerCase());
  if (place) return lettersOf(all.slice(-1));
  const main = all.filter((w) => !LINKING_WORDS.has(w.toLowerCase()));
  return lettersOf(main.length > 0 ? main : all);
}

/** Display name per member id: "Tú" for you, first names, full names on a clash. */
export function shortNames(
  members: { id: string; displayName: string }[],
  currentMemberId: string,
  t: Catalog,
): Record<string, string> {
  const first = (name: string) => name.trim().split(/\s+/)[0] || name;
  const others = members.filter((m) => m.id !== currentMemberId);
  const isShared = (name: string) =>
    others.filter((m) => first(m.displayName) === first(name)).length > 1;
  const result: Record<string, string> = {};
  for (const m of members) {
    if (m.id === currentMemberId) result[m.id] = t.common.you;
    else result[m.id] = isShared(m.displayName) ? m.displayName : first(m.displayName);
  }
  return result;
}

/** "Lucía", "Lucía y Diego", "Lucía y 2 más". */
export function joinNames(names: string[], t: Catalog): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} ${t.common.and} ${names[1]}`;
  return `${names[0]} ${t.common.andMore(names.length - 1)}`;
}

/** Every item named: "A", "A y B", "A, B y C". */
export function listAll(items: string[], t: Catalog): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${t.common.and} ${items[items.length - 1]}`;
}

/** "Lucía Paredes" → "Lucía". A blank name stays as it is. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
