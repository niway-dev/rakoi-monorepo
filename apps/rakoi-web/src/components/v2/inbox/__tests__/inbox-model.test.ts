import { describe, expect, it } from "vitest";
import { billRow, pendingRow } from "../../wallet/__tests__/fixtures";
import { actionable, buildInbox, type InboxItem } from "../inbox-model";
import { input, inboxGroup, LUCIA, MATEO, ME, person, RENZO, request } from "./fixtures";

const TODAY = "2026-12-31";
const build = (overrides: Parameters<typeof input>[0] = {}, today = TODAY) =>
  buildInbox(input(overrides), today, "Someone");

/** One line per row, to compare order and content at a glance. */
const lines = (items: InboxItem[]) =>
  items.map((item) => {
    switch (item.kind) {
      case "payment":
        return `payment ${item.name} ${item.payment.amount}`;
      case "bill":
        return `bill ${item.name} ${item.dueDate}${item.canPay ? "" : " (coming)"}${item.done ? " done" : ""}`;
      case "request":
        return `request ${item.name}`;
      case "debt":
        return `${item.direction} ${item.name} ${item.debt.currency} ${item.debt.amountMinor}`;
    }
  });

const due = (billId: string, name: string, dueDate: string, overrides = {}) =>
  pendingRow({
    billId,
    entryId: `e-${billId}`,
    billEntryId: `be-${billId}`,
    name,
    dueDate: `${dueDate}T00:00:00.000Z`,
    ...overrides,
  });

describe("buildInbox", () => {
  it("has nothing to show, and nothing owed in soles, without data", () => {
    expect(build()).toEqual({
      now: [],
      later: [],
      totals: [{ currency: "PEN", net: 0, owed: 0, owe: 0 }],
    });
  });

  it("asks first about payments reported to me that I have not answered", () => {
    const group = inboxGroup("g1", "Cusco", {
      debts: [[LUCIA, ME, 5000]],
      payments: [
        { from: LUCIA, to: ME, id: "p-late", amount: 5000, createdAt: "2026-12-30T17:00:00.000Z" },
        { from: MATEO, to: ME, id: "p-early", amount: 900, createdAt: "2026-12-20T17:00:00.000Z" },
        { from: RENZO, to: ME, id: "p-done", amount: 700, status: "confirmed" },
        { from: RENZO, to: ME, id: "p-refused", amount: 600, status: "disputed" },
        { from: MATEO, to: LUCIA, id: "p-others", amount: 100 },
        { from: ME, to: LUCIA, id: "p-mine", amount: 200 },
      ],
    });

    expect(lines(build({ groups: [group] }).now)).toEqual([
      "payment Mateo 900",
      "payment Lucía 5000",
    ]);
  });

  it("calls two people who share a first name by their full names", () => {
    const other = person("lucia-2", "Lucía Vega");
    const group = inboxGroup("g1", "Cusco", {
      people: [ME, LUCIA, other],
      debts: [
        [LUCIA, ME, 5000],
        [other, ME, 100],
      ],
    });

    expect(lines(build({ groups: [group] }).later)).toEqual([
      "owed Lucía Tapia PEN 5000",
      "owed Lucía Vega PEN 100",
    ]);
  });

  it("puts bills that are late or due today up front, oldest first", () => {
    const { now, later } = build({
      pendingBills: [
        due("b-water", "Agua", "2026-12-31"),
        due("b-light", "Luz", "2026-12-30"),
        due("b-gas", "Gas", "2026-11-05"),
      ],
    });

    expect(lines(now)).toEqual([
      "bill Gas 2026-11-05",
      "bill Luz 2026-12-30",
      "bill Agua 2026-12-31",
    ]);
    expect(later).toEqual([]);
  });

  it("leaves for later the bills due within seven days, and drops the rest", () => {
    const { now, later } = build(
      {
        pendingBills: [
          due("b-phone", "Teléfono", "2026-12-18"),
          due("b-water", "Agua", "2026-12-17"),
          due("b-far", "Seguro", "2026-12-19"),
        ],
      },
      "2026-12-11",
    );

    expect(now).toEqual([]);
    expect(lines(later)).toEqual(["bill Agua 2026-12-17", "bill Teléfono 2026-12-18"]);
  });

  it("ignores skipped and paid entries", () => {
    const { now, later } = build({
      pendingBills: [
        due("b-gas", "Gas", "2026-12-30", { status: "skipped" }),
        due("b-light", "Luz", "2026-12-30", { status: "confirmed" }),
      ],
    });

    expect([...now, ...later]).toEqual([]);
  });

  it("sees next month's bills across a month end, without offering to pay them", () => {
    const { later } = build({
      bills: [
        billRow({ id: "b-music", name: "Música", dueDayOfMonth: 2 }),
        billRow({ id: "b-net", name: "Internet", dueDayOfMonth: 20 }),
        billRow({ id: "b-off", name: "Gimnasio", dueDayOfMonth: 1, active: false }),
        billRow({ id: "b-pay", name: "Sueldo", dueDayOfMonth: 1, type: "income" }),
      ],
    });

    expect(lines(later)).toEqual(["bill Música 2027-01-02 (coming)"]);
  });

  it("shows a month once when both the wallet and the bill list have it, and the entry wins", () => {
    const { later } = build({
      pendingBills: [due("b-music", "Música", "2027-01-02")],
      bills: [billRow({ id: "b-music", name: "Música", dueDayOfMonth: 2 })],
    });

    expect(lines(later)).toEqual(["bill Música 2027-01-02"]);
  });

  it("asks about friend requests, oldest first", () => {
    const { now } = build({
      requests: [
        request("f2", { name: "Diego", createdAt: "2026-12-30T17:00:00.000Z" }),
        request("f1", { name: "Carla", createdAt: "2026-12-01T17:00:00.000Z" }),
      ],
    });

    expect(lines(now)).toEqual(["request Carla", "request Diego"]);
  });

  it("lists what I owe and what I am owed in turns, the largest of each first", () => {
    const cusco = inboxGroup("g1", "Cusco", {
      debts: [
        [MATEO, ME, 32300],
        [LUCIA, ME, 4210],
        [ME, RENZO, 800],
      ],
    });
    const depa = inboxGroup("g2", "Depa", {
      debts: [
        [ME, RENZO, 18540],
        [MATEO, LUCIA, 99999],
      ],
    });

    expect(lines(build({ groups: [cusco, depa] }).later)).toEqual([
      "owe Renzo PEN 18540",
      "owed Mateo PEN 32300",
      "owe Renzo PEN 800",
      "owed Lucía PEN 4210",
    ]);
  });

  it("does not ask to be reminded of a debt that is all waiting for my answer", () => {
    const group = inboxGroup("g1", "Cusco", {
      debts: [[LUCIA, ME, 5000]],
      payments: [{ from: LUCIA, to: ME, amount: 5000 }],
    });

    const { now, later } = build({ groups: [group] });

    expect(lines(now)).toEqual(["payment Lucía 5000"]);
    expect(later).toEqual([]);
  });

  it("keeps a debt I reported as paid, which the other person has not answered", () => {
    const group = inboxGroup("g1", "Depa", {
      debts: [[ME, RENZO, 5000]],
      payments: [{ from: ME, to: RENZO, amount: 5000 }],
    });

    const [row] = build({ groups: [group] }).later;

    expect(row).toMatchObject({ kind: "debt", debt: { pendingMinor: 5000, recordableMinor: 0 } });
  });

  it("knows who has no account", () => {
    const offline = person("offline", "Pepe", true);
    const group = inboxGroup("g1", "Cusco", {
      people: [ME, offline],
      debts: [[offline, ME, 5000]],
    });

    expect(build({ groups: [group] }).later[0]).toMatchObject({ kind: "debt", offline: true });
  });

  it("adds up each currency apart, soles first, across groups that add up to zero", () => {
    const cusco = inboxGroup("g1", "Cusco", {
      debts: [
        [MATEO, ME, 10000],
        [ME, RENZO, 10000, "USD"],
      ],
    });
    const depa = inboxGroup("g2", "Depa", {
      debts: [
        [ME, RENZO, 2500],
        [LUCIA, ME, 700, "EUR"],
      ],
    });

    expect(build({ groups: [cusco, depa] }).totals).toEqual([
      { currency: "PEN", net: 7500, owed: 10000, owe: 2500 },
      { currency: "EUR", net: 700, owed: 700, owe: 0 },
      { currency: "USD", net: -10000, owed: 0, owe: 10000 },
    ]);
  });

  it("adds up yen debts and totals apart from soles", () => {
    const tokyo = inboxGroup("g-tokyo", "Viaje a Tokio", {
      debts: [
        [MATEO, ME, 5000, "JPY"],
        [ME, RENZO, 300, "JPY"],
      ],
    });
    const built = build({ groups: [tokyo] });

    expect(built.totals).toEqual([{ currency: "JPY", net: 4700, owed: 4700, owe: 0 }]);
    expect(lines(built.later)).toEqual(["owe Renzo JPY 300", "owed Mateo JPY 5000"]);
  });

  it("does not depend on the order the members arrive in", () => {
    const debts: [typeof ME, typeof ME, number][] = [
      [MATEO, ME, 100],
      [LUCIA, ME, 100],
    ];
    const one = inboxGroup("g1", "Cusco", { people: [ME, LUCIA, MATEO], debts });
    const other = inboxGroup("g1", "Cusco", {
      people: [MATEO, LUCIA, ME],
      debts: [...debts].reverse(),
    });

    expect(lines(build({ groups: [one] }).later)).toEqual(lines(build({ groups: [other] }).later));
  });

  it("skips a group whose balances did not load", () => {
    const { later, totals } = build({
      groups: [{ id: "g9", name: "Lost", balances: null }],
    });

    expect(later).toEqual([]);
    expect(totals).toEqual([{ currency: "PEN", net: 0, owed: 0, owe: 0 }]);
  });

  it("keeps a bill just paid where it was, marked as done", () => {
    const paid = build({ pendingBills: [due("b-light", "Luz", "2026-12-30")] }).now[0]!;
    if (paid.kind !== "bill") throw new Error("expected a bill");

    const { now } = build({
      pendingBills: [due("b-water", "Agua", "2026-12-31"), due("b-gas", "Gas", "2026-12-01")],
      kept: [paid],
    });

    expect(lines(now)).toEqual([
      "bill Gas 2026-12-01",
      "bill Luz 2026-12-30 done",
      "bill Agua 2026-12-31",
    ]);
    expect(actionable(now)).toBe(2);
  });

  it("shows a kept bill once while the server still lists it", () => {
    const row = due("b-light", "Luz", "2026-12-30");
    const paid = build({ pendingBills: [row] }).now[0]!;
    if (paid.kind !== "bill") throw new Error("expected a bill");

    const { now } = build({ pendingBills: [row], kept: [paid] });

    expect(lines(now)).toEqual(["bill Luz 2026-12-30 done"]);
  });
});

describe("the people on a row", () => {
  it("keeps their full name, which the avatar takes its initials from", () => {
    const { now, later } = build({
      groups: [
        inboxGroup("g1", "Cusco", {
          debts: [
            [MATEO, ME, 32300],
            [ME, RENZO, 18540],
          ],
          payments: [{ from: LUCIA, to: ME, amount: 5000 }],
        }),
      ],
    });

    const full = [...now, ...later].map((item) =>
      item.kind === "payment" || item.kind === "debt" ? item.fullName : null,
    );
    expect(full).toEqual(["Lucía Tapia", "Renzo Díaz", "Mateo Paz"]);
  });
});
