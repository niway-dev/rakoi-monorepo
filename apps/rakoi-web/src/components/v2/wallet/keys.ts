import type { MessageKey } from "@rakoi/i18n";

/** `t` accepts any string, so the keys built from a value are checked with this. */
export type WalletMonthKey = MessageKey extends infer Key
  ? Key extends `walletMonth.${infer Name}`
    ? Name
    : never
  : never;
