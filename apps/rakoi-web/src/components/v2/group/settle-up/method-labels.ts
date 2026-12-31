import { PAYMENT_METHODS } from "@rakoi/domain/constants";

/** Message keys of the payment methods, inside `settleUp`. */
export const METHOD_KEYS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "methodYape",
  [PAYMENT_METHODS.PLIN]: "methodPlin",
  [PAYMENT_METHODS.CASH]: "methodCash",
  [PAYMENT_METHODS.TRANSFER]: "methodTransfer",
  [PAYMENT_METHODS.OTHER]: "methodOther",
};
