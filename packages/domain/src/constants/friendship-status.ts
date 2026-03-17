import type { ObjectProperties } from "../types";

export const FRIENDSHIP_STATUSES = {
  PENDING: "pending",
  ACCEPTED: "accepted",
  BLOCKED: "blocked",
} as const;

export type FriendshipStatus = ObjectProperties<typeof FRIENDSHIP_STATUSES>;

export const FRIENDSHIP_STATUS_VALUES = [
  FRIENDSHIP_STATUSES.PENDING,
  FRIENDSHIP_STATUSES.ACCEPTED,
  FRIENDSHIP_STATUSES.BLOCKED,
] as const;

export function isValidFriendshipStatus(value: string): value is FriendshipStatus {
  return Object.values(FRIENDSHIP_STATUSES).includes(value as FriendshipStatus);
}
