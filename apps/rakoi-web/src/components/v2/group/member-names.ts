/**
 * How each person is called on the screen: by first name, or by full name when
 * two people share a first name.
 */
export function memberNames(
  people: ReadonlyArray<{ memberId: string; name: string }>,
  unnamed: string,
): Map<string, string> {
  const full = people.map(({ memberId, name }) => ({ memberId, name: name?.trim() || unnamed }));
  const first = (name: string) => (name === unnamed ? name : name.split(/\s+/)[0]!);
  const count = new Map<string, number>();
  for (const { name } of full) count.set(first(name), (count.get(first(name)) ?? 0) + 1);

  return new Map(
    full.map(({ memberId, name }) => [memberId, count.get(first(name)) === 1 ? first(name) : name]),
  );
}
