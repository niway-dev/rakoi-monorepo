import type { ObjectProperties } from "../types";

export const SETTLEMENT_STATUSES = {
  PENDING: "pending",
  CONFIRMED_BY_CREDITOR: "confirmed_by_creditor",
  CONFIRMED_BY_DEBTOR: "confirmed_by_debtor",
  CONFIRMED: "confirmed",
} as const;

export type SettlementStatus = ObjectProperties<typeof SETTLEMENT_STATUSES>;

export const SETTLEMENT_STATUS_VALUES = [
  SETTLEMENT_STATUSES.PENDING,
  SETTLEMENT_STATUSES.CONFIRMED_BY_CREDITOR,
  SETTLEMENT_STATUSES.CONFIRMED_BY_DEBTOR,
  SETTLEMENT_STATUSES.CONFIRMED,
] as const;

export function isValidSettlementStatus(value: string): value is SettlementStatus {
  return Object.values(SETTLEMENT_STATUSES).includes(value as SettlementStatus);
}
