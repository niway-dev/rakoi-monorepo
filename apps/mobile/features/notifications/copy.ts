import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";

import { firstName } from "@/lib/names";
import type { NotificationRow } from "./types";

type Source = Pick<NotificationRow, "type" | "title" | "body" | "data">;

export interface NotificationCopy {
  /** Name behind the event, used for the avatar. */
  who: string;
  title: string;
  detail: string | null;
}

function parseData(data: string | null): Record<string, unknown> {
  if (!data) return {};
  try {
    const parsed: unknown = JSON.parse(data);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** "S/50.00" (as the API writes it) → "S/ 50.00". */
const spaced = (amount: string) => amount.replace(/^(\D+?)\s*(\d)/, "$1 $2");

/** Text after a known prefix, e.g. the group in "In Cusco". */
const after = (body: string | null, prefix: RegExp) => body?.match(prefix)?.[1] ?? null;

/**
 * The API stores notification titles in English with the names already inside
 * them. This rewrites the ones it knows in Spanish and leaves any other as it is,
 * so a new notification type is still readable.
 */
export function notificationCopy(n: Source): NotificationCopy {
  const data = parseData(n.data);
  const match = (pattern: RegExp) => n.title.match(pattern);

  switch (n.type) {
    case NOTIFICATION_TYPES.FRIEND_REQUEST: {
      const who = match(/^(.+) wants to be your friend$/)?.[1];
      if (!who) break;
      return {
        who,
        title: `${who} quiere agregarte`,
        detail: "Toca para responder",
      };
    }
    case NOTIFICATION_TYPES.FRIEND_ACCEPTED: {
      const who = match(/^(.+) accepted your friend request$/)?.[1];
      if (!who) break;
      return { who, title: `${who} aceptó tu solicitud`, detail: null };
    }
    case NOTIFICATION_TYPES.MEMBER_JOINED: {
      const group = typeof data.group_name === "string" ? data.group_name : null;
      const suffix = ` joined ${group}`;
      if (!group || !n.title.endsWith(suffix)) break;
      const who = n.title.slice(0, -suffix.length);
      return { who, title: `${firstName(who)} se unió a ${group}`, detail: null };
    }
    case NOTIFICATION_TYPES.PAYMENT_CONFIRMED: {
      const m = match(/^(.+) confirmed your (\S+) payment$/);
      if (!m) break;
      return {
        who: m[1]!,
        title: `${m[1]} confirmó tu pago de ${spaced(m[2]!)}`,
        detail: after(n.body, /^In (.+)$/),
      };
    }
    case NOTIFICATION_TYPES.PAYMENT_DISPUTED: {
      const m = match(/^(.+) disputed your (\S+) payment$/);
      if (!m) break;
      const reason = after(n.body, /^Reason: (.+)$/);
      return {
        who: m[1]!,
        title: `A ${m[1]} no le llegó tu pago de ${spaced(m[2]!)}`,
        detail: reason ? `Motivo: ${reason}` : after(n.body, /^In (.+)$/),
      };
    }
    case NOTIFICATION_TYPES.SETTLEMENT_REQUEST: {
      const m = match(/^(.+) reminds you: (\S+)$/);
      if (!m) break;
      return {
        who: m[1]!,
        title: `${m[1]} te recuerda que debes ${spaced(m[2]!)}`,
        detail: after(n.body, /^You owe \S+ in (.+)$/),
      };
    }
    case NOTIFICATION_TYPES.EXPENSE_ADDED: {
      const m = match(/^(.+) — (\S+)$/);
      const group = after(n.body, /^New billing period in (.+)$/);
      if (!m || !group) break;
      return {
        who: m[1]!,
        title: `${m[1]}: ${spaced(m[2]!)}`,
        detail: `Nuevo periodo en ${group}`,
      };
    }
  }
  return { who: n.title, title: n.title, detail: n.body };
}

export type NotificationTarget =
  | { kind: "group"; groupId: string }
  | { kind: "friend-request"; friendshipId: string };

/** What tapping a notification does, or null when it only marks it as read. */
export function notificationTarget(n: Source): NotificationTarget | null {
  const data = parseData(n.data);
  if (n.type === NOTIFICATION_TYPES.FRIEND_REQUEST && typeof data.friendship_id === "string") {
    return { kind: "friend-request", friendshipId: data.friendship_id };
  }
  if (typeof data.group_id === "string") return { kind: "group", groupId: data.group_id };
  return null;
}
