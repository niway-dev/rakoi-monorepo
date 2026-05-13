import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  LedgerEntryRow,
  WalletDashboardRow,
  PendingBillCardRow,
  RecurringBillRow,
} from "@rakoi/api-contract";

// api-client has side effects on import (creates an OpenAPILink that pokes at
// window/origin). Stub it for these isolated component tests.
vi.mock("@/lib/api-client", () => ({
  orpc: {
    wallet: {
      getDashboard: {
        queryOptions: () => ({ queryKey: ["wallet", "dashboard"], queryFn: vi.fn() }),
      },
      createEntry: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      confirmEntry: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      syncEntry: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      listBills: {
        queryOptions: () => ({ queryKey: ["wallet", "bills"], queryFn: vi.fn() }),
      },
      createBill: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      updateBill: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      deleteBill: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      unconfirmBillEntry: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      updateBillEntryOverride: {
        mutationOptions: vi.fn().mockReturnValue({ mutationFn: vi.fn() }),
      },
    },
  },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import {
  CategoryIcon,
  AmountPill,
  SummaryCard,
  PendingBillRow,
  EntryRow,
  AddEntryDialog,
  MarkAsPaidDrawer,
  EditOccurrenceAmountDialog,
} from "../index";
import { BillCard, BillDialog, DeleteBillConfirmModal } from "../bills";

// ── Fixtures ────────────────────────────────────────────────────

function makeBill(overrides: Partial<PendingBillCardRow> = {}): PendingBillCardRow {
  return {
    entryId: "be1",
    billEntryId: "rbe1",
    billId: "b1",
    name: "Netflix",
    category: "entertainment",
    amount: 1599,
    baseAmount: 1599,
    currency: "PEN",
    dueDate: "2026-05-20",
    note: null,
    status: "pending",
    ...overrides,
  };
}

function makeEntry(overrides: Partial<LedgerEntryRow> = {}): LedgerEntryRow {
  return {
    id: "e1",
    userId: "u1",
    type: "expense",
    amount: 1500,
    currency: "PEN",
    category: "food",
    description: "Lunch",
    date: "2026-05-10T12:00:00.000Z",
    receiptUrl: null,
    note: null,
    source: "manual",
    sourceId: null,
    syncStatus: "synced",
    status: "confirmed",
    confirmedAt: null,
    createdAt: "2026-05-10T12:00:00.000Z",
    updatedAt: "2026-05-10T12:00:00.000Z",
    ...overrides,
  } as LedgerEntryRow;
}

// ── CategoryIcon ────────────────────────────────────────────────

describe("<CategoryIcon />", () => {
  it("uses the food preset (warning palette) for known category 'food'", () => {
    const { container } = render(<CategoryIcon category="food" />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toMatch(/bg-warning-muted/);
    expect(wrapper.className).toMatch(/text-warning/);
  });

  it("falls back to the expense_other preset for unknown categories", () => {
    const { container } = render(<CategoryIcon category="totally-not-a-thing" />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toMatch(/bg-surface/);
    expect(wrapper.className).toMatch(/text-fg-secondary/);
  });

  it("renders an icon sized proportional to the size prop", () => {
    const { container } = render(<CategoryIcon category="food" size={40} />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.width).toBe("40px");
    expect(wrapper.style.height).toBe("40px");
  });

  it("CategoryIcon for entertainment uses teal accent colors", () => {
    const { container } = render(<CategoryIcon category="entertainment" />);
    const icon = container.firstChild as HTMLElement;
    expect(icon.className).toContain("bg-accent-muted");
    expect(icon.className).toContain("text-accent");
  });

  it("CategoryIcon for housing uses teal accent colors", () => {
    const { container } = render(<CategoryIcon category="housing" />);
    const icon = container.firstChild as HTMLElement;
    expect(icon.className).toContain("bg-accent-muted");
    expect(icon.className).toContain("text-accent");
  });

  it("CategoryIcon for transport uses teal accent colors", () => {
    const { container } = render(<CategoryIcon category="transport" />);
    const icon = container.firstChild as HTMLElement;
    expect(icon.className).toContain("bg-accent-muted");
    expect(icon.className).toContain("text-accent");
  });
});

// ── AmountPill ──────────────────────────────────────────────────

describe("<AmountPill />", () => {
  it("renders income amounts with a '+' sign and the positive palette", () => {
    const { container } = render(<AmountPill amount={1234} type="income" currency="PEN" />);
    expect(screen.getByText(/^\+S\/12\.34$/)).toBeInTheDocument();
    expect(container.firstElementChild?.className).toMatch(/bg-positive-muted/);
  });

  it("renders expense amounts with a '−' sign and the negative palette", () => {
    const { container } = render(<AmountPill amount={500} type="expense" currency="PEN" />);
    // Note: the component uses U+2212 (minus sign), not a hyphen.
    expect(screen.getByText(/^−S\/5\.00$/)).toBeInTheDocument();
    expect(container.firstElementChild?.className).toMatch(/bg-negative-muted/);
  });
});

// ── SummaryCard ─────────────────────────────────────────────────

function makeDashboard(overrides: Partial<WalletDashboardRow> = {}): WalletDashboardRow {
  return {
    month: "2026-05",
    totalIn: 0,
    totalOut: 0,
    netBalance: 0,
    pendingBills: [],
    recentEntries: [],
    ...overrides,
  } as WalletDashboardRow;
}

describe("<SummaryCard />", () => {
  it("renders the positive net balance with a '+' prefix and positive color", () => {
    const dashboard = makeDashboard({ totalIn: 50000, totalOut: 20000, netBalance: 30000 });
    render(<SummaryCard dashboard={dashboard} />);
    expect(screen.getByText(/^\+300\.00$/)).toBeInTheDocument();
    expect(screen.getByText(/^\+S\/500\.00$/)).toBeInTheDocument();
    expect(screen.getByText(/^−S\/200\.00$/)).toBeInTheDocument();
  });

  it("renders a negative net balance with the unicode minus prefix", () => {
    const dashboard = makeDashboard({ totalIn: 1000, totalOut: 5000, netBalance: -4000 });
    render(<SummaryCard dashboard={dashboard} />);
    expect(screen.getByText(/^−40\.00$/)).toBeInTheDocument();
  });
});

// ── PendingBillRow ──────────────────────────────────────────────

describe("<PendingBillRow />", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 10, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders the bill name, formatted amount and category label", () => {
    render(
      <PendingBillRow
        bill={makeBill()}
        onSkip={() => {}}
        onMarkPaid={() => {}}
        onEditAmount={() => {}}
        onUnskip={() => {}}
      />,
    );
    expect(screen.getByText("Netflix")).toBeInTheDocument();
    expect(screen.getByText(/S\/15\.99/)).toBeInTheDocument();
    expect(screen.getByText(/entertainment/i)).toBeInTheDocument();
  });

  it("shows an overdue label and negative-tone container when past due", () => {
    const { container } = render(
      <PendingBillRow
        bill={makeBill({ dueDate: "2026-05-05" })}
        onSkip={() => {}}
        onMarkPaid={() => {}}
        onEditAmount={() => {}}
        onUnskip={() => {}}
      />,
    );
    expect(screen.getByText(/Overdue/i)).toBeInTheDocument();
    const card = container.firstElementChild as HTMLElement;
    expect(card.className).toMatch(/border-negative-border/);
  });

  it("shows a warning label/container for bills due within 3 days", () => {
    const { container } = render(
      <PendingBillRow
        bill={makeBill({ dueDate: "2026-05-12" })}
        onSkip={() => {}}
        onMarkPaid={() => {}}
        onEditAmount={() => {}}
        onUnskip={() => {}}
      />,
    );
    // Mock returns the i18n key for parameterized strings
    expect(screen.getByText(/dueInDays/)).toBeInTheDocument();
    const card = container.firstElementChild as HTMLElement;
    expect(card.className).toMatch(/border-warning-border/);
  });

  it("uses the neutral container styling for bills more than 3 days away", () => {
    const { container } = render(
      <PendingBillRow
        bill={makeBill({ dueDate: "2026-05-25" })}
        onSkip={() => {}}
        onMarkPaid={() => {}}
        onEditAmount={() => {}}
        onUnskip={() => {}}
      />,
    );
    const card = container.firstElementChild as HTMLElement;
    // Neutral path keeps the base `border-border` class.
    expect(card.className).toMatch(/border-border/);
    expect(card.className).not.toMatch(/border-negative-border|border-warning-border/);
  });

  it("invokes onSkip and onMarkPaid when their buttons are clicked", async () => {
    const onSkip = vi.fn();
    const onMarkPaid = vi.fn();
    render(
      <PendingBillRow
        bill={makeBill()}
        onSkip={onSkip}
        onMarkPaid={onMarkPaid}
        onEditAmount={vi.fn()}
        onUnskip={vi.fn()}
      />,
    );
    vi.useRealTimers(); // userEvent needs real timers
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /skipMonth/i }));
    await user.click(screen.getByRole("button", { name: /markPaidAction/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onMarkPaid).toHaveBeenCalledTimes(1);
  });
});

// ── EntryRow ────────────────────────────────────────────────────

describe("<EntryRow />", () => {
  it("renders the 'Splits' badge when the entry source is group_expense", () => {
    render(
      <EntryRow
        entry={makeEntry({ source: "group_expense" })}
        onSync={() => {}}
        onDismissSync={() => {}}
      />,
    );
    expect(screen.getByText("Splits")).toBeInTheDocument();
    expect(screen.queryByText(/Paid/)).not.toBeInTheDocument();
  });

  it("renders the 'Paid' badge when the entry source is recurring_bill", () => {
    render(
      <EntryRow
        entry={makeEntry({ source: "recurring_bill" })}
        onSync={() => {}}
        onDismissSync={() => {}}
      />,
    );
    // Mock returns i18n key "paid" for t("paid")
    expect(screen.getAllByText(/paid/i)[0]).toBeInTheDocument();
    expect(screen.queryByText("splits")).not.toBeInTheDocument();
  });

  it("does not render the out-of-sync banner when syncStatus is 'synced'", () => {
    render(
      <EntryRow
        entry={makeEntry({ syncStatus: "synced" })}
        onSync={() => {}}
        onDismissSync={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /sync/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/out of sync/i)).not.toBeInTheDocument();
  });

  it("renders the out-of-sync banner with Dismiss/Sync buttons when syncStatus is 'out_of_sync'", async () => {
    const onSync = vi.fn();
    const onDismissSync = vi.fn();
    render(
      <EntryRow
        entry={makeEntry({ syncStatus: "out_of_sync", source: "group_expense" })}
        onSync={onSync}
        onDismissSync={onDismissSync}
      />,
    );
    expect(screen.getByText(/out of sync/i)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /dismiss/i }));
    await user.click(screen.getByRole("button", { name: /^sync$/i }));
    expect(onDismissSync).toHaveBeenCalledTimes(1);
    expect(onSync).toHaveBeenCalledTimes(1);
  });
});

// ── AddEntryDialog ──────────────────────────────────────────────

describe("<AddEntryDialog />", () => {
  it("renders nothing when closed", () => {
    render(
      <AddEntryDialog open={false} onClose={() => {}} onSubmit={() => {}} isPending={false} />,
    );
    expect(screen.queryByText(/add entry/i)).not.toBeInTheDocument();
  });

  it("renders the form with the Expense type selected by default when opened", () => {
    render(<AddEntryDialog open={true} onClose={() => {}} onSubmit={() => {}} isPending={false} />);
    // Title is now "form.addExpenseTitle" (i18n key returned by mock) - use heading element
    expect(screen.getAllByText(/addExpenseTitle/i).length).toBeGreaterThanOrEqual(1);
    // The type toggle button resolves wallet.addExpenseAction → "↗ Expense"
    expect(screen.getByRole("button", { name: /↗ Expense/i })).toBeInTheDocument();
    // The Expense placeholder is shown initially (i18n key: lunchPlaceholder)
    expect(screen.getByPlaceholderText(/lunchPlaceholder/i)).toBeInTheDocument();
  });

  it("changes placeholder and category fallback when switching to Income", async () => {
    render(<AddEntryDialog open={true} onClose={() => {}} onSubmit={() => {}} isPending={false} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /income/i }));
    expect(screen.getByPlaceholderText(/salaryPlaceholder/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /addIncomeTitle/i })).toBeInTheDocument();
    // Category select now reflects the income default.
    const categorySelect = screen.getByLabelText(/category/i) as unknown as HTMLSelectElement;
    expect(categorySelect.value).toBe("income_other");
  });

  it("submits the expected payload (centimos amount, Date date, undefined empty note)", async () => {
    const onSubmit = vi.fn();
    render(<AddEntryDialog open={true} onClose={() => {}} onSubmit={onSubmit} isPending={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/description/i), "Lunch");
    await user.type(screen.getByLabelText(/amount/i), "12.34");
    // jsdom rejects the click-submit path because (12.34 - 0.01) / 0.01 isn't
    // step-aligned in floating-point. fireEvent.submit bypasses that validation.
    const form = screen.getByLabelText(/description/i).closest("form")!;
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.type).toBe("expense");
    expect(payload.amount).toBe(1234);
    expect(payload.currency).toBe("PEN");
    expect(payload.category).toBe("expense_other");
    expect(payload.description).toBe("Lunch");
    expect(payload.date).toBeInstanceOf(Date);
    expect(payload.note).toBeUndefined();
  });

  it("forwards a non-empty note to the submit payload", async () => {
    const onSubmit = vi.fn();
    render(<AddEntryDialog open={true} onClose={() => {}} onSubmit={onSubmit} isPending={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/description/i), "Coffee");
    await user.type(screen.getByLabelText(/amount/i), "5");
    await user.type(screen.getByLabelText(/note/i), "with tip");
    const form = screen.getByLabelText(/description/i).closest("form")!;
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0].note).toBe("with tip");
  });

  it("disables the submit button and shows 'Adding…' when isPending is true", () => {
    render(<AddEntryDialog open={true} onClose={() => {}} onSubmit={() => {}} isPending={true} />);
    // Mock maps "loadingEllipsis" → "Loading…" via I18N_KEY_MAP; disabled buttons aren't in role queries
    const submitText = screen.getByText(/Loading…/);
    expect(submitText.closest("button")).toBeDisabled();
  });

  it("invokes onClose when the Cancel button is clicked", async () => {
    const onClose = vi.fn();
    render(<AddEntryDialog open={true} onClose={onClose} onSubmit={() => {}} isPending={false} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it("resets form state when re-opened after a previous close", async () => {
    const { rerender } = render(
      <AddEntryDialog open={true} onClose={() => {}} onSubmit={() => {}} isPending={false} />,
    );
    const descInput = screen.getByLabelText(/description/i) as HTMLInputElement;
    // Dialog focus management can race with userEvent.type; fireEvent.change
    // applies the value deterministically and triggers React's onChange.
    fireEvent.change(descInput, { target: { value: "Dirty" } });
    expect(descInput).toHaveValue("Dirty");

    rerender(
      <AddEntryDialog open={false} onClose={() => {}} onSubmit={() => {}} isPending={false} />,
    );
    rerender(
      <AddEntryDialog open={true} onClose={() => {}} onSubmit={() => {}} isPending={false} />,
    );
    // Reset runs in a useEffect on the [open] dep — wait for the flush.
    await waitFor(() => expect(screen.getByLabelText(/description/i)).toHaveValue(""));
  });
});

// ── MarkAsPaidDrawer ────────────────────────────────────────────

describe("<MarkAsPaidDrawer />", () => {
  it("renders nothing when entry is null", () => {
    const { container } = render(
      <MarkAsPaidDrawer entry={null} onClose={() => {}} onSubmit={() => {}} isPending={false} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("pre-fills the amount input from the bill's amount (in major units)", () => {
    render(
      <MarkAsPaidDrawer
        entry={makeBill({ amount: 1599 })}
        onClose={() => {}}
        onSubmit={() => {}}
        isPending={false}
      />,
    );
    // Label is now "confirmedAmount" (i18n key fallback)
    const amountInput = screen.getByLabelText(/confirmedAmount/i) as HTMLInputElement;
    expect(amountInput.value).toBe("15.99");
  });

  it("displays the bill name and a Mark as paid heading", () => {
    render(
      <MarkAsPaidDrawer
        entry={makeBill({ name: "Spotify" })}
        onClose={() => {}}
        onSubmit={() => {}}
        isPending={false}
      />,
    );
    expect(screen.getByText("Spotify")).toBeInTheDocument();
    // i18n key fallbacks: "markPaidSheet.title" for header, "markPaidSheet.button" for button
    expect(screen.getAllByText(/markPaidSheet\.(title|button)/i).length).toBeGreaterThanOrEqual(1);
  });

  it("submits the entryId, centimos amount, and note (when non-empty)", async () => {
    const onSubmit = vi.fn();
    render(
      <MarkAsPaidDrawer
        entry={makeBill({ entryId: "be-42", amount: 1599 })}
        onClose={() => {}}
        onSubmit={onSubmit}
        isPending={false}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/note/i), "paid by debit");
    // Bypass jsdom step-alignment validation by dispatching submit directly.
    const form = screen.getByLabelText(/confirmedAmount/i).closest("form")!;
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.id).toBe("be-42");
    expect(payload.amount).toBe(1599);
    expect(payload.note).toBe("paid by debit");
  });

  it("submits undefined amount when the input is cleared", async () => {
    const onSubmit = vi.fn();
    render(
      <MarkAsPaidDrawer
        entry={makeBill({ entryId: "be-42", amount: 1599 })}
        onClose={() => {}}
        onSubmit={onSubmit}
        isPending={false}
      />,
    );
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText(/confirmedAmount/i));
    await user.click(screen.getByRole("button", { name: /markPaidSheet\.button/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.amount).toBeUndefined();
    expect(payload.note).toBeUndefined();
  });

  it("re-prefills amount and resets note when the entry changes", () => {
    const { rerender } = render(
      <MarkAsPaidDrawer
        entry={makeBill({ entryId: "a", amount: 1000 })}
        onClose={() => {}}
        onSubmit={() => {}}
        isPending={false}
      />,
    );
    expect((screen.getByLabelText(/confirmedAmount/i) as HTMLInputElement).value).toBe("10.00");
    rerender(
      <MarkAsPaidDrawer
        entry={makeBill({ entryId: "b", amount: 2500 })}
        onClose={() => {}}
        onSubmit={() => {}}
        isPending={false}
      />,
    );
    expect((screen.getByLabelText(/confirmedAmount/i) as HTMLInputElement).value).toBe("25.00");
  });
});

// ── EntryRow — Undo badge ────────────────────────────────────────

describe("EntryRow — Undo badge", () => {
  const makeUndoEntry = (overrides = {}): LedgerEntryRow =>
    ({
      id: "le_1",
      userId: "u_1",
      type: "expense",
      amount: 10000,
      currency: "PEN",
      category: "services",
      description: "test — May 2026",
      date: "2026-05-01T00:00:00.000Z",
      receiptUrl: null,
      note: null,
      source: "recurring_bill",
      sourceId: "rbe_1",
      syncStatus: "detached",
      status: "confirmed",
      confirmedAt: "2026-05-01T00:00:00.000Z",
      createdAt: "2026-05-01T00:00:00.000Z",
      updatedAt: "2026-05-01T00:00:00.000Z",
      ...overrides,
    }) as LedgerEntryRow;

  it("renders Undo badge when onUndo is provided and source is recurring_bill", () => {
    const onUndo = vi.fn();
    const { getAllByText } = render(
      <EntryRow entry={makeUndoEntry()} onSync={vi.fn()} onDismissSync={vi.fn()} onUndo={onUndo} />,
    );
    expect(getAllByText(/Undo/i)[0]).toBeInTheDocument();
  });

  it("does not render Undo badge when onUndo is not provided", () => {
    const { queryByText } = render(
      <EntryRow entry={makeUndoEntry()} onSync={vi.fn()} onDismissSync={vi.fn()} />,
    );
    expect(queryByText(/Undo/i)).not.toBeInTheDocument();
  });

  it("does not render Undo badge for non-recurring_bill entries even with onUndo", () => {
    const { queryByText } = render(
      <EntryRow
        entry={makeUndoEntry({ source: "manual" })}
        onSync={vi.fn()}
        onDismissSync={vi.fn()}
        onUndo={vi.fn()}
      />,
    );
    expect(queryByText(/Undo/i)).not.toBeInTheDocument();
  });

  it("calls onUndo when Undo badge is clicked", async () => {
    const onUndo = vi.fn();
    const { getAllByText } = render(
      <EntryRow entry={makeUndoEntry()} onSync={vi.fn()} onDismissSync={vi.fn()} onUndo={onUndo} />,
    );
    await userEvent.click(getAllByText(/Undo/i)[0]);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});

// ── EditOccurrenceAmountDialog ──────────────────────────────────

function makeQC() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function withQC(ui: React.ReactElement) {
  return <QueryClientProvider client={makeQC()}>{ui}</QueryClientProvider>;
}

describe("EditOccurrenceAmountDialog", () => {
  it("renders base amount as non-editable text, not an input", () => {
    const { getByText, queryByDisplayValue } = render(
      withQC(
        <EditOccurrenceAmountDialog bill={makeBill({ baseAmount: 10000 })} onClose={vi.fn()} />,
      ),
    );
    // i18n key fallback: "editAmountSheet.baseAmount"
    expect(getByText(/editAmountSheet\.baseAmount/i)).toBeInTheDocument();
    expect(getByText(/100\.00/)).toBeInTheDocument();
    // base amount must NOT be an input
    expect(queryByDisplayValue("100.00")).toBeNull();
  });

  it("pre-fills new amount input with current effective amount", () => {
    const { getByRole } = render(
      withQC(
        <EditOccurrenceAmountDialog
          bill={makeBill({ amount: 11000, baseAmount: 10000 })}
          onClose={vi.fn()}
        />,
      ),
    );
    const input = getByRole("spinbutton"); // number input
    expect((input as HTMLInputElement).value).toBe("110.00");
  });
});

// ── BillCard ────────────────────────────────────────────────────

function makeBillRow(overrides: Partial<RecurringBillRow> = {}): RecurringBillRow {
  return {
    id: "b1",
    userId: "u1",
    name: "Netflix",
    amount: 1599,
    currency: "PEN",
    category: "entertainment",
    dueDayOfMonth: 15,
    active: true,
    createdAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("BillCard", () => {
  it("shows proper category label for entertainment", () => {
    render(
      <BillCard
        bill={makeBillRow({ category: "entertainment" })}
        onEdit={vi.fn()}
        onToggle={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText("Entertainment")).toBeInTheDocument();
    expect(screen.queryByText("entertainment")).not.toBeInTheDocument();
  });

  it("shows proper category label for utilities", () => {
    render(
      <BillCard
        bill={makeBillRow({ category: "utilities" })}
        onEdit={vi.fn()}
        onToggle={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText("Utilities")).toBeInTheDocument();
  });

  it("renders an svg icon on the due-date line", () => {
    render(
      <BillCard bill={makeBillRow()} onEdit={vi.fn()} onToggle={vi.fn()} onDelete={vi.fn()} />,
    );
    const dueParagraph = screen.getByText(/of every month/i).closest("p");
    expect(dueParagraph?.querySelector("svg")).toBeInTheDocument();
  });
});

// ── DeleteBillConfirmModal ──────────────────────────────────────

describe("<DeleteBillConfirmModal />", () => {
  it("renders the bill name in the title", () => {
    render(
      <DeleteBillConfirmModal
        billName="Netflix"
        open={true}
        onClose={() => {}}
        onConfirm={() => {}}
        isDeleting={false}
      />,
    );
    // i18n mock returns "delete.title" for t("delete.title", { name: "Netflix" })
    expect(screen.getByText(/delete\.title/i)).toBeInTheDocument();
  });

  it("shows both consequence bullets", () => {
    render(
      <DeleteBillConfirmModal
        billName="Netflix"
        open={true}
        onClose={() => {}}
        onConfirm={() => {}}
        isDeleting={false}
      />,
    );
    // i18n key fallbacks
    expect(screen.getByText(/delete\.line1/i)).toBeInTheDocument();
    expect(screen.getByText(/delete\.line2/i)).toBeInTheDocument();
  });

  it("calls onClose when Cancel is clicked", async () => {
    const onClose = vi.fn();
    render(
      <DeleteBillConfirmModal
        billName="Netflix"
        open={true}
        onClose={onClose}
        onConfirm={() => {}}
        isDeleting={false}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onConfirm when Delete is clicked", async () => {
    const onConfirm = vi.fn();
    render(
      <DeleteBillConfirmModal
        billName="Netflix"
        open={true}
        onClose={() => {}}
        onConfirm={onConfirm}
        isDeleting={false}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("shows loading text on Delete button when isDeleting is true", () => {
    render(
      <DeleteBillConfirmModal
        billName="Netflix"
        open={true}
        onClose={() => {}}
        onConfirm={() => {}}
        isDeleting={true}
      />,
    );
    expect(screen.getByRole("button", { name: /deleting/i })).toBeDisabled();
  });

  it("does not render when open is false", () => {
    render(
      <DeleteBillConfirmModal
        billName="Netflix"
        open={false}
        onClose={() => {}}
        onConfirm={() => {}}
        isDeleting={false}
      />,
    );
    expect(screen.queryByText(/Delete Netflix/i)).not.toBeInTheDocument();
  });
});

// ── BillCard with confirmation ──────────────────────────────────

describe("<BillCard /> delete confirmation", () => {
  function makeRecurringBill(overrides = {}): RecurringBillRow {
    return {
      id: "rb1",
      userId: "u1",
      name: "Netflix",
      amount: 3990,
      currency: "PEN",
      category: "entertainment",
      dueDayOfMonth: 15,
      active: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      ...overrides,
    } as RecurringBillRow;
  }

  it("opens confirmation modal and does NOT call onDelete when trash is clicked", async () => {
    const onDelete = vi.fn();
    render(
      <BillCard
        bill={makeRecurringBill()}
        onEdit={() => {}}
        onToggle={() => {}}
        onDelete={onDelete}
      />,
    );
    const trashBtn = screen.getByRole("button", { name: /delete netflix/i });
    await userEvent.click(trashBtn);
    expect(onDelete).not.toHaveBeenCalled();
    // i18n mock returns "delete.title" for t("delete.title", { name: "Netflix" })
    expect(screen.getByText(/delete\.title/i)).toBeInTheDocument();
  });

  it("calls onDelete when the modal Delete button is confirmed", async () => {
    const onDelete = vi.fn();
    render(
      <BillCard
        bill={makeRecurringBill()}
        onEdit={() => {}}
        onToggle={() => {}}
        onDelete={onDelete}
      />,
    );
    const trashBtn = screen.getByRole("button", { name: /delete netflix/i });
    await userEvent.click(trashBtn);
    await userEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("does not call onDelete when Cancel is clicked in the modal", async () => {
    const onDelete = vi.fn();
    render(
      <BillCard
        bill={makeRecurringBill()}
        onEdit={() => {}}
        onToggle={() => {}}
        onDelete={onDelete}
      />,
    );
    const trashBtn = screen.getByRole("button", { name: /delete netflix/i });
    await userEvent.click(trashBtn);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onDelete).not.toHaveBeenCalled();
  });
});

// ── BillDialog — edit mode info banner ──────────────────────────

describe("BillDialog — edit mode info banner", () => {
  it("shows future-only notice when editing an existing bill", () => {
    const existingBill = makeBillRow({
      id: "rb_1",
      userId: "u_1",
      name: "Netflix",
      amount: 4999,
      currency: "PEN",
      category: "entertainment",
      dueDayOfMonth: 15,
      active: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    const { getByText } = render(
      <BillDialog
        open={true}
        bill={existingBill}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        isSubmitting={false}
      />,
    );
    // i18n key fallback: "form.futureOnly"
    expect(getByText(/form\.futureOnly/i)).toBeInTheDocument();
  });

  it("does not show future-only notice when creating a new bill", () => {
    const { queryByText } = render(
      <BillDialog
        open={true}
        bill={null}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        isSubmitting={false}
      />,
    );
    expect(queryByText(/form\.futureOnly/i)).not.toBeInTheDocument();
  });
});
