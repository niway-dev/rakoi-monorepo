import type { RecurringConfig } from "@rakoi/domain/types";

export const laterOf = (a: Date, b: Date): Date => (a > b ? a : b);

export function calculateSplits(
  totalAmount: number,
  splitMode: string,
  customSplitsJson: string | null,
  memberIds: string[],
): { memberId: string; amount: number }[] {
  if (splitMode === "custom" && customSplitsJson) {
    try {
      const custom = JSON.parse(customSplitsJson) as Record<string, number>;
      return memberIds.map((id) => ({ memberId: id, amount: custom[id] ?? 0 }));
    } catch {
      // Fall through to equal split
    }
  }
  const perPerson = Math.floor(totalAmount / memberIds.length);
  const remainder = totalAmount - perPerson * memberIds.length;
  return memberIds.map((id, i) => ({
    memberId: id,
    amount: perPerson + (i < remainder ? 1 : 0),
  }));
}

export function formatPeriod(start: Date, end: Date): string {
  // Due dates are UTC days: without the zone a server west of it names the day before.
  const fmt = (d: Date) =>
    d.toLocaleDateString("es-PE", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${fmt(start)} - ${fmt(end)}`;
}

export function filterParticipatingMembers(
  config: Pick<RecurringConfig, "memberIds">,
  activeMembers: { memberId: string }[],
): string[] {
  if (!config.memberIds) {
    return activeMembers.map((m) => m.memberId);
  }
  try {
    const configIds = JSON.parse(config.memberIds) as string[];
    const activeSet = new Set(activeMembers.map((m) => m.memberId));
    return configIds.filter((id) => activeSet.has(id));
  } catch {
    // Someone was left out on purpose: charging everyone would be wrong.
    return [];
  }
}
