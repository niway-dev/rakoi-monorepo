import { useState } from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringBillRow, WalletDashboardRow } from "@rakoi/api-contract";

const api = vi.hoisted(() => ({
  getDashboard: vi.fn(),
  listBills: vi.fn(),
  confirmEntry: vi.fn(),
  skipEntry: vi.fn(),
  unskipEntry: vi.fn(),
  syncEntry: vi.fn(),
  deleteEntry: vi.fn(),
  unconfirmBillEntry: vi.fn(),
  updateBillEntryOverride: vi.fn(),
}));

// The server and the browser's first paint have not hydrated yet.
const page = vi.hoisted(() => ({ hydrated: true }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useHydrated: () => page.hydrated,
}));

vi.mock("@/lib/api-client", () => {
  const query = (name: "getDashboard" | "listBills") => ({
    queryOptions: ({ input }: { input: unknown }) => ({
      queryKey: ["wallet", name, input],
      queryFn: () => api[name](input),
    }),
  });
  const mutation = (name: keyof typeof api) => ({
    mutationOptions: (options: object = {}) => ({
      mutationFn: (input: unknown) => api[name](input),
      ...options,
    }),
  });
  return {
    orpc: {
      wallet: {
        key: () => ["wallet"],
        getDashboard: query("getDashboard"),
        listBills: query("listBills"),
        confirmEntry: mutation("confirmEntry"),
        skipEntry: mutation("skipEntry"),
        unskipEntry: mutation("unskipEntry"),
        syncEntry: mutation("syncEntry"),
        deleteEntry: mutation("deleteEntry"),
        unconfirmBillEntry: mutation("unconfirmBillEntry"),
        updateBillEntryOverride: mutation("updateBillEntryOverride"),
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
import { MonthScreen } from "../month-screen";
import { billRow, dashboard, entryRow, pendingRow } from "./fixtures";

const ok = <T,>(data: T) => ({ data, error: null });

const salary = entryRow({
  id: "salary",
  type: "income",
  amount: 420000,
  category: "salary",
  description: "Sueldo",
  date: "2026-12-28T00:00:00.000Z",
});
const taxi = entryRow({ id: "taxi", date: "2026-12-31T00:00:00.000Z", description: "Taxi" });
const paidPhone = entryRow({
  id: "phone",
  source: "recurring_bill",
  description: "Celular — December 2026",
  amount: 8990,
  date: "2026-12-12T00:00:00.000Z",
  confirmedAt: "2026-12-12T17:00:00.000Z",
});
const share = entryRow({
  id: "share",
  source: "group_expense",
  category: "group_expense",
  description: "Airbnb",
  amount: 37100,
  date: "2026-12-29T17:00:00.000Z",
});
const netflix = entryRow({
  id: "netflix",
  currency: "USD",
  amount: 1499,
  description: "Netflix",
  date: "2026-12-15T00:00:00.000Z",
});

let month: WalletDashboardRow;
let bills: RecurringBillRow[];

function Screen({ start }: { start?: string }) {
  const [shown, setShown] = useState(start);
  return <MonthScreen month={shown} onMonthChange={setShown} />;
}

const open = (start?: string) => renderInRouter(<Screen start={start} />, "/wallet");

const table = () => screen.findByRole("table", { name: "Movements" });
// Money is set with spaces that do not break.
const rows = (element: HTMLElement) =>
  within(element)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent?.replace(/\u00a0/g, " "));

const dollars = formatShellMoney(1499, "USD").replace(/\u00a0/g, " ");
const card = () => screen.findByRole("region", { name: "Bills this month" });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 15, 0));
  vi.clearAllMocks();
  page.hydrated = true;
  month = dashboard({
    recentEntries: [paidPhone, salary, taxi, share, netflix],
    pendingBills: [pendingRow()],
    // Soles and dollars added together, as the server sends them.
    totalIn: 420000,
    totalOut: 49439,
    netBalance: 370561,
  });
  bills = [billRow()];
  api.getDashboard.mockImplementation(async () => ok(month));
  api.listBills.mockImplementation(async () => ok(bills));
  for (const [name, spy] of Object.entries(api)) {
    if (name !== "getDashboard" && name !== "listBills") spy.mockResolvedValue(ok({ ok: true }));
  }
});

afterEach(() => vi.useRealTimers());

describe("what is left", () => {
  it("shows each currency on its own, never added together", async () => {
    await open();

    const card = await screen.findByRole("group", { name: "Left in December" });
    expect(card).toHaveTextContent("3,720.60");
    expect(card).toHaveTextContent(`-${splitShellMoney(1499, "USD").currency}14.99`);
    expect(card).toHaveTextContent("In S/ 4,200.00");
    expect(card).toHaveTextContent("Out S/ 479.40");
    expect(card).toHaveTextContent(`Out ${dollars}`);
    expect(card).not.toHaveTextContent("3,705.61");
  });
});

describe("movements", () => {
  it("lists the month newest first, with where each one came from", async () => {
    await open();

    expect(rows(await table())).toEqual([
      "TaxiTodayTransport− S/ 18.50",
      "AirbnbDec 29Group− S/ 371.00",
      "SueldoDec 28Salary+ S/ 4,200.00",
      `NetflixDec 15Transport− ${dollars}`,
      "CelularDec 12Recurring− S/ 89.90",
    ]);
  });

  it("keeps what came in or went out", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(within(await screen.findByRole("tablist", { name: "Show" })).getByText("In"));
    expect(rows(await table())).toHaveLength(1);

    await user.click(screen.getByRole("tab", { name: "Out" }));
    expect(rows(await table())).toHaveLength(4);
  });

  it("says so when the month is empty", async () => {
    month = dashboard();
    bills = [];
    await open();

    expect(await screen.findByText("No movements this month.")).toBeInTheDocument();
    expect(screen.getByText("No bills this month.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Left in December" })).toHaveTextContent("0.00");
  });

  it("offers edit and delete on what was added by hand", async () => {
    const user = userEvent.setup();
    const { router } = await open();

    await user.click(await screen.findByRole("button", { name: "Options for Taxi" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ edit: "taxi" }));

    await user.click(screen.getByRole("button", { name: "Options for Taxi" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Taxi?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(api.deleteEntry).toHaveBeenCalledWith({ id: "taxi" }));
    expect(toast.success).toHaveBeenCalledWith("Entry deleted");
  });

  it("offers nothing on a group share that is up to date", async () => {
    await open();

    await table();
    expect(screen.queryByRole("button", { name: "Options for Airbnb" })).not.toBeInTheDocument();
  });

  it("updates a group share that fell behind, or ignores the change", async () => {
    const user = userEvent.setup();
    month = dashboard({ recentEntries: [{ ...share, syncStatus: "out_of_sync" }] });
    await open();

    expect(await screen.findByText("The group expense changed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Options for Airbnb" }));
    await user.click(await screen.findByRole("menuitem", { name: "Update from the group" }));
    await waitFor(() => expect(api.syncEntry).toHaveBeenCalledWith({ id: "share" }));

    await user.click(screen.getByRole("button", { name: "Options for Airbnb" }));
    await user.click(await screen.findByRole("menuitem", { name: "Ignore the change" }));
    await waitFor(() =>
      expect(screen.queryByText("The group expense changed")).not.toBeInTheDocument(),
    );
  });
});

describe("month", () => {
  it("asks for the month it moves to", async () => {
    const user = userEvent.setup();
    await open();
    await table();
    expect(api.getDashboard).toHaveBeenLastCalledWith({ month: "2026-12" });

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() => expect(api.getDashboard).toHaveBeenLastCalledWith({ month: "2026-11" }));
    expect(screen.getByText("November 2026")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() => expect(api.getDashboard).toHaveBeenLastCalledWith({ month: "2027-01" }));
  });

  it("offers to try again when it does not load", async () => {
    const user = userEvent.setup();
    api.getDashboard.mockRejectedValueOnce(new Error("offline"));
    await open();

    expect(await screen.findByRole("alert")).toHaveTextContent("Your wallet did not load.");
    await user.click(screen.getByRole("button", { name: /try again/i }));

    expect(await table()).toBeInTheDocument();
  });

  // The server can fail where the browser then loads: both must paint the same
  // thing first, or React throws the server's page away.
  it("still reads as loading when the fetch failed before the page took over", async () => {
    page.hydrated = false;
    api.getDashboard.mockRejectedValue(new Error("down"));
    await open();

    await waitFor(() => expect(api.getDashboard).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.getByRole("status", { name: "Loading your wallet" })).toBeInTheDocument();
    expect(screen.queryByText("Your wallet did not load.")).not.toBeInTheDocument();
  });

  it("treats an answer with no data as a failure", async () => {
    api.getDashboard.mockResolvedValue({ data: null, error: { message: "nope" } });
    await open();

    expect(await screen.findByRole("alert")).toHaveTextContent("Your wallet did not load.");
  });
});

describe("bills this month", () => {
  it("counts what is paid and says what comes next", async () => {
    await open();

    const bills = await card();
    expect(bills).toHaveTextContent("1 of 2");
    expect(within(bills).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    expect(bills).toHaveTextContent("Luz, S/ 112.40");
    expect(bills).toHaveTextContent("Overdue since yesterday");
    expect(bills).toHaveTextContent("Paid Dec 12");
    expect(await within(bills).findByText("Coming up: Alquiler on Jan 1.")).toBeInTheDocument();
  });

  it("looks ahead only from the current month", async () => {
    await open("2026-11");

    await card();
    expect(screen.queryByText(/Coming up/)).not.toBeInTheDocument();
  });

  it("pays the amount on screen, which may not be the usual one", async () => {
    const user = userEvent.setup();
    month = dashboard({ pendingBills: [pendingRow({ amount: 13000 })] });
    await open();

    await user.click(within(await card()).getByTestId("pending-mark-paid"));

    await waitFor(() =>
      expect(api.confirmEntry).toHaveBeenCalledWith({ id: "e-luz", amount: 13000 }),
    );
    expect(toast.success).toHaveBeenCalledWith("Marked as paid");
  });

  it("skips this month, and takes the skip back", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(within(await card()).getByTestId("pending-skip"));
    await waitFor(() => expect(api.skipEntry).toHaveBeenCalledWith({ id: "e-luz" }));

    month = dashboard({ pendingBills: [pendingRow({ status: "skipped" })] });
    await open();
    await screen.findByText("Skipped in December");
    await user.click(screen.getByRole("button", { name: "Undo Luz" }));
    await waitFor(() => expect(api.unskipEntry).toHaveBeenCalledWith({ id: "e-luz" }));
  });

  it("takes a payment back", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(within(await card()).getByRole("button", { name: "Undo Celular" }));

    await waitFor(() => expect(api.unconfirmBillEntry).toHaveBeenCalledWith({ id: "phone" }));
    expect(toast.success).toHaveBeenCalledWith("Payment undone");
  });

  it("changes this month's amount", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(within(await card()).getByRole("button", { name: "Change amount" }));
    const dialog = await screen.findByRole("dialog", { name: "Amount for this month" });
    const amount = within(dialog).getByRole("textbox", { name: "Amount" });
    expect(amount).toHaveValue("112.40");

    await user.clear(amount);
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    await user.type(amount, "130.5");
    await user.type(within(dialog).getByRole("textbox", { name: "Note (optional)" }), "Verano");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(api.updateBillEntryOverride).toHaveBeenCalledWith({
        id: "be-luz",
        amountOverride: 13050,
        note: "Verano",
      }),
    );
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it("drops the override when the usual amount is typed back", async () => {
    const user = userEvent.setup();
    month = dashboard({ pendingBills: [pendingRow({ amount: 13000 })] });
    await open();

    await user.click(within(await card()).getByRole("button", { name: "Change amount" }));
    const amount = await screen.findByRole("textbox", { name: "Amount" });
    await user.clear(amount);
    await user.type(amount, "112.40");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(api.updateBillEntryOverride).toHaveBeenCalledWith({
        id: "be-luz",
        amountOverride: null,
        note: null,
      }),
    );
  });

  it("cannot pay or skip a bill that has no entry yet", async () => {
    month = dashboard({ pendingBills: [pendingRow({ entryId: null })] });
    await open();

    const bills = await card();
    expect(within(bills).getByTestId("pending-mark-paid")).toBeDisabled();
    expect(within(bills).getByTestId("pending-skip")).toBeDisabled();
    expect(within(bills).getByRole("button", { name: "Change amount" })).toBeEnabled();
  });

  it("reports a failed action in words, and records it", async () => {
    const user = userEvent.setup();
    const error = new Error("Database is read only");
    api.confirmEntry.mockRejectedValue(error);
    await open();

    await user.click(within(await card()).getByTestId("pending-mark-paid"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not mark it as paid"));
    expect(captureException).toHaveBeenCalledWith(error, { source: "wallet:confirmEntry" });
  });
});
