import {
  SPLIT_TYPES,
  isValidSplitType,
  splitEvenly,
  splitWithExtras,
  validateExtras,
  validateSplitAmounts,
  type SplitType,
} from "@rakoi/domain/constants";
import { CURRENCY_EXPONENT, type CurrencyCode } from "@rakoi/domain/money";
import { parseMoneyInput } from "@rakoi/i18n/money";

/*
 * What the group expense form holds and what it sends. Money is read from the
 * typed text straight into minor units, and `memberIds` is the order members are
 * shown in: leftover cents go to the first of them, and the server stores the
 * split exactly as sent.
 */

export type Split = { memberId: string; amount: number; extraAmount?: number };

export type ExpensePayload = {
  description: string;
  amount: number;
  splitType: SplitType;
  payers: { memberId: string; amount: number }[];
  splits: Split[];
};

export type StoredExpense = {
  description: string;
  amount: number;
  splitType: string;
  paidBy: { memberId: string; amount: number }[];
  splits: Split[];
};

export type Payer =
  /** `null` stands for the person using the app; `""` for nobody yet. */
  | { several: false; memberId: string | null }
  /** `order` keeps the payers of a stored expense as they were. */
  | { several: true; amounts: Record<string, string>; order: string[] };

type SplitInputs = {
  splitType: SplitType;
  /** Unchecked in an equal split. Anyone not listed takes part. */
  excluded: string[];
  amounts: Record<string, string>;
  extras: Record<string, string>;
};

export type ExpenseDraft = SplitInputs & {
  amount: string;
  description: string;
  payer: Payer;
  /** The expense as it was opened, to send its split back if nothing touches it. */
  stored: (SplitInputs & { amount: number; splits: Split[]; memberIds: string[] }) | null;
};

export type ExpenseContext = {
  memberIds: string[];
  currentMemberId: string;
  currency: string;
};

export type ExpenseError =
  | "incomplete"
  | "noPayer"
  | "payerTotal"
  | "noSplit"
  | "noAmounts"
  | "splitTotal"
  | "extrasExceed";

export function exponentOf(currency: string): number {
  return (CURRENCY_EXPONENT as Record<string, number>)[currency] ?? 2;
}

/** 0 when the text is not an amount of this currency. */
export function toMinor(raw: string, currency: string): number {
  const typed = raw.replace(/[.,]$/, "").replace(/^([.,])/, "0$1");
  const code = (currency in CURRENCY_EXPONENT ? currency : "PEN") as CurrencyCode;
  try {
    return parseMoneyInput(typed, code);
  } catch {
    return 0;
  }
}

/** The text to keep in an amount field, or `null` to reject the keystroke. */
export function sanitizeAmount(next: string, currency: string): string | null {
  const exponent = exponentOf(currency);
  let value = next.replace(/\s/g, "");
  // With a point or several commas present, the commas group thousands.
  const commas = value.split(",").length - 1;
  if (exponent === 0 || value.includes(".") || commas > 1) value = value.replaceAll(",", "");
  const allowed = exponent === 0 ? /^\d*$/ : new RegExp(`^\\d*([.,]\\d{0,${exponent}})?$`);
  if (!allowed.test(value) || value.replace(/[.,]/, "").length > 9) return null;
  return value;
}

export function formatAmountInput(minor: number, currency: string): string {
  const exponent = exponentOf(currency);
  if (exponent === 0) return String(minor);
  const digits = String(minor).padStart(exponent + 1, "0");
  return `${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`;
}

export function groupThousands(value: string): string {
  const [whole = "", decimals] = value.split(/[.,]/);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

/** How wide the big amount and its symbol are, in ems of their own font size. */
export function amountEms(amount: string, symbol: string): number {
  return 0.55 * Math.max(groupThousands(amount).length, 4) + 0.4 * symbol.length + 0.6;
}

export function newDraft(): ExpenseDraft {
  return {
    amount: "",
    description: "",
    payer: { several: false, memberId: null },
    splitType: SPLIT_TYPES.EVEN,
    excluded: [],
    amounts: {},
    extras: {},
    stored: null,
  };
}

function splitTypeOf({ splitType, splits }: StoredExpense): SplitType {
  if (isValidSplitType(splitType)) return splitType;
  if (splits.some((split) => (split.extraAmount ?? 0) > 0)) return SPLIT_TYPES.EXTRAS;
  const equal = splits.every((split) => split.amount === splits[0]?.amount);
  return equal ? SPLIT_TYPES.EVEN : SPLIT_TYPES.AMOUNTS;
}

export function draftFromExpense(expense: StoredExpense, context: ExpenseContext): ExpenseDraft {
  const { memberIds, currency } = context;
  const isMember = (id: string) => memberIds.includes(id);
  const splitType = splitTypeOf(expense);
  const written = (minor: number) => formatAmountInput(minor, currency);
  const splits = expense.splits.filter((split) => isMember(split.memberId));

  const inputs: SplitInputs = {
    splitType,
    excluded:
      splitType === SPLIT_TYPES.EVEN
        ? memberIds.filter((id) => !splits.some((split) => split.memberId === id))
        : [],
    amounts:
      splitType === SPLIT_TYPES.AMOUNTS
        ? Object.fromEntries(splits.map((s) => [s.memberId, written(s.amount)]))
        : {},
    extras:
      splitType === SPLIT_TYPES.EXTRAS
        ? Object.fromEntries(
            splits
              .filter((s) => (s.extraAmount ?? 0) > 0)
              .map((s) => [s.memberId, written(s.extraAmount ?? 0)]),
          )
        : {},
  };

  const paid = expense.paidBy.filter((payer) => isMember(payer.memberId));
  const payer: Payer =
    expense.paidBy.length > 1
      ? {
          several: true,
          amounts: Object.fromEntries(paid.map((p) => [p.memberId, written(p.amount)])),
          order: expense.paidBy.map((p) => p.memberId),
        }
      : { several: false, memberId: paid[0]?.memberId ?? "" };

  return {
    ...inputs,
    amount: written(expense.amount),
    description: expense.description,
    payer,
    stored: { ...inputs, amount: expense.amount, splits: expense.splits, memberIds },
  };
}

const sameEntries = (a: Record<string, string>, b: Record<string, string>) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

/** The stored split, while nothing that produced it has changed. */
function untouched(draft: ExpenseDraft, context: ExpenseContext): Split[] | null {
  const { stored } = draft;
  const { memberIds, currency } = context;
  if (
    !stored ||
    toMinor(draft.amount, currency) !== stored.amount ||
    draft.splitType !== stored.splitType ||
    !sameIds(draft.excluded, stored.excluded) ||
    !sameEntries(draft.amounts, stored.amounts) ||
    !sameEntries(draft.extras, stored.extras) ||
    !sameIds(memberIds, stored.memberIds) ||
    !stored.splits.every((split) => memberIds.includes(split.memberId))
  ) {
    return null;
  }
  return [...stored.splits]
    .sort((a, b) => memberIds.indexOf(a.memberId) - memberIds.indexOf(b.memberId))
    .map(({ memberId, amount, extraAmount }) =>
      stored.splitType === SPLIT_TYPES.EXTRAS
        ? { memberId, amount, extraAmount: extraAmount ?? 0 }
        : { memberId, amount },
    );
}

export const includedIds = (draft: ExpenseDraft, { memberIds }: ExpenseContext) =>
  memberIds.filter((id) => !draft.excluded.includes(id));

export const extrasTotal = (draft: ExpenseDraft, { memberIds, currency }: ExpenseContext) =>
  memberIds.reduce((sum, id) => sum + toMinor(draft.extras[id] ?? "", currency), 0);

export const amountsTotal = (draft: ExpenseDraft, { memberIds, currency }: ExpenseContext) =>
  memberIds.reduce((sum, id) => sum + toMinor(draft.amounts[id] ?? "", currency), 0);

function splitsFor(draft: ExpenseDraft, context: ExpenseContext): Split[] {
  const kept = untouched(draft, context);
  if (kept) return kept;

  const { memberIds, currency } = context;
  const total = toMinor(draft.amount, currency);
  if (draft.splitType === SPLIT_TYPES.EVEN) {
    return splitEvenly(total, includedIds(draft, context));
  }
  if (draft.splitType === SPLIT_TYPES.AMOUNTS) {
    return memberIds.flatMap((memberId) => {
      const amount = toMinor(draft.amounts[memberId] ?? "", currency);
      return amount > 0 ? [{ memberId, amount }] : [];
    });
  }
  if (!validateExtras(total, extrasTotal(draft, context)).valid) return [];
  const extras = new Map(memberIds.map((id) => [id, toMinor(draft.extras[id] ?? "", currency)]));
  return splitWithExtras(total, memberIds, extras);
}

/** What each person taking part owes, as it would be stored. */
export function shares(draft: ExpenseDraft, context: ExpenseContext): Map<string, number> {
  if (toMinor(draft.amount, context.currency) <= 0) return new Map();
  return new Map(splitsFor(draft, context).map((split) => [split.memberId, split.amount]));
}

export function toggleMember(
  draft: ExpenseDraft,
  memberId: string,
  context: ExpenseContext,
): ExpenseDraft {
  if (draft.excluded.includes(memberId)) {
    return { ...draft, excluded: draft.excluded.filter((id) => id !== memberId) };
  }
  if (includedIds(draft, context).length <= 1) return draft;
  return { ...draft, excluded: [...draft.excluded, memberId] };
}

export function switchSplit(
  draft: ExpenseDraft,
  splitType: SplitType,
  context: ExpenseContext,
): ExpenseDraft {
  if (splitType === draft.splitType) return draft;
  const next = { ...draft, splitType };
  if (splitType === SPLIT_TYPES.EVEN) return { ...next, excluded: [] };

  const total = toMinor(draft.amount, context.currency);
  if (splitType === SPLIT_TYPES.AMOUNTS && total > 0 && Object.keys(draft.amounts).length === 0) {
    return {
      ...next,
      amounts: Object.fromEntries(
        splitEvenly(total, context.memberIds).map((split) => [
          split.memberId,
          formatAmountInput(split.amount, context.currency),
        ]),
      ),
    };
  }
  return next;
}

export function payersFor(draft: ExpenseDraft, context: ExpenseContext): ExpensePayload["payers"] {
  const { memberIds, currentMemberId, currency } = context;
  const { payer } = draft;
  if (!payer.several) {
    const memberId = payer.memberId ?? currentMemberId;
    const amount = toMinor(draft.amount, currency);
    return memberIds.includes(memberId) ? [{ memberId, amount }] : [];
  }
  return [...new Set([...payer.order, ...memberIds])].flatMap((memberId) => {
    const amount = toMinor(payer.amounts[memberId] ?? "", currency);
    return amount > 0 && memberIds.includes(memberId) ? [{ memberId, amount }] : [];
  });
}

export function buildExpense(
  draft: ExpenseDraft,
  context: ExpenseContext,
): { ok: true; expense: ExpensePayload } | { ok: false; error: ExpenseError } {
  const refuse = (error: ExpenseError) => ({ ok: false as const, error });
  const description = draft.description.trim();
  const amount = toMinor(draft.amount, context.currency);
  if (!description || amount <= 0) return refuse("incomplete");

  const payers = payersFor(draft, context);
  if (draft.payer.several) {
    if (payers.reduce((sum, payer) => sum + payer.amount, 0) !== amount) {
      return refuse("payerTotal");
    }
  } else if (payers.length === 0) {
    return refuse("noPayer");
  }

  const splits = splitsFor(draft, context);
  // Possible when everyone in a stored equal split has left the group.
  if (draft.splitType === SPLIT_TYPES.EVEN && splits.length === 0) return refuse("noSplit");
  if (draft.splitType === SPLIT_TYPES.EXTRAS && splits.length === 0) return refuse("extrasExceed");
  if (draft.splitType === SPLIT_TYPES.AMOUNTS) {
    if (splits.length === 0) return refuse("noAmounts");
    const parts = splits.map((split) => split.amount);
    if (!validateSplitAmounts(amount, parts).valid) return refuse("splitTotal");
  }

  return { ok: true, expense: { description, amount, splitType: draft.splitType, payers, splits } };
}
