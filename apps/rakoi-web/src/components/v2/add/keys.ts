import type { LedgerCategory } from "@rakoi/domain/constants";
import type { MessageKey } from "@rakoi/i18n";

/** `t` accepts any string, so the keys built from a value are checked with this. */
type KeyIn<Namespace extends string, Key = MessageKey> = Key extends `${Namespace}.${infer Name}`
  ? Name
  : never;

export type AddSheetKey = KeyIn<"addSheet">;

export const CATEGORY_KEYS = {
  salary: "categories.salary",
  freelance: "categories.freelance",
  income_other: "categories.incomeOther",
  food: "categories.food",
  transport: "categories.transport",
  entertainment: "categories.entertainment",
  health: "categories.health",
  housing: "categories.housing",
  utilities: "categories.utilities",
  services: "categories.services",
  group_expense: "categories.groupExpense",
  expense_other: "categories.expenseOther",
} as const satisfies Record<LedgerCategory, KeyIn<"wallet">>;
