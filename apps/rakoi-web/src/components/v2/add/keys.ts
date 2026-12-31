import type { MessageKey } from "@rakoi/i18n";

/** `t` accepts any string, so the keys built from a value are checked with this. */
export type AddSheetKey<Key = MessageKey> = Key extends `addSheet.${infer Name}` ? Name : never;
