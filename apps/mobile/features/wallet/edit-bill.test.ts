import { describe, expect, it } from "vitest";

import { es } from "@/i18n/es";

import {
  MonthNotSavedError,
  amountText,
  buildSavePlan,
  categoryOptions,
  lookupBill,
  monthControls,
  monthEntryFor,
  monthNotice,
  parseMonthParam,
  sendSaveRequests,
} from "./edit-bill";
import type { EditBillForm, MonthControls, MonthEntry, SaveRequest } from "./edit-bill";
import type { RecurringBill } from "./types";

const bill: RecurringBill = {
  id: "b-luz",
  name: "Luz",
  amount: 8450,
  currency: "PEN",
  category: "utilities",
  dueDayOfMonth: 30,
  active: true,
};

const entry = (over: Partial<MonthEntry> = {}): MonthEntry => ({
  state: "unpaid",
  entryId: "le-luz",
  billEntryId: "be-luz",
  amount: 11240,
  baseAmount: 8450,
  currency: "PEN",
  note: "Recibo con mora",
  ...over,
});

const controlsFor = (month: MonthEntry | null): MonthControls =>
  monthControls({ entry: month, bill, income: false });

type FormOver = Partial<Omit<EditBillForm, "amount">> & {
  amount?: string;
  /** The month the amount was typed for; by default the one on the screen. */
  typedFor?: string | null;
};

/** The form on a screen with these controls; without an amount, nothing was typed. */
const form = (controls: MonthControls, over: FormOver = {}): EditBillForm => {
  const { amount, typedFor = controls.entry?.billEntryId ?? null, ...rest } = over;
  return {
    name: "Luz",
    category: "utilities",
    day: 30,
    scope: "month",
    ...rest,
    amount: amount === undefined ? null : { text: amount, billEntryId: typedFor },
  };
};

function plan(over: {
  form?: FormOver;
  month?: MonthEntry | null;
  saved?: Parameters<typeof buildSavePlan>[0]["saved"];
  opened?: RecurringBill;
}): SaveRequest[] {
  const opened = over.opened ?? bill;
  const month = over.month === undefined ? entry() : over.month;
  const controls = monthControls({ entry: month, bill: opened, income: false });
  const result = buildSavePlan(
    {
      form: form(controls, over.form),
      opened,
      saved: over.saved ?? {},
      controls,
    },
    es,
  );
  if (!result.requests) throw new Error(result.error);
  return result.requests;
}

const billRequest = (body: object): object => ({
  kind: "bill",
  path: "/api/v1/wallet/bills/b-luz",
  body,
});
const overrideRequest = (amountOverride: number | null, note = "Recibo con mora"): object => ({
  kind: "override",
  path: "/api/v1/wallet/bill-entries/be-luz/override",
  body: { amountOverride, note },
});

describe("parseMonthParam", () => {
  const now = new Date(2026, 11, 30);

  it("keeps a month key", () => {
    expect(parseMonthParam("2026-11", now)).toBe("2026-11");
    expect(parseMonthParam(["2027-01"], now)).toBe("2027-01");
  });

  it("falls back to the current month for anything else", () => {
    for (const value of [
      undefined,
      "",
      "2026-13",
      "2026-00",
      "2026-1",
      "noviembre",
      "2026-11-01",
    ]) {
      expect(parseMonthParam(value, now)).toBe("2026-12");
    }
  });
});

describe("lookupBill", () => {
  const income: RecurringBill = { ...bill, id: "b-sueldo", name: "Sueldo" };
  const settled = { isFetching: false, isError: false, error: null };

  it("finds the item in either list", () => {
    const bills = { ...settled, data: [bill] };
    const incomes = { ...settled, data: [income] };
    expect(lookupBill("b-luz", bills, incomes)).toEqual({
      status: "found",
      bill,
      income: false,
      fetching: false,
    });
    expect(lookupBill("b-sueldo", bills, incomes)).toEqual({
      status: "found",
      bill: income,
      income: true,
      fetching: false,
    });
  });

  it("says its own list is still being read", () => {
    const bills = { ...settled, data: [bill], isFetching: true };
    expect(lookupBill("b-luz", bills, { ...settled, data: [] })).toMatchObject({
      status: "found",
      fetching: true,
    });
  });

  it("waits for both lists before saying it is gone", () => {
    const bills = { ...settled, data: [] };
    const loading = { ...settled, data: undefined, isFetching: true };
    expect(lookupBill("b-luz", bills, loading)).toEqual({ status: "loading" });
    expect(lookupBill("b-luz", loading, bills)).toEqual({ status: "loading" });
    expect(lookupBill("b-luz", bills, bills)).toEqual({ status: "missing" });
  });

  it("does not say it is gone while a list has not arrived", () => {
    // A query paused offline has no data, and is neither fetching nor failed.
    const paused = { ...settled, data: undefined };
    const empty = { ...settled, data: [] };
    expect(lookupBill("b-luz", paused, paused)).toEqual({ status: "loading" });
    expect(lookupBill("b-luz", empty, paused)).toEqual({ status: "loading" });
    expect(lookupBill("b-luz", paused, empty)).toEqual({ status: "loading" });
  });

  it("shows the error of a list that failed, instead of saying it is gone", () => {
    const error = new Error("boom");
    const failed = { data: undefined, isFetching: false, isError: true, error };
    expect(lookupBill("b-luz", { ...settled, data: [] }, failed)).toEqual({
      status: "error",
      error,
    });
  });
});

describe("monthEntryFor", () => {
  const card = {
    entryId: "le-luz",
    billEntryId: "be-luz",
    billId: "b-luz",
    name: "Luz",
    amount: 11240,
    baseAmount: 8450,
    currency: "PEN",
    dueDate: "2026-12-30T00:00:00.000Z",
    note: null,
  };
  const empty = { pendingBills: [], paidBills: [], expectedIncome: [] };

  it("reads an unpaid or skipped expense", () => {
    const pending = (status: string) =>
      monthEntryFor({ ...empty, pendingBills: [{ ...card, status }] }, "b-luz", false);
    expect(pending("pending")).toMatchObject({ state: "unpaid", billEntryId: "be-luz" });
    expect(pending("skipped")).toMatchObject({ state: "skipped", entryId: "le-luz" });
  });

  it("reads a paid expense", () => {
    const paid = { ...card, paidAt: "2026-12-01T00:00:00.000Z" };
    expect(monthEntryFor({ ...empty, paidBills: [paid] }, "b-luz", false)).toMatchObject({
      state: "settled",
    });
  });

  it("reads income from the expected list", () => {
    const income = (paidAt: string | null) =>
      monthEntryFor(
        { ...empty, expectedIncome: [{ ...card, status: "pending", paidAt }] },
        "b-luz",
        true,
      );
    expect(income(null)).toMatchObject({ state: "unpaid" });
    expect(income("2026-12-01T00:00:00.000Z")).toMatchObject({ state: "settled" });
  });

  it("reads a skipped income as skipped", () => {
    const skipped = { ...card, status: "skipped", paidAt: null };
    const month = monthEntryFor({ ...empty, expectedIncome: [skipped] }, "b-luz", true);
    expect(month).toMatchObject({ state: "skipped" });
    expect(monthControls({ entry: month, bill, income: true })).toEqual({
      entry: null,
      action: null,
      recorded: false,
      unpaid: false,
      amount: 8450,
    });
  });

  it("has no entry for a bill the month does not carry", () => {
    expect(monthEntryFor(empty, "b-luz", false)).toBeNull();
  });

  it("has no income entry when the API sends no expected income", () => {
    const old = { pendingBills: [], paidBills: [] } as unknown as typeof empty;
    expect(monthEntryFor(old, "b-luz", true)).toBeNull();
  });
});

describe("monthControls", () => {
  it("offers scope and skip for an unpaid expense with a ledger entry", () => {
    expect(controlsFor(entry())).toEqual({
      entry: entry(),
      action: { kind: "skip", entryId: "le-luz" },
      recorded: false,
      unpaid: true,
      amount: 11240,
    });
  });

  it("offers the scope without skip when there is no ledger entry", () => {
    expect(controlsFor(entry({ entryId: null }))).toMatchObject({
      entry: { billEntryId: "be-luz" },
      action: null,
      amount: 11240,
    });
  });

  it("offers to include a skipped month, with the usual amount", () => {
    expect(controlsFor(entry({ state: "skipped" }))).toEqual({
      entry: null,
      action: { kind: "include", entryId: "le-luz" },
      recorded: false,
      unpaid: false,
      amount: 8450,
    });
  });

  it("leaves a paid month alone", () => {
    expect(controlsFor(entry({ state: "settled" }))).toEqual({
      entry: null,
      action: null,
      recorded: true,
      unpaid: false,
      amount: 8450,
    });
  });

  it("hides the month controls without a month entry", () => {
    expect(controlsFor(null)).toEqual({
      entry: null,
      action: null,
      recorded: false,
      unpaid: false,
      amount: 8450,
    });
  });

  it("leaves an unpaid entry in another currency alone, but can still skip it", () => {
    expect(controlsFor(entry({ currency: "USD" }))).toEqual({
      entry: null,
      action: { kind: "skip", entryId: "le-luz" },
      recorded: false,
      unpaid: true,
      amount: 8450,
    });
  });

  it("never offers skip or include on income", () => {
    expect(monthControls({ entry: entry(), bill, income: true }).action).toBeNull();
    expect(
      monthControls({ entry: entry({ state: "skipped" }), bill, income: true }).action,
    ).toBeNull();
  });
});

describe("buildSavePlan", () => {
  it("sends nothing when nothing changed", () => {
    expect(plan({})).toEqual([]);
    expect(plan({ month: null, form: { amount: "84.50" } })).toEqual([]);
  });

  it("sends only the changed fields of the item, before the month's amount", () => {
    expect(
      plan({ form: { name: " Luz del sur ", category: "services", day: 5, amount: "99" } }),
    ).toEqual([
      billRequest({ name: "Luz del sur", category: "services", dueDayOfMonth: 5 }),
      overrideRequest(9900),
    ]);
  });

  it("keeps the amount off the item for this month only", () => {
    expect(plan({ form: { amount: "99.00" } })).toEqual([overrideRequest(9900)]);
  });

  it("clears the month's own amount when it equals the usual one", () => {
    expect(plan({ form: { amount: "84.50" } })).toEqual([overrideRequest(null)]);
  });

  it("sends a null note when the entry has none", () => {
    expect(plan({ month: entry({ note: null }), form: { amount: "99" } })).toEqual([
      {
        kind: "override",
        path: "/api/v1/wallet/bill-entries/be-luz/override",
        body: { amountOverride: 9900, note: null },
      },
    ]);
  });

  it("changes the item and clears the month's amount from now on", () => {
    expect(plan({ form: { amount: "99", scope: "onwards" } })).toEqual([
      billRequest({ amount: 9900 }),
      overrideRequest(null),
    ]);
  });

  it("clears an override that cannot be seen when the amount changes from now on", () => {
    expect(
      plan({ month: entry({ amount: 8450 }), form: { amount: "99", scope: "onwards" } }),
    ).toEqual([billRequest({ amount: 9900 }), overrideRequest(null)]);
  });

  it("clears the month's own amount when going back to the usual one from now on", () => {
    expect(plan({ form: { amount: "84.50", scope: "onwards" } })).toEqual([overrideRequest(null)]);
  });

  it("leaves the entry alone from now on when the month already follows the item", () => {
    expect(
      plan({ month: entry({ amount: 8450 }), form: { amount: "84.50", scope: "onwards" } }),
    ).toEqual([]);
  });

  it("only changes the item when the scope is hidden", () => {
    for (const month of [
      null,
      entry({ state: "skipped" }),
      entry({ state: "settled" }),
      entry({ currency: "USD" }),
    ]) {
      expect(plan({ month, form: { amount: "99" } })).toEqual([billRequest({ amount: 9900 })]);
      expect(plan({ month, form: { amount: "84.50" } })).toEqual([]);
    }
  });

  it("reads zero-decimal currencies without cents", () => {
    const opened: RecurringBill = { ...bill, currency: "JPY", amount: 1200 };
    expect(plan({ opened, month: null, form: { amount: "1500" } })).toEqual([
      billRequest({ amount: 1500 }),
    ]);
    expect(plan({ opened, month: null, form: { amount: "1200" } })).toEqual([]);
  });

  it("retries only the month's amount after the item was saved", () => {
    expect(
      plan({
        form: { name: "Luz del sur", amount: "99", scope: "onwards" },
        saved: { name: "Luz del sur", amount: 9900 },
      }),
    ).toEqual([overrideRequest(null)]);
    // The override may already equal the new amount: it is still cleared.
    expect(
      plan({
        month: entry({ amount: 9900, baseAmount: 9900 }),
        form: { amount: "99", scope: "onwards" },
        saved: { amount: 9900 },
      }),
    ).toEqual([overrideRequest(null)]);
  });

  it("still clears the month's amount when going back after the item was saved", () => {
    // The month holds its own amount, equal to the old one, and clearing it failed.
    // Nothing on screen tells it apart: only the item's saved amount does.
    expect(
      plan({
        month: entry({ amount: 8450 }),
        form: { amount: "84.50", scope: "onwards" },
        saved: { amount: 9900 },
      }),
    ).toEqual([billRequest({ amount: 8450 }), overrideRequest(null)]);
  });

  it("retries the month's own amount after only its name was saved", () => {
    expect(plan({ form: { name: "Gas", amount: "99" }, saved: { name: "Gas" } })).toEqual([
      overrideRequest(9900),
    ]);
  });

  it("sends the month's amount after the item's amount already moved", () => {
    // From now on failed halfway, then the person asks for this month only.
    expect(plan({ form: { amount: "112.40" }, saved: { amount: 9900 } })).toEqual([
      overrideRequest(11240),
    ]);
    expect(plan({ form: { amount: "99" }, saved: { amount: 9900 } })).toEqual([
      overrideRequest(null),
    ]);
  });

  it("sends the item again when it was changed after being saved", () => {
    expect(plan({ month: null, form: { amount: "84.50" }, saved: { amount: 9900 } })).toEqual([
      billRequest({ amount: 8450 }),
    ]);
  });

  it("refuses a blank name and an amount that is not above zero", () => {
    const refuse = (over: FormOver) =>
      buildSavePlan(
        {
          form: form(controlsFor(entry()), over),
          opened: bill,
          saved: {},
          controls: controlsFor(entry()),
        },
        es,
      );
    expect(refuse({ name: "  " })).toEqual({ error: es.add.descriptionRequired });
    for (const amount of ["", "0", ".", "abc"]) {
      expect(refuse({ amount })).toEqual({ error: es.add.amountInvalid });
    }
  });
});

describe("a typed amount when the month changes under it", () => {
  /** Typed with the unpaid month on screen, where the default is "only this month". */
  const forMonth = { amount: "99", typedFor: "be-luz" } as const;
  /** Typed while the month offered no scope, so it was the item's amount. */
  const forItem = { amount: "99", typedFor: null } as const;
  const gone = [
    entry({ state: "skipped" }),
    entry({ state: "settled" }),
    entry({ currency: "USD" }),
    null,
  ];
  const shown = (month: MonthEntry | null, over: FormOver) =>
    amountText(form(controlsFor(month), over), controlsFor(month), "PEN");

  it("never writes one month's amount to the item", () => {
    for (const month of gone) {
      expect(plan({ month, form: forMonth })).toEqual([]);
      expect(shown(month, forMonth)).toBe("84.50");
    }
  });

  it("still saves the name and the day", () => {
    expect(
      plan({
        month: entry({ state: "skipped" }),
        form: { ...forMonth, name: "Luz del sur", day: 5 },
      }),
    ).toEqual([billRequest({ name: "Luz del sur", dueDayOfMonth: 5 })]);
  });

  it("comes back when its month does", () => {
    expect(shown(entry(), forMonth)).toBe("99");
    expect(plan({ form: forMonth })).toEqual([overrideRequest(9900)]);
  });

  it("does not turn the item's amount into one month's after an include", () => {
    expect(shown(entry(), forItem)).toBe("112.40");
    expect(plan({ form: forItem })).toEqual([]);
  });

  it("keeps an amount the person asked to use from now on", () => {
    const onwards = { scope: "onwards" } as const;
    for (const month of gone) {
      expect(shown(month, { ...forMonth, ...onwards })).toBe("99");
      expect(plan({ month, form: { ...forMonth, ...onwards } })).toEqual([
        billRequest({ amount: 9900 }),
      ]);
    }
    expect(plan({ form: { ...forItem, ...onwards } })).toEqual([
      billRequest({ amount: 9900 }),
      overrideRequest(null),
    ]);
  });

  it("is not carried to another month's entry", () => {
    const other = entry({ billEntryId: "be-other" });
    expect(shown(other, forMonth)).toBe("112.40");
    expect(plan({ month: other, form: forMonth })).toEqual([]);
  });
});

describe("monthNotice", () => {
  const read = { data: { month: "2026-12" }, isFetching: false };

  it("says nothing once the month was read", () => {
    expect(monthNotice(read, "2026-12")).toBeNull();
    // A later refetch, failed or not, keeps what was read.
    expect(monthNotice({ ...read, isFetching: true }, "2026-12")).toBeNull();
  });

  it("warns when the month could not be read", () => {
    expect(monthNotice({ data: undefined, isFetching: false }, "2026-12")).toBe("unread");
    // Another month's answer, kept on screen while loading, is not this one.
    expect(monthNotice({ data: { month: "2026-11" }, isFetching: false }, "2026-12")).toBe(
      "unread",
    );
  });

  it("stays while the month is asked for again", () => {
    expect(monthNotice({ data: undefined, isFetching: true }, "2026-12")).toBe("retrying");
  });
});

describe("sendSaveRequests", () => {
  const requests = plan({ form: { amount: "99", scope: "onwards" } });

  it("sends the item before the month's amount", async () => {
    const sent: string[] = [];
    await sendSaveRequests(requests, async (request) => {
      sent.push(request.kind);
    });
    expect(sent).toEqual(["bill", "override"]);
  });

  it("says what was saved when only the month's amount failed", async () => {
    const failure = sendSaveRequests(requests, async (request) => {
      if (request.kind === "override") throw new Error("boom");
    });
    await expect(failure).rejects.toBeInstanceOf(MonthNotSavedError);
    await expect(failure).rejects.toMatchObject({ saved: { amount: 9900 } });
  });

  it("stops at a refused item and keeps its error", async () => {
    const sent: string[] = [];
    const error = new Error("Bill not found");
    const failure = sendSaveRequests(requests, async (request) => {
      sent.push(request.kind);
      throw error;
    });
    await expect(failure).rejects.toBe(error);
    expect(sent).toEqual(["bill"]);
  });

  it("keeps the error of a month's amount sent on its own", async () => {
    const error = new Error("boom");
    await expect(
      sendSaveRequests(plan({ form: { amount: "99" } }), async () => {
        throw error;
      }),
    ).rejects.toBe(error);
  });
});

describe("categoryOptions", () => {
  it("offers the categories of the type", () => {
    expect(categoryOptions("expense", "utilities")).toContain("utilities");
    expect(categoryOptions("expense", "utilities")).not.toContain("group_expense");
    expect(categoryOptions("income", "salary")).toContain("freelance");
  });

  it("keeps showing a stored category that is not offered", () => {
    expect(categoryOptions("expense", "group_expense")).toContain("group_expense");
  });
});
