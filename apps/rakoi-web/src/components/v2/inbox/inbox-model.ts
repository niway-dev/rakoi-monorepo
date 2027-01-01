import type {
  BalancesData,
  FriendRequestRow,
  PendingBillCardRow,
  RecurringBillRow,
} from "@rakoi/api-contract";
import { CURRENCIES, LEDGER_ENTRY_STATUS, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import { addDays } from "../add/days";
import { memberNames } from "../group/member-names";
import { buildSettleUp, type DebtRow, type PaymentEntry } from "../group/settle-up/settle-model";
import { dayInMonth, shiftMonth, storedDay } from "../wallet/month-model";

/* What the Inbox lists, worked out from what the API already sends. */

/** How far ahead a bill is listed under "No rush". */
export const SOON_DAYS = 7;

export interface InboxGroup {
  id: string;
  name: string;
  /** `null` when they did not load. */
  balances: BalancesData | null;
}

export interface InboxInput {
  /** Every group that is not archived. */
  groups: InboxGroup[];
  /** Pending wallet entries of this month and the one before. */
  pendingBills: PendingBillCardRow[];
  /** Every recurring bill, for the ones that fall next month. */
  bills: RecurringBillRow[];
  /** Friend requests received. */
  requests: FriendRequestRow[];
  /** Bills acted on here, kept on screen so they can be undone. */
  kept?: BillItem[];
}

export interface PaymentItem {
  kind: "payment";
  key: string;
  groupId: string;
  groupName: string;
  /** Who says they paid, as the group calls them. */
  name: string;
  fullName: string;
  payment: PaymentEntry;
}

export interface BillItem {
  kind: "bill";
  key: string;
  billId: string;
  /** `null` while the month it falls in has no entry to mark as paid. */
  entryId: string | null;
  name: string;
  amountMinor: number;
  currency: string;
  note: string | null;
  /** "YYYY-MM-DD". */
  dueDate: string;
  canPay: boolean;
  done: boolean;
}

export interface RequestItem {
  kind: "request";
  key: string;
  friendshipId: string;
  name: string | null;
  email: string | null;
}

export interface DebtItem {
  kind: "debt";
  key: string;
  groupId: string;
  groupName: string;
  direction: "owe" | "owed";
  /** The other person, as the group calls them. */
  name: string;
  fullName: string;
  /** They have no account, so the app cannot reach them. */
  offline: boolean;
  debt: DebtRow;
}

export type InboxItem = PaymentItem | BillItem | RequestItem | DebtItem;

export interface CurrencyTotal {
  currency: string;
  net: number;
  owed: number;
  owe: number;
}

export interface Inbox {
  /** Waiting on the person. */
  now: Array<PaymentItem | BillItem | RequestItem>;
  later: Array<BillItem | DebtItem>;
  /** Where they stand across groups, one row per currency, soles first. */
  totals: CurrencyTotal[];
}

/** What is still waiting: the rows kept after acting on them do not count. */
export const actionable = (items: InboxItem[]) =>
  items.filter((item) => !(item.kind === "bill" && item.done)).length;

const solesFirst = (a: string, b: string) =>
  Number(b === CURRENCIES.PEN) - Number(a === CURRENCIES.PEN) || a.localeCompare(b);

const byDueDate = (a: BillItem, b: BillItem) =>
  a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key);

function billItem(
  fields: Omit<BillItem, "kind" | "key" | "done" | "canPay"> & { canPay?: boolean },
): BillItem {
  const { canPay = fields.entryId !== null, ...bill } = fields;
  return {
    ...bill,
    kind: "bill",
    key: `bill:${bill.billId}:${bill.dueDate.slice(0, 7)}`,
    canPay,
    done: false,
  };
}

function billItems({ pendingBills, bills, kept = [] }: InboxInput, today: string): BillItem[] {
  const rows = new Map<string, BillItem>();
  const add = (bill: BillItem) => rows.set(bill.key, bill);
  const horizon = addDays(today, SOON_DAYS);

  // The wallet has no entries for next month yet, so these come from the bills
  // themselves and cannot be marked as paid.
  const next = shiftMonth(today.slice(0, 7), 1);
  for (const bill of bills) {
    if (!bill.active || bill.type === LEDGER_ENTRY_TYPE.INCOME) continue;
    const dueDate = dayInMonth(next, bill.dueDayOfMonth);
    if (dueDate > horizon) continue;
    add(
      billItem({
        billId: bill.id,
        entryId: null,
        name: bill.name,
        amountMinor: bill.amount,
        currency: bill.currency,
        note: null,
        dueDate,
      }),
    );
  }

  for (const bill of pendingBills) {
    if (bill.status !== LEDGER_ENTRY_STATUS.PENDING) continue;
    add(
      billItem({
        billId: bill.billId,
        entryId: bill.entryId,
        name: bill.name,
        amountMinor: bill.amount,
        currency: bill.currency,
        note: bill.note,
        dueDate: storedDay(bill.dueDate),
      }),
    );
  }

  for (const bill of kept) add({ ...bill, done: true });

  return [...rows.values()].filter((bill) => bill.dueDate <= horizon).sort(byDueDate);
}

const byDebtSize = (a: DebtItem, b: DebtItem) =>
  solesFirst(a.debt.currency, b.debt.currency) ||
  b.debt.amountMinor - a.debt.amountMinor ||
  a.groupName.localeCompare(b.groupName) ||
  a.key.localeCompare(b.key);

/** One I owe, one I am owed, and so on, so both show before "See more". */
function inTurns(debts: DebtItem[]): DebtItem[] {
  const side = (direction: DebtItem["direction"]) =>
    debts.filter((debt) => debt.direction === direction).sort(byDebtSize);
  const owe = side("owe");
  const owed = side("owed");
  return Array.from({ length: Math.max(owe.length, owed.length) }, (_, i) => [owe[i], owed[i]])
    .flat()
    .filter((debt) => debt !== undefined);
}

function groupItems({ id, name, balances }: InboxGroup, unnamed: string) {
  if (!balances) return { payments: [], debts: [] };

  const names = memberNames(
    balances.memberBreakdown.map((m) => ({ memberId: m.memberId, name: m.displayName })),
    unnamed,
  );
  const offline = new Set(
    balances.memberBreakdown.filter((m) => m.isOffline).map((m) => m.memberId),
  );
  const settleUp = buildSettleUp(balances, {
    currentMemberId: balances.currentMemberId,
    groupCurrency: balances.currencyCode,
  });

  const payments: PaymentItem[] = settleUp.awaitingMe.map((payment) => ({
    kind: "payment",
    key: `payment:${payment.id}`,
    groupId: id,
    groupName: name,
    name: names.get(payment.debtorId) ?? payment.debtorName,
    fullName: payment.debtorName,
    payment,
  }));

  const debts: DebtItem[] = (settleUp.debts ?? []).flatMap((debt) => {
    // What is all reported as paid is asked about as a payment instead.
    const open =
      debt.role === "debtor"
        ? debt.amountMinor
        : debt.role === "creditor"
          ? debt.amountMinor - debt.pendingMinor
          : 0;
    if (open <= 0) return [];
    const direction = debt.role === "debtor" ? "owe" : "owed";
    const otherId = direction === "owe" ? debt.toId : debt.fromId;
    const otherName = direction === "owe" ? debt.toName : debt.fromName;
    return [
      {
        kind: "debt",
        key: `debt:${id}:${debt.key}`,
        groupId: id,
        groupName: name,
        direction,
        name: names.get(otherId) ?? otherName,
        fullName: otherName,
        offline: offline.has(otherId),
        debt,
      },
    ];
  });

  return { payments, debts };
}

/**
 * Each currency apart, from the per-currency ledger. A group's single balance
 * adds soles to dollars, so it is not used.
 */
function currencyTotals(groups: InboxGroup[]): CurrencyTotal[] {
  const totals = new Map<string, CurrencyTotal>();
  for (const { balances } of groups) {
    if (!balances) continue;
    const me = balances.currentMemberId;
    const mine =
      balances.balancesByCurrency?.filter((row) => row.memberId === me) ??
      balances.memberBreakdown
        .filter((m) => m.memberId === me)
        .map((m) => ({ currency: balances.currencyCode, amountMinor: m.balance }));
    for (const { currency, amountMinor } of mine) {
      if (amountMinor === 0) continue;
      const total = totals.get(currency) ?? { currency, net: 0, owed: 0, owe: 0 };
      total.net += amountMinor;
      if (amountMinor > 0) total.owed += amountMinor;
      else total.owe -= amountMinor;
      totals.set(currency, total);
    }
  }
  if (totals.size === 0) return [{ currency: CURRENCIES.PEN, net: 0, owed: 0, owe: 0 }];
  return [...totals.values()].sort((a, b) => solesFirst(a.currency, b.currency));
}

/**
 * `today` is the person's day as "YYYY-MM-DD"; `unnamed` is what to call
 * someone with no name.
 */
export function buildInbox(input: InboxInput, today: string, unnamed: string): Inbox {
  const groups = input.groups.map((group) => groupItems(group, unnamed));
  const bills = billItems(input, today);

  const payments = groups
    .flatMap((group) => group.payments)
    .sort(
      (a, b) =>
        a.payment.createdAt.localeCompare(b.payment.createdAt) || a.key.localeCompare(b.key),
    );
  const requests: RequestItem[] = [...input.requests]
    .sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a.friendshipId.localeCompare(b.friendshipId),
    )
    .map(({ friendshipId, name, email }) => ({
      kind: "request",
      key: `request:${friendshipId}`,
      friendshipId,
      name,
      email,
    }));

  return {
    now: [...payments, ...bills.filter((bill) => bill.dueDate <= today), ...requests],
    later: [
      ...bills.filter((bill) => bill.dueDate > today),
      ...inTurns(groups.flatMap((group) => group.debts)),
    ],
    totals: currencyTotals(input.groups),
  };
}
