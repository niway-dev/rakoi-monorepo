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
vi.mock("@rakoi/web-ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui")>()),
  toast,
}));

vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  captureException: vi.fn(),
}));

import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { formatShellMoney, splitShellMoney } from "@/components/v2/shell/money";
import { useWalletDashboard } from "@/hooks/use-wallet-dashboard";
import { captureException } from "@/lib/analytics";
import { createQueryClient } from "@/lib/query-client";
import { MonthScreen } from "../month-screen";
import { billRow, dashboard, entryRow, paidRow, pendingRow } from "./fixtures";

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
const paidPhoneBill = paidRow({
  entryId: "phone",
  billEntryId: "be-phone",
  billId: "b-phone",
  name: "Celular",
  amount: 8990,
});
const rentedRoom = entryRow({
  id: "room",
  type: "income",
  source: "recurring_bill",
  sourceId: "be-room",
  category: "salary",
  description: "Cuarto — December 2026",
  amount: 60000,
  date: "2026-12-05T00:00:00.000Z",
});
const share = entryRow({
  id: "share",
  source: "group_expense",
  category: "group_expense",
  description: "Airbnb",
  amount: 37100,
  // 9 pm on the 29th in Lima, already the 30th in UTC.
  date: "2026-12-30T02:00:00.000Z",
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
  vi.stubEnv("TZ", "America/Lima");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 15, 0));
  vi.clearAllMocks();
  page.hydrated = true;
  month = dashboard({
    recentEntries: [paidPhone, salary, taxi, share, netflix],
    pendingBills: [pendingRow()],
    paidBills: [paidPhoneBill],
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

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// 8 pm on New Year's Eve in Lima: the server, on UTC, is already in January.
const newYearInUtc = () => vi.setSystemTime(new Date("2027-01-01T01:00:00.000Z"));

/** A change that has been asked for and not answered. */
const unanswered = () => new Promise<never>(() => {});

/** The bill "Luz" as the ledger has it once paid. */
const paidLight = entryRow({
  id: "e-luz",
  source: "recurring_bill",
  sourceId: "be-luz",
  description: "Luz — December 2026",
  amount: 11240,
  date: "2026-12-30T00:00:00.000Z",
  confirmedAt: "2026-12-31T20:00:00.000Z",
});
const paidLightBill = paidRow({ paidAt: "2026-12-31T20:00:00.000Z" });

describe("what is left", () => {
  it("reads the server's totals", async () => {
    month = dashboard({ totalsByCurrency: [{ currency: "PEN", totalIn: 900, totalOut: 100 }] });
    await open();

    const left = await screen.findByRole("group", { name: "Left in December" });
    expect(left).toHaveTextContent("In S/ 9.00");
    expect(left).toHaveTextContent("Out S/ 1.00");
  });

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

  it("calls an income of no known kind other income", async () => {
    month = dashboard({
      recentEntries: [{ ...salary, category: "something_new" }],
    });
    await open();

    expect(rows(await table())).toEqual(["SueldoDec 28Other income+ S/ 4,200.00"]);
  });

  // The server writes its page on UTC; hydration has to find the same text.
  it("writes the year the server would until the page takes over", async () => {
    newYearInUtc();
    page.hydrated = false;
    await open("2026-12");

    expect(rows(await table())).toContain("SueldoDec 28, 2026Salary+ S/ 4,200.00");
    expect(await card()).toHaveTextContent("Paid Dec 12, 2026");
  });

  it("writes it the person's way once it has", async () => {
    newYearInUtc();
    await open("2026-12");

    expect(rows(await table())).toContain("SueldoDec 28Salary+ S/ 4,200.00");
    expect(await card()).toHaveTextContent("Paid Dec 12");
    expect(await card()).not.toHaveTextContent("2026");
  });

  it("calls money that repeats recurring income, not a bill", async () => {
    month = dashboard({ recentEntries: [rentedRoom] });
    await open();

    expect(rows(await table())).toEqual(["CuartoDec 5Recurring income+ S/ 600.00"]);
    expect(await card()).toHaveTextContent("No bills this month.");
    expect(await card()).not.toHaveTextContent("Cuarto");
  });

  it("takes recurring income back without speaking of a payment", async () => {
    const user = userEvent.setup();
    month = dashboard({ recentEntries: [rentedRoom] });
    await open();
    await table();

    await user.click(screen.getByRole("button", { name: "Options for Cuarto" }));
    expect(screen.queryByRole("menuitem", { name: "Undo payment" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("menuitem", { name: "Mark as not received" }));

    await waitFor(() => expect(api.unconfirmBillEntry).toHaveBeenCalledWith({ id: "room" }));
    expect(toast.success).toHaveBeenCalledWith("Marked as not received");
    expect(toast.success).not.toHaveBeenCalledWith("Payment undone");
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

  it("updates a group share that fell behind, or hides the notice for now", async () => {
    const user = userEvent.setup();
    month = dashboard({ recentEntries: [{ ...share, syncStatus: "out_of_sync" }] });
    await open();

    expect(await screen.findByText("The group expense changed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Options for Airbnb" }));
    await user.click(await screen.findByRole("menuitem", { name: "Update from the group" }));
    await waitFor(() => expect(api.syncEntry).toHaveBeenCalledWith({ id: "share" }));

    await user.click(screen.getByRole("button", { name: "Options for Airbnb" }));
    await user.click(await screen.findByRole("menuitem", { name: "Hide for now" }));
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
    await waitFor(() =>
      expect(api.getDashboard).toHaveBeenLastCalledWith({
        month: "2026-11",
        currentMonth: "2026-12",
      }),
    );
    expect(screen.getByText("November 2026")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() => expect(api.getDashboard).toHaveBeenLastCalledWith({ month: "2027-01" }));
  });

  it("keeps the filter while the next month loads", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(within(await screen.findByRole("tablist", { name: "Show" })).getByText("In"));

    await user.click(screen.getByRole("button", { name: "Previous month" }));

    await waitFor(() =>
      expect(api.getDashboard).toHaveBeenLastCalledWith({
        month: "2026-11",
        currentMonth: "2026-12",
      }),
    );
    await table();
    expect(screen.getByRole("tab", { name: "In" })).toHaveAttribute("aria-selected", "true");
  });

  it.each([
    ["1900-01", "Previous month", "Next month"],
    ["2100-12", "Next month", "Previous month"],
  ])("goes no further than %s", async (start, stopped, free) => {
    await open(start);

    expect(await screen.findByRole("button", { name: stopped })).toBeDisabled();
    expect(screen.getByRole("button", { name: free })).toBeEnabled();
  });

  // The query keeps one reader's options, so the sidebar's have to agree.
  it("leaves a failure to the page even when the sidebar reads the same month", async () => {
    function SidebarReading() {
      useWalletDashboard("2026-12");
      return null;
    }
    const queryClient = createQueryClient();
    queryClient.setDefaultOptions({ queries: { retry: false } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.getDashboard.mockRejectedValue(new Error("down"));
    await renderInRouter(
      <>
        <Screen />
        <SidebarReading />
      </>,
      "/wallet",
      queryClient,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Your wallet did not load.");
    await waitFor(() => expect(captureException).toHaveBeenCalled());
    // Neither the screen nor the query client.
    expect(toast.error).not.toHaveBeenCalled();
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

  it("writes the day picked for a bill added as already paid", async () => {
    month = dashboard({ paidBills: [paidRow({ paidAt: "2026-12-10T00:00:00.000Z" })] });
    await open();

    expect(await card()).toHaveTextContent("Paid Dec 10");
  });

  it("cannot take back a payment that has no entry", async () => {
    month = dashboard({ paidBills: [paidRow({ entryId: null })] });
    await open();

    expect(within(await card()).getByRole("button", { name: "Undo Luz" })).toBeDisabled();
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

  it("skips this month", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(within(await card()).getByTestId("pending-skip"));

    await waitFor(() => expect(api.skipEntry).toHaveBeenCalledWith({ id: "e-luz" }));
  });

  it("takes a skip back", async () => {
    const user = userEvent.setup();
    month = dashboard({ pendingBills: [pendingRow({ status: "skipped" })] });
    await open();

    await screen.findByText("Skipped in December");
    await user.click(screen.getByRole("button", { name: "Undo Luz" }));

    await waitFor(() => expect(api.unskipEntry).toHaveBeenCalledWith({ id: "e-luz" }));
  });

  it("keeps the bill's note on the payment", async () => {
    const user = userEvent.setup();
    month = dashboard({ pendingBills: [pendingRow({ note: "Verano" })] });
    await open();

    await user.click(within(await card()).getByTestId("pending-mark-paid"));

    await waitFor(() =>
      expect(api.confirmEntry).toHaveBeenCalledWith({
        id: "e-luz",
        amount: 11240,
        note: "Verano",
      }),
    );
  });

  it.each([
    ["paid", "pending-mark-paid", "confirmEntry"],
    ["skipped", "pending-skip", "skipEntry"],
  ] as const)("does not change the amount of a bill being %s", async (_, press, call) => {
    const user = userEvent.setup();
    month = dashboard({
      pendingBills: [
        pendingRow(),
        pendingRow({ entryId: "e-gas", billEntryId: "be-gas", name: "Gas" }),
      ],
    });
    api[call].mockImplementation(unanswered);
    await open();

    const [luz, gas] = within(await card()).getAllByTestId("pending-bill-row");
    const gasRow = gas!.textContent!.startsWith("Gas") ? gas! : luz!;
    const luzRow = gasRow === gas ? luz! : gas!;
    await user.click(within(luzRow).getByTestId(press));

    await waitFor(() =>
      expect(within(luzRow).getByRole("button", { name: "Change amount" })).toBeDisabled(),
    );
    expect(within(gasRow).getByRole("button", { name: "Change amount" })).toBeEnabled();
  });

  it("takes a payment back", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(within(await card()).getByRole("button", { name: "Undo Celular" }));

    await waitFor(() => expect(api.unconfirmBillEntry).toHaveBeenCalledWith({ id: "phone" }));
    expect(toast.success).toHaveBeenCalledWith("Payment undone");
  });

  it.each([
    ["Undo payment", "unconfirmBillEntry", () => paidPhone, "Options for Celular"],
    [
      "Update from the group",
      "syncEntry",
      () => ({ ...share, syncStatus: "out_of_sync" }),
      "Options for Airbnb",
    ],
  ] as const)("does not ask to %s twice", async (item, call, entry, options) => {
    const user = userEvent.setup();
    month = dashboard({ recentEntries: [entry()] });
    api[call].mockImplementation(unanswered);
    await open();
    await table();

    await user.click(screen.getByRole("button", { name: options }));
    await user.click(await screen.findByRole("menuitem", { name: item }));
    await waitFor(() => expect(api[call]).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: options }));

    expect(await screen.findByRole("menuitem", { name: item })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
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

describe("the keyboard's place", () => {
  /** The change goes through, and the month comes back as `after`. */
  const becomes = (call: keyof typeof api, after: () => WalletDashboardRow) =>
    api[call].mockImplementation(async () => {
      month = after();
      return ok({ ok: true });
    });

  const press = async (button: HTMLElement) => {
    button.focus();
    await userEvent.keyboard("{Enter}");
  };

  const focused = (name: string | RegExp, role = "button") =>
    waitFor(() => expect(screen.getByRole(role, { name })).toHaveFocus());

  beforeEach(() => {
    month = dashboard({ pendingBills: [pendingRow()] });
  });

  it("follows a bill that was paid to its Undo", async () => {
    becomes("confirmEntry", () =>
      dashboard({ recentEntries: [paidLight], paidBills: [paidLightBill] }),
    );
    await open();

    await press(within(await card()).getByTestId("pending-mark-paid"));

    await focused("Undo Luz");
  });

  it("follows a skipped bill to its Undo, and back to paying it", async () => {
    becomes("skipEntry", () => dashboard({ pendingBills: [pendingRow({ status: "skipped" })] }));
    becomes("unskipEntry", () => dashboard({ pendingBills: [pendingRow()] }));
    await open();

    await press(within(await card()).getByTestId("pending-skip"));
    await focused("Undo Luz");

    await press(screen.getByRole("button", { name: "Undo Luz" }));
    await focused("I paid it");
  });

  it("follows a payment taken back to paying it", async () => {
    month = dashboard({ recentEntries: [paidLight], paidBills: [paidLightBill] });
    becomes("unconfirmBillEntry", () => dashboard({ pendingBills: [pendingRow()] }));
    await open();

    await press(within(await card()).getByRole("button", { name: "Undo Luz" }));

    await focused("I paid it");
  });

  it("goes back to the button when the change fails", async () => {
    let fail = () => {};
    api.confirmEntry.mockImplementation(
      () => new Promise((_, reject) => (fail = () => reject(new Error("down")))),
    );
    await open();

    await press(within(await card()).getByTestId("pending-mark-paid"));
    await waitFor(() =>
      expect(
        within(screen.getByTestId("pending-bill-row")).getByTestId("pending-mark-paid"),
      ).toBeDisabled(),
    );
    // A browser takes the focus off a disabled button, which jsdom does not.
    (document.activeElement as HTMLElement).blur();
    fail();

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await focused("I paid it");
  });

  it("goes to the movements once an entry is deleted", async () => {
    month = dashboard({ recentEntries: [taxi, salary] });
    becomes("deleteEntry", () => dashboard({ recentEntries: [salary] }));
    await open();
    await table();

    await press(screen.getByRole("button", { name: "Options for Taxi" }));
    await press(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    await press(within(dialog).getByRole("button", { name: "Delete" }));

    await focused("Movements", "heading");
  });

  it.each([
    ["the notice is hidden", "Hide for now"],
    ["the share is updated", "Update from the group"],
  ])("goes to the movements once %s", async (_, item) => {
    const stale = { ...share, syncStatus: "out_of_sync" };
    month = dashboard({ recentEntries: [stale] });
    becomes("syncEntry", () => dashboard({ recentEntries: [share] }));
    await open();
    await table();

    await press(screen.getByRole("button", { name: "Options for Airbnb" }));
    await press(await screen.findByRole("menuitem", { name: item }));

    await focused("Movements", "heading");
  });

  it("is left alone when the person has moved on", async () => {
    let answer = () => {};
    api.confirmEntry.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = () => {
            month = dashboard({ recentEntries: [paidLight], paidBills: [paidLightBill] });
            resolve(ok({ ok: true }));
          };
        }),
    );
    await open();

    await press(within(await card()).getByTestId("pending-mark-paid"));
    const elsewhere = screen.getByRole("button", { name: "Previous month" });
    elsewhere.focus();
    answer();

    await screen.findByRole("button", { name: "Undo Luz" });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(elsewhere).toHaveFocus();
  });
});
