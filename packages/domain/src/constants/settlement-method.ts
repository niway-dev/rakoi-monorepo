import type { ObjectProperties } from "../types";

export const SETTLEMENT_METHODS = {
  YAPE: "yape",
  CASH: "cash",
  TRANSFER: "transfer",
  OTHER: "other",
} as const;

export type SettlementMethod = ObjectProperties<typeof SETTLEMENT_METHODS>;

export const SETTLEMENT_METHOD_VALUES = [
  SETTLEMENT_METHODS.YAPE,
  SETTLEMENT_METHODS.CASH,
  SETTLEMENT_METHODS.TRANSFER,
  SETTLEMENT_METHODS.OTHER,
] as const;

export function isValidSettlementMethod(value: string): value is SettlementMethod {
  return Object.values(SETTLEMENT_METHODS).includes(value as SettlementMethod);
}
