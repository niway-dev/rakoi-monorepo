import { describe, expect, it } from "vitest";

import type { BalancesData, PaymentRow, SettlementRow } from "@/features/expenses/types";
import type { GroupBalances } from "@/features/notifications/feed";
import type { IncomeCard, PendingBill, WalletDashboard } from "@/features/wallet/types";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { buildTodo, isRemindPending, withHandled } from "./todo";
import type { HandledEntry } from "./todo";

const now = new Date(2026, 11, 30, 12, 0);

const payment = (overrides: Partial<PaymentRow> = {}): PaymentRow => ({
  id: "p1",
  amount: 5000,
  method: "yape",
  status: "payment_submitted",
  submittedBy: "u2",
  submitterName: "Lucía Torres",
  note: null,
  createdAt: "2026-12-30T18:00:00.000Z",
  ...overrides,
});

const settlement = (overrides: Partial<SettlementRow> = {}): SettlementRow => ({
  id: "s1",
  debtorId: "m2",
  debtorName: "Lucía Torres",
  creditorId: "me",
  creditorName: "Andrea Salas",
  originalAmount: 5000,
  remainingAmount: 5000,
  status: "pending",
  fromCurrency: null,
  payments: [payment()],
  ...overrides,
});

const balances = (overrides: Partial<BalancesData> = {}): BalancesData => ({
  currentMemberId: "me",
  currencyCode: "PEN",
  totalExpenses: 0,
  expenses: [],
  memberBreakdown: [
    {
      memberId: "me",
      displayName: "Andrea Salas",
      isOffline: false,
      totalPaid: 0,
      totalOwed: 0,
      balance: 0,
    },
  ],
  simplifiedDebts: [],
  settlements: [],
  ...overrides,
});

const inGroup = (
  overrides: Partial<BalancesData> = {},
  group = { id: "g1", name: "Viaje a Cusco" },
): GroupBalances => ({ group, balances: balances(overrides) });

const bill = (overrides: Partial<PendingBill> = {}): PendingBill => ({
  entryId: "le1",
  billEntryId: "b1",
  name: "Luz",
  amount: 8450,
  currency: "PEN",
  dueDate: "2026-12-31T00:00:00.000Z",
  status: "pending",
  billId: "bill1",
  baseAmount: 1000,
  note: null,
  ...overrides,
});

const incomeCard = (overrides: Partial<IncomeCard> = {}): IncomeCard => ({
  entryId: "le-income",
  billEntryId: "be-income",
  name: "Sueldo",
  amount: 420000,
  currency: "PEN",
  dueDate: "2026-12-30T00:00:00.000Z",
  status: "pending",
  paidAt: null,
  billId: "bill1",
  baseAmount: 1000,
  note: null,
  ...overrides,
});

const wallet = (
  pendingBills: PendingBill[] = [],
  month = "2026-12",
  expectedIncome: IncomeCard[] = [],
): WalletDashboard => ({
  month,
  totalIn: 0,
  totalOut: 0,
  netBalance: 0,
  pendingBills,
  paidBills: [],
  expectedIncome,
  totalsByCurrency: [],
  recentEntries: [],
});

const build = (overrides: Partial<Parameters<typeof buildTodo>[0]> = {}) =>
  buildTodo({
    balances: [],
    friends: [],
    wallet: wallet(),
    locale: "es",
    t: es,
    now,
    ...overrides,
  });

describe("buildTodo", () => {
  it("lists payments waiting for your answer", () => {
    const lists = build({
      balances: [inGroup({ settlements: [settlement()] })],
    });
    expect(lists.now).toEqual([
      {
        id: "payment:p1",
        kind: "payment",
        who: "Lucía Torres",
        title: "Lucía te pagó S/ 50.00",
        detail: "Viaje a Cusco, con Yape",
        actionLabel: "Me llegó",
        action: { kind: "confirmPayment", paymentId: "p1", groupId: "g1" },
        undo: false,
        groupId: "g1",
      },
    ]);
    expect(lists.later).toEqual([]);
  });

  it("lists bills overdue or due within three days, skipping skipped and card-less bills", () => {
    const lists = build({
      wallet: wallet([
        bill({
          entryId: "le-over",
          billEntryId: "b-over",
          name: "Internet",
          amount: 12990,
          dueDate: "2026-12-27T00:00:00.000Z",
        }),
        bill({
          entryId: "le-soon",
          billEntryId: "b-soon",
          name: "Luz",
          amount: 8450,
          dueDate: "2026-12-31T00:00:00.000Z",
        }),
        bill({ entryId: "le-skip", billEntryId: "b-skip", name: "Gimnasio", status: "skipped" }),
        bill({ entryId: null, billEntryId: "b-none", name: "Cable" }),
      ]),
      previousWallet: wallet(
        [
          bill({
            entryId: "le-prev",
            billEntryId: "b-prev",
            name: "Agua",
            amount: 5000,
            dueDate: "2026-11-29T00:00:00.000Z",
          }),
        ],
        "2026-11",
      ),
    });
    expect(lists.now.map((i) => [i.title, i.detail, i.actionLabel])).toEqual([
      ["Internet, S/ 129.90", "Billetera, venció hace 3 días", "Ya pagué"],
      ["Luz, S/ 84.50", "Billetera, vence mañana", "Ya pagué"],
      ["Agua, S/ 50.00", "Billetera, venció hace 31 días", "Ya pagué"],
    ]);
    expect(lists.now[0]).toMatchObject({
      kind: "bill",
      undo: true,
      action: { kind: "confirmEntry", entryId: "le-over", amount: 12990, note: null },
    });
  });

  it("confirms a bill with the amount and note shown, not its usual amount", () => {
    const lists = build({
      wallet: wallet([
        bill({ entryId: "le-luz", amount: 11240, baseAmount: 8450, note: "Con mora" }),
      ]),
    });
    expect(lists.now[0]!.title).toBe("Luz, S/ 112.40");
    expect(lists.now[0]!.action).toEqual({
      kind: "confirmEntry",
      entryId: "le-luz",
      amount: 11240,
      note: "Con mora",
    });
  });

  it("lists unconfirmed income from its day on, skips future, paid and entry-less ones", () => {
    const lists = build({
      wallet: wallet([], "2026-12", [
        incomeCard({
          entryId: "le-past",
          billEntryId: "be-past",
          name: "Bono",
          amount: 50000,
          dueDate: "2026-12-28T00:00:00.000Z",
        }),
        incomeCard({ entryId: "le-due", billEntryId: "be-due", name: "Sueldo" }),
        incomeCard({
          entryId: "le-future",
          billEntryId: "be-future",
          name: "Renta",
          dueDate: "2026-12-31T00:00:00.000Z",
        }),
        incomeCard({
          entryId: "le-paid",
          billEntryId: "be-paid",
          name: "Pago",
          status: "confirmed",
          paidAt: "2026-12-30T10:00:00.000Z",
        }),
        incomeCard({
          entryId: "le-skipped",
          billEntryId: "be-skipped",
          name: "Omitido",
          status: "skipped",
        }),
        incomeCard({ entryId: null, billEntryId: "be-none", name: "Sin cuenta" }),
      ]),
    });

    expect(lists.now.map((i) => [i.id, i.title, i.detail, i.actionLabel])).toEqual([
      ["income:be-past", "Bono, S/ 500.00", "Billetera, entra el día 28", "Ya entró"],
      ["income:be-due", "Sueldo, S/ 4,200.00", "Billetera, entra el día 30", "Ya entró"],
    ]);
    expect(lists.now[0]).toMatchObject({
      kind: "income",
      who: "Bono",
      action: { kind: "confirmEntry", entryId: "le-past", amount: 50000, note: null },
      undo: true,
      groupId: null,
    });
  });

  it("keeps unconfirmed income from last month and speaks English", () => {
    const lists = build({
      previousWallet: wallet([], "2026-11", [
        incomeCard({
          entryId: "le-prev",
          billEntryId: "be-prev",
          name: "Salary",
          dueDate: "2026-11-28T00:00:00.000Z",
        }),
      ]),
      locale: "en",
      t: en,
    });
    expect(lists.now).toEqual([
      {
        id: "income:be-prev",
        kind: "income",
        who: "Salary",
        title: "Salary, S/ 4,200.00",
        detail: "Wallet, comes in on day 28",
        actionLabel: "It came in",
        action: { kind: "confirmEntry", entryId: "le-prev", amount: 420000, note: null },
        undo: true,
        groupId: null,
      },
    ]);
  });

  it("leaves out bills that are still more than three days away", () => {
    const lists = build({
      now: new Date(2026, 11, 20, 12, 0),
      wallet: wallet([
        bill({
          entryId: "le-future",
          billEntryId: "b-future",
          name: "Agua",
          dueDate: "2026-12-31T00:00:00.000Z",
        }),
      ]),
    });
    expect(lists.now).toEqual([]);
  });

  it("lists pending friend requests with Accept", () => {
    const lists = build({
      friends: [{ friendshipId: "f1", name: "Carla Vega", email: "carla@example.com" }],
    });
    expect(lists.now).toEqual([
      {
        id: "friend:f1",
        kind: "friend",
        who: "Carla Vega",
        title: "Carla Vega quiere agregarte a sus amigos",
        detail: "Solicitud de amistad",
        actionLabel: "Aceptar",
        action: { kind: "acceptFriend", friendshipId: "f1" },
        undo: false,
        groupId: null,
      },
    ]);

    const english = build({
      friends: [{ friendshipId: "f1", name: "Carla Vega", email: "carla@example.com" }],
      locale: "en",
      t: en,
    });
    expect(english.now[0]).toMatchObject({
      title: "Carla Vega wants to be your friend",
      detail: "Friend request",
      actionLabel: "Accept",
    });
  });

  it("lists debts both ways with the right action", () => {
    const list = inGroup({
      memberBreakdown: [
        {
          memberId: "me",
          displayName: "Andrea Salas",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m2",
          displayName: "Renzo Paz",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m3",
          displayName: "Mateo Ruiz",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
      ],
      simplifiedDebts: [
        {
          fromMemberId: "me",
          fromName: "Andrea Salas",
          toMemberId: "m2",
          toName: "Renzo Paz",
          amount: 18540,
        },
        {
          fromMemberId: "m3",
          fromName: "Mateo Ruiz",
          toMemberId: "me",
          toName: "Andrea Salas",
          amount: 32300,
        },
      ],
    });
    const lists = build({ balances: [list] });
    expect(lists.now).toEqual([]);
    expect(lists.later).toHaveLength(2);
    expect(lists.later[0]).toMatchObject({
      id: "debt:g1:me:m2:PEN",
      kind: "owe",
      who: "Renzo Paz",
      title: "Le debes S/ 185.40 a Renzo",
      detail: "Viaje a Cusco",
      actionLabel: "Pagar",
      undo: false,
      groupId: "g1",
      action: {
        kind: "settle",
        groupId: "g1",
        pending: 0,
        payable: 18540,
        creditorIsOffline: false,
        currentMemberId: "me",
        currency: "PEN",
        debt: {
          fromMemberId: "me",
          fromName: "Andrea Salas",
          toMemberId: "m2",
          toName: "Renzo Paz",
          amount: 18540,
        },
      },
    });
    expect(lists.later[0]!.action?.kind === "settle" && lists.later[0]!.action.names).toMatchObject(
      {
        me: "Tú",
        m2: "Renzo",
      },
    );
    expect(lists.later[1]).toMatchObject({
      id: "debt:g1:m3:me:PEN",
      kind: "owed",
      who: "Mateo Ruiz",
      title: "Mateo te debe S/ 323.00",
      detail: "Viaje a Cusco",
      actionLabel: "Recordar",
      action: {
        kind: "remind",
        groupId: "g1",
        debtorMemberId: "m3",
        amount: 32300,
        currency: "PEN",
      },
    });
  });

  it("shows no Pay button and says a payment is waiting when nothing is left to pay", () => {
    const waiting = inGroup({
      memberBreakdown: [
        {
          memberId: "me",
          displayName: "Andrea Salas",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m2",
          displayName: "Renzo Paz",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
      ],
      simplifiedDebts: [
        {
          fromMemberId: "me",
          fromName: "Andrea Salas",
          toMemberId: "m2",
          toName: "Renzo Paz",
          amount: 5000,
        },
      ],
      settlements: [
        settlement({
          debtorId: "me",
          debtorName: "Andrea Salas",
          creditorId: "m2",
          creditorName: "Renzo Paz",
          payments: [payment({ amount: 5000 })],
        }),
      ],
    });
    const [item] = build({ balances: [waiting] }).later;
    expect(item).toMatchObject({
      kind: "owe",
      actionLabel: null,
      action: null,
      detail: "Viaje a Cusco, S/ 50.00 por confirmar",
    });
  });

  it("subtracts payments already sent from a debt owed to you", () => {
    const owed = inGroup({
      memberBreakdown: [
        {
          memberId: "me",
          displayName: "Andrea Salas",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m3",
          displayName: "Mateo Ruiz",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
      ],
      simplifiedDebts: [
        {
          fromMemberId: "m3",
          fromName: "Mateo Ruiz",
          toMemberId: "me",
          toName: "Andrea Salas",
          amount: 5000,
        },
      ],
      settlements: [
        settlement({
          debtorId: "m3",
          debtorName: "Mateo Ruiz",
          creditorId: "me",
          creditorName: "Andrea Salas",
          payments: [payment({ amount: 2000 })],
        }),
      ],
    });
    const [item] = build({ balances: [owed] }).later;
    expect(item).toMatchObject({
      kind: "owed",
      title: "Mateo te debe S/ 30.00",
      action: {
        kind: "remind",
        groupId: "g1",
        debtorMemberId: "m3",
        amount: 3000,
        currency: "PEN",
      },
    });
  });

  it("hides a debt owed to you once a payment covers it, because the confirm row shows it", () => {
    const owed = inGroup({
      memberBreakdown: [
        {
          memberId: "me",
          displayName: "Andrea Salas",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m3",
          displayName: "Mateo Ruiz",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
      ],
      simplifiedDebts: [
        {
          fromMemberId: "m3",
          fromName: "Mateo Ruiz",
          toMemberId: "me",
          toName: "Andrea Salas",
          amount: 5000,
        },
      ],
      settlements: [
        settlement({
          debtorId: "m3",
          debtorName: "Mateo Ruiz",
          creditorId: "me",
          creditorName: "Andrea Salas",
          payments: [payment({ amount: 5000 })],
        }),
      ],
    });
    expect(build({ balances: [owed] }).later).toEqual([]);
  });

  it("leaves the remind button off for people without an account", () => {
    const offline = inGroup({
      memberBreakdown: [
        {
          memberId: "me",
          displayName: "Andrea Salas",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m4",
          displayName: "Diego Ramos",
          isOffline: true,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
      ],
      simplifiedDebts: [
        {
          fromMemberId: "m4",
          fromName: "Diego Ramos",
          toMemberId: "me",
          toName: "Andrea Salas",
          amount: 5450,
        },
      ],
    });
    const [item] = build({ balances: [offline] }).later;
    expect(item).toMatchObject({
      kind: "owed",
      title: "Diego te debe S/ 54.50",
      actionLabel: null,
      action: null,
      groupId: "g1",
    });
  });

  it("keeps currencies apart", () => {
    const lists = build({
      balances: [
        inGroup(
          {
            simplifiedDebts: [
              {
                fromMemberId: "me",
                fromName: "Andrea Salas",
                toMemberId: "m2",
                toName: "Renzo Paz",
                amount: 18540,
              },
            ],
          },
          { id: "g1", name: "Viaje a Cusco" },
        ),
        inGroup(
          {
            currencyCode: "USD",
            simplifiedDebts: [
              {
                fromMemberId: "me",
                fromName: "Andrea Salas",
                toMemberId: "m5",
                toName: "Mateo Ruiz",
                amount: 2215,
              },
            ],
          },
          { id: "g2", name: "Cenas del viernes" },
        ),
      ],
    });
    expect(lists.later.map((i) => i.title)).toEqual([
      "Le debes S/ 185.40 a Renzo",
      "Le debes US$ 22.15 a Mateo",
    ]);
  });

  it("lists one debt row per currency from the per-currency fields", () => {
    const group = inGroup({
      memberBreakdown: [
        {
          memberId: "me",
          displayName: "Andrea Salas",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m2",
          displayName: "Renzo Paz",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
        {
          memberId: "m3",
          displayName: "Mateo Ruiz",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 0,
        },
      ],
      simplifiedDebts: [
        {
          fromMemberId: "me",
          fromName: "Andrea Salas",
          toMemberId: "m2",
          toName: "Renzo Paz",
          amount: 99999,
        },
      ],
      simplifiedDebtsByCurrency: [
        {
          fromMemberId: "me",
          fromName: "Andrea Salas",
          toMemberId: "m2",
          toName: "Renzo Paz",
          currency: "PEN",
          amountMinor: 18540,
        },
        {
          fromMemberId: "m3",
          fromName: "Mateo Ruiz",
          toMemberId: "me",
          toName: "Andrea Salas",
          currency: "USD",
          amountMinor: 2215,
        },
      ],
      settlements: [
        settlement({
          debtorId: "me",
          debtorName: "Andrea Salas",
          creditorId: "m2",
          creditorName: "Renzo Paz",
          fromCurrency: null,
          originalAmount: 18540,
          remainingAmount: 18540,
          payments: [payment({ amount: 1000 })],
        }),
        settlement({
          id: "s2",
          debtorId: "m3",
          debtorName: "Mateo Ruiz",
          creditorId: "me",
          creditorName: "Andrea Salas",
          fromCurrency: "USD",
          originalAmount: 2215,
          remainingAmount: 2215,
          payments: [payment({ id: "p2", amount: 500 })],
        }),
      ],
    });
    const [pesos, dollars] = build({ balances: [group] }).later;
    expect(pesos).toMatchObject({
      id: "debt:g1:me:m2:PEN",
      kind: "owe",
      title: "Le debes S/ 185.40 a Renzo",
      detail: "Viaje a Cusco",
      action: {
        kind: "settle",
        currency: "PEN",
        pending: 1000,
        payable: 17540,
      },
    });
    expect(dollars).toMatchObject({
      id: "debt:g1:m3:me:USD",
      kind: "owed",
      title: "Mateo te debe US$ 17.15",
      action: {
        kind: "remind",
        debtorMemberId: "m3",
        amount: 1715,
        currency: "USD",
      },
    });
  });

  it("shows a yen debt without decimals", () => {
    const group = inGroup({
      balancesByCurrency: [],
      simplifiedDebtsByCurrency: [
        {
          fromMemberId: "m3",
          fromName: "Mateo Ruiz",
          toMemberId: "me",
          toName: "Andrea Salas",
          currency: "JPY",
          amountMinor: 1500,
        },
      ],
    });
    const [item] = build({ balances: [group] }).later;
    expect(item).toMatchObject({
      id: "debt:g1:m3:me:JPY",
      title: "Mateo te debe ¥ 1,500",
      action: { kind: "remind", amount: 1500, currency: "JPY" },
    });
  });

  it("returns two empty lists when there is nothing to do", () => {
    expect(build({})).toEqual({ now: [], later: [] });
  });
});

describe("isRemindPending", () => {
  const action = { groupId: "g1", debtorMemberId: "m3", currency: "PEN" };

  it("binds the pending remind to its row's currency", () => {
    const pending = { ...action, amount: 32300 };
    expect(isRemindPending(pending, action)).toBe(true);
    expect(isRemindPending(pending, { ...action, currency: "USD" })).toBe(false);
    expect(isRemindPending(pending, { ...action, debtorMemberId: "m4" })).toBe(false);
    expect(isRemindPending(pending, { ...action, groupId: "g2" })).toBe(false);
    expect(isRemindPending(undefined, action)).toBe(false);
  });
});

describe("withHandled", () => {
  const item = (id: string) => ({
    id,
    kind: "bill" as const,
    who: id,
    title: id,
    detail: id,
    actionLabel: "Ya pagué",
    action: null,
    undo: true,
    groupId: null,
  });
  const a = item("a");
  const b = item("b");
  const c = item("c");

  it("keeps a handled row in its place after the source drops it", () => {
    const handled: Record<string, HandledEntry> = { b: { item: b, section: "now", index: 1 } };
    const merged = withHandled({ now: [a, c], later: [] }, handled);
    expect(merged.now.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(merged.later).toEqual([]);
  });

  it("does not double a handled row the source still has", () => {
    const handled: Record<string, HandledEntry> = { b: { item: b, section: "now", index: 1 } };
    const merged = withHandled({ now: [a, b, c], later: [] }, handled);
    expect(merged.now.map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps a second handled row in its shown place after the source dropped the first", () => {
    const handled: Record<string, HandledEntry> = {
      b: { item: b, section: "now", index: 1 },
      c: { item: c, section: "now", index: 2 },
    };
    const merged = withHandled({ now: [a], later: [] }, handled);
    expect(merged.now.map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
});
