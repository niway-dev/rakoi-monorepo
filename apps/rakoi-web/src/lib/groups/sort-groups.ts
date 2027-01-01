export type Pinnable = {
  pinnedAt: string | null;
};

export function sortWithPinnedFirst<T extends Pinnable>(groups: T[]): T[] {
  return [...groups].sort((a, b) => {
    if (a.pinnedAt && !b.pinnedAt) return -1;
    if (!a.pinnedAt && b.pinnedAt) return 1;
    return 0;
  });
}
