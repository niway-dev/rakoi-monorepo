import {
  debtsByCurrency,
  payableForDebt,
  pendingForDebt,
  pendingPayments,
} from "@/features/expenses/expense-view";
import { withMethod } from "@/features/expenses/payment-methods";
import type { SimplifiedDebt } from "@/features/expenses/types";
import type { GroupBalances } from "@/features/notifications/feed";
import type { ConfirmEntryVariables } from "@/features/wallet/confirm-entry";
import type { IncomeCard, PendingBill, WalletDashboard } from "@/features/wallet/types";
import type { Catalog } from "@/i18n";
import { daysFromToday, dueLabel } from "@/lib/dates";
import { formatAmount } from "@/lib/format";
import type { Locale } from "@/lib/locale-preference";
import { firstName, shortNames } from "@/lib/names";

/** A bill due within this many days (or overdue) belongs in "Te toca ahora". */
const BILL_WINDOW_DAYS = 3;

export interface PendingFriend {
  friendshipId: string;
  name: string | null;
  email: string | null;
}

export type TodoSection = "now" | "later";

export type TodoAction =
  | { kind: "confirmPayment"; paymentId: string; groupId: string }
  | ({ kind: "confirmEntry" } & ConfirmEntryVariables)
  | { kind: "acceptFriend"; friendshipId: string }
  | {
      kind: "remind";
      groupId: string;
      debtorMemberId: string;
      amount: number;
      currency: string;
    }
  | {
      kind: "settle";
      groupId: string;
      debt: SimplifiedDebt;
      pending: number;
      payable: number;
      creditorIsOffline: boolean;
      names: Record<string, string>;
      currentMemberId: string;
      currency: string;
    };

/** Whether an in-flight remind request belongs to this row, not just its pair. */
export function isRemindPending(
  variables: { groupId: string; debtorMemberId: string; currency: string } | undefined,
  action: { groupId: string; debtorMemberId: string; currency: string },
): boolean {
  return (
    variables?.groupId === action.groupId &&
    variables?.debtorMemberId === action.debtorMemberId &&
    variables?.currency === action.currency
  );
}

export interface TodoItem {
  /** Stable key across refreshes. */
  id: string;
  kind: "payment" | "bill" | "income" | "friend" | "owe" | "owed";
  /** Name behind the row, for the avatar. */
  who: string;
  title: string;
  detail: string;
  /** Label of the one-tap button, or null when the row only opens a place. */
  actionLabel: string | null;
  action: TodoAction | null;
  /** Only bills can be undone after they are handled. */
  undo: boolean;
  groupId: string | null;
}

export interface TodoLists {
  now: TodoItem[];
  later: TodoItem[];
}

export interface TodoInput {
  balances: GroupBalances[];
  friends: PendingFriend[];
  wallet: WalletDashboard | null;
  /** Last month's dashboard, so overdue bills do not vanish on the 1st. */
  previousWallet?: WalletDashboard | null;
  locale: Locale;
  t: Catalog;
  now?: Date;
}

function paymentItems({ group, balances: data }: GroupBalances, t: Catalog): TodoItem[] {
  return pendingPayments(data, group).map((p) => ({
    id: `payment:${p.id}`,
    kind: "payment",
    who: p.from,
    title: t.activity.paymentTitle(firstName(p.from), formatAmount(p.amount, p.currency)),
    detail: `${p.groupName}${withMethod(p.method, t)}`,
    actionLabel: t.home.received,
    action: { kind: "confirmPayment", paymentId: p.id, groupId: p.groupId },
    undo: false,
    groupId: p.groupId,
  }));
}

function billItems(bills: PendingBill[], locale: Locale, t: Catalog, now: Date): TodoItem[] {
  const seen = new Set<string>();
  return bills
    .filter((bill) => {
      if (seen.has(bill.billEntryId)) return false;
      seen.add(bill.billEntryId);
      return true;
    })
    .filter((bill) => bill.status !== "skipped")
    .filter((bill) => bill.entryId !== null)
    .filter((bill) => daysFromToday(bill.dueDate, now) <= BILL_WINDOW_DAYS)
    .map((bill) => {
      const due = dueLabel(bill.dueDate, locale, now);
      return {
        id: `bill:${bill.billEntryId}`,
        kind: "bill",
        who: bill.name,
        title: `${bill.name}, ${formatAmount(bill.amount, bill.currency)}`,
        detail: `${t.tabs.wallet}, ${due.charAt(0).toLowerCase()}${due.slice(1)}`,
        actionLabel: t.wallet.paid,
        action: {
          kind: "confirmEntry",
          entryId: bill.entryId!,
          amount: bill.amount,
          note: bill.note,
        },
        undo: true,
        groupId: null,
      };
    });
}

function incomeItems(cards: IncomeCard[], t: Catalog, now: Date): TodoItem[] {
  const seen = new Set<string>();
  return cards
    .filter((card) => {
      if (seen.has(card.billEntryId)) return false;
      seen.add(card.billEntryId);
      return true;
    })
    .filter((card) => card.paidAt === null && card.status !== "skipped")
    .filter((card) => card.entryId !== null)
    .filter((card) => daysFromToday(card.dueDate, now) <= 0)
    .map((card) => {
      const enters = t.wallet.entersDay(new Date(card.dueDate).getUTCDate());
      return {
        id: `income:${card.billEntryId}`,
        kind: "income",
        who: card.name,
        title: `${card.name}, ${formatAmount(card.amount, card.currency)}`,
        detail: `${t.tabs.wallet}, ${enters.charAt(0).toLowerCase()}${enters.slice(1)}`,
        actionLabel: t.wallet.entered,
        action: {
          kind: "confirmEntry",
          entryId: card.entryId!,
          amount: card.amount,
          note: card.note,
        },
        undo: true,
        groupId: null,
      };
    });
}

function friendItems(friends: PendingFriend[], t: Catalog): TodoItem[] {
  return friends.map((friend) => {
    const who = friend.name ?? friend.email ?? "";
    return {
      id: `friend:${friend.friendshipId}`,
      kind: "friend",
      who,
      title: t.home.friendRequest(who),
      detail: t.activity.friendRequestLabel,
      actionLabel: t.activity.accept,
      action: { kind: "acceptFriend", friendshipId: friend.friendshipId },
      undo: false,
      groupId: null,
    };
  });
}

function debtItems(balances: GroupBalances, t: Catalog): TodoItem[] {
  const { group, balances: data } = balances;
  const { currentMemberId, currencyCode: groupCurrency, memberBreakdown, settlements } = data;
  const names = shortNames(
    memberBreakdown.map((m) => ({ id: m.memberId, displayName: m.displayName })),
    currentMemberId,
    t,
  );
  const isOffline = (memberId: string) =>
    memberBreakdown.some((m) => m.memberId === memberId && m.isOffline);

  return debtsByCurrency(data, groupCurrency)
    .filter((debt) => debt.amount > 0)
    .flatMap((debt): TodoItem[] => {
      const currency = debt.currency;
      const id = `debt:${group.id}:${debt.fromMemberId}:${debt.toMemberId}:${currency}`;
      if (debt.fromMemberId === currentMemberId) {
        const payable = payableForDebt(debt, settlements, currency, groupCurrency);
        const pending = pendingForDebt(debt, settlements, currency, groupCurrency);
        const waiting = payable === 0;
        const to = names[debt.toMemberId] ?? firstName(debt.toName);
        return [
          {
            id,
            kind: "owe",
            who: debt.toName,
            title: t.home.oweDebt(to, formatAmount(debt.amount, currency)),
            detail: waiting
              ? `${group.name}, ${t.balances.pending(formatAmount(pending, currency))}`
              : group.name,
            actionLabel: waiting ? null : t.home.pay,
            action: waiting
              ? null
              : {
                  kind: "settle",
                  groupId: group.id,
                  debt,
                  pending,
                  payable,
                  creditorIsOffline: isOffline(debt.toMemberId),
                  names,
                  currentMemberId,
                  currency,
                },
            undo: false,
            groupId: group.id,
          },
        ];
      }
      if (debt.toMemberId === currentMemberId) {
        const pending = pendingForDebt(debt, settlements, currency, groupCurrency);
        const remaining = debt.amount - pending;
        // The payment waiting for confirmation is already a row in "Te toca ahora".
        if (remaining <= 0) return [];
        const offline = isOffline(debt.fromMemberId);
        const from = names[debt.fromMemberId] ?? firstName(debt.fromName);
        return [
          {
            id,
            kind: "owed",
            who: debt.fromName,
            title: t.home.owedToYou(from, formatAmount(remaining, currency)),
            detail: group.name,
            actionLabel: offline ? null : t.home.remind,
            action: offline
              ? null
              : {
                  kind: "remind",
                  groupId: group.id,
                  debtorMemberId: debt.fromMemberId,
                  amount: remaining,
                  currency,
                },
            undo: false,
            groupId: group.id,
          },
        ];
      }
      return [];
    });
}

/**
 * What waits for the person on Inicio, built from data the app already loads:
 * group balances, pending friend requests and the wallet dashboard. Every
 * currency keeps its own figure; amounts of different currencies are never added.
 */
export function buildTodo(input: TodoInput): TodoLists {
  const { balances, friends, wallet, previousWallet, locale, t } = input;
  const now = input.now ?? new Date();
  const bills = [...(wallet?.pendingBills ?? []), ...(previousWallet?.pendingBills ?? [])];
  const income = [...(wallet?.expectedIncome ?? []), ...(previousWallet?.expectedIncome ?? [])];
  const nowItems: TodoItem[] = [
    ...balances.flatMap((b) => paymentItems(b, t)),
    ...billItems(bills, locale, t, now),
    ...incomeItems(income, t, now),
    ...friendItems(friends, t),
  ];
  const laterItems = balances.flatMap((b) => debtItems(b, t));
  return { now: nowItems, later: laterItems };
}

/** A row that was handled locally until the screen reloads or loses focus. */
export interface HandledEntry {
  item: TodoItem;
  section: TodoSection;
  /** Position in its section when it was handled. */
  index: number;
}

/**
 * Puts handled rows back where they were, marked as done by the caller. A row
 * whose source dropped it stays visible in its place; one still in the source
 * is not repeated.
 */
export function withHandled(lists: TodoLists, handled: Record<string, HandledEntry>): TodoLists {
  const place = (section: TodoSection): TodoItem[] => {
    const items = lists[section].filter((item) => !handled[item.id]);
    const kept = Object.values(handled)
      .filter((entry) => entry.section === section)
      .sort((a, b) => a.index - b.index);
    for (const entry of kept) {
      items.splice(Math.min(entry.index, items.length), 0, entry.item);
    }
    return items;
  };
  return { now: place("now"), later: place("later") };
}
