import { PAYMENT_METHOD_VALUES, PAYMENT_METHODS } from "@rakoi/domain/constants";
import type { PaymentMethod } from "@rakoi/domain/constants";

import type { Catalog } from "@/i18n";

export const PAYMENT_METHOD_OPTIONS = PAYMENT_METHOD_VALUES;

const METHOD_KEYS: Record<PaymentMethod, keyof Catalog["payments"]["methods"]> = {
  [PAYMENT_METHODS.YAPE]: "yape",
  [PAYMENT_METHODS.PLIN]: "plin",
  [PAYMENT_METHODS.CASH]: "cash",
  [PAYMENT_METHODS.TRANSFER]: "transfer",
  [PAYMENT_METHODS.OTHER]: "other",
};

export function paymentMethodLabel(method: PaymentMethod, t: Catalog): string {
  return t.payments.methods[METHOD_KEYS[method]];
}

const SUFFIX_KEYS: Partial<Record<string, keyof Catalog["payments"]["suffixes"]>> = {
  [PAYMENT_METHODS.YAPE]: "yape",
  [PAYMENT_METHODS.PLIN]: "plin",
  [PAYMENT_METHODS.CASH]: "cash",
  [PAYMENT_METHODS.TRANSFER]: "transfer",
};

/** Ending for "Viaje a Cusco, con Yape". Empty when the method says nothing. */
export function withMethod(method: string, t: Catalog): string {
  const key = SUFFIX_KEYS[method];
  return key ? t.payments.suffixes[key] : "";
}
