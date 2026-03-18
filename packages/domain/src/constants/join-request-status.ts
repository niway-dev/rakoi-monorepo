import type { ObjectProperties } from "../types";

export const JOIN_REQUEST_STATUSES = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const;

export type JoinRequestStatus = ObjectProperties<typeof JOIN_REQUEST_STATUSES>;

export const JOIN_REQUEST_STATUS_VALUES = [
  JOIN_REQUEST_STATUSES.PENDING,
  JOIN_REQUEST_STATUSES.APPROVED,
  JOIN_REQUEST_STATUSES.REJECTED,
] as const;

export function isValidJoinRequestStatus(value: string): value is JoinRequestStatus {
  return Object.values(JOIN_REQUEST_STATUSES).includes(value as JoinRequestStatus);
}
