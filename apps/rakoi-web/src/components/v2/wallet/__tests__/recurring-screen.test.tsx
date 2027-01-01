import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupRecurringRow, RecurringBillRow, WalletDashboardRow } from "@rakoi/api-contract";

const api = vi.hoisted(() => ({
  getDashboard: vi.fn(),
  listBills: vi.fn(),
  getGroupRecurring: vi.fn(),
  updateBill: vi.fn(),
}));

// The server and the browser's first paint have not hydrated yet.
const page = vi.hoisted(() => ({ hydrated: true }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useHydrated: () => page.hydrated,
}));

vi.mock("@/lib/api-client", () => {
  const query = (name: "getDashboard" | "listBills" | "getGroupRecurring") => ({
    queryOptions: ({ input }: { input: unknown }) => ({
      queryKey: ["wallet", name, input],
      queryFn: () => api[name](input),
    }),
  });
  return {
    orpc: {
      wallet: {
        key: () => ["wallet"],
        getDashboard: query("getDashboard"),
        listBills: query("listBills"),
        getGroupRecurring: query("getGroupRecurring"),
        updateBill: {
          mutationOptions: (options: object = {}) => ({
            mutationFn: (input: unknown) => api.updateBill(input),
            ...options,
          }),
        },
      },
    },
  };
});

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@rakoi/web-ui/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui/v2")>()),
  toast,
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { formatShellMoney, splitShellMoney } from "@/components/v2/shell/money";
import { captureException } from "@/lib/analytics";
import { RecurringScreen } from "../recurring-screen";
import { billRow, dashboard, pendingRow, shareRow } from "./fixtures";

const ok = <T,>(data: T) => ({ data, error: null });

const rent = billRow({ id: "b-rent", name: "Alquiler", amount: 145000 });
const light = billRow({
  id: "b-luz",
  name: "Luz",
  amount: 11240,
  category: "utilities",
  dueDayOfMonth: 30,
});

let bills: RecurringBillRow[];
const show = ({
  mine = [rent, light],
  shares = [],
  month = {},
}: {
  mine?: RecurringBillRow[];
  shares?: GroupRecurringRow[];
  month?: Partial<WalletDashboardRow>;
} = {}) => {
  bills = mine;
  api.listBills.mockImplementation(() => Promise.resolve(ok(bills)));
  api.getGroupRecurring.mockResolvedValue(ok(shares));
  api.getDashboard.mockResolvedValue(ok(dashboard(month)));
};

const open = () => renderInRouter(<RecurringScreen />, "/wallet?tab=recurring");

const row = async (name: string) => {
  const table = await screen.findByRole("table", { name: "Going out" });
  return within(table).getByText(name).closest("tr")!;
};

beforeEach(() => {
  vi.stubEnv("TZ", "America/Lima");
  page.hydrated = true;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 15, 0));
  vi.clearAllMocks();
  show();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** As the screen's text reads: the queries collapse the no-break space money has. */
const money = (minor: number, currency = "PEN") =>
  formatShellMoney(minor, currency).replace(/\s/g, " ");

describe("what repeats", () => {
  it("shows the month, the year and how many are active, group shares included", async () => {
    show({ shares: [shareRow({ userShare: 2997 })] });
    await open();

    const card = await screen.findByRole("group", { name: "Your recurring per month" });
    expect(card).toHaveTextContent(splitShellMoney(145000 + 11240 + 2997, "PEN").amount);
    expect(card).toHaveTextContent(`Per year ${money((145000 + 11240 + 2997) * 12)}`);
    expect(card).toHaveTextContent("3 active");
    expect(api.listBills).toHaveBeenCalledWith({});
  });

  it("lists a share of unknown frequency without counting or converting it", async () => {
    show({ shares: [shareRow({ frequency: "quarterly", userShare: 5000 })] });
    await open();

    const line = await row("Internet, your share");
    expect(line).toHaveTextContent("quarterly");
    expect(line).toHaveTextContent(money(5000));
    expect(line).not.toHaveTextContent("a month");
    const card = screen.getByRole("group", { name: "Your recurring per month" });
    expect(card).toHaveTextContent(splitShellMoney(145000 + 11240, "PEN").amount);
    expect(card).toHaveTextContent("2 active");
    // No split by own and groups while the groups add nothing to it.
    expect(screen.queryByRole("heading", { name: "A normal month" })).not.toBeInTheDocument();
  });

  it("keeps each currency on its own", async () => {
    show({ mine: [rent, billRow({ id: "b-n", name: "Netflix", amount: 1499, currency: "USD" })] });
    await open();

    const card = await screen.findByRole("group", { name: "Your recurring per month" });
    expect(card).toHaveTextContent("1,450.00");
    expect(card).toHaveTextContent("14.99");
    expect(card).toHaveTextContent(`Per year ${money(1740000)} · ${money(17988, "USD")}`);
  });

  it("lists each bill with its category in words and its day", async () => {
    show({ mine: [billRow({ name: "Música", category: "subscriptions", dueDayOfMonth: 2 })] });
    await open();

    const line = await row("Música");
    expect(line).toHaveTextContent("Other expense");
    expect(line).not.toHaveTextContent("subscriptions");
    expect(line).toHaveTextContent("Monthly, day 2");
    expect(line).toHaveTextContent(money(145000));
  });

  it("keeps a paused bill in the list, off and said so", async () => {
    show({ mine: [billRow({ name: "Gym", active: false })] });
    await open();

    const line = await row("Gym");
    expect(within(line).getByRole("switch", { name: "Gym active" })).not.toBeChecked();
    expect(line).toHaveTextContent("Paused");
  });

  it("shows my share of a group's, read only, with the way to the group", async () => {
    show({ mine: [], shares: [shareRow()] });
    await open();

    const line = await row("Internet, your share");
    expect(line).toHaveTextContent("Depa en Miraflores");
    expect(line).toHaveTextContent(money(2997));
    expect(within(line).queryByRole("switch")).not.toBeInTheDocument();
    expect(within(line).getByRole("link", { name: /See group/ })).toHaveAttribute(
      "href",
      "/groups/g-depa",
    );
  });

  it("does not call a weekly share monthly", async () => {
    show({ mine: [], shares: [shareRow({ frequency: "weekly", userShare: 2000 })] });
    await open();

    const line = await row("Internet, your share");
    expect(line).toHaveTextContent("Every week");
    expect(line).toHaveTextContent(money(2000));
    expect(line).toHaveTextContent(`about ${money(8667)} a month`);
  });

  it("splits a normal month between mine and the groups'", async () => {
    show({ shares: [shareRow({ userShare: 2997 })] });
    await open();

    const section = await screen.findByRole("region", { name: "A normal month" });
    expect(section).toHaveTextContent(`Your own${money(156240)}`);
    expect(section).toHaveTextContent(`Your share in groups${money(2997)}`);
    expect(section).toHaveTextContent(`Goes out${money(159237)}`);
  });

  it("does not split a month that is all mine", async () => {
    await open();

    await row("Alquiler");
    expect(screen.queryByRole("region", { name: "A normal month" })).not.toBeInTheDocument();
  });

  it("lists what comes next from today, past what is already settled", async () => {
    show({ month: { pendingBills: [pendingRow({ status: "skipped" })] } });
    await open();

    const section = await screen.findByRole("region", { name: "Coming up" });
    const items = within(section).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      `AlquilerJanuary 1${formatShellMoney(145000, "PEN")}`,
      `LuzJanuary 30${formatShellMoney(11240, "PEN")}`,
    ]);
    expect(api.getDashboard).toHaveBeenCalledWith({ month: "2026-12" });
  });
});

describe("opening and adding", () => {
  it("opens a bill from its name, and from its row", async () => {
    const user = userEvent.setup();
    const { router } = await open();

    await user.click(within(await row("Luz")).getByRole("button", { name: "Edit Luz" }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ tab: "recurring", edit: "b-luz" }),
    );

    await user.click(within(await row("Alquiler")).getByText(money(145000)));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ edit: "b-rent" }));
  });

  it.each([
    ["with bills", undefined],
    ["with none", { mine: [] }],
  ])("adds a repeating one, %s", async (_, given) => {
    show(given);
    const user = userEvent.setup();
    const { router } = await open();

    await user.click(await screen.findByTestId("new-bill-button"));

    await waitFor(() => expect(router.state.location.search).toMatchObject({ add: "repeat" }));
  });

  it("says so when nothing repeats yet", async () => {
    show({ mine: [] });
    await open();

    expect(await screen.findByText("Nothing repeats yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Coming up" })).not.toBeInTheDocument();
  });
});

describe("switching a bill off and on", () => {
  const toggle = async () => within(await row("Luz")).getByRole("switch", { name: "Luz active" });

  it("sends the change once and shows it at once", async () => {
    let finish!: () => void;
    api.updateBill.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => {
            bills = [rent, { ...light, active: false }];
            resolve(ok(bills[1]));
          };
        }),
    );
    const user = userEvent.setup();
    const { router } = await open();

    await user.click(await toggle());
    await user.click(await toggle());

    expect(await toggle()).not.toBeChecked();
    expect(api.updateBill).toHaveBeenCalledTimes(1);
    expect(api.updateBill).toHaveBeenCalledWith({ id: "b-luz", active: false });
    // The switch is not the row: nothing opens.
    expect(router.state.location.search).not.toHaveProperty("edit");

    finish();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Recurring bill updated"));
    await waitFor(async () => expect(await row("Luz")).toHaveTextContent("Paused"));
    expect(await toggle()).not.toBeChecked();
  });

  it("goes back and says so when the save fails", async () => {
    const error = new Error("Database is read only");
    api.updateBill.mockRejectedValue(error);
    const user = userEvent.setup();
    await open();

    await user.click(await toggle());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not update the recurring bill"),
    );
    expect(await toggle()).toBeChecked();
    expect(captureException).toHaveBeenCalledWith(error, { source: "wallet:toggleBill" });
  });
});

describe("loading and failing", () => {
  it("holds the place while it loads", async () => {
    api.listBills.mockReturnValue(new Promise(() => {}));
    await open();

    expect(
      await screen.findByRole("status", { name: "Loading your recurring bills" }),
    ).toBeInTheDocument();
  });

  it("offers to try again when the bills do not load", async () => {
    api.listBills.mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    await open();

    await user.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await row("Alquiler")).toBeInTheDocument();
  });

  it("shows my bills and says the totals lack the shares when those fail", async () => {
    api.getGroupRecurring.mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    await open();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your group shares did not load, so the totals leave them out.",
    );
    expect(await row("Alquiler")).toBeInTheDocument();

    api.getGroupRecurring.mockResolvedValue(ok([shareRow()]));
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await row("Internet, your share")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not show a failure before the page has hydrated", async () => {
    page.hydrated = false;
    api.listBills.mockRejectedValue(new Error("down"));
    await open();

    await waitFor(() => expect(api.listBills).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});

describe("the wallet's tabs", () => {
  it("is on Recurring, and goes back to the month", async () => {
    const user = userEvent.setup();
    const { router } = await open();

    expect(await screen.findByRole("heading", { level: 1, name: "My wallet" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Recurring" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "This month" }));

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(router.state.location.pathname).toBe("/wallet");
  });
});
