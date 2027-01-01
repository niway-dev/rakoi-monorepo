import type { Catalog } from "@/i18n";
import { parseAmountToCents, typedAmount } from "@/lib/format";
import { SPLIT_TYPES, splitEvenly, splitWithExtras, validateExtras } from "@rakoi/domain/constants";
import type { SplitType } from "@rakoi/domain/constants";
import { assignedHint, expenseCurrency } from "./expense-view";
import type { CreateExpenseInput, ExpenseRow } from "./types";

/**
 * The pure core of the expense form, extracted so the tricky split-assembly and
 * validation can be unit-tested without rendering React Native. The form is a
 * thin shell around these functions.
 */

/** Which split mode to open the form in, given a stored (or missing) splitType. */
export function resolveSplitMode(splitType?: string | null): SplitType {
  if (splitType === SPLIT_TYPES.AMOUNTS || splitType === SPLIT_TYPES.EXTRAS) return splitType;
  return SPLIT_TYPES.EVEN;
}

/** The currency an expense form works in: the expense's own while editing, else the group's. */
export function expenseFormCurrency(
  initial: Pick<ExpenseRow, "currencyCode"> | undefined,
  groupCurrency: string,
): string {
  return initial ? expenseCurrency(initial, groupCurrency) : groupCurrency;
}

export interface SplitInputs {
  splitMode: SplitType;
  /** Expense total in céntimos. */
  cents: number;
  /** All member ids in the group. */
  memberIds: string[];
  /** Members included in an EVEN split. */
  selectedIds: string[];
  /** Per-member exact amount (AMOUNTS mode), in céntimos. */
  amountsCents: Record<string, number>;
  /** Per-member extra (EXTRAS mode), in céntimos. */
  extrasMap: Map<string, number>;
  currency: string;
}

/**
 * Who shares an even split. It starts from the people of the edited expense, or
 * from the whole group in a new one, so a member who joins while the form is
 * open is included. `toggledIds` are the members tapped in or out since.
 */
export function evenSplitMembers(i: {
  memberIds: string[];
  originalIds?: string[];
  toggledIds: string[];
}): string[] {
  const start = i.originalIds ?? i.memberIds;
  return i.memberIds.filter((id) => start.includes(id) !== i.toggledIds.includes(id));
}

/** Build the `splits` payload for the chosen mode using the shared domain engine. */
export function buildSplits(i: SplitInputs): NonNullable<CreateExpenseInput["splits"]> {
  if (i.splitMode === SPLIT_TYPES.AMOUNTS) {
    return i.memberIds
      .filter((id) => (i.amountsCents[id] ?? 0) > 0)
      .map((id) => ({ memberId: id, amount: i.amountsCents[id]! }));
  }
  if (i.splitMode === SPLIT_TYPES.EXTRAS) {
    return splitWithExtras(i.cents, i.memberIds, i.extrasMap);
  }
  return splitEvenly(
    i.cents,
    i.memberIds.filter((id) => i.selectedIds.includes(id)),
  );
}

export interface SplitValidation {
  valid: boolean;
  message?: string;
}

/** Validate the split for the chosen mode, returning a user-facing message. */
export function validateSplit(i: SplitInputs, t: Catalog): SplitValidation {
  if (i.cents <= 0) return { valid: false, message: t.expenseForm.errors.invalidAmount };

  if (i.splitMode === SPLIT_TYPES.EVEN) {
    if (i.selectedIds.length === 0) {
      return { valid: false, message: t.expenseForm.errors.selectMember };
    }
    return { valid: true };
  }

  if (i.splitMode === SPLIT_TYPES.AMOUNTS) {
    const difference = i.cents - Object.values(i.amountsCents).reduce((sum, a) => sum + a, 0);
    if (difference === 0) return { valid: true };
    return { valid: false, message: assignedHint(difference, i.cents, i.currency, t) };
  }

  // EXTRAS
  const totalExtras = Array.from(i.extrasMap.values()).reduce((a, b) => a + b, 0);
  if (validateExtras(i.cents, totalExtras).valid) return { valid: true };
  return { valid: false, message: t.expenseForm.errors.extrasTooBig };
}

/**
 * Build the `payers` payload. `payerId` is null while an expense with several
 * payers is left as it was: those payers are kept if the total did not change,
 * and null is returned when it did, because the new total has no known split.
 */
export function buildPayers(i: {
  cents: number;
  payerId: string | null;
  initial?: ExpenseRow["paidBy"];
}): CreateExpenseInput["payers"] | null {
  if (i.payerId) return [{ memberId: i.payerId, amount: i.cents }];
  const payers = (i.initial ?? []).map(({ memberId, amount }) => ({ memberId, amount }));
  const paid = payers.reduce((sum, p) => sum + p.amount, 0);
  return payers.length > 0 && paid === i.cents ? payers : null;
}

/** Typed per-member amounts (custom splits or extras) in minor units. */
export function parseMemberAmounts(
  inputs: Record<string, string>,
  memberIds: string[],
  decimalPlaces = 2,
): Record<string, number> {
  return Object.fromEntries(
    memberIds.map((id) => [id, parseAmountToCents(inputs[id] ?? "", decimalPlaces) ?? 0]),
  );
}

/** Read the prefilled amount and description Agregar sends to a new group expense. */
export function expenseDraftFromParams(
  params: {
    amount?: string | string[];
    description?: string | string[];
  },
  decimalPlaces = 2,
): { amount: string; description: string } | undefined {
  const first = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);
  const amount = first(params.amount);
  const description = first(params.description);
  if (amount === undefined && description === undefined) return undefined;
  return { amount: typedAmount(amount ?? "", decimalPlaces), description: description ?? "" };
}
