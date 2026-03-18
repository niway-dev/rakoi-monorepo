import type { ObjectProperties } from "../types";

export const BILLING_PERIOD_STATUSES = {
  ACTIVE: "active",
  CLOSED: "closed",
} as const;

export type BillingPeriodStatus = ObjectProperties<typeof BILLING_PERIOD_STATUSES>;

export const BILLING_PERIOD_STATUS_VALUES = [
  BILLING_PERIOD_STATUSES.ACTIVE,
  BILLING_PERIOD_STATUSES.CLOSED,
] as const;

export function isValidBillingPeriodStatus(value: string): value is BillingPeriodStatus {
  return Object.values(BILLING_PERIOD_STATUSES).includes(value as BillingPeriodStatus);
}
