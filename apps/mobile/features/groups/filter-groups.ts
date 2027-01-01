/** Case and accents do not matter when looking for a group by name. */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Groups whose name contains the query, ignoring accents and case. */
export function filterGroups<T extends { name: string }>(groups: T[], query: string): T[] {
  const needle = plain(query);
  if (!needle) return groups;
  return groups.filter((group) => plain(group.name).includes(needle));
}
