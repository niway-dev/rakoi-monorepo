import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import type { RatesSnapshot } from "@rakoi/domain/rates";

import { buildRecurringView, monthlyShare } from "./recurring-view";
import type { GroupRecurring, RecurringBill } from "./types";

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

const bill = (overrides: Partial<RecurringBill> = {}): RecurringBill => ({
  id: "b1",
  name: "Alquiler",
  amount: 145000,
  currency: "PEN",
  category: "housing",
  dueDayOfMonth: 1,
  active: true,
  ...overrides,
});

const groupItem = (overrides: Partial<GroupRecurring> = {}): GroupRecurring => ({
  configId: "c1",
  groupId: "g1",
  groupName: "Depa",
  name: "Internet y Netflix",
  amount: 8994,
  currency: "PEN",
  frequency: "monthly",
  userShare: 2997,
  ...overrides,
});

const incomeBill = (overrides: Partial<RecurringBill> = {}): RecurringBill => ({
  id: "i1",
  name: "Sueldo",
  amount: 420000,
  currency: "PEN",
  category: "salary",
  type: "income",
  dueDayOfMonth: 28,
  active: true,
  ...overrides,
});

const build = (overrides: Partial<Parameters<typeof buildRecurringView>[0]> = {}) =>
  buildRecurringView({
    bills: [],
    incomeBills: [],
    groupRecurring: [],
    t: es,
    ...overrides,
  });

describe("buildRecurringView card", () => {
  it("adds active bills and group shares, and puts the annual total and active count on the card", () => {
    const view = build({
      bills: [
        bill(),
        bill({
          id: "b2",
          name: "Luz",
          amount: 11240,
          category: "utilities",
          dueDayOfMonth: 30,
        }),
        bill({
          id: "b3",
          name: "Música",
          amount: 2090,
          category: "entertainment",
          dueDayOfMonth: 2,
          active: false,
        }),
      ],
      groupRecurring: [
        groupItem(),
        groupItem({
          configId: "c2",
          groupName: "Casa",
          name: "Agua",
          amount: 4491,
          userShare: 1497,
        }),
      ],
    });

    expect(view.card).toEqual({
      title: "Tus fijos al mes",
      currency: "PEN",
      monthly: 160734,
      yearlyLabel: "Al año S/ 19,288.08",
      activeLabel: "4 activos",
      rateNote: null,
      others: [],
    });
    expect(view.empty).toBe(false);
  });

  it("lists every inactive bill but leaves it out of the total and active count", () => {
    const view = build({
      bills: [
        bill({ id: "b1", name: "Alquiler", amount: 10000 }),
        bill({
          id: "b2",
          name: "Gimnasio",
          amount: 50000,
          currency: "USD",
          active: false,
        }),
      ],
    });

    expect(view.card).toMatchObject({
      currency: "PEN",
      monthly: 10000,
      yearlyLabel: "Al año S/ 1,200.00",
      activeLabel: "1 activo",
      others: [],
    });
    expect(view.bills.map((row) => [row.title, row.active])).toEqual([
      ["Alquiler", true],
      ["Gimnasio", false],
    ]);
    expect(view.empty).toBe(false);
  });

  it("shows zero in soles and stays empty with no fixed items", () => {
    const view = build();

    expect(view.card).toEqual({
      title: "Tus fijos al mes",
      currency: "PEN",
      monthly: 0,
      yearlyLabel: "Al año S/ 0.00",
      activeLabel: "0 activos",
      rateNote: null,
      others: [],
    });
    expect(view.bills).toEqual([]);
    expect(view.groups).toEqual([]);
    expect(view.empty).toBe(true);
  });

  it("waits for recurring income before showing the empty state", () => {
    expect(build({ incomeReady: false }).empty).toBe(false);
    expect(build({ incomeReady: true }).empty).toBe(true);
  });

  it("keeps expense rows and the card when recurring income fails", () => {
    const view = build({
      bills: [bill()],
      incomeReady: false,
    });
    expect(view.empty).toBe(false);
    expect(view.bills).toHaveLength(1);
    expect(view.card.monthly).toBe(145000);
  });

  it("puts the preferred currency on the card and lists the others apart, never adding them", () => {
    const view = build({
      bills: [
        bill({ id: "b1", name: "Alquiler", amount: 10000, currency: "PEN" }),
        bill({ id: "b2", name: "Renta", amount: 20000, currency: "USD" }),
      ],
      groupRecurring: [groupItem({ currency: "EUR", userShare: 5000 })],
    });

    expect(view.card).toEqual({
      title: "Tus fijos al mes",
      currency: "PEN",
      monthly: 10000,
      yearlyLabel: "Al año S/ 1,200.00",
      activeLabel: "3 activos",
      rateNote: null,
      others: [
        { currency: "USD", monthly: 20000, label: "Otra moneda: US$ 200.00 al mes" },
        { currency: "EUR", monthly: 5000, label: "Otra moneda: € 50.00 al mes" },
      ],
    });
  });

  it("falls back to the first currency with an amount in the monthly ranking", () => {
    const view = build({
      preferredCurrency: "GBP",
      bills: [
        bill({ id: "b1", name: "Alquiler", amount: 10000, currency: "PEN" }),
        bill({ id: "b2", name: "Renta", amount: 20000, currency: "USD" }),
      ],
      groupRecurring: [groupItem({ currency: "EUR", userShare: 5000 })],
    });

    expect(view.card.currency).toBe("USD");
    expect(view.card.monthly).toBe(20000);
    expect(view.card.others.map((other) => other.currency)).toEqual(["PEN", "EUR"]);
  });

  it("builds the yearly total from unrounded yearly amounts, not the rounded month", () => {
    const view = build({
      groupRecurring: [groupItem({ configId: "c1", userShare: 1000, frequency: "yearly" })],
    });

    expect(view.card.monthly).toBe(83);
    expect(view.card.yearlyLabel).toBe("Al año S/ 10.00");
  });

  it("uses 52 weeks for the yearly total instead of multiplying the rounded month by 12", () => {
    const view = build({
      groupRecurring: [groupItem({ configId: "c1", userShare: 1000, frequency: "weekly" })],
    });

    expect(view.card.monthly).toBe(4333);
    expect(view.card.yearlyLabel).toBe("Al año S/ 520.00");
  });

  it("keeps each currency's yearly total separate", () => {
    const view = build({
      bills: [bill({ id: "b1", amount: 10000, currency: "USD" })],
      groupRecurring: [
        groupItem({
          configId: "c1",
          currency: "USD",
          userShare: 1000,
          frequency: "biweekly",
        }),
        groupItem({
          configId: "c2",
          currency: "PEN",
          userShare: 1000,
          frequency: "yearly",
        }),
      ],
    });

    expect(view.card).toEqual({
      title: "Tus fijos al mes",
      currency: "PEN",
      monthly: 83,
      yearlyLabel: "Al año S/ 10.00",
      activeLabel: "3 activos",
      rateNote: null,
      others: [{ currency: "USD", monthly: 12167, label: "Otra moneda: US$ 121.67 al mes" }],
    });
  });

  it("converts the yearly total from the unrounded year, not from the converted month", () => {
    const view = build({
      preferredCurrency: "USD",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      groupRecurring: [groupItem({ configId: "c1", userShare: 1000, frequency: "yearly" })],
    });

    expect(view.card).toEqual({
      title: "Tus fijos al mes",
      currency: "USD",
      monthly: 22,
      yearlyLabel: "Al año US$ 2.67",
      activeLabel: "1 activo",
      rateNote: "Convertido con el cambio del 29 dic.",
      others: [],
    });
  });

  it("converts every currency to the preferred one when the rates are complete, keeping rows as they are", () => {
    const view = build({
      preferredCurrency: "USD",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      bills: [
        bill({ id: "b1", name: "Alquiler", amount: 37500, currency: "PEN" }),
        bill({ id: "b2", name: "Renta", amount: 10000, currency: "USD" }),
      ],
    });

    expect(view.card).toEqual({
      title: "Tus fijos al mes",
      currency: "USD",
      monthly: 20000,
      yearlyLabel: "Al año US$ 2,400.00",
      activeLabel: "2 activos",
      rateNote: "Convertido con el cambio del 29 dic.",
      others: [],
    });
    expect(view.bills.map((row) => row.amount)).toEqual(["S/ 375.00", "US$ 100.00"]);
  });

  it("keeps the original currencies when a needed rate is missing", () => {
    const view = build({
      preferredCurrency: "PEN",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      bills: [
        bill({ id: "b1", name: "Alquiler", amount: 10000, currency: "PEN" }),
        bill({ id: "b2", name: "Renta", amount: 20000, currency: "USD" }),
      ],
      groupRecurring: [groupItem({ currency: "EUR", userShare: 5000 })],
    });

    expect(view.card.currency).toBe("PEN");
    expect(view.card.rateNote).toBeNull();
    expect(view.card.others.map((other) => other.currency)).toEqual(["USD", "EUR"]);
  });

  it("gives soles the tie on equal monthly totals", () => {
    const view = build({
      bills: [
        bill({ id: "b1", name: "Alquiler", amount: 5000, currency: "PEN" }),
        bill({ id: "b2", name: "Renta", amount: 5000, currency: "USD" }),
      ],
    });

    expect(view.card.currency).toBe("PEN");
    expect(view.card.others.map((other) => other.currency)).toEqual(["USD"]);
  });
});

describe("buildRecurringView rows", () => {
  it("shows a bill's day, amount and switch label", () => {
    const view = build({
      bills: [
        bill({ id: "b1", name: "Alquiler", dueDayOfMonth: 1 }),
        bill({
          id: "b2",
          name: "Luz",
          amount: 11240,
          dueDayOfMonth: 30,
          active: false,
        }),
      ],
    });

    expect(view.bills).toEqual([
      {
        id: "b1",
        title: "Alquiler",
        caption: "Sale el día 1",
        amount: "S/ 1,450.00",
        active: true,
        toggleLabel: "Alquiler activo",
        editLabel: "Editar Alquiler",
      },
      {
        id: "b2",
        title: "Luz",
        caption: "Sale el día 30",
        amount: "S/ 112.40",
        active: false,
        toggleLabel: "Luz activo",
        editLabel: "Editar Luz",
      },
    ]);
  });

  it("names the group under a recurring share and links it to the group", () => {
    const view = build({
      groupRecurring: [groupItem({ groupId: "g9", groupName: "Depa" })],
    });

    expect(view.groups).toEqual([
      {
        key: "c1",
        groupId: "g9",
        title: "Internet y Netflix",
        caption: "Tu parte de Depa",
        amount: "S/ 29.97",
      },
    ]);
  });

  it("speaks English and reads zero-decimal currencies whole", () => {
    const view = build({
      bills: [
        bill({
          id: "b1",
          name: "Rent",
          amount: 1200,
          currency: "CLP",
          dueDayOfMonth: 5,
        }),
      ],
      groupRecurring: [
        groupItem({
          name: "Internet",
          groupName: "Flat",
          userShare: 3000,
          currency: "CLP",
          frequency: "weekly",
        }),
      ],
      t: en,
    });

    expect(view.card.title).toBe("Your fixed costs per month");
    expect(view.card.yearlyLabel).toBe("A year CLP$ 170,400");
    expect(view.card.activeLabel).toBe("2 active");
    expect(view.bills[0]).toMatchObject({
      caption: "Comes out on day 5",
      amount: "CLP$ 1,200",
      toggleLabel: "Rent active",
    });
    expect(view.groups[0]).toMatchObject({
      caption: "Your share of Flat · Every week",
      amount: "CLP$ 3,000",
    });
  });
});

describe("buildRecurringView income and free monthly", () => {
  it("lists income rows signed, leaves them out of Tus fijos al mes and shows what is left", () => {
    const view = build({
      bills: [bill({ id: "b1", name: "Alquiler", amount: 145000 })],
      incomeBills: [
        incomeBill(),
        incomeBill({
          id: "i2",
          name: "Renta extra",
          amount: 50000,
          category: "freelance",
          dueDayOfMonth: 15,
          active: false,
        }),
      ],
    });

    expect(view.card).toEqual({
      title: "Tus fijos al mes",
      currency: "PEN",
      monthly: 145000,
      yearlyLabel: "Al año S/ 17,400.00",
      activeLabel: "1 activo",
      rateNote: null,
      others: [],
    });
    expect(view.income).toEqual([
      {
        id: "i1",
        title: "Sueldo",
        caption: "Entra el día 28",
        amount: "+ S/ 4,200.00",
        active: true,
        toggleLabel: "Sueldo activo",
        editLabel: "Editar Sueldo",
      },
      {
        id: "i2",
        title: "Renta extra",
        caption: "Entra el día 15",
        amount: "+ S/ 500.00",
        active: false,
        toggleLabel: "Renta extra activo",
        editLabel: "Editar Renta extra",
      },
    ]);
    expect(view.free).toEqual({
      label: "Te queda libre al mes",
      currency: "PEN",
      monthly: 275000,
      amount: "S/ 2,750.00",
      rateNote: null,
      others: [],
    });
  });

  it("subtracts active group shares as monthly expenses", () => {
    const view = build({
      bills: [bill({ id: "b1", name: "Alquiler", amount: 145000 })],
      incomeBills: [incomeBill()],
      groupRecurring: [groupItem()],
    });
    expect(view.free?.monthly).toBe(272003);
    expect(view.free?.amount).toBe("S/ 2,720.03");
  });

  it("hides what is left when there is no active recurring income", () => {
    const view = build({
      bills: [bill({ id: "b1", name: "Alquiler", amount: 145000 })],
      incomeBills: [incomeBill({ active: false })],
    });
    expect(view.free).toBeNull();
  });

  it("shows a negative remainder and never subtracts income of another currency without a rate", () => {
    const view = build({
      bills: [bill({ id: "b1", name: "Renta", amount: 20000, currency: "USD" })],
      incomeBills: [incomeBill()],
    });

    expect(view.free).toEqual({
      label: "Te queda libre al mes",
      currency: "PEN",
      monthly: 420000,
      amount: "S/ 4,200.00",
      rateNote: null,
      others: [{ currency: "USD", monthly: -20000, label: "Otra moneda: − US$ 200.00 al mes" }],
    });

    const negative = build({
      bills: [bill({ id: "b1", name: "Alquiler", amount: 500000 })],
      incomeBills: [incomeBill()],
    });
    expect(negative.free?.amount).toBe("− S/ 800.00");
  });

  it("converts the remainder only when every needed rate exists, noting the rate date", () => {
    const converted = build({
      preferredCurrency: "USD",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      bills: [bill({ id: "b1", name: "Alquiler", amount: 150000 })],
      incomeBills: [incomeBill()],
    });
    expect(converted.free).toEqual({
      label: "Te queda libre al mes",
      currency: "USD",
      monthly: 72000,
      amount: "US$ 720.00",
      rateNote: "Convertido con el cambio del 29 dic.",
      others: [],
    });

    const unconverted = build({
      preferredCurrency: "USD",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      bills: [bill({ id: "b1", name: "Alquiler", amount: 150000 })],
      incomeBills: [incomeBill(), incomeBill({ id: "i2", currency: "EUR", amount: 10000 })],
    });
    expect(unconverted.free).toMatchObject({
      currency: "PEN",
      monthly: 270000,
      rateNote: null,
      others: [{ currency: "EUR", monthly: 10000, label: "Otra moneda: € 100.00 al mes" }],
    });
  });

  it("does not let a zero currency win over a real amount", () => {
    const view = build({
      preferredCurrency: "PEN",
      incomeBills: [
        incomeBill({ id: "i1", name: "Sueldo", amount: 100000, currency: "PEN" }),
        incomeBill({ id: "i2", name: "Bono", amount: 50000, currency: "USD" }),
      ],
      bills: [bill({ id: "b1", name: "Alquiler", amount: 100000, currency: "PEN" })],
    });
    expect(view.free).toMatchObject({
      currency: "USD",
      monthly: 50000,
      amount: "US$ 500.00",
      others: [],
    });
  });

  it("speaks English and counts income rows in empty", () => {
    const view = build({
      incomeBills: [incomeBill({ name: "Salary" })],
      t: en,
    });
    expect(view.income[0]).toMatchObject({
      caption: "Comes in on day 28",
      amount: "+ S/ 4,200.00",
    });
    expect(view.free?.label).toBe("Left over per month");
    expect(view.empty).toBe(false);
  });
});

describe("monthlyShare", () => {
  it("normalises weekly, biweekly and yearly shares to the month with integer rounding", () => {
    expect(monthlyShare(1000, "weekly")).toBe(4333);
    expect(monthlyShare(1000, "biweekly")).toBe(2167);
    expect(monthlyShare(1000, "yearly")).toBe(83);
    expect(monthlyShare(1000, "monthly")).toBe(1000);
    expect(monthlyShare(500, "monthly")).toBe(500);
  });

  it("rounds once per item before adding, not the combined total", () => {
    expect(monthlyShare(1000, "weekly") * 2).toBe(8666);
    expect(monthlyShare(2000, "weekly")).toBe(8667);
    expect(monthlyShare(1000, "yearly") * 2).toBe(166);
    expect(monthlyShare(2000, "yearly")).toBe(167);
  });

  it("normalises each group share in the card total and shows its frequency", () => {
    const view = build({
      groupRecurring: [
        groupItem({ configId: "c1", userShare: 1000, frequency: "weekly" }),
        groupItem({ configId: "c2", userShare: 1000, frequency: "weekly" }),
        groupItem({ configId: "c3", userShare: 1000, frequency: "biweekly" }),
        groupItem({ configId: "c4", userShare: 1000, frequency: "yearly" }),
        groupItem({ configId: "c5", userShare: 1000, frequency: "monthly" }),
      ],
    });

    expect(view.card.monthly).toBe(4333 * 2 + 2167 + 83 + 1000);
    expect(view.card.others).toEqual([]);
    expect(view.groups.map((row) => row.caption)).toEqual([
      "Tu parte de Depa · Cada semana",
      "Tu parte de Depa · Cada semana",
      "Tu parte de Depa · Cada 2 semanas",
      "Tu parte de Depa · Cada año",
      "Tu parte de Depa",
    ]);
    expect(view.groups.every((row) => row.amount === "S/ 10.00")).toBe(true);
  });
});
