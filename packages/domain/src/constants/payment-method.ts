import type { ObjectProperties } from "../types";

export const PAYMENT_METHODS = {
  YAPE: "yape",
  PLIN: "plin",
  CASH: "cash",
  TRANSFER: "transfer",
  OTHER: "other",
} as const;

export type PaymentMethod = ObjectProperties<typeof PAYMENT_METHODS>;

export const PAYMENT_METHOD_VALUES = [
  PAYMENT_METHODS.YAPE,
  PAYMENT_METHODS.PLIN,
  PAYMENT_METHODS.CASH,
  PAYMENT_METHODS.TRANSFER,
  PAYMENT_METHODS.OTHER,
] as const;

export function isValidPaymentMethod(value: string): value is PaymentMethod {
  return Object.values(PAYMENT_METHODS).includes(value as PaymentMethod);
}
