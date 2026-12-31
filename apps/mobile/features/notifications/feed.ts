import { myShare, pendingPayments } from "@/features/expenses/expense-view";
import { withMethod } from "@/features/expenses/payment-methods";
import type { BalancesData } from "@/features/expenses/types";
import { formatAmount, splitAmount } from "@/lib/format";
import { joinNames } from "@/lib/names";
import { notificationCopy, notificationTarget } from "./copy";
import type { NotificationTarget } from "./copy";
import type { NotificationRow } from "./types";

const EXPENSE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

interface FeedItemBase {
  id: string;
  /** Name behind the event, used for the avatar. */
  who: string;
  title: string;
  detail: string | null;
  createdAt: string;
  unread: boolean;
}

export type FeedItem =
  /** A payment someone says they made to you: it waits for your answer. */
  | (FeedItemBase & { kind: "payment"; groupId: string })
  | (FeedItemBase & { kind: "expense"; groupId: string })
  | (FeedItemBase & { kind: "notification"; target: NotificationTarget | null });

export interface GroupBalances {
  group: { id: string; name: string };
  balances: BalancesData;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

function paymentItems({ group, balances }: GroupBalances): FeedItem[] {
  return pendingPayments(balances, group).map((p) => ({
    kind: "payment",
    id: p.id,
    groupId: p.groupId,
    who: p.from,
    title: `${firstName(p.from)} te pagó ${formatAmount(p.amount, p.currency)}`,
    detail: `${p.groupName}${withMethod(p.method)}`,
    createdAt: p.createdAt,
    unread: true,
  }));
}

function expenseItems({ group, balances }: GroupBalances, now: Date): FeedItem[] {
  const { currentMemberId, currencyCode, expenses } = balances;
  return expenses
    .filter((e) => !e.paidBy.some((p) => p.memberId === currentMemberId))
    .filter((e) => now.getTime() - new Date(e.createdAt).getTime() < EXPENSE_WINDOW_MS)
    .map((e) => {
      const share = myShare(e, currentMemberId);
      const part =
        share > 0 ? `tu parte ${splitAmount(share, currencyCode).value}` : "no te toca nada";
      return {
        kind: "expense",
        id: e.id,
        groupId: group.id,
        who: e.paidBy[0]?.displayName ?? group.name,
        title: `${joinNames(e.paidBy.map((p) => firstName(p.displayName)))} pagó ${e.description}`,
        detail: `${formatAmount(e.amount, currencyCode)}, ${part}`,
        createdAt: e.createdAt,
        unread: false,
      };
    });
}

/**
 * Everything that happened around you, newest first. The API notifies neither
 * new expenses nor payments that wait for your confirmation, so both are read
 * from the balances of each group.
 */
export function buildFeed(
  groups: GroupBalances[],
  notifications: NotificationRow[],
  now = new Date(),
): FeedItem[] {
  const items: FeedItem[] = [
    ...groups.flatMap(paymentItems),
    ...groups.flatMap((g) => expenseItems(g, now)),
    ...notifications.map(
      (n): FeedItem => ({
        kind: "notification",
        id: n.id,
        ...notificationCopy(n),
        createdAt: n.createdAt,
        unread: !n.isRead,
        target: notificationTarget(n),
      }),
    ),
  ];
  return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
