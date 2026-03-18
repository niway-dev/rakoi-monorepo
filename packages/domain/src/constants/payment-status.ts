import type { ObjectProperties } from "../types";

export const PAYMENT_STATUSES = {
  PAYMENT_SUBMITTED: "payment_submitted",
  CONFIRMED: "confirmed",
  DISPUTED: "disputed",
} as const;

export type PaymentStatus = ObjectProperties<typeof PAYMENT_STATUSES>;

export const PAYMENT_STATUS_VALUES = [
  PAYMENT_STATUSES.PAYMENT_SUBMITTED,
  PAYMENT_STATUSES.CONFIRMED,
  PAYMENT_STATUSES.DISPUTED,
] as const;

export function isValidPaymentStatus(value: string): value is PaymentStatus {
  return Object.values(PAYMENT_STATUSES).includes(value as PaymentStatus);
}
