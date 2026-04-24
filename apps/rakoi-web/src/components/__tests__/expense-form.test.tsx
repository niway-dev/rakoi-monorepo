import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ExpenseForm } from "../expense-form";

const members = [
  { memberId: "m1", displayName: "Alice" },
  { memberId: "m2", displayName: "Bob" },
];

function renderForm(overrides: Partial<Parameters<typeof ExpenseForm>[0]> = {}) {
  const onSubmit = vi.fn();
  render(
    <ExpenseForm
      members={members}
      currencySymbol="S/"
      currentMemberId="m1"
      isPending={false}
      submitLabel="Save"
      onSubmit={onSubmit}
      {...overrides}
    />,
  );
  return { onSubmit };
}

describe("<ExpenseForm />", () => {
  it("renders the three split modes", () => {
    renderForm();
    expect(screen.getByRole("button", { name: /split evenly/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /by amount/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /shared \+ extras/i })).toBeInTheDocument();
  });

  it("submits even-split payload when filled and submit clicked", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/description/i), "Cena");
    await user.type(screen.getByLabelText(/amount/i), "10");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.description).toBe("Cena");
    expect(payload.splitType).toBe("even");
    expect(payload.amount).toBe(1000);
    expect(payload.splits.reduce((s: number, sp: { amount: number }) => s + sp.amount, 0)).toBe(
      payload.amount,
    );
  });
});
