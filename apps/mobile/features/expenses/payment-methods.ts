import { PAYMENT_METHOD_VALUES, PAYMENT_METHODS } from "@rakoi/domain/constants";
import type { PaymentMethod } from "@rakoi/domain/constants";

export const PAYMENT_METHOD_OPTIONS = PAYMENT_METHOD_VALUES;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Efectivo",
  [PAYMENT_METHODS.TRANSFER]: "Transferencia",
  [PAYMENT_METHODS.OTHER]: "Otro",
};

const WITH_METHOD: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: ", con Yape",
  [PAYMENT_METHODS.PLIN]: ", con Plin",
  [PAYMENT_METHODS.CASH]: ", en efectivo",
  [PAYMENT_METHODS.TRANSFER]: ", por transferencia",
};

/** Ending for "Viaje a Cusco, con Yape". Empty when the method says nothing. */
export function withMethod(method: string): string {
  return WITH_METHOD[method] ?? "";
}
