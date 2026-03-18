import type { ObjectProperties } from "../types";

export const NOTIFICATION_TYPES = {
  FRIEND_REQUEST: "friend_request",
  FRIEND_ACCEPTED: "friend_accepted",
  GROUP_ADDED: "group_added",
  EXPENSE_ADDED: "expense_added",
  EXPENSE_UPDATED: "expense_updated",
  SETTLEMENT_REQUEST: "settlement_request",
  SETTLEMENT_PAID: "settlement_paid",
  MEMBER_JOINED: "member_joined",
  MEMBER_CLAIMED: "member_claimed",
  PAYMENT_SUBMITTED: "payment_submitted",
  PAYMENT_CONFIRMED: "payment_confirmed",
  PAYMENT_DISPUTED: "payment_disputed",
  CREDITOR_MARKED_PAID: "creditor_marked_paid",
  SETTLEMENT_RESOLVED: "settlement_resolved",
} as const;

export type NotificationType = ObjectProperties<typeof NOTIFICATION_TYPES>;

export const NOTIFICATION_TYPE_VALUES = [
  NOTIFICATION_TYPES.FRIEND_REQUEST,
  NOTIFICATION_TYPES.FRIEND_ACCEPTED,
  NOTIFICATION_TYPES.GROUP_ADDED,
  NOTIFICATION_TYPES.EXPENSE_ADDED,
  NOTIFICATION_TYPES.EXPENSE_UPDATED,
  NOTIFICATION_TYPES.SETTLEMENT_REQUEST,
  NOTIFICATION_TYPES.SETTLEMENT_PAID,
  NOTIFICATION_TYPES.MEMBER_JOINED,
  NOTIFICATION_TYPES.MEMBER_CLAIMED,
  NOTIFICATION_TYPES.PAYMENT_SUBMITTED,
  NOTIFICATION_TYPES.PAYMENT_CONFIRMED,
  NOTIFICATION_TYPES.PAYMENT_DISPUTED,
  NOTIFICATION_TYPES.CREDITOR_MARKED_PAID,
  NOTIFICATION_TYPES.SETTLEMENT_RESOLVED,
] as const;

export function isValidNotificationType(value: string): value is NotificationType {
  return Object.values(NOTIFICATION_TYPES).includes(value as NotificationType);
}
