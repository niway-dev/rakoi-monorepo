import { expenseCurrency, myShare, pendingPayments } from "@/features/expenses/expense-view";
import { withMethod } from "@/features/expenses/payment-methods";
import type { BalancesData } from "@/features/expenses/types";
import type { Catalog } from "@/i18n";
import { formatAmount, splitAmount } from "@/lib/format";
import { firstName, joinNames } from "@/lib/names";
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

function paymentItems({ group, balances }: GroupBalances, t: Catalog): FeedItem[] {
  return pendingPayments(balances, group).map((p) => ({
    kind: "payment",
    id: p.id,
    groupId: p.groupId,
    who: p.from,
    title: t.activity.paymentTitle(firstName(p.from), formatAmount(p.amount, p.currency)),
    detail: `${p.groupName}${withMethod(p.method, t)}`,
    createdAt: p.createdAt,
    unread: true,
  }));
}

function expenseItems({ group, balances }: GroupBalances, now: Date, t: Catalog): FeedItem[] {
  const { currentMemberId, currencyCode, expenses } = balances;
  return expenses
    .filter((e) => !e.paidBy.some((p) => p.memberId === currentMemberId))
    .filter((e) => now.getTime() - new Date(e.createdAt).getTime() < EXPENSE_WINDOW_MS)
    .map((e) => {
      const currency = expenseCurrency(e, currencyCode);
      const share = myShare(e, currentMemberId);
      const part =
        share > 0 ? t.activity.yourShare(splitAmount(share, currency).value) : t.activity.noShare;
      return {
        kind: "expense",
        id: e.id,
        groupId: group.id,
        who: e.paidBy[0]?.displayName ?? group.name,
        title: t.activity.expenseTitle(
          joinNames(
            e.paidBy.map((p) => firstName(p.displayName)),
            t,
          ),
          e.description,
        ),
        detail: `${formatAmount(e.amount, currency)}, ${part}`,
        createdAt: e.createdAt,
        unread: false,
      };
    });
}

function notificationItem(
  n: NotificationRow,
  pendingRequests: ReadonlySet<string> | null,
  t: Catalog,
): FeedItem {
  const target = notificationTarget(n);
  const copy = notificationCopy(n, t);
  const answered =
    target?.kind === "friend-request" &&
    (pendingRequests ? !pendingRequests.has(target.friendshipId) : n.isRead);
  return {
    kind: "notification",
    id: n.id,
    ...copy,
    detail: answered ? null : copy.detail,
    createdAt: n.createdAt,
    unread: !n.isRead,
    target: answered ? null : target,
  };
}

/**
 * Everything that happened around you, newest first. The API notifies neither
 * new expenses nor payments that wait for your confirmation, so both are read
 * from the balances of each group. `pendingRequests` holds the friend requests
 * still open, or null when that is unknown.
 */
export function buildFeed(
  groups: GroupBalances[],
  notifications: NotificationRow[],
  pendingRequests: ReadonlySet<string> | null,
  t: Catalog,
  now = new Date(),
): FeedItem[] {
  const items: FeedItem[] = [
    ...groups.flatMap((g) => paymentItems(g, t)),
    ...groups.flatMap((g) => expenseItems(g, now, t)),
    ...notifications.map((n) => notificationItem(n, pendingRequests, t)),
  ];
  return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
