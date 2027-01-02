import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import type { RatesSnapshot } from "@rakoi/domain/rates";

import { buildWalletMonth, errorInMonth, monthNav, walletMonthState } from "./month-view";
import type { CurrencyTotal, IncomeCard, LedgerEntry, PaidBill, PendingBill } from "./types";

const rates = (rows: { quote: string; rate: string; rateDate?: string }[]): RatesSnapshot => ({
  base: "USD",
  rates: rows.map((row) => ({
    quote: row.quote,
    rate: row.rate,
    rateDate: row.rateDate ?? "2026-12-29",
    source: "test",
  })),
  fetchedAt: "2026-12-30T12:00:00.000Z",
});

const now = new Date(2026, 11, 30, 12, 0);

const pendingBill = (overrides: Partial<PendingBill> = {}): PendingBill => ({
  entryId: "le1",
  billEntryId: "be1",
  name: "Luz",
  amount: 11240,
  currency: "PEN",
  dueDate: "2026-12-31T00:00:00.000Z",
  status: "pending",
  billId: "bill1",
  baseAmount: 1000,
  note: null,
  ...overrides,
});

const paidBill = (overrides: Partial<PaidBill> = {}): PaidBill => ({
  entryId: "le1",
  billEntryId: "be1",
  name: "Celular",
  amount: 8990,
  currency: "PEN",
  dueDate: "2026-12-12T00:00:00.000Z",
  paidAt: new Date(2026, 11, 30, 10, 0).toISOString(),
  billId: "bill1",
  baseAmount: 1000,
  note: null,
  ...overrides,
});

const incomeCard = (overrides: Partial<IncomeCard> = {}): IncomeCard => ({
  entryId: "le-inc",
  billEntryId: "be-inc",
  name: "Sueldo",
  amount: 420000,
  currency: "PEN",
  dueDate: "2026-12-28T00:00:00.000Z",
  status: "pending",
  paidAt: null,
  billId: "bill1",
  baseAmount: 1000,
  note: null,
  ...overrides,
});

const entry = (overrides: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id: "e1",
  type: "expense",
  amount: 1850,
  currency: "PEN",
  description: "Taxi al trabajo",
  date: "2026-12-30T00:00:00.000Z",
  ...overrides,
});

const total = (overrides: Partial<CurrencyTotal> = {}): CurrencyTotal => ({
  currency: "PEN",
  totalIn: 30000,
  totalOut: 12000,
  ...overrides,
});

const build = (overrides: Partial<Parameters<typeof buildWalletMonth>[0]> = {}) =>
  buildWalletMonth({
    month: "2026-12",
    pendingBills: [],
    paidBills: [],
    totalsByCurrency: [],
    recentEntries: [],
    filter: "all",
    locale: "es",
    t: es,
    now,
    ...overrides,
  });

describe("monthNav", () => {
  it("steps across the year and stops at the current month going forward", () => {
    expect(monthNav("2026-12", now)).toEqual({ previous: "2026-11", next: null });
    expect(monthNav("2026-01", now)).toEqual({ previous: "2025-12", next: "2026-02" });
    expect(monthNav("2025-12", new Date(2026, 0, 15, 12, 0))).toEqual({
      previous: "2025-11",
      next: "2026-01",
    });
    expect(monthNav("2027-01", now)).toEqual({ previous: "2026-12", next: null });
  });
});

describe("walletMonthState", () => {
  it("derives the header month, nav and readiness from the selected month", () => {
    expect(walletMonthState("2026-12", "2026-11", now)).toEqual({
      month: "2026-12",
      nav: { previous: "2026-11", next: null },
      ready: false,
    });
    expect(walletMonthState("2026-12", "2026-12", now)).toEqual({
      month: "2026-12",
      nav: { previous: "2026-11", next: null },
      ready: true,
    });
    expect(walletMonthState("2026-11", undefined, now)).toEqual({
      month: "2026-11",
      nav: { previous: "2026-10", next: "2026-12" },
      ready: false,
    });
  });
});

describe("errorInMonth", () => {
  const failure = { month: "2026-11", message: "No pudimos guardar." };

  it("shows an error only in the month where the action started", () => {
    expect(errorInMonth(failure, "2026-11")).toBe("No pudimos guardar.");
    expect(errorInMonth(failure, "2026-12")).toBeNull();
    expect(errorInMonth(null, "2026-12")).toBeNull();
  });
});

describe("buildWalletMonth card", () => {
  it("keeps one currency on the card and lists the others apart, never summing them", () => {
    const view = build({
      totalsByCurrency: [
        total({ currency: "USD", totalIn: 10000, totalOut: 2500 }),
        total({ currency: "PEN", totalIn: 30000, totalOut: 12000 }),
        total({ currency: "JPY", totalIn: 500, totalOut: 0 }),
      ],
    });
    expect(view.card).toEqual({
      currency: "PEN",
      net: 18000,
      label: "Te queda en diciembre",
      inLabel: "Entró S/ 300.00",
      outLabel: "Salió S/ 120.00",
      rateNote: null,
      others: [
        { currency: "USD", net: 7500, label: "Otra moneda: + US$ 75.00" },
        { currency: "JPY", net: 500, label: "Otra moneda: + ¥ 500" },
      ],
    });
  });

  it("says when the main currency went over and reads zero-decimal currencies whole", () => {
    const view = build({
      month: "2026-01",
      totalsByCurrency: [total({ currency: "CLP", totalIn: 0, totalOut: 1200 })],
    });
    expect(view.card).toEqual({
      currency: "CLP",
      net: -1200,
      label: "Te pasaste en enero",
      inLabel: "Entró CLP$ 0",
      outLabel: "Salió CLP$ 1,200",
      rateNote: null,
      others: [],
    });
  });

  it("starts on zero soles when there are no movements", () => {
    const view = build({});
    expect(view.card).toMatchObject({
      currency: "PEN",
      net: 0,
      label: "Te queda en diciembre",
      inLabel: "Entró S/ 0.00",
      outLabel: "Salió S/ 0.00",
      rateNote: null,
      others: [],
    });
  });

  it("puts the preferred currency on the card when it has its own amount", () => {
    const view = build({
      preferredCurrency: "USD",
      totalsByCurrency: [
        total({ currency: "PEN", totalIn: 30000, totalOut: 12000 }),
        total({ currency: "USD", totalIn: 10000, totalOut: 2500 }),
      ],
    });
    expect(view.card).toEqual({
      currency: "USD",
      net: 7500,
      label: "Te queda en diciembre",
      inLabel: "Entró US$ 100.00",
      outLabel: "Salió US$ 25.00",
      rateNote: null,
      others: [{ currency: "PEN", net: 18000, label: "Otra moneda: + S/ 180.00" }],
    });
  });

  it("falls back to the currency with the most movement when the preferred one has none", () => {
    const view = build({
      preferredCurrency: "EUR",
      totalsByCurrency: [total({ currency: "USD", totalIn: 10000, totalOut: 2500 })],
    });
    expect(view.card.currency).toBe("USD");
    expect(view.card.others).toEqual([]);
  });

  it("converts every currency to the preferred one when the rates are complete", () => {
    const view = build({
      preferredCurrency: "USD",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      totalsByCurrency: [
        total({ currency: "PEN", totalIn: 37500, totalOut: 3750 }),
        total({ currency: "USD", totalIn: 10000, totalOut: 2500 }),
      ],
    });
    expect(view.card).toEqual({
      currency: "USD",
      net: 16500,
      label: "Te queda en diciembre",
      inLabel: "Entró US$ 200.00",
      outLabel: "Salió US$ 35.00",
      rateNote: "Convertido con el cambio del 29 dic.",
      others: [],
    });
  });

  it("keeps the original currencies when a needed rate is missing", () => {
    const view = build({
      preferredCurrency: "PEN",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      totalsByCurrency: [
        total({ currency: "PEN", totalIn: 30000, totalOut: 12000 }),
        total({ currency: "USD", totalIn: 10000, totalOut: 2500 }),
        total({ currency: "EUR", totalIn: 5000, totalOut: 0 }),
      ],
    });
    expect(view.card.currency).toBe("PEN");
    expect(view.card.rateNote).toBeNull();
    expect(view.card.others.map((other) => other.currency)).toEqual(["USD", "EUR"]);
  });

  it("says the conversion note in English", () => {
    const view = build({
      preferredCurrency: "USD",
      locale: "en",
      t: en,
      rates: rates([{ quote: "PEN", rate: "3.75000000", rateDate: "2026-12-30" }]),
      totalsByCurrency: [total({ currency: "PEN", totalIn: 37500, totalOut: 0 })],
    });
    expect(view.card.rateNote).toBe("Converted at the 30 Dec rate");
    expect(view.card.inLabel).toBe("In US$ 100.00");
  });
});

describe("buildWalletMonth bills", () => {
  it("orders unpaid, paid today and skipped, and only counts paid bills in progress", () => {
    const view = build({
      pendingBills: [
        pendingBill({
          entryId: "le-gym",
          billEntryId: "be-gym",
          name: "Gimnasio",
          amount: 12900,
          dueDate: "2026-12-05T00:00:00.000Z",
          status: "skipped",
        }),
        pendingBill({
          entryId: "le-luz",
          billEntryId: "be-luz",
          name: "Luz",
          dueDate: "2026-12-31T00:00:00.000Z",
        }),
        pendingBill({
          entryId: "le-net",
          billEntryId: "be-net",
          name: "Internet",
          amount: 12990,
          dueDate: "2026-12-29T00:00:00.000Z",
        }),
      ],
      paidBills: [
        paidBill({
          entryId: "le-alq",
          billEntryId: "be-alq",
          name: "Alquiler",
          amount: 145000,
          paidAt: new Date(2026, 11, 28, 9, 0).toISOString(),
        }),
        paidBill({
          entryId: "le-cel",
          billEntryId: "be-cel",
          name: "Celular",
          paidAt: new Date(2026, 11, 30, 11, 0).toISOString(),
        }),
      ],
    });

    expect(view.bills.paid).toBe(2);
    expect(view.bills.total).toBe(4);
    expect(view.bills.percent).toBe(50);
    expect(view.bills.progressLabel).toBe("2 de 4 pagadas");
    expect(view.bills.visible).toBe(true);
    expect(view.bills.rows.map((row) => [row.kind, row.title, row.caption])).toEqual([
      ["unpaid", "Internet, S/ 129.90", "Venció ayer"],
      ["unpaid", "Luz, S/ 112.40", "Vence mañana"],
      ["paidToday", "Celular, S/ 89.90", "Pagada hoy"],
      ["skipped", "Gimnasio, S/ 129.00", "Omitida en diciembre"],
    ]);
    expect(view.bills.rows.map((row) => [row.action, row.entryId])).toEqual([
      ["confirm", "le-net"],
      ["confirm", "le-luz"],
      ["unconfirm", "le-cel"],
      ["unskip", "le-gym"],
    ]);
    expect(view.bills.rows[2]).toMatchObject({
      actionLabel: "Deshacer",
      actionAccessibilityLabel: "Deshacer Celular",
    });
    expect(view.bills.rows[3]).toMatchObject({
      actionLabel: "Deshacer",
      actionAccessibilityLabel: "Deshacer Gimnasio",
    });
  });

  it("shows skipped bills without a 0 of 0 bar when no bill counts", () => {
    const view = build({
      pendingBills: [
        pendingBill({
          entryId: "le-gym",
          billEntryId: "be-gym",
          name: "Gimnasio",
          status: "skipped",
        }),
      ],
    });
    expect(view.bills).toMatchObject({
      visible: true,
      paid: 0,
      total: 0,
      percent: 0,
      progressLabel: null,
    });
    expect(view.bills.rows).toHaveLength(1);
    expect(view.bills.rows[0]!.kind).toBe("skipped");
  });

  it("keeps the section and its progress bar when every bill was paid on an earlier day", () => {
    const view = build({
      paidBills: [
        paidBill({
          entryId: "le-alq",
          billEntryId: "be-alq",
          name: "Alquiler",
          amount: 145000,
          paidAt: new Date(2026, 11, 28, 9, 0).toISOString(),
        }),
      ],
    });
    expect(view.bills).toMatchObject({
      visible: true,
      paid: 1,
      total: 1,
      percent: 100,
      progressLabel: "1 de 1 pagadas",
      rows: [],
    });
  });

  it("hides the section when the month has no bills", () => {
    const view = build({});
    expect(view.bills).toEqual({
      visible: false,
      paid: 0,
      total: 0,
      percent: 0,
      progressLabel: null,
      rows: [],
    });
  });

  it("lists unconfirmed income after the bills and leaves it out of the paid progress", () => {
    const view = build({
      pendingBills: [pendingBill({ entryId: "le-luz", billEntryId: "be-luz", name: "Luz" })],
      paidBills: [
        paidBill({
          entryId: "le-cel",
          billEntryId: "be-cel",
          name: "Celular",
          paidAt: new Date(2026, 11, 30, 11, 0).toISOString(),
        }),
      ],
      expectedIncome: [incomeCard()],
    });

    expect(view.bills.paid).toBe(1);
    expect(view.bills.total).toBe(2);
    expect(view.bills.percent).toBe(50);
    expect(view.bills.progressLabel).toBe("1 de 2 pagadas");
    expect(view.bills.rows.map((row) => row.kind)).toEqual(["unpaid", "paidToday", "income"]);
    expect(view.bills.rows[2]).toEqual({
      key: "income:be-inc",
      kind: "income",
      entryId: "le-inc",
      title: "Sueldo, S/ 4,200.00",
      caption: "Entra el día 28",
      action: "confirm",
      actionLabel: "Ya entró",
      actionAccessibilityLabel: "Ya entró Sueldo",
      confirm: { entryId: "le-inc", amount: 420000, note: null },
      skip: null,
      change: null,
    });
  });

  it("shows income confirmed today with Undo and hides income confirmed earlier", () => {
    const view = build({
      expectedIncome: [
        incomeCard({
          entryId: "le-early",
          billEntryId: "be-early",
          name: "Bono",
          paidAt: new Date(2026, 11, 29, 10, 0).toISOString(),
          status: "confirmed",
        }),
        incomeCard({
          entryId: "le-today",
          billEntryId: "be-today",
          name: "Sueldo",
          paidAt: new Date(2026, 11, 30, 9, 0).toISOString(),
          status: "confirmed",
        }),
      ],
    });

    expect(view.bills.rows).toEqual([
      {
        key: "incomeToday:be-today",
        kind: "incomeToday",
        entryId: "le-today",
        title: "Sueldo, S/ 4,200.00",
        caption: "Entró hoy",
        action: "unconfirm",
        actionLabel: "Deshacer",
        actionAccessibilityLabel: "Deshacer Sueldo",
        confirm: null,
        skip: null,
        change: null,
      },
    ]);
    expect(view.bills).toMatchObject({ paid: 0, total: 0, progressLabel: null, visible: true });
  });

  it("shows the section for income alone and leaves an income without entry without action", () => {
    const view = build({
      expectedIncome: [incomeCard({ entryId: null, status: "pending", paidAt: null })],
    });
    expect(view.bills).toMatchObject({
      visible: true,
      paid: 0,
      total: 0,
      percent: 0,
      progressLabel: null,
    });
    expect(view.bills.rows).toHaveLength(1);
    expect(view.bills.rows[0]).toMatchObject({ action: null, actionLabel: null });
  });

  it("speaks English for income rows", () => {
    const view = build({
      expectedIncome: [
        incomeCard({ status: "pending", paidAt: null }),
        incomeCard({
          entryId: "le-today",
          billEntryId: "be-today",
          name: "Bono",
          dueDate: "2026-12-30T00:00:00.000Z",
          paidAt: new Date(2026, 11, 30, 9, 0).toISOString(),
          status: "confirmed",
        }),
      ],
      locale: "en",
      t: en,
    });
    expect(view.bills.rows.map((row) => [row.caption, row.actionLabel])).toEqual([
      ["Comes in on day 28", "It came in"],
      ["Came in today", "Undo"],
    ]);
    expect(view.bills.rows[0]!.actionAccessibilityLabel).toBe("Sueldo came in");
  });

  it("speaks English and uses the month in skipped bills", () => {
    const view = build({
      pendingBills: [
        pendingBill({
          entryId: "le-gym",
          billEntryId: "be-gym",
          name: "Gym",
          status: "skipped",
        }),
      ],
      locale: "en",
      t: en,
    });
    expect(view.bills.rows[0]!.caption).toBe("Skipped in December");
    expect(view.bills.rows[0]).toMatchObject({
      actionLabel: "Undo",
      actionAccessibilityLabel: "Undo Gym",
    });
  });
});

describe("buildWalletMonth confirm and skip", () => {
  it("confirms with the amount and note the row shows", () => {
    const view = build({
      pendingBills: [pendingBill({ amount: 11240, baseAmount: 8450, note: "Con mora" })],
      expectedIncome: [incomeCard({ amount: 430000, baseAmount: 420000 })],
    });
    expect(view.bills.rows.map((row) => row.confirm)).toEqual([
      { entryId: "le1", amount: 11240, note: "Con mora" },
      { entryId: "le-inc", amount: 430000, note: null },
    ]);
  });

  it("offers to skip an unpaid expense of the current month", () => {
    const view = build({ pendingBills: [pendingBill()] });
    expect(view.bills.rows[0]!.skip).toEqual({
      label: "Omitir este mes",
      accessibilityLabel: "Omitir Luz en diciembre",
    });
  });

  it("names the month when skipping from another month", () => {
    const view = build({
      month: "2026-11",
      pendingBills: [pendingBill({ dueDate: "2026-11-30T00:00:00.000Z" })],
    });
    expect(view.bills.rows[0]!.skip).toEqual({
      label: "Omitir noviembre",
      accessibilityLabel: "Omitir Luz en noviembre",
    });
  });

  it("speaks English", () => {
    const current = build({ pendingBills: [pendingBill()], locale: "en", t: en });
    expect(current.bills.rows[0]!.skip).toEqual({
      label: "Skip this month",
      accessibilityLabel: "Skip Luz in December",
    });
    const earlier = build({
      month: "2026-11",
      pendingBills: [pendingBill()],
      locale: "en",
      t: en,
    });
    expect(earlier.bills.rows[0]!.skip!.label).toBe("Skip November");
  });

  it("offers to change the amount of every unpaid expense, with or without its entry", () => {
    const view = build({
      pendingBills: [
        pendingBill(),
        pendingBill({ billEntryId: "be-none", billId: "b-none", entryId: null, name: "Agua" }),
      ],
    });
    expect(view.bills.rows.map((row) => row.change)).toEqual([
      // Same due date, so by name.
      { billId: "b-none", label: "Cambiar monto", accessibilityLabel: "Cambiar monto de Agua" },
      {
        billId: pendingBill().billId,
        label: "Cambiar monto",
        accessibilityLabel: "Cambiar monto de Luz",
      },
    ]);
  });

  it("offers no amount change for income, paid or skipped bills", () => {
    const view = build({
      pendingBills: [pendingBill({ billEntryId: "be-skip", status: "skipped" })],
      paidBills: [paidBill({ billEntryId: "be-paid" })],
      expectedIncome: [incomeCard()],
    });
    expect(view.bills.rows.map((row) => [row.kind, row.change])).toEqual([
      ["paidToday", null],
      ["skipped", null],
      ["income", null],
    ]);
  });

  it("names the amount change in English", () => {
    const view = build({ pendingBills: [pendingBill()], locale: "en", t: en });
    expect(view.bills.rows[0]!.change).toMatchObject({
      label: "Change amount",
      accessibilityLabel: "Change the amount of Luz",
    });
  });

  it("offers no skip for income, paid, skipped or entry-less bills", () => {
    const view = build({
      pendingBills: [
        pendingBill({ billEntryId: "be-skip", status: "skipped" }),
        pendingBill({ billEntryId: "be-none", entryId: null }),
      ],
      paidBills: [paidBill({ billEntryId: "be-paid" })],
      expectedIncome: [
        incomeCard(),
        incomeCard({
          billEntryId: "be-inc-paid",
          paidAt: new Date(2026, 11, 30, 10, 0).toISOString(),
        }),
      ],
    });
    expect(view.bills.rows.map((row) => [row.kind, row.skip])).toEqual([
      ["unpaid", null],
      ["paidToday", null],
      ["skipped", null],
      ["income", null],
      ["incomeToday", null],
    ]);
  });
});

describe("buildWalletMonth movements", () => {
  const entries = [
    entry({
      id: "e-income",
      type: "income",
      amount: 420000,
      description: "Sueldo",
      date: "2026-12-28T00:00:00.000Z",
    }),
    entry({ id: "e-taxi" }),
    entry({ id: "e-food", amount: 7290, description: "Mercado", date: "2026-12-29T00:00:00.000Z" }),
  ];

  it("lists every movement read-only, with income marked and signed", () => {
    const view = build({ recentEntries: entries, filter: "all" });
    expect(view.movements).toEqual([
      {
        id: "e-income",
        title: "Sueldo",
        caption: "28 dic.",
        amount: "+ S/ 4,200.00",
        income: true,
      },
      {
        id: "e-taxi",
        title: "Taxi al trabajo",
        caption: "Hoy",
        amount: "− S/ 18.50",
        income: false,
      },
      { id: "e-food", title: "Mercado", caption: "Ayer", amount: "− S/ 72.90", income: false },
    ]);
    expect(view.movementsEmpty).toBeNull();
  });

  it("filters money in and money out", () => {
    expect(build({ recentEntries: entries, filter: "in" }).movements.map((m) => m.id)).toEqual([
      "e-income",
    ]);
    expect(build({ recentEntries: entries, filter: "out" }).movements.map((m) => m.id)).toEqual([
      "e-taxi",
      "e-food",
    ]);
  });

  it("explains each empty filter in both languages", () => {
    expect(build({ filter: "all" }).movementsEmpty).toBe(
      "Anota lo que entra y lo que sale para saber cuánto te queda.",
    );
    expect(build({ filter: "in" }).movementsEmpty).toBe("No entró nada en diciembre.");
    expect(build({ filter: "out" }).movementsEmpty).toBe("No salió nada en diciembre.");
    expect(build({ filter: "in", locale: "en", t: en }).movementsEmpty).toBe(
      "Nothing came in during December.",
    );
    expect(build({ filter: "out", locale: "en", t: en }).movementsEmpty).toBe(
      "Nothing went out during December.",
    );
  });
});
