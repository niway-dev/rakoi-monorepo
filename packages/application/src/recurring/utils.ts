import type { RecurringConfig } from "@rakoi/domain/types";

export function calculatePeriodEnd(start: Date, frequency: string): Date {
  const end = new Date(start);
  switch (frequency) {
    case "weekly":
      end.setDate(end.getDate() + 7);
      break;
    case "biweekly":
      end.setDate(end.getDate() + 14);
      break;
    case "monthly":
      end.setMonth(end.getMonth() + 1);
      break;
    case "yearly":
      end.setFullYear(end.getFullYear() + 1);
      break;
  }
  return end;
}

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
  const fmt = (d: Date) => d.toLocaleDateString("es-PE", { month: "short", day: "numeric" });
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
    return activeMembers.map((m) => m.memberId);
  }
}
