import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import type { LedgerEntryRow, WalletDashboardRow } from "@rakoi/api-contract";

// ── Mock orpc client ────────────────────────────────────────────
//
// Spies for each route. The `queryOptions` / `mutationOptions` factories
// return objects shaped to satisfy `useQuery` / `useMutation`.
const getDashboardFn = vi.fn();
const confirmEntryFn = vi.fn();
const syncEntryFn = vi.fn();
const skipEntryFn = vi.fn();
const unconfirmBillEntryFn = vi.fn();
const deleteEntryFn = vi.fn();
const updateEntryFn = vi.fn();

vi.mock("@/lib/api-client", () => ({
  orpc: {
    wallet: {
      getDashboard: {
        queryOptions: (opts?: { input?: { month?: string } }) => ({
          queryKey: ["wallet.getDashboard", { input: opts?.input ?? {} }],
          queryFn: () => getDashboardFn(opts?.input),
        }),
      },
      confirmEntry: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => confirmEntryFn(input),
        }),
      },
      syncEntry: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => syncEntryFn(input),
        }),
      },
      skipEntry: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => skipEntryFn(input),
        }),
      },
      unconfirmBillEntry: {
        mutationOptions: (opts?: { onSuccess?: () => void; onError?: (e: unknown) => void }) => ({
          mutationFn: (input: unknown) => unconfirmBillEntryFn(input),
          ...opts,
        }),
      },
      updateBillEntryOverride: {
        mutationOptions: () => ({
          mutationFn: vi.fn(),
        }),
      },
      deleteEntry: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => deleteEntryFn(input),
        }),
      },
      updateEntry: {
        mutationOptions: () => ({
          mutationFn: (input: unknown) => updateEntryFn(input),
        }),
      },
    },
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock("@/components/wallet-tab-bar", () => ({
  WalletTabBar: () => null,
}));

// Imports happen after vi.mock so the mocked module is in place.
import type { PendingBillCardRow } from "@rakoi/api-contract";
import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { WalletPage, currentMonthStr } from "../index";
import { captureException } from "@/lib/analytics";

// ── Test helpers ────────────────────────────────────────────────

function monthLabelFor(monthStr: string): string {
  return new Date(monthStr + "-01T00:00:00").toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function shiftMonthStr(monthStr: string, delta: number): string {
  const [yStr, mStr] = monthStr.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function makeEntry(overrides: Partial<LedgerEntryRow> = {}): LedgerEntryRow {
  return {
    id: "e1",
    userId: "u1",
    type: "expense",
    amount: 1000,
    currency: "PEN",
    category: "food",
    description: "Lunch",
    // Use today's ISO date so `dayLabel` always finds a "TODAY" bucket regardless
    // of what real day the test is run on — keeps the row visible.
    date: new Date().toISOString(),
    receiptUrl: null,
    note: null,
    source: "manual",
    sourceId: null,
    syncStatus: "synced",
    status: "confirmed",
    confirmedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  } as LedgerEntryRow;
}

function makeBill(overrides: Partial<PendingBillCardRow> = {}): PendingBillCardRow {
  // dueDate 5 days from now → falls in the "neutral" tone bucket so styling
  // doesn't affect Skip/Mark-as-paid button discovery.
  const due = new Date();
  due.setDate(due.getDate() + 5);
  return {
    entryId: "be1",
    billEntryId: "rbe1",
    billId: "b1",
    name: "Netflix",
    category: "entertainment",
    amount: 1599,
    baseAmount: 1599,
    currency: "PEN",
    dueDate: due.toISOString().split("T")[0]!,
    note: null,
    status: "pending",
    ...overrides,
  };
}

function makeDashboardResponse(overrides: Partial<WalletDashboardRow> = {}): {
  data: WalletDashboardRow;
  error: null;
} {
  return {
    data: {
      month: currentMonthStr(),
      totalIn: 0,
      totalOut: 0,
      netBalance: 0,
      pendingBills: [],
      recentEntries: [],
      ...overrides,
    } as WalletDashboardRow,
    error: null,
  };
}

async function renderPage() {
  const view = await renderInRouter(<WalletPage />, "/wallet");
  return { qc: view.queryClient, ...view };
}

beforeEach(() => {
  getDashboardFn.mockReset();
  confirmEntryFn.mockReset();
  syncEntryFn.mockReset();
  skipEntryFn.mockReset();
  deleteEntryFn.mockReset();
  updateEntryFn.mockReset();
  vi.mocked(toast.success).mockReset();
  vi.mocked(toast.error).mockReset();
  vi.mocked(captureException).mockReset();
});

// ── Tests ───────────────────────────────────────────────────────

describe("<WalletPage /> — loading & error states", () => {
  it("renders the loading skeleton while the dashboard query is pending", async () => {
    // Never resolves — query stays pending.
    getDashboardFn.mockImplementation(() => new Promise(() => {}));
    const { container } = await renderPage();
    expect(container.querySelectorAll(".animate-pulse").length).toBe(3);
  });

  it("renders an error fallback when the query resolves with no data", async () => {
    getDashboardFn.mockResolvedValue({ data: null, error: { message: "boom" } });
    await renderPage();
    await waitFor(() => expect(screen.getByText(/failed to load wallet/i)).toBeInTheDocument());
  });
});

describe("<WalletPage /> — month switcher", () => {
  it("shifts to the previous month and re-queries with the new key", async () => {
    getDashboardFn.mockResolvedValue(makeDashboardResponse());
    await renderPage();

    const initialMonth = currentMonthStr();
    const initialLabel = monthLabelFor(initialMonth);
    await waitFor(() =>
      expect(screen.getAllByText(new RegExp(initialLabel, "i")).length).toBeGreaterThan(0),
    );
    expect(getDashboardFn).toHaveBeenCalledWith({ month: initialMonth });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /previous month/i }));

    const prevMonth = shiftMonthStr(initialMonth, -1);
    const prevLabel = monthLabelFor(prevMonth);
    await waitFor(() => expect(getDashboardFn).toHaveBeenCalledWith({ month: prevMonth }));
    expect(screen.getAllByText(new RegExp(prevLabel, "i")).length).toBeGreaterThan(0);
  });

  it("shifts to the next month and re-queries", async () => {
    getDashboardFn.mockResolvedValue(makeDashboardResponse());
    await renderPage();

    const initialMonth = currentMonthStr();
    // Wait for the page (not just the query call) so the button is mounted.
    await waitFor(() =>
      expect(
        screen.getAllByText(new RegExp(monthLabelFor(initialMonth), "i")).length,
      ).toBeGreaterThan(0),
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /next month/i }));

    const nextMonth = shiftMonthStr(initialMonth, 1);
    await waitFor(() => expect(getDashboardFn).toHaveBeenCalledWith({ month: nextMonth }));
    expect(screen.getAllByText(new RegExp(monthLabelFor(nextMonth), "i")).length).toBeGreaterThan(
      0,
    );
  });
});

describe("<WalletPage /> — filter & pagination", () => {
  it("filters to 'In' (income) entries when the In tab is selected", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({
        recentEntries: [
          makeEntry({ id: "e1", type: "expense", description: "Lunch" }),
          makeEntry({ id: "e2", type: "income", description: "Salary" }),
        ],
      }),
    );
    await renderPage();
    await waitFor(() => expect(screen.getByText("Lunch")).toBeInTheDocument());
    expect(screen.getByText("Salary")).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^in$/i }));

    expect(screen.queryByText("Lunch")).not.toBeInTheDocument();
    expect(screen.getByText("Salary")).toBeInTheDocument();
  });

  it("filters to 'Out' (expense) entries when the Out tab is selected", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({
        recentEntries: [
          makeEntry({ id: "e1", type: "expense", description: "Lunch" }),
          makeEntry({ id: "e2", type: "income", description: "Salary" }),
        ],
      }),
    );
    await renderPage();
    await waitFor(() => expect(screen.getByText("Lunch")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^out$/i }));

    expect(screen.getByText("Lunch")).toBeInTheDocument();
    expect(screen.queryByText("Salary")).not.toBeInTheDocument();
  });

  it("paginates by 8 entries and reveals more with the 'Load more' button", async () => {
    const entries: LedgerEntryRow[] = Array.from({ length: 10 }).map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      return makeEntry({ id: `e${i}`, description: `Entry ${i}`, date: d.toISOString() });
    });
    getDashboardFn.mockResolvedValue(makeDashboardResponse({ recentEntries: entries }));
    await renderPage();
    await waitFor(() => expect(screen.getByText("Entry 0")).toBeInTheDocument());
    expect(screen.getByText("Entry 7")).toBeInTheDocument();
    expect(screen.queryByText("Entry 8")).not.toBeInTheDocument();
    expect(screen.queryByText("Entry 9")).not.toBeInTheDocument();

    const user = userEvent.setup();
    // "loadMore" is the i18n key fallback from the mock
    await user.click(screen.getByRole("button", { name: /loadMore/i }));

    expect(screen.getByText("Entry 8")).toBeInTheDocument();
    expect(screen.getByText("Entry 9")).toBeInTheDocument();
  });

  it("renders an empty state when there are no entries this month", async () => {
    getDashboardFn.mockResolvedValue(makeDashboardResponse({ recentEntries: [] }));
    await renderPage();
    // "noEntries" is the i18n key fallback; "noEntriesDesc" also contains "noEntries" so getAllByText
    await waitFor(() => expect(screen.getAllByText(/noEntries/i).length).toBeGreaterThanOrEqual(1));
  });
});

describe("<WalletPage /> — adding", () => {
  it("opens the add sheet from its button", async () => {
    getDashboardFn.mockResolvedValue(makeDashboardResponse());
    const { router } = await await renderPage();

    await userEvent.click(await screen.findByTestId("add-entry-fab"));

    await waitFor(() => expect(router.state.location.search).toEqual({ add: 1 }));
  });
});

describe("<WalletPage /> — pending bills", () => {
  it("opens the MarkAsPaidDrawer when 'Mark as paid' is clicked on a bill", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({
        pendingBills: [makeBill({ entryId: "be1", name: "Netflix" })] as never,
      }),
    );
    await renderPage();
    await waitFor(() => expect(screen.getByText("Netflix")).toBeInTheDocument());

    const user = userEvent.setup();
    // "markPaidAction" is the i18n key fallback for the Mark as paid button
    const triggers = screen.getAllByRole("button", { name: /markPaidAction/i });
    await user.click(triggers[0]!);

    // Drawer renders the bill name in its own header.
    expect(screen.getAllByText("Netflix").length).toBeGreaterThanOrEqual(1);
    // The drawer's amount input is the strongest signal it opened.
    expect(screen.getByLabelText(/confirmedAmount/i)).toBeInTheDocument();
  });

  it("calls confirmEntry with the bill entryId when submitting the drawer", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({
        pendingBills: [makeBill({ entryId: "be1", amount: 1599 })] as never,
      }),
    );
    confirmEntryFn.mockResolvedValue({ data: makeEntry(), error: null });
    await renderPage();
    await waitFor(() => expect(screen.getByText("Netflix")).toBeInTheDocument());

    const user = userEvent.setup();
    const triggers = screen.getAllByRole("button", { name: /markPaidAction/i });
    await user.click(triggers[0]!);

    // Submit the drawer's form directly (bypasses jsdom step-alignment quirks).
    const drawerForm = screen.getByLabelText(/confirmedAmount/i).closest("form") as HTMLFormElement;
    fireEvent.submit(drawerForm);

    await waitFor(() => expect(confirmEntryFn).toHaveBeenCalledTimes(1));
    const payload = confirmEntryFn.mock.calls[0]![0] as { id: string; amount?: number };
    expect(payload.id).toBe("be1");
    expect(payload.amount).toBe(1599);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("markedPaid"));
  });

  it("calls skipEntry with the bill entryId and shows a success toast", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({ pendingBills: [makeBill({ entryId: "be1" })] as never }),
    );
    skipEntryFn.mockResolvedValue({ data: makeEntry({ id: "be1" }), error: null });
    await renderPage();
    await waitFor(() => expect(screen.getByText("Netflix")).toBeInTheDocument());

    const user = userEvent.setup();
    // "skipMonth" is the i18n key fallback
    await user.click(screen.getByRole("button", { name: /skipMonth/i }));

    await waitFor(() => expect(skipEntryFn).toHaveBeenCalledWith({ id: "be1" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("billSkipped"));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows an error toast and captures the exception when skipEntry fails", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({ pendingBills: [makeBill({ entryId: "be1" })] as never }),
    );
    skipEntryFn.mockRejectedValue(new Error("network"));
    await renderPage();
    await waitFor(() => expect(screen.getByText("Netflix")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /skipMonth/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("skipFailed"));
    expect(captureException).toHaveBeenCalled();
  });
});

describe("<WalletPage /> — entry sync flow", () => {
  it("calls syncEntry when the Sync button is clicked on an out-of-sync entry", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({
        recentEntries: [
          makeEntry({ id: "oos1", description: "Stale entry", syncStatus: "out_of_sync" }),
        ],
      }),
    );
    syncEntryFn.mockResolvedValue({ data: makeEntry(), error: null });
    await renderPage();
    await waitFor(() => expect(screen.getByText("Stale entry")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^sync$/i }));

    await waitFor(() => expect(syncEntryFn).toHaveBeenCalledWith({ id: "oos1" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("entrySynced"));
  });

  it("hides the out-of-sync banner locally when Dismiss is clicked (cache update)", async () => {
    getDashboardFn.mockResolvedValue(
      makeDashboardResponse({
        recentEntries: [
          makeEntry({ id: "oos1", description: "Stale entry", syncStatus: "out_of_sync" }),
        ],
      }),
    );
    await renderPage();
    // The banner uses its own copy — match it specifically so the description
    // (which would otherwise need to share the same keywords) stays free.
    await waitFor(() => expect(screen.getByText(/split updated upstream/i)).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /dismiss/i }));

    await waitFor(() =>
      expect(screen.queryByText(/split updated upstream/i)).not.toBeInTheDocument(),
    );
    expect(syncEntryFn).not.toHaveBeenCalled();
  });
});
