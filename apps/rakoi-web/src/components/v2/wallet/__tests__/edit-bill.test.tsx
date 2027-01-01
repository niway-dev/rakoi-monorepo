import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringBillRow, WalletDashboardRow } from "@rakoi/api-contract";

const api = vi.hoisted(() => ({
  getDashboard: vi.fn(),
  listBills: vi.fn(),
  updateBill: vi.fn(),
  deleteBill: vi.fn(),
  skipEntry: vi.fn(),
  unskipEntry: vi.fn(),
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useHydrated: () => true,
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
    api: { groups: {} },
    orpc: {
      wallet: {
        key: () => ["wallet"],
        getDashboard: query("getDashboard"),
        listBills: query("listBills"),
        updateBill: mutation("updateBill"),
        deleteBill: mutation("deleteBill"),
        skipEntry: mutation("skipEntry"),
        unskipEntry: mutation("unskipEntry"),
        confirmEntry: mutation("updateBill"),
        unconfirmBillEntry: mutation("updateBill"),
        updateBillEntryOverride: mutation("updateBill"),
        syncEntry: mutation("updateBill"),
        deleteEntry: mutation("updateBill"),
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

import { AddSheet } from "@/components/v2/add/add-sheet";
import { EditBill } from "@/components/v2/add/edit-bill";
import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { formatShellMoney } from "@/components/v2/shell/money";
import { captureException } from "@/lib/analytics";
import { billRow, dashboard, paidRow, pendingRow } from "./fixtures";

const ok = <T,>(data: T) => ({ data, error: null });

const light = billRow({
  id: "b-luz",
  name: "Luz",
  amount: 11240,
  category: "utilities",
  dueDayOfMonth: 30,
});

const show = (bill: Partial<RecurringBillRow> = {}, month: Partial<WalletDashboardRow> = {}) => {
  api.listBills.mockResolvedValue(ok([{ ...light, ...bill }]));
  api.getDashboard.mockResolvedValue(ok(dashboard({ pendingBills: [pendingRow()], ...month })));
};

const open = async (address = "/wallet?tab=recurring&edit=b-luz") => {
  const view = await renderInRouter(<AddSheet />, address);
  await screen.findByTestId("bill-amount");
  return view;
};

const save = () => screen.getByTestId("bill-submit");

beforeEach(() => {
  vi.stubEnv("TZ", "America/Lima");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 15, 0));
  vi.clearAllMocks();
  show();
  for (const call of [api.updateBill, api.deleteBill, api.skipEntry, api.unskipEntry]) {
    call.mockResolvedValue(ok({ success: true }));
  }
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("editing a recurring bill", () => {
  it("opens with what was saved and sends the change", async () => {
    const user = userEvent.setup();
    const { router } = await open();

    expect(screen.getByRole("dialog", { name: "Edit recurring" })).toBeInTheDocument();
    expect(screen.getByTestId("bill-amount")).toHaveValue("112.40");
    expect(screen.getByTestId("bill-name")).toHaveValue("Luz");
    expect(screen.getByRole("button", { name: /On day 30/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Category Utilities/ })).toBeInTheDocument();

    await user.clear(screen.getByTestId("bill-amount"));
    await user.type(screen.getByTestId("bill-amount"), "40");
    await user.clear(screen.getByTestId("bill-name"));
    await user.type(screen.getByTestId("bill-name"), "Luz del depa ");
    await user.click(screen.getByRole("button", { name: /On day 30/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Day of the month" }), "31");
    await user.click(save());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Recurring bill updated"));
    expect(api.updateBill).toHaveBeenCalledWith({
      id: "b-luz",
      name: "Luz del depa",
      amount: 4000,
      currency: "PEN",
      category: "utilities",
      dueDayOfMonth: 31,
    });
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty("edit"));
    expect(router.state.location.search).toHaveProperty("tab", "recurring");
  });

  it("keeps a category the list does not offer unless another is picked", async () => {
    show({ category: "subscriptions" });
    const user = userEvent.setup();
    await open();

    await user.click(save());

    await waitFor(() => expect(api.updateBill).toHaveBeenCalled());
    expect(api.updateBill.mock.calls[0]![0]).toMatchObject({ category: "subscriptions" });
  });

  it("cannot be saved without a name or an amount", async () => {
    const user = userEvent.setup();
    await open();

    await user.clear(screen.getByTestId("bill-name"));
    expect(save()).toBeDisabled();

    await user.type(screen.getByTestId("bill-name"), "Luz");
    expect(save()).toBeEnabled();
    await user.clear(screen.getByTestId("bill-amount"));
    expect(save()).toBeDisabled();
  });

  it("holds everything still and saves once while the save is on its way", async () => {
    let finish!: () => void;
    api.updateBill.mockImplementation(
      () => new Promise((resolve) => (finish = () => resolve(ok(light)))),
    );
    const user = userEvent.setup();
    await open();

    await user.click(save());
    await user.click(save());

    expect(save()).toHaveAttribute("aria-disabled", "true");
    // The button just pressed keeps the keyboard.
    expect(save()).toHaveFocus();
    expect(screen.getByTestId("bill-name")).toBeDisabled();
    expect(screen.getByTestId("bill-amount")).toBeDisabled();
    expect(screen.getByTestId("bill-delete")).toBeDisabled();
    expect(api.updateBill).toHaveBeenCalledTimes(1);
    finish();
  });

  it("stays open and reports a failed save", async () => {
    const error = new Error("Database is read only");
    api.updateBill.mockRejectedValue(error);
    const user = userEvent.setup();
    const { router } = await open();

    await user.click(save());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not update the recurring bill"),
    );
    expect(captureException).toHaveBeenCalledWith(error, { source: "wallet:editBill" });
    expect(router.state.location.search).toHaveProperty("edit", "b-luz");
    expect(save()).toHaveAttribute("aria-disabled", "false");
  });

  it("offers to retry, not that it is gone, when the list would not refresh", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["wallet", "listBills", {}], ok([]));
    api.listBills.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <EditBill billId="b-luz" onSaved={vi.fn()} onDeleted={vi.fn()} onDirtyChange={vi.fn()} />
      </QueryClientProvider>,
    );

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.queryByText("That recurring bill is no longer here.")).not.toBeInTheDocument();

    api.listBills.mockResolvedValue(ok([light]));
    await user.click(retry);

    expect(await screen.findByTestId("bill-amount")).toHaveValue("112.40");
  });

  it("says so when the bill is no longer there", async () => {
    await renderInRouter(<AddSheet />, "/wallet?tab=recurring&edit=gone");

    expect(await screen.findByText("That recurring bill is no longer here.")).toBeInTheDocument();
  });
});

/** The note once the month has arrived; before that it says less. */
const scopeSays = (text: string) =>
  waitFor(() => expect(screen.getByTestId("bill-scope").textContent).toBe(text));

const amountSet = formatShellMoney(12000, "PEN");
const KEPT = "Payments you already made keep their amount.";

describe("what a change reaches", () => {
  it.each([
    [
      "an unpaid bill of this month takes a new amount, and a new day waits",
      { pendingBills: [pendingRow()] },
      `${KEPT} December is still unpaid, so a new amount applies to it too. A new day applies from next month.`,
    ],
    [
      "this month keeps an amount set just for it",
      { pendingBills: [pendingRow({ amount: 12000 })] },
      `${KEPT} December keeps the amount set for it, ${amountSet}. A new day applies from next month.`,
    ],
    [
      "a skipped month takes a new amount if it is included again",
      { pendingBills: [pendingRow({ status: "skipped" })] },
      `${KEPT} December is skipped; if you include it again, a new amount applies to it too. A new day applies from next month.`,
    ],
    [
      "a skipped month with its own amount keeps it if included again",
      { pendingBills: [pendingRow({ status: "skipped", amount: 12000 })] },
      `${KEPT} December is skipped; if you include it again, it keeps the amount set for it, ${amountSet}. A new day applies from next month.`,
    ],
    [
      "a change starts next month once this one is paid",
      { pendingBills: [], paidBills: [paidRow()] },
      `${KEPT} Changes apply from next month.`,
    ],
  ])("says %s", async (_, month, says) => {
    show({}, month);
    await open();

    await scopeSays(says);
  });

  it("warns that a skipped month would come back in its old currency", async () => {
    show({}, { pendingBills: [pendingRow({ status: "skipped" })] });
    const user = userEvent.setup();
    await open();
    await screen.findByRole("button", { name: "Include December again" });

    await user.click(screen.getByRole("button", { name: "In soles" }));
    await user.click(screen.getByRole("button", { name: "Dollars" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "If you include December again, it would show the new figure in soles.",
    );
  });

  it("warns that an unpaid bill would keep its old currency", async () => {
    const user = userEvent.setup();
    await open();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await screen.findByRole("button", { name: "Skip December" });
    await user.click(screen.getByRole("button", { name: "In soles" }));
    await user.click(screen.getByRole("button", { name: "Dollars" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "December's unpaid bill would show the new figure in soles. Pay or skip it first.",
    );
  });
});

describe("skipping, pausing and deleting", () => {
  it("skips this month, then offers to include it again", async () => {
    const user = userEvent.setup();
    await open();
    api.getDashboard.mockResolvedValue(
      ok(dashboard({ pendingBills: [pendingRow({ status: "skipped" })] })),
    );

    await user.click(await screen.findByRole("button", { name: "Skip December" }));

    await waitFor(() => expect(api.skipEntry).toHaveBeenCalledWith({ id: "e-luz" }));
    await user.click(await screen.findByRole("button", { name: "Include December again" }));
    await waitFor(() => expect(api.unskipEntry).toHaveBeenCalledWith({ id: "e-luz" }));
  });

  it("offers no skip once this month is paid", async () => {
    show({}, { pendingBills: [], paidBills: [paidRow()] });
    await open();

    // Only the month's arrival says it is paid, and so that there is nothing to skip.
    await scopeSays(`${KEPT} Changes apply from next month.`);
    expect(screen.queryByRole("button", { name: "Skip December" })).not.toBeInTheDocument();
  });

  it("pauses and resumes without touching what is typed", async () => {
    const user = userEvent.setup();
    await open();
    await user.type(screen.getByTestId("bill-name"), " nueva");
    api.listBills.mockResolvedValue(ok([{ ...light, active: false }]));

    await user.click(screen.getByRole("button", { name: "Pause" }));

    await waitFor(() =>
      expect(api.updateBill).toHaveBeenCalledWith({ id: "b-luz", active: false }),
    );
    const resume = await screen.findByRole("button", { name: "Activate" });
    await waitFor(() => expect(resume).toHaveAttribute("aria-disabled", "false"));
    expect(screen.getByTestId("bill-name")).toHaveValue("Luz nueva");

    api.listBills.mockResolvedValue(ok([light]));
    await user.click(resume);

    await waitFor(() =>
      expect(api.updateBill).toHaveBeenLastCalledWith({ id: "b-luz", active: true }),
    );
    expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(screen.getByTestId("bill-name")).toHaveValue("Luz nueva");
  });

  it("asks before deleting, and says what stays", async () => {
    const user = userEvent.setup();
    const { router } = await open();

    await user.click(screen.getByTestId("bill-delete"));

    const dialog = await screen.findByRole("alertdialog", { name: "Delete Luz?" });
    expect(dialog).toHaveTextContent("It will stop coming back every month");
    expect(dialog).toHaveTextContent("Confirmed payments stay in your history");
    expect(api.deleteBill).not.toHaveBeenCalled();

    await user.click(within(dialog).getByTestId("bill-delete-confirm"));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Recurring bill deleted"));
    expect(api.deleteBill).toHaveBeenCalledWith({ id: "b-luz" });
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty("edit"));
  });

  it("deletes nothing on Cancel, and stays on the bill", async () => {
    const user = userEvent.setup();
    const { router } = await open();

    await user.click(screen.getByTestId("bill-delete"));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByTestId("bill-delete-confirm")).not.toBeInTheDocument(),
    );
    expect(api.deleteBill).not.toHaveBeenCalled();
    expect(router.state.location.search).toHaveProperty("edit", "b-luz");
  });

  // The row the sheet was opened from goes with the bill.
  it("leaves the keyboard on the section heading after deleting", async () => {
    const user = userEvent.setup();
    await renderInRouter(
      <>
        <h2 tabIndex={-1} data-focus-heading="recurring">
          Going out
        </h2>
        <AddSheet />
      </>,
      "/wallet?tab=recurring&edit=b-luz",
    );
    await screen.findByTestId("bill-amount");

    await user.click(screen.getByTestId("bill-delete"));
    await user.click(await screen.findByTestId("bill-delete-confirm"));

    await waitFor(() => expect(screen.queryByTestId("add-sheet")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Going out" })).toHaveFocus());
  });

  it("keeps the confirmation while deleting, and reports a failure", async () => {
    let fail!: () => void;
    const error = new Error("down");
    api.deleteBill.mockImplementation(
      () => new Promise((_, reject) => (fail = () => reject(error))),
    );
    const user = userEvent.setup();
    await open();

    await user.click(screen.getByTestId("bill-delete"));
    await user.click(await screen.findByTestId("bill-delete-confirm"));
    await user.keyboard("{Escape}");

    const confirm = screen.getByTestId("bill-delete-confirm");
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    expect(confirm).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(api.deleteBill).toHaveBeenCalledTimes(1);

    fail();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Could not delete the recurring bill. Please try again.",
      ),
    );
    expect(captureException).toHaveBeenCalledWith(error, { source: "wallet:deleteBill" });
  });
});

// A real API answers the change before it answers the list that follows it.
describe("while the screen catches up", () => {
  /** The list answers once, then not until `arrive` is called. */
  const holdTheRefetch = () => {
    let arrive!: (bills: RecurringBillRow[]) => void;
    api.listBills.mockReset();
    api.listBills.mockResolvedValueOnce(ok([light]));
    api.listBills.mockImplementation(
      () => new Promise((resolve) => (arrive = (bills) => resolve(ok(bills)))),
    );
    return (bills: RecurringBillRow[]) => arrive(bills);
  };

  /** The form with a parent that has not closed it yet. */
  const openAndStay = async () => {
    const onSaved = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <EditBill billId="b-luz" onSaved={onSaved} onDeleted={vi.fn()} onDirtyChange={vi.fn()} />
      </QueryClientProvider>,
    );
    await screen.findByTestId("bill-amount");
    return onSaved;
  };

  it("takes no second pause until the list says it is paused", async () => {
    const arrive = holdTheRefetch();
    const user = userEvent.setup();
    await open();
    const pause = screen.getByRole("button", { name: "Pause" });

    await user.click(pause);
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    await user.click(pause);

    expect(api.updateBill).toHaveBeenCalledTimes(1);
    expect(pause).toHaveAttribute("aria-disabled", "true");
    arrive([{ ...light, active: false }]);
    await waitFor(() => expect(pause).toHaveTextContent("Activate"));
    expect(pause).toHaveAttribute("aria-disabled", "false");
  });

  it("saves once, even before the sheet has closed", async () => {
    const user = userEvent.setup();
    const onSaved = await openAndStay();

    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    await user.click(save());

    expect(api.updateBill).toHaveBeenCalledTimes(1);
    expect(save()).toHaveAttribute("aria-disabled", "true");
  });

  it("deletes once, even before the sheet has closed", async () => {
    const user = userEvent.setup();
    const onSaved = await openAndStay();

    await user.click(screen.getByTestId("bill-delete"));
    await user.click(await screen.findByTestId("bill-delete-confirm"));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());

    expect(screen.getByTestId("bill-delete")).toBeDisabled();
    expect(screen.queryByTestId("bill-delete-confirm")).toHaveAttribute("aria-disabled", "true");
    expect(api.deleteBill).toHaveBeenCalledTimes(1);
  });
});

describe("one change at a time", () => {
  const never = () => new Promise<never>(() => {});
  const pauseButton = () => screen.getByRole("button", { name: "Pause" });
  const skipButton = () => screen.getByRole("button", { name: "Skip December" });
  const held = (button: HTMLElement) => expect(button).toHaveAttribute("aria-disabled", "true");

  const ready = async () => {
    const view = await open();
    await screen.findByRole("button", { name: "Skip December" });
    return view;
  };

  /** Every way to change the bill: the buttons, and Enter in a field. */
  const tryAll = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(save());
    await user.type(screen.getByTestId("bill-name"), "{Enter}");
    await user.click(skipButton());
    await user.click(pauseButton());
    await user.click(screen.getByTestId("bill-delete"));
  };

  it.each([
    ["a pause", () => api.updateBill, pauseButton],
    ["a skip", () => api.skipEntry, skipButton],
  ])("takes nothing else while %s is on its way", async (_, call, press) => {
    call().mockImplementation(never);
    const user = userEvent.setup();
    await ready();
    const pressed = press();

    await user.click(pressed);
    await waitFor(() => held(pressed));
    expect(pressed).toHaveFocus();
    await tryAll(user);

    for (const button of [save(), skipButton(), pauseButton(), screen.getByTestId("bill-delete")]) {
      held(button);
    }
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(api.updateBill.mock.calls.length + api.skipEntry.mock.calls.length).toBe(1);
    expect(api.deleteBill).not.toHaveBeenCalled();
  });

  it("stays held until the list that follows a pause has arrived", async () => {
    const user = userEvent.setup();
    await ready();
    let arrive!: (value: unknown) => void;
    api.listBills.mockImplementation(() => new Promise((resolve) => (arrive = resolve)));

    await user.click(pauseButton());
    await waitFor(() => expect(toast.success).toHaveBeenCalled());

    held(save());
    held(screen.getByTestId("bill-delete"));
    arrive(ok([light]));
    await waitFor(() => expect(save()).toHaveAttribute("aria-disabled", "false"));
    expect(screen.getByTestId("bill-delete")).toHaveAttribute("aria-disabled", "false");
  });

  it("is still held in a sheet closed with Escape and opened again", async () => {
    api.updateBill.mockImplementation(never);
    const user = userEvent.setup();
    const { router } = await ready();
    await user.click(pauseButton());

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("add-sheet")).not.toBeInTheDocument());
    await act(() =>
      router.navigate({ to: "/wallet", search: { tab: "recurring", edit: "b-luz" } as never }),
    );
    await screen.findByRole("button", { name: "Skip December" });
    await tryAll(user);

    held(screen.getByTestId("bill-delete"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(api.updateBill).toHaveBeenCalledTimes(1);
    expect(api.deleteBill).not.toHaveBeenCalled();
  });

  it("does not confirm a delete over a change that is on its way", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <EditBill billId="b-luz" onSaved={vi.fn()} onDeleted={vi.fn()} onDirtyChange={vi.fn()} />
      </QueryClientProvider>,
    );
    await screen.findByTestId("bill-amount");
    await user.click(screen.getByTestId("bill-delete"));
    const confirm = await screen.findByTestId("bill-delete-confirm");

    // As the row's switch behind the sheet would.
    await act(async () => {
      void client.getMutationCache().build(client, { mutationFn: never }).execute({ id: "b-luz" });
    });
    await waitFor(() => held(confirm));
    await user.click(confirm);

    expect(api.deleteBill).not.toHaveBeenCalled();
  });
});
