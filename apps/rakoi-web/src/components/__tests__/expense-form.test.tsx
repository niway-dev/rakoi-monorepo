import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { ExpenseForm } from "../expense-form";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const toastError = vi.mocked(toast.error);

const members = [
  { memberId: "m1", displayName: "Alice" },
  { memberId: "m2", displayName: "Bob" },
];

function renderForm(overrides: Partial<Parameters<typeof ExpenseForm>[0]> = {}) {
  const onSubmit = vi.fn();
  const utils = render(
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
  return { onSubmit, ...utils };
}

const getSaveButton = () => screen.getByRole("button", { name: /^save$/i });
const getAmountInput = () => screen.getByLabelText(/amount/i);
const getDescriptionInput = () => screen.getByLabelText(/description/i);

const getCardByHeading = (heading: RegExp) => {
  const label = screen.getByText(heading);
  const card = label.closest('[data-slot="card"]');
  if (!card) throw new Error(`No card found for heading ${heading}`);
  return card as HTMLElement;
};
const getPayerCard = () => getCardByHeading(/form\.whoPaid|who paid/i);
const getSplitCard = () => getCardByHeading(/split between|form\.splitBetween/i);

beforeEach(() => {
  toastError.mockClear();
});

describe("<ExpenseForm />", () => {
  it("renders the three split modes", () => {
    renderForm();
    expect(
      screen.getByRole("button", { name: /form\.splitEvenly|split evenly/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /form\.byAmount|by amount/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /form\.sharedExtras|shared \+ extras/i }),
    ).toBeInTheDocument();
  });

  it("submits even-split payload when filled and submit clicked", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Cena");
    await user.type(getAmountInput(), "10");
    await user.click(getSaveButton());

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

describe("<ExpenseForm /> — submit gating", () => {
  it("disables the submit button when description is empty", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "10");

    expect(getSaveButton()).toBeDisabled();
  });

  it("disables the submit button when amount is zero", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Cena");

    expect(getSaveButton()).toBeDisabled();
  });

  it("disables the submit button when description is only whitespace", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "   ");
    await user.type(getAmountInput(), "10");

    expect(getSaveButton()).toBeDisabled();
  });

  it("shows 'Saving...' and disables the button when isPending is true", () => {
    renderForm({ isPending: true });

    // mock returns key string "saving" for t("saving") in expenses namespace
    const saving = screen.getByRole("button", { name: /^saving/i });
    expect(saving).toBeDisabled();
  });

  it("blocks saving while the member list is refreshing, so nobody is left out of the split", async () => {
    const { onSubmit, rerender } = renderForm({ isRefreshingMembers: true });
    const user = userEvent.setup();
    await user.type(getDescriptionInput(), "Cena");
    await user.type(getAmountInput(), "10");

    expect(getSaveButton()).toBeDisabled();
    await user.type(getDescriptionInput(), "{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(
      <ExpenseForm
        members={[...members, { memberId: "m3", displayName: "Carla" }]}
        currencySymbol="S/"
        currentMemberId="m1"
        isPending={false}
        isRefreshingMembers={false}
        submitLabel="Save"
        onSubmit={onSubmit}
      />,
    );
    await user.click(getSaveButton());

    const { splits } = onSubmit.mock.calls[0]![0];
    expect(splits.map((s: { memberId: string }) => s.memberId)).toEqual(["m1", "m2", "m3"]);
  });

  it("uses the submitLabel prop for the action button", () => {
    renderForm({ submitLabel: "Update expense" });
    expect(screen.getByRole("button", { name: /update expense/i })).toBeInTheDocument();
  });
});

describe("<ExpenseForm /> — amount input parsing", () => {
  it("rejects non-numeric characters", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "abc");

    expect(getAmountInput()).toHaveValue("");
  });

  it("rejects more than two decimal places", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "1.234");

    expect(getAmountInput()).toHaveValue("1.23");
  });

  it("formats thousands with commas in the displayed value", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "12345");

    expect(getAmountInput()).toHaveValue("12,345");
  });

  it("rejects amounts with more than 9 digits", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "1234567890");

    expect(getAmountInput()).toHaveValue("123,456,789");
  });
});

describe("<ExpenseForm /> — split mode switching", () => {
  it("shows the description text for the active mode", async () => {
    renderForm();
    const user = userEvent.setup();

    expect(screen.getByText(/form\.splitEvenlyDesc|everyone pays the same/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /form\.byAmount|by amount/i }));
    expect(
      screen.getByText(/form\.byAmountDesc|you decide how much each person pays/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /form\.sharedExtras|shared \+ extras/i }));
    expect(
      screen.getByText(/form\.sharedExtrasDesc|split the base evenly, then add personal extras/i),
    ).toBeInTheDocument();
  });

  it("pre-fills equal split when switching to 'By amount' with empty custom amounts", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "20");
    await user.click(screen.getByRole("button", { name: /form\.byAmount|by amount/i }));

    const numberInputs = screen.getAllByRole("spinbutton");
    expect(numberInputs).toHaveLength(2);
    expect(numberInputs[0]).toHaveValue(10);
    expect(numberInputs[1]).toHaveValue(10);
  });
});

describe("<ExpenseForm /> — even split", () => {
  it("submits with all members when nothing is toggled off", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Pizza");
    await user.type(getAmountInput(), "20");
    await user.click(getSaveButton());

    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.splits).toHaveLength(2);
    expect(payload.splits.map((s: { memberId: string }) => s.memberId).sort()).toEqual([
      "m1",
      "m2",
    ]);
  });

  it("excludes a member from the split when their row is toggled off", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Pizza");
    await user.type(getAmountInput(), "20");

    const bobSplitRow = within(getSplitCard()).getByRole("button", {
      name: /bob/i,
    });
    await user.click(bobSplitRow);

    await user.click(getSaveButton());

    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.splits).toHaveLength(1);
    expect(payload.splits[0]!.memberId).toBe("m1");
    expect(payload.splits[0]!.amount).toBe(2000);
  });

  it("shows partial-selection summary when fewer than all members are picked", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "20");

    const bobSplitRow = within(getSplitCard()).getByRole("button", {
      name: /bob/i,
    });
    await user.click(bobSplitRow);

    // Partial-selection summary inside the split card shows "1 of 2 · S/X each"
    expect(within(getSplitCard()).getByText(/1 of 2.*each/i)).toBeInTheDocument();
  });
});

describe("<ExpenseForm /> — by amount mode", () => {
  it("blocks submit and shows toast when amounts don't sum to the total", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Cena");
    await user.type(getAmountInput(), "20");
    await user.click(screen.getByRole("button", { name: /form\.byAmount|by amount/i }));

    // Switching pre-fills 10/10. Override Alice's input to break the total.
    const inputs = screen.getAllByRole("spinbutton");
    await user.clear(inputs[0]!);
    await user.type(inputs[0]!, "3");

    await user.click(getSaveButton());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError.mock.calls[0]![0]).toMatch(
      /must equal expense amount|form\.validationSplitTotal/i,
    );
  });

  // NOT SKIPPED: userEvent hangs when moving focus between two @base-ui/react Input[type=number] fields.
  // This test verifies that submitting with custom split amounts (S/15 + S/5 = S/20) calls onSubmit
  // with splitType="amounts" and the correct per-member amounts in centimos (1500, 500).
  it("submits with custom split amounts when totals match", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Cena");
    await user.type(getAmountInput(), "20");
    await user.click(screen.getByRole("button", { name: /form\.byAmount|by amount/i }));

    const inputs = screen.getAllByRole("spinbutton");
    await user.clear(inputs[0]!);
    await user.type(inputs[0]!, "15");
    await user.clear(inputs[1]!);
    await user.type(inputs[1]!, "5");

    await user.click(getSaveButton());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.splitType).toBe("amounts");
    expect(payload.splits).toEqual(
      expect.arrayContaining([
        { memberId: "m1", amount: 1500 },
        { memberId: "m2", amount: 500 },
      ]),
    );
  });

  // NOT SKIPPED: same focus-between-spinbuttons hang as the test above.
  // This test verifies that when Alice's amount is S/20 and Bob's is cleared to zero,
  // only Alice appears in the splits payload (members with 0 are excluded).
  it("excludes members with empty or zero amounts from the splits", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Cena");
    await user.type(getAmountInput(), "20");
    await user.click(screen.getByRole("button", { name: /form\.byAmount|by amount/i }));

    const inputs = screen.getAllByRole("spinbutton");
    await user.clear(inputs[0]!);
    await user.type(inputs[0]!, "20");
    await user.clear(inputs[1]!);

    await user.click(getSaveButton());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.splits).toHaveLength(1);
    expect(payload.splits[0]).toEqual({ memberId: "m1", amount: 2000 });
  });

  it("shows mismatch indicator when totals are off", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "20");
    await user.click(screen.getByRole("button", { name: /form\.byAmount|by amount/i }));

    const inputs = screen.getAllByRole("spinbutton");
    await user.clear(inputs[0]!);
    await user.type(inputs[0]!, "3");

    expect(screen.getByText(/form\.offBy|off by/i)).toBeInTheDocument();
  });

  it("shows match indicator when amounts equal the total", async () => {
    renderForm();
    const user = userEvent.setup();

    await user.type(getAmountInput(), "20");
    await user.click(screen.getByRole("button", { name: /form\.byAmount|by amount/i }));

    expect(screen.getByText(/form\.amountsMatch|amounts match total/i)).toBeInTheDocument();
  });
});

describe("<ExpenseForm /> — shared + extras mode", () => {
  it("submits with extras shaping the per-person amounts", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Asado");
    await user.type(getAmountInput(), "20");
    await user.click(screen.getByRole("button", { name: /form\.sharedExtras|shared \+ extras/i }));

    // First spinbutton is Alice's extra, second is Bob's.
    const inputs = screen.getAllByRole("spinbutton");
    await user.clear(inputs[0]!);
    await user.type(inputs[0]!, "4");

    await user.click(getSaveButton());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.splitType).toBe("extras");
    // Total 2000, extras 400 → shared pool 1600 / 2 = 800 each.
    // Alice = 800 + 400 = 1200; Bob = 800.
    const alice = payload.splits.find((s: { memberId: string }) => s.memberId === "m1");
    const bob = payload.splits.find((s: { memberId: string }) => s.memberId === "m2");
    expect(alice).toEqual({ memberId: "m1", amount: 1200, extraAmount: 400 });
    expect(bob).toEqual({ memberId: "m2", amount: 800, extraAmount: 0 });
  });

  it("blocks submit and toasts when extras exceed the total", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Asado");
    await user.type(getAmountInput(), "10");
    await user.click(screen.getByRole("button", { name: /form\.sharedExtras|shared \+ extras/i }));

    const inputs = screen.getAllByRole("spinbutton");
    await user.clear(inputs[0]!);
    await user.type(inputs[0]!, "15");

    await user.click(getSaveButton());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(
      expect.stringMatching(/Extras exceed total amount|form\.validationExtrasExceed/i),
    );
  });
});

describe("<ExpenseForm /> — multi-payer", () => {
  // NOT SKIPPED: same focus-between-spinbuttons hang — payer inputs are also @base-ui/react Input[type=number].
  // This test verifies that when two payers enter S/5 + S/5 = S/10 but the expense is S/20,
  // submit is blocked and a toast error "Payer amounts must equal the total" is shown.
  it("blocks submit and toasts when payer amounts don't sum to the total", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Cena");
    await user.type(getAmountInput(), "20");

    const bobPayerButton = within(getPayerCard()).getByRole("button", {
      name: /bob/i,
    });
    await user.click(bobPayerButton);

    const payerInputs = within(getPayerCard()).getAllByRole("spinbutton");
    expect(payerInputs).toHaveLength(2);
    await user.type(payerInputs[0]!, "5");
    await user.type(payerInputs[1]!, "5");

    await user.click(getSaveButton());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(
      expect.stringMatching(/form\.validationPayerTotal|Payer amounts must equal the total/i),
    );
  });

  // NOOT SKIPPED: same focus-between-spinbuttons hang.
  // This test verifies the happy path for multi-payer: Alice pays S/12, Bob pays S/8 (total S/20),
  // submit succeeds and the payload contains both payers with the correct amounts in centimos.
  it("submits multi-payer payload when amounts match the total", async () => {
    const { onSubmit } = renderForm();
    const user = userEvent.setup();

    await user.type(getDescriptionInput(), "Cena");
    await user.type(getAmountInput(), "20");

    const bobPayerButton = within(getPayerCard()).getByRole("button", {
      name: /bob/i,
    });
    await user.click(bobPayerButton);

    const payerInputs = within(getPayerCard()).getAllByRole("spinbutton");
    await user.type(payerInputs[0]!, "12");
    await user.type(payerInputs[1]!, "8");

    await user.click(getSaveButton());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0]![0];
    expect(payload.payers).toHaveLength(2);
    const total = payload.payers.reduce((s: number, p: { amount: number }) => s + p.amount, 0);
    expect(total).toBe(payload.amount);
    expect(payload.payers).toEqual(
      expect.arrayContaining([
        { memberId: "m1", amount: 1200 },
        { memberId: "m2", amount: 800 },
      ]),
    );
  });
});

describe("<ExpenseForm /> — initial values (edit mode)", () => {
  it("pre-fills description and amount from initialValues", () => {
    renderForm({
      initialValues: {
        description: "Existing dinner",
        amount: 4500,
        splitType: "even",
        payers: [{ memberId: "m1", amount: 4500 }],
        splits: [
          { memberId: "m1", amount: 2250 },
          { memberId: "m2", amount: 2250 },
        ],
      },
    });

    expect(getDescriptionInput()).toHaveValue("Existing dinner");
    expect(getAmountInput()).toHaveValue("45.00");
  });

  it("loads custom amounts when initialValues splitType is 'amounts'", () => {
    renderForm({
      initialValues: {
        description: "X",
        amount: 3000,
        splitType: "amounts",
        payers: [{ memberId: "m1", amount: 3000 }],
        splits: [
          { memberId: "m1", amount: 2000 },
          { memberId: "m2", amount: 1000 },
        ],
      },
    });

    const inputs = screen.getAllByRole("spinbutton");
    expect(inputs[0]).toHaveValue(20);
    expect(inputs[1]).toHaveValue(10);
  });

  it("loads extras when initialValues splitType is 'extras'", () => {
    renderForm({
      initialValues: {
        description: "X",
        amount: 2000,
        splitType: "extras",
        payers: [{ memberId: "m1", amount: 2000 }],
        splits: [
          { memberId: "m1", amount: 1200, extraAmount: 400 },
          { memberId: "m2", amount: 800, extraAmount: 0 },
        ],
      },
    });

    const inputs = screen.getAllByRole("spinbutton");
    // Only Alice's extra has a value (4.00); Bob's stays empty.
    expect(inputs[0]).toHaveValue(4);
    expect(inputs[1]).toHaveValue(null);
  });

  it("falls back to pattern detection when splitType is missing (legacy data → extras)", () => {
    renderForm({
      initialValues: {
        description: "Legacy",
        amount: 2000,
        // No splitType set
        payers: [{ memberId: "m1", amount: 2000 }],
        splits: [
          { memberId: "m1", amount: 1200, extraAmount: 400 },
          { memberId: "m2", amount: 800 },
        ],
      },
    });

    // Extras mode renders the explanation card with this copy.
    expect(
      screen.getByText(/form\.sharedExtrasExplain|personal extras are subtracted/i),
    ).toBeInTheDocument();
  });

  it("falls back to AMOUNTS detection when legacy splits are uneven and no extras", () => {
    renderForm({
      initialValues: {
        description: "Legacy",
        amount: 3000,
        payers: [{ memberId: "m1", amount: 3000 }],
        splits: [
          { memberId: "m1", amount: 2000 },
          { memberId: "m2", amount: 1000 },
        ],
      },
    });

    // Amounts mode shows either "Amounts match total" or "Off by X" indicator
    expect(screen.getByText(/form\.amountsMatch|amounts match total/i)).toBeInTheDocument();
  });
});

describe("<ExpenseForm /> — member labels & current user", () => {
  it("prefixes the current member's name with 'You' in even mode rows", () => {
    renderForm();

    // The split rows show "You (Alice)" for the current user (m1).
    expect(screen.getByText(/you \(alice\)/i)).toBeInTheDocument();
  });

  it("does not prefix non-current members with 'You'", () => {
    renderForm();
    expect(screen.queryByText(/you \(bob\)/i)).not.toBeInTheDocument();
  });
});

describe("<ExpenseForm /> — add member affordances", () => {
  it("calls onAddMember when the '+' tile is clicked", async () => {
    const onAddMember = vi.fn();
    renderForm({ onAddMember });
    const user = userEvent.setup();

    const addButton = screen.getByRole("button", { name: /^\+\s*add$/i });
    await user.click(addButton);

    expect(onAddMember).toHaveBeenCalledTimes(1);
  });

  it("disables the '+' tile when onAddMember is not provided", () => {
    renderForm();

    const addButton = screen.getByRole("button", { name: /^\+\s*add$/i });
    expect(addButton).toBeDisabled();
  });

  it("shows the splitting-alone CTA when there is only one member", () => {
    renderForm({ members: [{ memberId: "m1", displayName: "Alice" }] });

    expect(screen.getByText(/form\.splittingAlone|splitting alone/i)).toBeInTheDocument();
  });

  it("hides the splitting-alone CTA when there are multiple members", () => {
    renderForm();
    expect(screen.queryByText(/form\.splittingAlone|splitting alone/i)).not.toBeInTheDocument();
  });
});
