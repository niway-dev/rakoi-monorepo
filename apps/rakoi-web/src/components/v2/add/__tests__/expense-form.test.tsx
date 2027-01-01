import { describe, expect, it, onTestFinished, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderInRouter } from "../../shell/__tests__/render-in-router";
import { ExpenseForm, type ExpenseFormProps } from "../expense-form";
import type { StoredExpense } from "../expense-model";

const members = [
  { id: "me", name: "Me" },
  { id: "bob", name: "Bob" },
  { id: "carla", name: "Carla" },
];

function props(over: Partial<ExpenseFormProps> = {}): ExpenseFormProps {
  return {
    members,
    currentMemberId: "me",
    currency: "PEN",
    groups: [{ id: "g-1", name: "Cusco" }],
    groupId: "g-1",
    onPickGroup: vi.fn(),
    isPending: false,
    isRefreshing: false,
    onSubmit: vi.fn(),
    onAddPerson: vi.fn(async () => {}),
    ...over,
  };
}

async function renderForm(over: Partial<ExpenseFormProps> = {}) {
  const onSubmit = vi.fn<ExpenseFormProps["onSubmit"]>();
  const all = props({ onSubmit, ...over });
  renderInRouter(<ExpenseForm {...all} />, "/groups");
  await screen.findByTestId("expense-amount");
  return { ...all, onSubmit, user: userEvent.setup() };
}

const amount = () => screen.getByTestId("expense-amount");
const description = () => screen.getByTestId("expense-description");
const submit = () => screen.getByTestId("expense-submit");
const splitList = () => screen.getByRole("list", { name: "Split" });
const row = (name: string) => within(splitList()).getByRole("listitem", { name });
const mode = async (user: ReturnType<typeof userEvent.setup>, type: string) => {
  await user.click(screen.getByRole("button", { name: /^(Equal parts|By amount|Shared)/ }));
  await user.click(screen.getByTestId(`split-mode-${type}`));
};

async function fill(user: ReturnType<typeof userEvent.setup>, value = "100", what = "Cena") {
  await user.type(amount(), value);
  await user.type(description(), what);
}

const evenSplit = [
  { memberId: "me", amount: 3334 },
  { memberId: "bob", amount: 3333 },
  { memberId: "carla", amount: 3333 },
];
const base = {
  description: "Cena",
  amount: 10000,
  payers: [{ memberId: "me", amount: 10000 }],
};

describe("<ExpenseForm /> — a new expense", () => {
  it("shows what each person owes, leftover cents first", async () => {
    const { user } = await renderForm();
    await fill(user);

    expect(row("You")).toHaveTextContent(/33\.34/);
    expect(row("Bob")).toHaveTextContent(/33\.33/);
    expect(row("Carla")).toHaveTextContent(/33\.33/);
  });

  it("sends what the old form sent for an equal split", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user);
    await user.click(submit());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      ...base,
      splitType: "even",
      splits: evenSplit,
    });
  });

  it("marks someone unchecked as not in, and leaves them out", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user);
    await user.click(within(row("Carla")).getByRole("checkbox"));

    expect(row("Carla")).toHaveTextContent("not in");
    await user.click(submit());
    expect(onSubmit).toHaveBeenCalledWith({
      ...base,
      splitType: "even",
      splits: [
        { memberId: "me", amount: 5000 },
        { memberId: "bob", amount: 5000 },
      ],
    });
  });

  it("keeps the last person checked", async () => {
    const { user } = await renderForm();
    await user.click(within(row("Carla")).getByRole("checkbox"));
    await user.click(within(row("Bob")).getByRole("checkbox"));
    await user.click(within(row("You")).getByRole("checkbox"));

    expect(within(row("You")).getByRole("checkbox")).toBeChecked();
  });

  it("changes who paid", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "You paid" }));
    await user.click(screen.getByRole("button", { name: "Bob" }));

    expect(screen.getByRole("button", { name: "Bob paid" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await user.click(submit());
    expect(onSubmit.mock.calls[0]![0].payers).toEqual([{ memberId: "bob", amount: 10000 }]);
  });

  it("takes several payers and says what is left to assign", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "You paid" }));
    await user.click(screen.getByRole("button", { name: "Several people paid" }));
    await user.type(screen.getByLabelText("Amount You paid"), "60");

    expect(screen.getByText(/40\.00 left to assign/)).toBeInTheDocument();
    await user.click(submit());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "What each person paid must add up to the total",
    );
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Amount Bob paid"), "40");
    await user.click(submit());
    expect(onSubmit.mock.calls[0]![0].payers).toEqual([
      { memberId: "me", amount: 6000 },
      { memberId: "bob", amount: 4000 },
    ]);
  });

  it("starts 'by amount' from shares that add up, and refuses ones that do not", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user);
    await mode(user, "amounts");

    const inputs = screen.getAllByTestId("split-amount");
    expect(inputs.map((input) => (input as HTMLInputElement).value)).toEqual([
      "33.34",
      "33.33",
      "33.33",
    ]);
    expect(screen.getByText("Amounts match the total")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Amount for You"));
    expect(screen.getByText(/33\.34 left to assign/)).toBeInTheDocument();
    await user.click(submit());
    expect(screen.getByRole("alert")).toHaveTextContent("The amounts must add up to the total");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends the amounts typed for each person", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user);
    await mode(user, "amounts");
    for (const [name, value] of [
      ["You", "50"],
      ["Bob", "50"],
    ] as const) {
      await user.clear(screen.getByLabelText(`Amount for ${name}`));
      await user.type(screen.getByLabelText(`Amount for ${name}`), value);
    }
    await user.clear(screen.getByLabelText("Amount for Carla"));
    await user.click(submit());

    expect(onSubmit).toHaveBeenCalledWith({
      ...base,
      splitType: "amounts",
      splits: [
        { memberId: "me", amount: 5000 },
        { memberId: "bob", amount: 5000 },
      ],
    });
  });

  it("takes extras out of the shared part", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user);
    await mode(user, "extras");
    await user.type(screen.getByLabelText("Extra for Bob"), "10");

    expect(row("Bob")).toHaveTextContent(/40\.00/);
    await user.click(submit());
    expect(onSubmit).toHaveBeenCalledWith({
      ...base,
      splitType: "extras",
      splits: [
        { memberId: "me", amount: 3000, extraAmount: 0 },
        { memberId: "bob", amount: 4000, extraAmount: 1000 },
        { memberId: "carla", amount: 3000, extraAmount: 0 },
      ],
    });
  });

  it("refuses extras that leave nothing to share", async () => {
    const { user, onSubmit } = await renderForm();
    await fill(user, "10");
    await mode(user, "extras");
    await user.type(screen.getByLabelText("Extra for You"), "15");
    await user.click(submit());

    expect(screen.getByRole("alert")).toHaveTextContent("The extras leave nothing to share");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("<ExpenseForm /> — the fields", () => {
  it("cannot be sent without an amount and a description", async () => {
    const { user } = await renderForm();
    await user.type(amount(), "10");
    await user.type(description(), "   ");
    expect(submit()).toBeDisabled();

    await user.type(description(), "Cena");
    expect(submit()).toBeEnabled();
    await user.clear(amount());
    expect(submit()).toBeDisabled();
  });

  it("waits for a fresh member list, so nobody is left out", async () => {
    const { user } = await renderForm({ isRefreshing: true });
    await fill(user);
    expect(submit()).toBeDisabled();
  });

  it("is disabled while saving", async () => {
    await renderForm({ isPending: true });
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it("keeps only what the currency can hold", async () => {
    const { user } = await renderForm();
    await user.type(amount(), "a1.234");
    expect(amount()).toHaveValue("1.23");
  });

  it("groups thousands once the field is left", async () => {
    const { user } = await renderForm();
    await user.type(amount(), "12345.5");
    await user.tab();
    expect(amount()).toHaveValue("12,345.5");
  });

  it.each([
    ["PEN", "0.00", "decimal"],
    ["JPY", "0", "numeric"],
  ])("asks for an amount the way %s writes it", async (currency, placeholder, keyboard) => {
    const { user } = await renderForm({ currency });
    expect(amount()).toHaveAttribute("placeholder", placeholder);
    expect(amount()).toHaveAttribute("inputmode", keyboard);

    await mode(user, "amounts");
    expect(screen.getByLabelText("Amount for Bob")).toHaveAttribute("inputmode", keyboard);
    await user.click(screen.getByRole("button", { name: "You paid" }));
    await user.click(screen.getByRole("button", { name: "Several people paid" }));
    expect(screen.getByLabelText("Amount Bob paid")).toHaveAttribute("inputmode", keyboard);
  });

  it("takes no decimals in a currency without them", async () => {
    const { user, onSubmit } = await renderForm({ currency: "JPY" });
    await fill(user, "100.5");
    expect(amount()).toHaveValue("1,005");
    await user.click(submit());
    expect(onSubmit.mock.calls[0]![0].amount).toBe(1005);
  });
});

describe("<ExpenseForm /> — editing", () => {
  const stored = (over: Partial<StoredExpense>): StoredExpense => ({
    description: "Cena",
    amount: 10000,
    splitType: "even",
    paidBy: [{ memberId: "me", amount: 10000 }],
    splits: evenSplit,
    ...over,
  });

  it.each([
    ["equal parts", stored({})],
    [
      "amounts",
      stored({
        splitType: "amounts",
        splits: [
          { memberId: "me", amount: 3000 },
          { memberId: "bob", amount: 7000 },
        ],
      }),
    ],
    [
      "extras",
      stored({
        splitType: "extras",
        splits: [
          { memberId: "me", amount: 3000, extraAmount: 0 },
          { memberId: "bob", amount: 4000, extraAmount: 1000 },
          { memberId: "carla", amount: 3000, extraAmount: 0 },
        ],
      }),
    ],
  ])("sends an untouched expense back as it was: %s", async (_name, expense) => {
    const { user, onSubmit } = await renderForm({ expense });
    await user.click(submit());

    expect(onSubmit).toHaveBeenCalledWith({
      description: "Cena",
      amount: 10000,
      splitType: expense.splitType,
      payers: expense.paidBy,
      splits: expense.splits,
    });
  });

  it("asks who it is split between when everyone in the split has left", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    onTestFinished(() => {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    });
    const { user, onSubmit } = await renderForm({
      expense: stored({ splits: [{ memberId: "gone", amount: 10000 }] }),
    });

    await user.click(submit());

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Choose who this is split between");
    // Next to the split, and brought into view: the button is below the fold.
    expect(splitList().parentElement).toContainElement(alert);
    expect(scrolled).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(within(row("Bob")).getByRole("checkbox"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(submit());
    expect(onSubmit.mock.calls[0]![0].splits).toEqual([{ memberId: "bob", amount: 10000 }]);
  });

  it("opens an expense with several payers expanded, and keeps them all", async () => {
    const paidBy = [
      { memberId: "bob", amount: 6000 },
      { memberId: "me", amount: 4000 },
    ];
    const { user, onSubmit } = await renderForm({ expense: stored({ paidBy }) });

    expect(screen.getByRole("button", { name: "2 people paid" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByLabelText("Amount Bob paid")).toHaveValue("60.00");
    expect(screen.getByLabelText("Amount You paid")).toHaveValue("40.00");
    await user.click(submit());
    expect(onSubmit.mock.calls[0]![0].payers).toEqual(paidBy);
  });

  it("says when someone in the expense has left the group", async () => {
    await renderForm({
      expense: stored({ paidBy: [{ memberId: "gone", amount: 10000 }] }),
    });
    expect(screen.getByText(/no longer in the group/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Who paid?" })).toBeInTheDocument();
  });

  it("deletes only after confirming", async () => {
    const onDelete = vi.fn();
    const { user } = await renderForm({ expense: stored({}), onDelete });

    await user.click(screen.getByTestId("expense-delete-trigger"));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      '"Cena" will be deleted. This can\'t be undone.',
    );
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("expense-delete-confirm"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("locks the group", async () => {
    await renderForm({ expense: stored({}), onPickGroup: undefined });
    expect(screen.getByRole("button", { name: "Cusco" })).toBeDisabled();
  });
});

describe("<ExpenseForm /> — group and people", () => {
  const groups = [
    { id: "g-1", name: "Cusco" },
    { id: "g-2", name: "Depa" },
  ];

  it("marks the group the expense goes to and lets another be picked", async () => {
    const { user, onPickGroup } = await renderForm({ groups });

    expect(screen.getByRole("button", { name: "Cusco" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Depa" }));
    expect(onPickGroup).toHaveBeenCalledWith("g-2");
  });

  it("asks for a group before anything can be split", async () => {
    const { user } = await renderForm({ groups, groupId: null, members: undefined });
    await fill(user);

    expect(screen.getByText("Pick a group to split this expense.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Split" })).not.toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it("adds someone without an account without losing what was typed", async () => {
    const { user, onAddPerson } = await renderForm();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Add someone without an account" }));
    await user.type(screen.getByLabelText("Their name"), " Diego ");
    const person = screen.getByRole("group", { name: "Add someone without an account" });
    await user.click(within(person).getByRole("button", { name: "Add" }));

    expect(onAddPerson).toHaveBeenCalledWith("Diego");
    expect(amount()).toHaveValue("100");
  });

  it("says so when there is nobody to split with", async () => {
    await renderForm({ members: [members[0]!] });
    expect(screen.getByText(/Splitting alone/)).toBeInTheDocument();
  });
});
