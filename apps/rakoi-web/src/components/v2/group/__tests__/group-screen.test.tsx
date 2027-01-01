import { ORPCError } from "@orpc/client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { ExpenseRow, GroupDetailResult } from "@rakoi/api-contract";

vi.mock("@/lib/api-client", () => ({
  api: {
    // The group screen also mounts the people and settings sheet.
    groups: {
      getBalances: vi.fn(),
      updateGroup: vi.fn(),
      deleteGroup: vi.fn(),
      addOfflineMember: vi.fn(),
      removeGroupMember: vi.fn(),
      regenerateInviteCode: vi.fn(),
      updateInviteSettings: vi.fn(),
    },
    sharing: {
      getGroupShareLink: vi.fn().mockResolvedValue({ data: { slug: null }, error: null }),
      generateShareSummary: vi.fn(),
    },
    recurring: {
      getRecurringConfigs: vi.fn(),
      toggleRecurringConfig: vi.fn(),
      generateBillingPeriod: vi.fn(),
    },
  },
  orpc: { wallet: { key: () => ["wallet"] } },
}));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));
vi.mock("@rakoi/web-ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui")>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { toast } from "@rakoi/web-ui";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { formatShellMoney, splitShellMoney } from "../../shell/money";
import { renderInRouter } from "../../shell/__tests__/render-in-router";
import { GroupScreen } from "../group-screen";

// jsdom has no PointerEvent, which the switch dispatches when clicked.
window.PointerEvent ??= MouseEvent as unknown as typeof PointerEvent;

const NAMES: Record<string, string> = {
  me: "Andrea Paredes",
  diego: "Diego Rojas",
  mateo: "Mateo Huamán",
};

function detail({
  balance = 36500,
  role = "admin",
  total = 152200,
  count = 2,
}: { balance?: number; role?: string; total?: number; count?: number } = {}): GroupDetailResult {
  return {
    group: {
      id: "g-1",
      name: "Viaje a Cusco",
      description: null,
      currencyCode: "PEN",
      inviteCode: "CUSCO123",
      inviteMaxUses: null,
      inviteUseCount: 0,
      inviteExpiresAt: null,
      totalExpenses: total,
      expenseCount: count,
      memberCount: 3,
      userBalance: balance,
      type: "group",
      category: "trip",
      userPinnedAt: null,
    },
    members: Object.entries(NAMES).map(([id, displayName]) => ({
      id,
      userId: id === "mateo" ? null : `u-${id}`,
      displayName,
      email: null,
      role: id === "me" ? role : "member",
      isOffline: id === "mateo",
      balance: 0,
    })),
    currentMemberId: "me",
  };
}

const part = (memberId: string, amount: number) => ({
  memberId,
  displayName: NAMES[memberId]!,
  amount,
});

function expense(
  id: string,
  description: string,
  day: number,
  payer: string,
  shares: Record<string, number>,
  extra: Partial<ExpenseRow> = {},
): ExpenseRow {
  const amount = Object.values(shares).reduce((a, b) => a + b, 0);
  return {
    id,
    description,
    amount,
    splitType: "even",
    currencyCode: "PEN",
    createdAt: `2026-12-${String(day).padStart(2, "0")}T17:00:00.000Z`,
    paidBy: [part(payer, amount)],
    splits: Object.entries(shares).map(([m, v]) => ({ ...part(m, v), extraAmount: 0 })),
    ...extra,
  };
}

const dinner = expense(
  "e1",
  "Cena en San Blas",
  30,
  "diego",
  { me: 4500, diego: 8300, mateo: 4500 },
  {
    splitType: "extras",
  },
);
const shopping = expense("e2", "Compras", 28, "me", { me: 2400, diego: 2400, mateo: 2400 });

function balances({
  expenses = [shopping, dinner],
  myBalance,
  byCurrency,
  debtsByCurrency,
}: {
  expenses?: ExpenseRow[];
  myBalance?: number;
  byCurrency?: Array<{ memberId: string; currency: string; amountMinor: number }>;
  debtsByCurrency?: unknown[];
} = {}) {
  const sum = (id: string, parts: "paidBy" | "splits") =>
    expenses.flatMap((e) => e[parts]).reduce((a, p) => (p.memberId === id ? a + p.amount : a), 0);
  return {
    data: {
      currentMemberId: "me",
      currencyCode: "PEN",
      totalExpenses: expenses.reduce((a, e) => a + e.amount, 0),
      expenses,
      memberBreakdown: Object.entries(NAMES).map(([memberId, displayName]) => ({
        memberId,
        displayName,
        isOffline: memberId === "mateo",
        totalPaid: sum(memberId, "paidBy"),
        totalOwed: sum(memberId, "splits"),
        totalSent: 0,
        totalReceived: 0,
        balance:
          memberId === "me" && myBalance !== undefined
            ? myBalance
            : sum(memberId, "paidBy") - sum(memberId, "splits"),
      })),
      simplifiedDebts: [],
      settlements: [],
      balancesByCurrency: byCurrency,
      simplifiedDebtsByCurrency: debtsByCurrency,
    },
    error: null,
  };
}

const config = (id: string, name: string, amount: number, payerId: string, isActive = true) => ({
  id,
  groupId: "g-1",
  name,
  amount,
  frequency: "monthly",
  billingDay: 5,
  splitMode: "even",
  customSplits: null,
  payerId,
  memberIds: null,
  startDate: "2026-12-01",
  isActive,
  nextDueDate: null,
  createdAt: "2026-12-01",
  updatedAt: "2026-12-01",
});

const ok = <T,>(data: T) => ({ data, error: null });
const failed = { data: null, error: { message: "Boom" } };

const getBalances = vi.mocked(api.groups.getBalances);
const getConfigs = vi.mocked(api.recurring.getRecurringConfigs);
const toggle = vi.mocked(api.recurring.toggleRecurringConfig);
const generate = vi.mocked(api.recurring.generateBillingPeriod);

/** The accessible name of the balance card, whichever way the balance goes. */
const CARD = /^(You're owed|You owe|Settled)$/;

async function renderScreen(data: GroupDetailResult = detail(), path = "/groups/g-1") {
  return renderInRouter(<GroupScreen detail={data} />, path);
}

// The formatter joins the sign and the figure with a non-breaking space.
const plain = (value: string) => value.replace(/\u00a0/g, " ");
/** Dollars as the runtime's ICU writes them next to soles. */
const usd = (amountMinor: number) => plain(formatShellMoney(amountMinor, "USD"));
const switchFor = (name: string, amount: string) =>
  new RegExp(`^${name}, S/\\s${amount.replace(".", "\\.")}$`);

const table = () => screen.findByRole("table", { name: "Expenses" });
const rowsOf = (element: HTMLElement) => within(element).getAllByRole("row");
const cellsOf = (row: HTMLElement) =>
  Array.from(row.querySelectorAll("th,td")).map((cell) => plain(cell.textContent!));

beforeEach(() => {
  getBalances.mockResolvedValue(balances() as never);
  getConfigs.mockResolvedValue(ok([]) as never);
});

describe("GroupScreen header", () => {
  it("names the group and its members by first name", async () => {
    await renderScreen();

    expect(screen.getByRole("heading", { level: 1, name: "Viaje a Cusco" })).toBeInTheDocument();
    expect(screen.getByText("Andrea, Diego, and Mateo")).toBeInTheDocument();
  });

  // Shown on phones only, where the sidebar and its Add button are behind the menu.
  it("offers to add an expense to this group", async () => {
    const { router } = await renderScreen();

    await userEvent.click(screen.getByRole("button", { name: "Add expense" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ add: 1 }));
    expect(router.state.location.pathname).toBe("/groups/g-1");
  });

  it("keeps people and settings shut while the add sheet is open", async () => {
    await renderScreen(undefined, "/groups/g-1?panel=people&add=1");

    expect(screen.queryByTestId("people-panel")).not.toBeInTheDocument();
  });

  it("labels the people and settings button", async () => {
    await renderScreen();
    expect(screen.getByTestId("open-members")).toHaveTextContent("People & settings");
  });
});

describe("GroupScreen people and settings", () => {
  const params = (router: { state: { location: { search: unknown } } }) =>
    router.state.location.search as { panel?: string; view?: string };

  it("opens the sheet from the header button and names it in the URL", async () => {
    const { router } = await renderScreen(detail(), "/groups/g-1?view=person");
    expect(screen.queryByTestId("people-panel")).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId("open-members"));

    expect(await screen.findByTestId("people-panel")).toBeInTheDocument();
    expect(params(router)).toEqual({ panel: "people", view: "person" });
  });

  it("closes without leaving an entry to go back through", async () => {
    const { router } = await renderScreen();
    const back = vi.spyOn(router.history, "back");
    await userEvent.click(screen.getByTestId("open-members"));
    const sheet = within(await screen.findByTestId("people-panel"));

    await userEvent.click(sheet.getByRole("button", { name: "Close" }));

    await waitFor(() => expect(params(router).panel).toBeUndefined());
    expect(back).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByTestId("people-panel")).not.toBeInTheDocument());
  });

  it("opens from a direct link and closes in place", async () => {
    const { router } = await renderScreen(detail(), "/groups/g-1?panel=people");
    const back = vi.spyOn(router.history, "back");
    const sheet = within(await screen.findByTestId("people-panel"));

    await userEvent.click(sheet.getByRole("button", { name: "Close" }));

    await waitFor(() => expect(params(router).panel).toBeUndefined());
    expect(back).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/groups/g-1");
  });
});

describe("GroupScreen balance card", () => {
  it.each([
    [36500, "You're owed", "365.00"],
    [-18540, "You owe", "185.40"],
    [0, "Settled", "0.00"],
  ])("shows %i as %s %s", async (balance, label, amount) => {
    getBalances.mockResolvedValue(balances({ myBalance: balance }) as never);
    await renderScreen(detail({ balance }));

    const card = await screen.findByRole("group", { name: label });
    expect(card).toHaveTextContent(`S/${amount}`);
    expect(card).toHaveTextContent("Group total · S/ 1,522.00");
    expect(card).toHaveTextContent("2 expenses");
  });

  it("counts a single expense in the singular", async () => {
    await renderScreen(detail({ count: 1 }));

    expect(await screen.findByRole("group", { name: "You're owed" })).toHaveTextContent(
      "1 expense",
    );
  });

  // Without the balances there is no telling whether the group's own figure adds
  // two currencies together.
  it("shows no figure until the balances are known", async () => {
    getBalances.mockResolvedValueOnce(failed as never);
    await renderScreen();

    await screen.findAllByRole("alert");
    expect(screen.queryByRole("group", { name: CARD })).not.toBeInTheDocument();

    await userEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]!);

    expect(await screen.findByRole("group", { name: CARD })).toBeInTheDocument();
  });

  it("agrees with the sentence when the group summary is out of date", async () => {
    getBalances.mockResolvedValue(
      balances({
        byCurrency: [{ memberId: "diego", currency: "PEN", amountMinor: 3800 }],
      }) as never,
    );
    await renderScreen(detail({ balance: -2100 }), "/groups/g-1?view=person");

    expect(await screen.findByText(/So you're settled\./)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Settled" })).toHaveTextContent("S/0.00");
  });
});

describe("GroupScreen expenses, my share", () => {
  it("lists concept, payer, total and your share, newest first", async () => {
    await renderScreen();

    const [head, first, second] = rowsOf(await table());
    expect(cellsOf(head!)).toEqual(["Concept", "Paid by", "Total", "Your share"]);
    expect(cellsOf(first!)).toEqual([
      "Cena en San BlasDec 30, with extras",
      "Diego",
      "S/ 173.00",
      "S/ 45.00",
    ]);
    expect(cellsOf(second!)).toEqual(["ComprasDec 28", "You", "S/ 72.00", "S/ 24.00"]);
  });

  it("opens the expense in the sheet from the row or its link", async () => {
    const { router } = await renderScreen();
    await table();

    expect(screen.getAllByTestId("expense-edit-link")[0]).toHaveAttribute(
      "href",
      "/groups/g-1?edit=e1",
    );
    await userEvent.click(screen.getByRole("cell", { name: /173\.00/ }));

    await waitFor(() => expect(router.state.location.search).toEqual({ edit: "e1" }));
    expect(router.state.location.pathname).toBe("/groups/g-1");
    expect(router.state.location.state.addSheet).toBe(true);
  });

  it("keeps the view when an expense link opens the sheet", async () => {
    const { router } = await renderScreen(undefined, "/groups/g-1?view=person");
    await table();

    await userEvent.click(screen.getAllByTestId("expense-edit-link")[0]!);

    await waitFor(() =>
      expect(router.state.location.search).toEqual({ view: "person", edit: "e1" }),
    );
    expect(router.state.location.state.addSheet).toBe(true);
  });

  it("shows the latest five until asked for all of them", async () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      expense(`e${i}`, `Gasto ${i}`, i + 1, "me", { me: 100 }),
    );
    getBalances.mockResolvedValue(balances({ expenses: many }) as never);
    await renderScreen(detail({ count: 7 }));

    expect(rowsOf(await table())).toHaveLength(6);
    await userEvent.click(screen.getByRole("button", { name: "See all 7 expenses" }));

    expect(rowsOf(await table())).toHaveLength(8);
    expect(screen.queryByRole("button", { name: /See all/ })).not.toBeInTheDocument();
  });

  it("says so when there are no expenses", async () => {
    getBalances.mockResolvedValue(balances({ expenses: [] }) as never);
    await renderScreen(detail({ balance: 0, total: 0, count: 0 }));

    expect(await screen.findByText("No expenses yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows a failure with a retry instead of an empty list", async () => {
    getBalances.mockResolvedValueOnce(failed as never);
    await renderScreen();

    const alert = (await screen.findByText("Couldn't load the expenses.")).closest(
      "[role=alert]",
    ) as HTMLElement;
    expect(screen.queryByText("No expenses yet.")).not.toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));

    expect(await table()).toBeInTheDocument();
  });
});

describe("GroupScreen expenses, by person", () => {
  it("switches the table and keeps the choice in the URL", async () => {
    const { router } = await renderScreen();
    await table();

    await userEvent.click(screen.getByRole("tab", { name: "By person" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ view: "person" }));
    expect(cellsOf(rowsOf(await table())[0]!)).toEqual([
      "Concept",
      "You",
      "Diego",
      "Mateo",
      "Total",
    ]);

    await userEvent.click(screen.getByRole("tab", { name: "My share" }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it("marks who paid, totals each person and explains the balance", async () => {
    await renderScreen(detail({ balance: 300, total: 24500 }), "/groups/g-1?view=person");

    const [, first, , footer] = rowsOf(await table());
    expect(cellsOf(first!)).toEqual(["Cena en San Blas", "45.00", "83.00paid", "45.00", "173.00"]);
    expect(cellsOf(footer!)).toEqual(["Their share", "69.00", "107.00", "69.00", "245.00"]);
    expect(
      screen.getByText("You paid S/ 72.00 and your share is S/ 69.00. So you're owed S/ 3.00."),
    ).toBeInTheDocument();
  });

  it("counts the payments already made in the explanation", async () => {
    getBalances.mockResolvedValue(balances({ expenses: [dinner], myBalance: -1500 }) as never);
    await renderScreen(detail({ balance: -1500 }), "/groups/g-1?view=person");

    expect(
      await screen.findByText(
        "You paid S/ 0.00 and your share is S/ 45.00. You've also paid back S/ 30.00. So you owe S/ 15.00.",
      ),
    ).toBeInTheDocument();
  });

  it("counts money already received", async () => {
    getBalances.mockResolvedValue(balances({ expenses: [shopping], myBalance: 0 }) as never);
    await renderScreen(detail({ balance: 0 }), "/groups/g-1?view=person");

    expect(
      await screen.findByText(
        "You paid S/ 72.00 and your share is S/ 24.00. You've already got back S/ 48.00. So you're settled.",
      ),
    ).toBeInTheDocument();
  });
});

describe("GroupScreen with several currencies", () => {
  beforeEach(() => {
    const dollars = expense(
      "e3",
      "Parrilla",
      31,
      "me",
      { me: 3000, diego: 3000 },
      {
        currencyCode: "USD",
      },
    );
    const debt = (currency: string, amountMinor: number) => ({
      fromMemberId: "diego",
      fromName: "Diego Rojas",
      toMemberId: "me",
      toName: "Andrea Paredes",
      currency,
      amountMinor,
    });
    getBalances.mockResolvedValue(
      balances({
        expenses: [dollars, dinner],
        byCurrency: [
          { memberId: "me", currency: "PEN", amountMinor: -4500 },
          { memberId: "me", currency: "USD", amountMinor: 3000 },
        ],
        debtsByCurrency: [debt("PEN", 4500), debt("USD", 3000)],
      }) as never,
    );
  });

  it("shows one figure per currency, never a mixed number", async () => {
    await renderScreen();

    const card = await screen.findByRole("group", { name: "You owe" });
    await waitFor(() => expect(card).toHaveTextContent("S/45.00"));
    expect(card).toHaveTextContent("You're owed");
    const dollars = splitShellMoney(3000, "USD");
    expect(card).toHaveTextContent(`${dollars.currency}${dollars.amount}`);
    expect(card).toHaveTextContent(`Group total · S/ 173.00 + ${usd(6000)}`);
    expect(screen.getByTestId("currency-balances-panel")).toBeInTheDocument();
  });

  it("keeps each expense in its own currency", async () => {
    await renderScreen();

    const [, first, second] = rowsOf(await table());
    expect(cellsOf(first!).slice(2)).toEqual([usd(6000), usd(3000)]);
    expect(cellsOf(second!).slice(2)).toEqual(["S/ 173.00", "S/ 45.00"]);
  });

  it("totals and explains each currency apart", async () => {
    await renderScreen(detail(), "/groups/g-1?view=person");

    const rows = rowsOf(await table());
    expect(cellsOf(rows.at(-2)!)).toEqual([
      "Their share (PEN)",
      "45.00",
      "83.00",
      "45.00",
      "173.00",
    ]);
    expect(cellsOf(rows.at(-1)!)).toEqual(["Their share (USD)", "30.00", "30.00", "0.00", "60.00"]);
    expect(
      screen.getByText(
        `You paid ${usd(6000)} and your share is ${usd(3000)}. So you're owed ${usd(3000)}.`,
      ),
    ).toBeInTheDocument();
  });
});

describe("GroupScreen with a currency the member has settled", () => {
  const dollars = { currencyCode: "USD" };
  const hotel = expense("e3", "Hotel", 31, "me", { me: 3000, diego: 3000 }, dollars);
  const cena = expense("e4", "Cena", 29, "diego", { me: 3000, diego: 3000 }, dollars);
  const menu = expense("e5", "Menú", 27, "diego", { me: 3000, diego: 3000, mateo: 3000 });

  // Settled in dollars, owing in soles. The server leaves the zero out, and its
  // legacy balance adds both currencies.
  it("does not show the legacy balance as a debt in that currency", async () => {
    getBalances.mockResolvedValue(
      balances({
        expenses: [hotel, cena, menu],
        byCurrency: [{ memberId: "me", currency: "PEN", amountMinor: -3000 }],
      }) as never,
    );
    await renderScreen(detail({ balance: -3000 }), "/groups/g-1?view=person");

    expect(
      await screen.findByText(
        `You paid ${usd(6000)} and your share is ${usd(6000)}. So you're settled.`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You paid S/ 0.00 and your share is S/ 30.00. So you owe S/ 30.00."),
    ).toBeInTheDocument();
    const card = screen.getByRole("group", { name: "You owe" });
    expect(card).toHaveTextContent("S/30.00");
    expect(card).not.toHaveTextContent(splitShellMoney(3000, "USD").currency + "30.00");
  });

  // Only the legacy balance is known, and it cannot be split by currency.
  it("claims no balance when the server sends none per currency", async () => {
    getBalances.mockResolvedValue(balances({ expenses: [hotel, menu] }) as never);
    await renderScreen(detail(), "/groups/g-1?view=person");

    await table();
    expect(screen.queryByText(/So you/)).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: CARD })).not.toBeInTheDocument();
  });
});

describe("GroupScreen with only a currency other than the group's", () => {
  const hotel = expense(
    "e3",
    "Hotel",
    31,
    "me",
    { me: 6000, diego: 6000 },
    { currencyCode: "USD" },
  );

  beforeEach(() => {
    getBalances.mockResolvedValue(
      balances({
        expenses: [hotel],
        // Differs from the legacy balance, so the source of each figure shows.
        byCurrency: [{ memberId: "me", currency: "USD", amountMinor: 4500 }],
      }) as never,
    );
  });

  it("names the currency in the table by person", async () => {
    await renderScreen(detail(), "/groups/g-1?view=person");

    const [, first, footer] = rowsOf(await table());
    expect(cellsOf(first!)).toEqual([
      "Hotel",
      `${usd(6000)}paid`,
      usd(6000),
      "—Not in this expense",
      usd(12000),
    ]);
    expect(cellsOf(footer!)[0]).toBe("Their share (USD)");
  });

  it("shows the same balance on the card and in the sentence", async () => {
    await renderScreen(detail(), "/groups/g-1?view=person");

    const figure = splitShellMoney(4500, "USD");
    const card = await screen.findByRole("group", { name: "You're owed" });
    expect(card).toHaveTextContent(`${figure.currency}${figure.amount}`);
    expect(screen.getByText(new RegExp(`So you're owed `))).toHaveTextContent(
      `So you're owed ${usd(4500)}.`,
    );
  });
});

describe("GroupScreen who pays whom", () => {
  const owesMe = {
    fromMemberId: "mateo",
    fromName: "Mateo Huamán",
    toMemberId: "me",
    toName: "Andrea Paredes",
    currency: "PEN",
    amountMinor: 32300,
  };

  it("lists the debts by first name, above what repeats", async () => {
    getBalances.mockResolvedValue(balances({ debtsByCurrency: [owesMe] }) as never);
    await renderScreen();

    expect(await screen.findByTestId("debt-row")).toHaveTextContent("Mateo to you");
    expect(screen.getByTestId("settle-trigger")).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Expenses", "Who pays whom", "Recurring"]);
  });

  it("never claims everyone is settled when the balances did not load", async () => {
    getBalances.mockResolvedValue(failed as never);
    await renderScreen();

    expect(await screen.findByText("Couldn't load who pays whom.")).toBeInTheDocument();
    expect(screen.queryByText("Everyone is settled up.")).not.toBeInTheDocument();
  });
});

describe("GroupScreen recurring", () => {
  const configs = [
    config("r1", "Internet", 8990, "diego"),
    config("r2", "Netflix", 4490, "me"),
    config("r3", "Agua", 1800, "diego", false),
  ];

  beforeEach(() => {
    getConfigs.mockResolvedValue(ok(configs) as never);
    toggle.mockResolvedValue(ok({}) as never);
    generate.mockResolvedValue(ok({}) as never);
  });

  it("lists what repeats, who pays and what is paused", async () => {
    await renderScreen();

    expect(await screen.findByText("Internet, S/ 89.90")).toBeInTheDocument();
    expect(screen.getByText("Every month, Diego pays")).toBeInTheDocument();
    expect(screen.getByText("Every month, you pay")).toBeInTheDocument();
    expect(screen.getByText("Paused")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: switchFor("Agua", "18.00") })).not.toBeChecked();
  });

  it("pauses a charge from its switch", async () => {
    const { queryClient } = await renderScreen();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await userEvent.click(
      await screen.findByRole("switch", { name: switchFor("Internet", "89.90") }),
    );

    await waitFor(() =>
      expect(toggle).toHaveBeenCalledWith({ configId: "r1", groupId: "g-1", active: false }),
    );
    expect(toast.success).toHaveBeenCalledWith("Paused");
    // The wallet lists my share of it, and stops counting what is paused.
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["wallet"] }));
  });

  it("reports a failed switch", async () => {
    toggle.mockResolvedValue(failed as never);
    await renderScreen();

    await userEvent.click(
      await screen.findByRole("switch", { name: switchFor("Internet", "89.90") }),
    );

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Boom"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "toggle_recurring",
      groupId: "g-1",
    });
  });

  it("generates a billing period from the row menu and refreshes the group", async () => {
    const { queryClient } = await renderScreen();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await userEvent.click(await screen.findByRole("button", { name: "Options for Internet" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Generate Now" }));

    await waitFor(() => expect(track).toHaveBeenCalledWith("billing_period_generated"));
    expect(generate).toHaveBeenCalledWith({ configId: "r1", groupId: "g-1" });
    for (const queryKey of [
      ["recurring-configs"],
      ["group-detail"],
      ["group-balances"],
      ["groups"],
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    }
  });

  it("cannot generate a paused charge", async () => {
    await renderScreen();

    await userEvent.click(await screen.findByRole("button", { name: "Options for Agua" }));

    expect(await screen.findByRole("menuitem", { name: "Generate Now" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("opens the sheet on a repeating expense for admins", async () => {
    const { router } = await renderScreen();

    await userEvent.click(await screen.findByRole("button", { name: "Add recurring expense" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ add: "repeat" }));
    expect(router.state.location.pathname).toBe("/groups/g-1");
  });

  it("lets other members look but not change anything", async () => {
    await renderScreen(detail({ role: "member" }));

    expect(
      await screen.findByRole("switch", { name: switchFor("Internet", "89.90") }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("button", { name: "Add recurring expense" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Options for/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Details" })).not.toBeInTheDocument();
  });

  it("says how many take part when not everyone does", async () => {
    getConfigs.mockResolvedValue(
      ok([
        { ...config("r1", "Internet", 8990, "diego"), memberIds: '["me","diego"]' },
        config("r2", "Netflix", 4490, "me"),
      ]) as never,
    );
    await renderScreen();

    expect(await screen.findByText("Every month, Diego pays · 2 in the split")).toBeInTheDocument();
    expect(screen.getByText("Every month, you pay")).toBeInTheDocument();
  });

  it("says when the next one is added, on the active ones that have a date", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());
    vi.setSystemTime(new Date("2027-01-01T15:00:00.000Z"));
    getConfigs.mockResolvedValue(
      ok([
        { ...config("r1", "Internet", 8990, "diego"), nextDueDate: "2027-01-05T00:00:00.000Z" },
        config("r2", "Netflix", 4490, "me"),
        {
          ...config("r3", "Agua", 1800, "diego", false),
          nextDueDate: "2027-01-07T00:00:00.000Z",
        },
      ]) as never,
    );
    await renderScreen();

    expect(await screen.findByText("Next: Jan 5")).toBeInTheDocument();
    expect(screen.getAllByText(/^Next:/)).toHaveLength(1);
  });

  it.each([
    ["ahead", "CONFLICT", "The next one, for Jan 5, was already added ahead of its date."],
    ["today", "CONFLICT", "One was already added today. You can add the next one tomorrow."],
    ["payer_left", "BAD_REQUEST", "Whoever paid it is no longer in the group."],
    ["no_participants", "BAD_REQUEST", "Nobody who takes part is still in the group."],
    ["split_mismatch", "BAD_REQUEST", "The custom split no longer adds up to the amount."],
    ["invalid_schedule", "BAD_REQUEST", "Its schedule is not valid."],
  ])("says in the person's language why it cannot generate: %s", async (reason, code, message) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());
    vi.setSystemTime(new Date("2027-01-01T15:00:00.000Z"));
    generate.mockRejectedValue(
      new ORPCError(code, {
        message: "Server words",
        data: { reason, periodStart: "2027-01-05T00:00:00.000Z" },
      }),
    );
    await renderScreen();

    await userEvent.click(await screen.findByRole("button", { name: "Options for Internet" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Generate Now" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "generate_billing_period",
      groupId: "g-1",
    });
  });

  it("shows what the server said for any other failure", async () => {
    generate.mockRejectedValue(new ORPCError("INTERNAL_SERVER_ERROR", { message: "Boom" }));
    await renderScreen();

    await userEvent.click(await screen.findByRole("button", { name: "Options for Internet" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Generate Now" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Boom"));
  });

  it("says when nothing repeats", async () => {
    getConfigs.mockResolvedValue(ok([]) as never);
    await renderScreen();

    expect(await screen.findByText("Nothing repeats in this group.")).toBeInTheDocument();
  });

  it("shows a failure instead of saying nothing repeats", async () => {
    getConfigs.mockResolvedValue(failed as never);
    await renderScreen();

    expect(await screen.findByText("Couldn't load recurring expenses.")).toBeInTheDocument();
    expect(screen.queryByText("Nothing repeats in this group.")).not.toBeInTheDocument();
  });
});
