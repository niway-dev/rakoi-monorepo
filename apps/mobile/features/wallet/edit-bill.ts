import type { LedgerEntryType } from "@rakoi/domain/constants";

import { categoriesFor } from "@/features/add/add-input";
import type { Catalog } from "@/i18n";
import { monthKey } from "@/lib/dates";
import { centsToInput, currencyExponent, parseAmountToCents } from "@/lib/format";

import type { RecurringBill, WalletDashboard } from "./types";

/** The month of the route: `YYYY-MM`, or the current one. */
export function parseMonthParam(value: string | string[] | undefined, now: Date): string {
  const month = Array.isArray(value) ? value[0] : value;
  return month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : monthKey(now);
}

interface BillList {
  data: RecurringBill[] | undefined;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
}

export type BillLookup =
  | { status: "found"; bill: RecurringBill; income: boolean; fetching: boolean }
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | { status: "missing" };

/** Finds an item among the expenses and the income, which are listed apart. */
export function lookupBill(id: string, bills: BillList, incomes: BillList): BillLookup {
  for (const [list, income] of [
    [bills, false],
    [incomes, true],
  ] as const) {
    const bill = list.data?.find((row) => row.id === id);
    if (bill) return { status: "found", bill, income, fetching: list.isFetching };
  }
  if (bills.isFetching || incomes.isFetching) return { status: "loading" };
  const failed = [bills, incomes].find((list) => list.isError);
  if (failed) return { status: "error", error: failed.error };
  // A query paused offline is neither fetching nor failed, and has read nothing.
  return bills.data && incomes.data ? { status: "missing" } : { status: "loading" };
}

/** What the month on display holds for one item. */
export interface MonthEntry {
  state: "unpaid" | "skipped" | "settled";
  /** Ledger entry to skip or include; null when the month has none. */
  entryId: string | null;
  billEntryId: string;
  amount: number;
  baseAmount: number;
  currency: string;
  note: string | null;
}

export function monthEntryFor(
  dashboard: Pick<WalletDashboard, "pendingBills" | "paidBills" | "expectedIncome">,
  billId: string,
  income: boolean,
): MonthEntry | null {
  const own = (card: { billId: string }) => card.billId === billId;
  const open = (card: { status: string }) => (card.status === "skipped" ? "skipped" : "unpaid");
  const toEntry = (card: Omit<MonthEntry, "state">, state: MonthEntry["state"]): MonthEntry => ({
    state,
    entryId: card.entryId,
    billEntryId: card.billEntryId,
    amount: card.amount,
    baseAmount: card.baseAmount,
    currency: card.currency,
    note: card.note,
  });

  if (income) {
    const card = (dashboard.expectedIncome ?? []).find(own);
    return card ? toEntry(card, card.paidAt === null ? open(card) : "settled") : null;
  }
  const pending = dashboard.pendingBills.find(own);
  if (pending) return toEntry(pending, open(pending));
  const paid = dashboard.paidBills.find(own);
  return paid ? toEntry(paid, "settled") : null;
}

/**
 * Whether the form has to say that the month could not be read. It then shows no
 * month controls and saving leaves the month's own amount as it is.
 */
export function monthNotice(
  dashboard: { data?: { month: string }; isFetching: boolean },
  month: string,
): "unread" | "retrying" | null {
  if (dashboard.data?.month === month) return null;
  return dashboard.isFetching ? "retrying" : "unread";
}

export interface MonthControls {
  /** The entry an amount change reaches; null when the scope is not offered. */
  entry: MonthEntry | null;
  action: { kind: "skip" | "include"; entryId: string } | null;
  /** The month is already paid or received. */
  recorded: boolean;
  unpaid: boolean;
  /** What the amount field starts with. */
  amount: number;
}

export function monthControls({
  entry,
  bill,
  income,
}: {
  entry: MonthEntry | null;
  bill: RecurringBill;
  income: boolean;
}): MonthControls {
  const unpaid = entry?.state === "unpaid";
  // An amount in another currency than the item's cannot be edited as the item's.
  const scoped = unpaid && entry.currency === bill.currency ? entry : null;
  const kind = unpaid ? "skip" : entry?.state === "skipped" ? "include" : null;
  return {
    entry: scoped,
    action: !income && kind && entry?.entryId ? { kind, entryId: entry.entryId } : null,
    recorded: entry?.state === "settled",
    unpaid,
    amount: scoped ? scoped.amount : bill.amount,
  };
}

/** What the person typed as the amount, and what the screen showed then. */
export interface TypedAmount {
  text: string;
  /** The month entry the amount was typed for; null when it was the item's. */
  billEntryId: string | null;
}

export interface EditBillForm {
  name: string;
  category: string;
  day: number;
  /** Null until the person types one. */
  amount: TypedAmount | null;
  /** Whether a new amount is for the month on display or for the item. */
  scope: "month" | "onwards";
}

/**
 * What the amount field shows, and so what is saved. A typed amount stands only
 * for the month it was typed for: skip, include or a refetch can change that
 * month under it, and it must not then be stored as something else. Asked for
 * from now on, it is the item's whatever the month does.
 */
export function amountText(
  { amount, scope }: Pick<EditBillForm, "amount" | "scope">,
  controls: MonthControls,
  currency: string,
): string {
  const stands =
    amount && (scope === "onwards" || amount.billEntryId === (controls.entry?.billEntryId ?? null));
  return stands ? amount.text : centsToInput(controls.amount, currencyExponent(currency));
}

interface BillPatch {
  name?: string;
  category?: string;
  dueDayOfMonth?: number;
  amount?: number;
}

export type SaveRequest =
  | { kind: "bill"; path: string; body: BillPatch }
  | {
      kind: "override";
      path: string;
      body: { amountOverride: number | null; note: string | null };
    };

/**
 * The requests that save the form, the item first. `opened` is the item as the
 * screen first showed it, and `saved` what an earlier, half-failed attempt
 * already stored, so a retry sends only what is missing.
 */
export function buildSavePlan(
  {
    form,
    opened,
    saved,
    controls,
  }: {
    form: EditBillForm;
    opened: RecurringBill;
    saved: BillPatch;
    controls: MonthControls;
  },
  t: Catalog,
): { requests: SaveRequest[]; error?: never } | { requests?: never; error: string } {
  const name = form.name.trim();
  if (!name) return { error: t.add.descriptionRequired };
  const amount = parseAmountToCents(
    amountText(form, controls, opened.currency),
    currencyExponent(opened.currency),
  );
  if (amount === null || amount <= 0) return { error: t.add.amountInvalid };

  const current = { ...opened, ...saved };
  const { entry } = controls;
  const onwards = !entry || form.scope === "onwards";

  const patch: BillPatch = {};
  if (name !== current.name.trim()) patch.name = name;
  if (form.category !== current.category) patch.category = form.category;
  if (form.day !== current.dueDayOfMonth) patch.dueDayOfMonth = form.day;
  if (onwards && amount !== current.amount) patch.amount = amount;

  const requests: SaveRequest[] = [];
  if (Object.keys(patch).length > 0) {
    requests.push({ kind: "bill", path: `/api/v1/wallet/bills/${opened.id}`, body: patch });
  }

  if (entry) {
    const amountSaved = saved.amount !== undefined;
    const override = (amountOverride: number | null): SaveRequest => ({
      kind: "override",
      path: `/api/v1/wallet/bill-entries/${entry.billEntryId}/override`,
      body: { amountOverride, note: entry.note },
    });
    if (onwards) {
      // The month's own amount would hide the new one, even when it looks equal.
      if (amount !== opened.amount || entry.amount !== opened.amount || amountSaved) {
        requests.push(override(null));
      }
    } else if (amount !== entry.amount || amountSaved) {
      const usual = saved.amount ?? entry.baseAmount;
      requests.push(override(amount === usual ? null : amount));
    }
  }

  return { requests };
}

/** The item was stored and the month's amount was not. */
export class MonthNotSavedError extends Error {
  constructor(
    readonly saved: BillPatch,
    cause: unknown,
  ) {
    super("The month's amount was not saved", { cause });
    this.name = "MonthNotSavedError";
  }
}

export async function sendSaveRequests(
  requests: SaveRequest[],
  send: (request: SaveRequest) => Promise<unknown>,
): Promise<void> {
  let saved: BillPatch | null = null;
  for (const request of requests) {
    try {
      await send(request);
    } catch (error) {
      if (saved) throw new MonthNotSavedError(saved, error);
      throw error;
    }
    if (request.kind === "bill") saved = request.body;
  }
}

/** Categories of the picker, keeping a stored one that is no longer offered. */
export function categoryOptions(type: LedgerEntryType, stored: string): readonly string[] {
  const offered = categoriesFor(type);
  return offered.includes(stored) ? offered : [...offered, stored];
}
