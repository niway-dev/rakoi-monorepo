import type { ObjectProperties } from "../types";

export const SETTLEMENT_STATUSES = {
  PENDING: "pending",
  PARTIALLY_PAID: "partially_paid",
  SETTLED: "settled",
} as const;

export type SettlementStatus = ObjectProperties<typeof SETTLEMENT_STATUSES>;

export const SETTLEMENT_STATUS_VALUES = [
  SETTLEMENT_STATUSES.PENDING,
  SETTLEMENT_STATUSES.PARTIALLY_PAID,
  SETTLEMENT_STATUSES.SETTLED,
] as const;

export function isValidSettlementStatus(value: string): value is SettlementStatus {
  return Object.values(SETTLEMENT_STATUSES).includes(value as SettlementStatus);
}
