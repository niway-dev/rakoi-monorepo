import type { NotificationRow } from "@rakoi/api-contract";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { memberNames } from "../group/member-names";
import type { InboxGroup } from "./inbox-model";

/*
 * The server writes its titles in English, with amounts that are not always
 * right. This reads each notification's data so the screen can say it in the
 * person's language, and falls back to the server's words when it cannot.
 */

export type NewsLink = { to: "group"; groupId: string } | { to: "friends" } | null;

export type NewsItem = { id: string; createdAt: string; link: NewsLink } & (
  | {
      kind: "expenseAdded";
      name: string;
      description: string;
      shareMinor: number;
      currency: string;
    }
  | { kind: "memberJoined"; name: string; groupName: string }
  | {
      kind: "paymentConfirmed" | "paymentDisputed";
      name: string;
      amountMinor: number;
      currency: string;
      groupName: string;
    }
  | { kind: "reminder"; name: string; amount: string; groupName: string }
  | { kind: "friendAccepted"; name: string }
  | { kind: "plain"; title: string; body: string | null }
);

type Data = Record<string, unknown>;

function parseData(raw: string | null): Data {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Data)
      : {};
  } catch {
    return {};
  }
}

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

/** "Ana" out of "Ana joined Cusco", or nothing when the words differ. */
const before = (title: string, ending: string) =>
  title.endsWith(ending) ? title.slice(0, -ending.length) || undefined : undefined;

function namesIn(group: InboxGroup | undefined) {
  const members = group?.balances?.memberBreakdown ?? [];
  const names = memberNames(
    members.map((m) => ({ memberId: m.memberId, name: m.displayName })),
    "",
  );
  return {
    byId: (memberId: string) => names.get(memberId),
    /** As the group calls the only person with that name. */
    byFullName: (fullName: string) => {
      const matches = members.filter((m) => m.displayName === fullName);
      return (matches.length === 1 && names.get(matches[0]!.memberId)) || fullName;
    },
  };
}

const findPayment = (group: InboxGroup | undefined, paymentId: string | undefined) =>
  group?.balances?.settlements
    .flatMap((s) =>
      s.payments.map((p) => ({
        id: p.id,
        amountMinor: p.amount,
        currency: s.fromCurrency ?? group.balances!.currencyCode,
        creditorId: s.creditorId,
        creditorName: s.creditorName,
      })),
    )
    .find((p) => p.id === paymentId);

function read(row: NotificationRow, groups: InboxGroup[]): NewsItem {
  const data = parseData(row.data);
  const groupId = text(data.group_id);
  const group = groups.find((g) => g.id === groupId);
  const names = namesIn(group);
  const base = {
    id: row.id,
    createdAt: row.createdAt,
    link: groupId ? ({ to: "group", groupId } as const) : null,
  };
  const plain: NewsItem = { ...base, kind: "plain", title: row.title, body: row.body };

  switch (row.type) {
    case NOTIFICATION_TYPES.EXPENSE_ADDED: {
      const actor = text(data.actor_name);
      const description = text(data.description);
      const currency = text(data.currency);
      if (!actor || !description || !currency || typeof data.amount !== "number") return plain;
      return {
        ...base,
        kind: "expenseAdded",
        name: names.byFullName(actor),
        description,
        shareMinor: data.amount,
        currency,
      };
    }
    case NOTIFICATION_TYPES.MEMBER_JOINED: {
      const groupName = text(data.group_name);
      const name = groupName && before(row.title, ` joined ${groupName}`);
      if (!name) return plain;
      return { ...base, kind: "memberJoined", name: names.byFullName(name), groupName };
    }
    case NOTIFICATION_TYPES.PAYMENT_CONFIRMED:
    case NOTIFICATION_TYPES.PAYMENT_DISPUTED: {
      const payment = findPayment(group, text(data.payment_id));
      if (!group || !payment) return plain;
      return {
        ...base,
        kind:
          row.type === NOTIFICATION_TYPES.PAYMENT_CONFIRMED
            ? "paymentConfirmed"
            : "paymentDisputed",
        name: names.byId(payment.creditorId) || payment.creditorName,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        groupName: group.name,
      };
    }
    case NOTIFICATION_TYPES.SETTLEMENT_REQUEST: {
      const sender = names.byId(text(data.from_member) ?? "");
      const amount = row.title.split(" reminds you: ")[1];
      if (!group || !sender || !amount) return plain;
      return { ...base, kind: "reminder", name: sender, amount, groupName: group.name };
    }
    case NOTIFICATION_TYPES.FRIEND_ACCEPTED: {
      const name = before(row.title, " accepted your friend request");
      const link = { to: "friends" } as const;
      return name ? { ...base, link, kind: "friendAccepted", name } : { ...plain, link };
    }
    default:
      return plain;
  }
}

/** Newest first. A friend request still open has its own row, with its buttons. */
export const parseNews = (rows: NotificationRow[], groups: InboxGroup[]): NewsItem[] =>
  rows
    .filter((row) => row.type !== NOTIFICATION_TYPES.FRIEND_REQUEST)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
    .map((row) => read(row, groups));
