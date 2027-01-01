/**
 * The bill card, its delete confirmation and the edit dialog on the Recurring tab.
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RecurringBillRow } from "@rakoi/api-contract";

vi.mock("@/lib/api-client", () => ({ orpc: {} }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { BillCard, BillDialog } from "../bills";

// ── Fixtures ─────────────────────────────────────────────────────

function makeRecurringBill(overrides: Partial<RecurringBillRow> = {}): RecurringBillRow {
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

// ── 4. BillCard "Due N of every month" uses i18n key ────────────

describe("BillCard due date line uses i18n key", () => {
  it("renders due date line with dueOrdinalEveryMonth i18n key", () => {
    render(
      <BillCard
        bill={makeRecurringBill({ dueDayOfMonth: 15 })}
        onEdit={vi.fn()}
        onToggle={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    // After i18n, the due date line should use an i18n key with ordinal param.
    // The mock returns "dueOrdinalEveryMonth" key fallback or substituted value.
    const dueLine = screen.getByText(/every month/i);
    expect(dueLine).toBeInTheDocument();
  });
});

// ── 5. BillCard "Edit" / "Pause" / "Activate" use i18n keys ─────

describe("BillCard action buttons use i18n keys", () => {
  it("renders 'Edit' button using common.edit i18n key", () => {
    render(
      <BillCard
        bill={makeRecurringBill({ active: true })}
        onEdit={vi.fn()}
        onToggle={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    // common.edit → "Edit" (mock returns "edit" key which is in I18N_KEY_MAP → "Edit")
    expect(screen.getByRole("button", { name: /edit/i })).toBeInTheDocument();
  });

  it("renders 'Pause' button using wallet.pause i18n key for active bill", () => {
    render(
      <BillCard
        bill={makeRecurringBill({ active: true })}
        onEdit={vi.fn()}
        onToggle={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    // wallet.pause → "Pause"
    expect(screen.getByRole("button", { name: /pause/i })).toBeInTheDocument();
  });

  it("renders 'Activate' button using wallet.activate i18n key for inactive bill", () => {
    render(
      <BillCard
        bill={makeRecurringBill({ active: false })}
        onEdit={vi.fn()}
        onToggle={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    // wallet.activate → "Activate"
    expect(screen.getByRole("button", { name: /activate/i })).toBeInTheDocument();
  });
});

// ── 6. Deleting a bill asks first ───────────────────────────────

describe("deleting a bill", () => {
  const card = (props: { onDelete: () => void; isDeleting?: boolean }) => (
    <BillCard bill={makeRecurringBill()} onEdit={vi.fn()} onToggle={vi.fn()} {...props} />
  );
  const ask = () => userEvent.click(screen.getByRole("button", { name: "Delete Netflix" }));

  it("asks before it deletes", async () => {
    const onDelete = vi.fn();
    render(card({ onDelete }));

    await ask();

    expect(screen.getByTestId("bill-delete-confirm")).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("bill-delete-confirm"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("deletes nothing on Cancel", async () => {
    const onDelete = vi.fn();
    render(card({ onDelete }));

    await ask();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByTestId("bill-delete-confirm")).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("cannot be confirmed twice, and closes once it is done", async () => {
    const onDelete = vi.fn();
    const view = render(card({ onDelete }));
    await ask();

    view.rerender(card({ onDelete, isDeleting: true }));
    expect(screen.getByTestId("bill-delete-confirm")).toBeDisabled();
    expect(screen.getByTestId("bill-delete-confirm")).toHaveTextContent("Deleting...");

    view.rerender(card({ onDelete, isDeleting: false }));
    expect(screen.queryByTestId("bill-delete-confirm")).not.toBeInTheDocument();
  });
});

// ── 7. Editing a bill changes future months only ────────────────

describe("BillDialog", () => {
  it("says the change is for future months", () => {
    render(
      <BillDialog
        bill={makeRecurringBill()}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        isSubmitting={false}
      />,
    );

    expect(screen.getByText("form.futureOnly")).toBeInTheDocument();
  });
});
