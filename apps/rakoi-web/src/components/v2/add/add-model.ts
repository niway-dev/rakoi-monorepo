import type { LedgerEntryType } from "@rakoi/domain/constants";
import type { RecurringPayload } from "./recurring-model";
import type { BillPayload, EntryPayload } from "./wallet-model";

/** What the sheet creates besides a one-off group expense. */
export type Creation =
  | { kind: "entry"; entry: EntryPayload }
  | { kind: "bill"; bill: BillPayload }
  | { kind: "recurring"; config: RecurringPayload };

export type Repeat = "none" | "weekly" | "monthly";

export type RepeatBlock = "income" | "notAdmin" | "severalPayers";

/** A wallet bill is monthly only; a group item can also be weekly. */
export function repeatOptions(toWallet: boolean): Repeat[] {
  return toWallet ? ["none", "monthly"] : ["none", "weekly", "monthly"];
}

export function repeatBlock({
  type,
  toWallet,
  isAdmin,
  severalPayers,
}: {
  type: LedgerEntryType;
  toWallet: boolean;
  /** `undefined` while the group is loading. */
  isAdmin: boolean | undefined;
  severalPayers: boolean;
}): RepeatBlock | null {
  if (type === "income") return "income";
  if (toWallet) return null;
  if (isAdmin === false) return "notAdmin";
  return severalPayers ? "severalPayers" : null;
}

/** The choice that counts: what was picked, if it can still be done. */
export function effectiveRepeat(
  chosen: Repeat,
  options: readonly Repeat[],
  block: RepeatBlock | null,
): Repeat {
  return !block && options.includes(chosen) ? chosen : "none";
}
