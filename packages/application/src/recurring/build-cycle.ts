import { CURRENCY_INFO, NOTIFICATION_TYPES, type Currency } from "@rakoi/domain/constants";
import { dueDateAfter } from "@rakoi/domain/recurring";
import type { NewRecurringCycle } from "@rakoi/domain/repositories";
import type { Group, RecurringConfig } from "@rakoi/domain/types";
import type { CycleProblem } from "../errors/recurring.errors";
import { calculateSplits, filterParticipatingMembers, formatPeriod } from "./utils";

export type CycleInput = {
  config: RecurringConfig;
  group: Pick<Group, "id" | "name" | "currencyCode" | "createdById">;
  activeMembers: { memberId: string; userId: string | null; isOffline: boolean }[];
  /** The due date this cycle belongs to. */
  date: Date;
  now: Date;
  /** Who asked for it. Null for the daily job, which acts in nobody's name. */
  actorId: string | null;
};

export type BuiltCycle = { cycle: NewRecurringCycle } | { problem: CycleProblem };

/** To the cent: nobody looks at the cycle before it is written. */
function customSplitStillAddsUp(config: RecurringConfig, memberIds: string[]): boolean {
  try {
    const custom = JSON.parse(config.customSplits ?? "") as Record<string, unknown>;
    const amounts = memberIds.map((id) => custom[id] ?? 0);
    return (
      amounts.every((amount) => Number.isInteger(amount) && (amount as number) >= 0) &&
      (amounts as number[]).reduce((sum, amount) => sum + amount, 0) === config.amount
    );
  } catch {
    return false;
  }
}

/** Everything the cycle of `config` due on `date` writes, or why it cannot be written. */
export function buildCycle(input: CycleInput): BuiltCycle {
  const { config, group, activeMembers, date, now, actorId } = input;

  const nextDueDate = dueDateAfter(config, date);
  if (!nextDueDate) return { problem: "invalid_schedule" };

  const payer = activeMembers.find((m) => m.memberId === config.payerId);
  if (!payer) return { problem: "payer_left" };

  const participating = [...new Set(filterParticipatingMembers(config, activeMembers))];
  if (participating.length === 0) return { problem: "no_participants" };

  const custom = config.splitMode === "custom";
  if (custom && !customSplitStillAddsUp(config, participating)) {
    return { problem: "split_mismatch" };
  }

  const splits = calculateSplits(
    config.amount,
    config.splitMode,
    config.customSplits,
    participating,
  );

  const { symbol, decimalPlaces } = CURRENCY_INFO[group.currencyCode as Currency];
  const total = (config.amount / 10 ** decimalPlaces).toFixed(decimalPlaces);
  const title = `${config.name} — ${symbol}${total}`;

  return {
    cycle: {
      configId: config.id,
      groupId: group.id,
      expectedNextDueDate: config.nextDueDate,
      nextDueDate,
      periodStart: date,
      periodEnd: nextDueDate,
      createdAt: now,
      expense: {
        description: `${config.name} — ${formatPeriod(date, nextDueDate)}`,
        amount: config.amount,
        currencyCode: group.currencyCode,
        splitType: custom ? "amounts" : "even",
        createdById: actorId ?? payer.userId ?? group.createdById,
        payers: [{ memberId: payer.memberId, amount: config.amount }],
        splits,
      },
      settlements: splits
        .filter((s) => s.memberId !== payer.memberId && s.amount > 0)
        .map((s) => ({ debtorId: s.memberId, creditorId: payer.memberId, amount: s.amount })),
      notifications: activeMembers.flatMap((m) =>
        m.userId &&
        !m.isOffline &&
        m.userId !== actorId &&
        (m.memberId === payer.memberId || participating.includes(m.memberId))
          ? [
              {
                userId: m.userId,
                type: NOTIFICATION_TYPES.EXPENSE_ADDED,
                title,
                body: `New billing period in ${group.name}`,
                data: { group_id: group.id, config_id: config.id },
              },
            ]
          : [],
      ),
    },
  };
}
