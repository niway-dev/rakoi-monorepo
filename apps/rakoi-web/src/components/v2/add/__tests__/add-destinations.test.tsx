import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupDetailResult } from "@rakoi/api-contract";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      listGroups: vi.fn(),
      getGroupDetail: vi.fn(),
      createExpense: vi.fn(),
      addOfflineMember: vi.fn(),
    },
    wallet: { createEntry: vi.fn(), createBill: vi.fn() },
    recurring: { createRecurringConfig: vi.fn() },
  },
  orpc: { wallet: { key: () => ["wallet"] } },
}));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));
vi.mock("@rakoi/web-ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui")>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { toast } from "@rakoi/web-ui";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { groupSummary, renderInRouter } from "../../shell/__tests__/render-in-router";
import { AddSheet } from "../add-sheet";
import { useAddSheet } from "../use-add-sheet";

const NAMES: Record<string, string> = {
  me: "Andrea Paredes",
  diego: "Diego Rojas",
  bruno: "Bruno Díaz",
};

function detail(groupId: string, name: string, role: "admin" | "member"): GroupDetailResult {
  return {
    group: {
      id: groupId,
      name,
      description: null,
      currencyCode: "PEN",
      inviteCode: "CUSCO123",
      inviteMaxUses: null,
      inviteUseCount: 0,
      inviteExpiresAt: null,
      totalExpenses: 0,
      expenseCount: 0,
      memberCount: 3,
      userBalance: 0,
      type: "group",
      category: "trip",
      userPinnedAt: null,
    },
    members: ["diego", "me", "bruno"].map((id) => ({
      id,
      userId: `u-${id}`,
      displayName: NAMES[id]!,
      email: null,
      role: id === "me" ? role : "member",
      isOffline: false,
      balance: 0,
    })),
    currentMemberId: "me",
  };
}

const cusco = groupSummary({ id: "g-1", name: "Viaje a Cusco" });
const flat = groupSummary({ id: "g-2", name: "Depa Jesús María" });
const ok = <T,>(data: T) => ({ data, error: null });

beforeEach(() => {
  vi.stubEnv("TZ", "America/Lima");
  // 9 pm on December 31 in Lima, already January 1 in UTC.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-01T02:00:00.000Z"));
  vi.clearAllMocks();
  vi.mocked(api.groups.listGroups).mockResolvedValue(ok([cusco, flat]) as never);
  // The person is an admin of Cusco and a plain member of the flat.
  vi.mocked(api.groups.getGroupDetail).mockImplementation((async ({
    groupId,
  }: {
    groupId: string;
  }) =>
    ok(
      groupId === "g-2" ? detail("g-2", flat.name, "member") : detail("g-1", cusco.name, "admin"),
    )) as never);
  vi.mocked(api.groups.createExpense).mockResolvedValue(ok({ id: "new" }) as never);
  vi.mocked(api.wallet.createEntry).mockResolvedValue(ok({ id: "l1" }) as never);
  vi.mocked(api.wallet.createBill).mockResolvedValue(ok({ id: "b1" }) as never);
  vi.mocked(api.recurring.createRecurringConfig).mockResolvedValue(ok({ id: "r1" }) as never);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function renderSheet(path: string) {
  const view = await renderInRouter(<AddSheet />, path);
  await screen.findByRole("dialog", { name: "Add" });
  return { ...view, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;
type Router = Awaited<ReturnType<typeof renderSheet>>["router"];

const at = (router: Router) => router.state.location.pathname;
const chip = (name: string) => screen.findByRole("button", { name });
const tab = (list: string, name: string) =>
  within(screen.getByRole("tablist", { name: list })).getByRole("tab", { name });
const repeat = (name: "No" | "Every week" | "Every month") => tab("Does it repeat?", name);
const income = () => tab("Type", "Income");
const submit = () => screen.getByRole("button", { name: "Add" });
const amountField = () => screen.getByLabelText(/^How much/);
const what = () => screen.getByLabelText("What is it for?");
const dayOfMonth = () => screen.getByRole("combobox", { name: "Day of the month" });
const daysOffered = () => within(dayOfMonth()).getAllByRole("option");

async function type(user: User, amount = "84.50", description = "Internet") {
  await user.type(amountField(), amount);
  await user.type(what(), description);
}

/** The group and its members have arrived. */
const loaded = () => screen.findByRole("list", { name: "Split" });

describe("<AddSheet /> — where it can go", () => {
  it("puts My wallet first, already picked on the wallet screens", async () => {
    for (const path of ["/wallet?add=1", "/wallet?tab=recurring&add=1"]) {
      const view = await renderSheet(path);
      await chip("Viaje a Cusco");

      const places = within(screen.getByRole("group", { name: "Where does it go?" }));
      expect(places.getAllByRole("button")[0]).toHaveAccessibleName("My wallet");
      expect(places.getByRole("button", { name: "My wallet" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByText("Goes to My wallet. Only you see it.")).toBeVisible();
      view.unmount();
    }
    expect(api.groups.getGroupDetail).not.toHaveBeenCalled();
  });

  it("can go to My wallet from a group's screen", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await loaded();
    expect(await chip("My wallet")).toHaveAttribute("aria-pressed", "false");

    await user.click(await chip("My wallet"));

    expect(screen.queryByRole("list", { name: "Split" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^You paid/ })).not.toBeInTheDocument();
    expect(screen.getByText("Goes to My wallet. Only you see it.")).toBeVisible();
  });

  it("keeps the amount and description when moving between a group and My wallet", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await loaded();
    await type(user);

    await user.click(await chip("My wallet"));
    expect(amountField()).toHaveValue("84.50");
    expect(what()).toHaveValue("Internet");

    await user.click(await chip("Viaje a Cusco"));
    expect(await loaded()).toBeVisible();
    expect(amountField()).toHaveValue("84.50");
  });

  it("works without any group, going to My wallet", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue(ok([]) as never);
    const { user } = await renderSheet("/groups?add=1");

    expect(await screen.findByRole("link", { name: "Create or join a group" })).toBeVisible();
    expect(await chip("My wallet")).toHaveAttribute("aria-pressed", "true");
    await type(user);
    await user.click(submit());

    await waitFor(() => expect(api.wallet.createEntry).toHaveBeenCalledTimes(1));
  });

  it("adds to My wallet while the groups cannot be loaded", async () => {
    vi.mocked(api.groups.listGroups).mockRejectedValue(new Error("offline"));
    const { user } = await renderSheet("/wallet?add=1");

    expect(await screen.findByText("Failed to load your groups.")).toBeVisible();
    await type(user);
    await user.click(submit());

    await waitFor(() => expect(api.wallet.createEntry).toHaveBeenCalledTimes(1));
  });
});

describe("<AddSheet /> — a wallet expense", () => {
  it("sends the entry dated the person's day, not UTC's", async () => {
    const { user, router } = await renderSheet("/wallet?add=1");
    await type(user, "84.50", "Almuerzo");
    expect(screen.getByRole("button", { name: "Date: Today" })).toBeVisible();
    await user.click(submit());

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(api.wallet.createEntry).toHaveBeenCalledTimes(1);
    expect(api.wallet.createEntry).toHaveBeenCalledWith({
      type: "expense",
      amount: 8450,
      currency: "PEN",
      category: "expense_other",
      description: "Almuerzo",
      date: new Date("2026-12-31T00:00:00.000Z"),
      note: undefined,
    });
    expect(at(router)).toBe("/wallet");
    expect(toast.success).toHaveBeenCalledWith("Entry added");
    expect(api.groups.createExpense).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it("takes another day", async () => {
    const { user } = await renderSheet("/wallet?add=1");
    await type(user);
    await user.click(screen.getByRole("button", { name: "Date: Today" }));
    const picker = screen.getByLabelText("Date");
    await user.clear(picker);
    await user.type(picker, "2026-12-30");

    expect(screen.getByRole("button", { name: "Date: Yesterday" })).toBeVisible();
    await user.clear(picker);
    await user.type(picker, "2026-12-05");
    expect(screen.getByRole("button", { name: "Date: Dec 5" })).toBeVisible();
    await user.click(submit());

    await waitFor(() => expect(api.wallet.createEntry).toHaveBeenCalled());
    expect(vi.mocked(api.wallet.createEntry).mock.calls[0]![0].date).toEqual(
      new Date("2026-12-05T00:00:00.000Z"),
    );
  });

  it("keeps the last day when the date is emptied", async () => {
    const { user } = await renderSheet("/wallet?add=1");
    await user.click(screen.getByRole("button", { name: "Date: Today" }));
    await user.clear(screen.getByLabelText("Date"));

    expect(screen.getByRole("button", { name: "Date: Today" })).toBeVisible();
  });

  it("takes a category, a currency and a note", async () => {
    const { user } = await renderSheet("/wallet?add=1");
    await type(user);
    await user.click(screen.getByRole("button", { name: "Category Other expense" }));
    await user.click(
      within(screen.getByRole("group", { name: "Category" })).getByRole("button", { name: "Food" }),
    );
    expect(screen.getByRole("button", { name: "Category Food" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "In soles" }));
    await user.click(screen.getByRole("button", { name: "Dollars" }));
    expect(screen.getByRole("button", { name: "In dollars" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByLabelText("Note (optional)"), "Con propina");
    await user.click(submit());

    await waitFor(() => expect(api.wallet.createEntry).toHaveBeenCalled());
    expect(api.wallet.createEntry).toHaveBeenCalledWith(
      expect.objectContaining({ category: "food", currency: "USD", note: "Con propina" }),
    );
  });

  it("is not ready without a description or an amount", async () => {
    const { user } = await renderSheet("/wallet?add=1");
    expect(submit()).toBeDisabled();
    await user.type(amountField(), "12");
    expect(submit()).toBeDisabled();
    await user.type(what(), "Pan");
    expect(submit()).toBeEnabled();
  });
});

describe("<AddSheet /> — income", () => {
  it("goes only to My wallet, without the places to choose", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await loaded();

    await user.click(income());

    expect(screen.getByLabelText("How much came in?")).toBeVisible();
    expect(screen.queryByRole("group", { name: "Where does it go?" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Split" })).not.toBeInTheDocument();
    expect(screen.getByText("Goes to My wallet. Only you see it.")).toBeVisible();

    await user.click(tab("Type", "Expense"));
    expect(await chip("Viaje a Cusco")).toHaveAttribute("aria-pressed", "true");
    expect(await loaded()).toBeVisible();
  });

  it("sends an income entry and shows the wallet", async () => {
    const { user, router } = await renderSheet("/groups/g-1?add=1");
    await user.click(income());
    await type(user, "3500", "Proyecto web");
    await user.click(screen.getByRole("button", { name: "Category Other income" }));
    await user.click(screen.getByRole("button", { name: "Freelance" }));
    await user.click(submit());

    await waitFor(() => expect(at(router)).toBe("/wallet"));
    expect(api.wallet.createEntry).toHaveBeenCalledWith({
      type: "income",
      amount: 350000,
      currency: "PEN",
      category: "freelance",
      description: "Proyecto web",
      date: new Date("2026-12-31T00:00:00.000Z"),
      note: undefined,
    });
    expect(api.wallet.createBill).not.toHaveBeenCalled();
  });

  it("cannot repeat, and says so", async () => {
    const { user } = await renderSheet("/wallet?tab=recurring&add=repeat");
    expect(repeat("Every month")).toHaveAttribute("aria-selected", "true");

    await user.click(income());

    expect(repeat("No")).toHaveAttribute("aria-selected", "true");
    expect(repeat("Every month")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Income can't repeat.")).toBeVisible();
    await type(user);
    await user.click(submit());

    await waitFor(() => expect(api.wallet.createEntry).toHaveBeenCalled());
    expect(api.wallet.createBill).not.toHaveBeenCalled();
  });
});

describe("<AddSheet /> — a repeating wallet expense", () => {
  it("offers no or every month, on days 1 to 31", async () => {
    const { user } = await renderSheet("/wallet?add=1");
    expect(repeat("No")).toHaveAttribute("aria-selected", "true");
    expect(
      within(screen.getByRole("tablist", { name: "Does it repeat?" })).getAllByRole("tab"),
    ).toHaveLength(2);
    expect(screen.queryByRole("combobox", { name: "Day of the month" })).not.toBeInTheDocument();

    await user.click(repeat("Every month"));

    expect(dayOfMonth()).toHaveValue("31");
    expect(daysOffered()).toHaveLength(31);
    expect(daysOffered()[0]).toHaveValue("1");
    // A bill has no date or note of its own.
    expect(screen.queryByRole("button", { name: /^Date:/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a note" })).not.toBeInTheDocument();
    expect(
      screen.getByText("It shows up in My wallet as pending every month. Only you see it."),
    ).toBeVisible();
  });

  it("says where a day past the 28th falls in shorter months", async () => {
    const { user } = await renderSheet("/wallet?add=1");
    const shortMonths = () => screen.queryByText("In shorter months it falls on the last day.");
    expect(shortMonths()).not.toBeInTheDocument();

    await user.click(repeat("Every month"));
    expect(shortMonths()).toBeVisible();
    await user.selectOptions(dayOfMonth(), "28");
    expect(shortMonths()).not.toBeInTheDocument();
    await user.selectOptions(dayOfMonth(), "29");
    expect(shortMonths()).toBeVisible();
  });

  it("creates a bill", async () => {
    const { user, router } = await renderSheet("/wallet?add=1");
    await type(user);
    await user.click(repeat("Every month"));
    await user.selectOptions(dayOfMonth(), "3");
    await user.click(submit());

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(api.wallet.createBill).toHaveBeenCalledTimes(1);
    expect(api.wallet.createBill).toHaveBeenCalledWith({
      name: "Internet",
      amount: 8450,
      currency: "PEN",
      category: "expense_other",
      dueDayOfMonth: 3,
      active: true,
    });
    expect(api.wallet.createEntry).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Recurring bill added");
    expect(at(router)).toBe("/wallet");
    // The month lists a new bill too, so it stays where it was added.
    expect(router.state.location.search).not.toHaveProperty("tab");
    expect(track).not.toHaveBeenCalled();
  });

  it("opens ready for a bill from the bills screen", async () => {
    const { user, router } = await renderSheet("/wallet?tab=recurring&add=repeat");
    expect(await chip("My wallet")).toHaveAttribute("aria-pressed", "true");
    expect(repeat("Every month")).toHaveAttribute("aria-selected", "true");
    await type(user);
    await user.click(submit());

    await waitFor(() => expect(api.wallet.createBill).toHaveBeenCalled());
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: "recurring" }));
    expect(at(router)).toBe("/wallet");
  });

  it("shows the bills after saving one from elsewhere", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue(ok([]) as never);
    const { user, router } = await renderSheet("/groups?add=1");
    await chip("My wallet");
    await type(user);
    await user.click(repeat("Every month"));
    await user.click(submit());

    await waitFor(() => expect(at(router)).toBe("/wallet"));
    expect(router.state.location.search).toEqual({ tab: "recurring" });
  });
});

const addedFrom = (date: string) =>
  `The first one, for ${date}, and the ones after it are added automatically.`;

describe("<AddSheet /> — a repeating group expense", () => {
  it("offers every week and every month to an admin, and says when the first one is added", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await loaded();
    expect(repeat("No")).toHaveAttribute("aria-selected", "true");
    expect(repeat("Every week")).not.toHaveAttribute("aria-disabled", "true");

    await user.click(repeat("Every month"));

    // The 31st is past what the server takes.
    expect(dayOfMonth()).toHaveValue("28");
    expect(daysOffered()).toHaveLength(28);
    expect(screen.getByRole("button", { name: "Starts today" })).toBeVisible();
    // It starts on December 31, so the first 28th is the one in January.
    expect(screen.getByText(addedFrom("Jan 28, 2027"))).toBeVisible();
    await user.selectOptions(dayOfMonth(), "5");
    expect(screen.getByText(addedFrom("Jan 5, 2027"))).toBeVisible();

    await user.click(repeat("Every week"));
    expect(screen.queryByRole("combobox", { name: "Day of the month" })).not.toBeInTheDocument();
    // A weekly one counts from the day it starts.
    expect(screen.getByText(addedFrom("Dec 31"))).toBeVisible();
  });

  it("creates a monthly item split equally among everyone", async () => {
    const { user, router } = await renderSheet("/groups/g-1?add=repeat");
    await loaded();
    expect(repeat("Every month")).toHaveAttribute("aria-selected", "true");
    await type(user, "90");
    await user.selectOptions(dayOfMonth(), "5");
    await user.click(submit());

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(api.recurring.createRecurringConfig).toHaveBeenCalledTimes(1);
    expect(api.recurring.createRecurringConfig).toHaveBeenCalledWith({
      groupId: "g-1",
      name: "Internet",
      amount: 9000,
      frequency: "monthly",
      billingDay: 5,
      splitMode: "equal",
      payerId: "me",
      startDate: "2026-12-31",
    });
    expect(vi.mocked(track).mock.calls).toEqual([["recurring_config_created"]]);
    expect(toast.success).toHaveBeenCalledWith("Recurring payment created");
    expect(api.groups.createExpense).not.toHaveBeenCalled();
    expect(at(router)).toBe("/groups/g-1");
  });

  it("brings the wallet up to date, which shows my share of it", async () => {
    const { user, queryClient } = await renderSheet("/groups/g-1?add=repeat");
    const shares = ["wallet", "getGroupRecurring"];
    queryClient.setQueryData(shares, ok([]));
    await loaded();
    await type(user, "90");
    await user.click(submit());

    await waitFor(() => expect(queryClient.getQueryState(shares)?.isInvalidated).toBe(true));
  });

  it("sends 28 for a later day chosen in the wallet, which keeps it", async () => {
    const { user } = await renderSheet("/wallet?add=repeat");
    await type(user, "90");
    await user.selectOptions(dayOfMonth(), "30");
    await user.selectOptions(dayOfMonth(), "31");

    await user.click(await chip("Viaje a Cusco"));
    await loaded();
    expect(dayOfMonth()).toHaveValue("28");
    await user.click(await chip("My wallet"));
    expect(dayOfMonth()).toHaveValue("31");
    await user.click(await chip("Viaje a Cusco"));
    await user.click(submit());

    await waitFor(() => expect(api.recurring.createRecurringConfig).toHaveBeenCalled());
    expect(api.recurring.createRecurringConfig).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: "g-1", billingDay: 28 }),
    );
  });

  it("creates a weekly item billed on the start date's day", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await loaded();
    await type(user, "90");
    await user.click(repeat("Every week"));
    await user.click(screen.getByRole("button", { name: "Starts today" }));
    const picker = screen.getByLabelText("Start date");
    await user.clear(picker);
    await user.type(picker, "2027-01-06");
    expect(screen.getByRole("button", { name: "Starts Jan 6, 2027" })).toBeVisible();
    await user.click(submit());

    await waitFor(() => expect(api.recurring.createRecurringConfig).toHaveBeenCalled());
    expect(api.recurring.createRecurringConfig).toHaveBeenCalledWith(
      expect.objectContaining({ frequency: "weekly", billingDay: 6, startDate: "2027-01-06" }),
    );
  });

  it("sends who takes part and who pays", async () => {
    const { user } = await renderSheet("/groups/g-1?add=repeat");
    const split = within(await loaded());
    await type(user, "90");
    await user.click(screen.getByRole("button", { name: "You paid" }));
    await user.click(
      within(screen.getByRole("group", { name: "Who paid?" })).getByRole("button", {
        name: "Diego",
      }),
    );
    await user.click(split.getByRole("checkbox", { name: /^Bruno/ }));
    await user.click(submit());

    await waitFor(() => expect(api.recurring.createRecurringConfig).toHaveBeenCalled());
    expect(api.recurring.createRecurringConfig).toHaveBeenCalledWith(
      expect.objectContaining({ splitMode: "equal", payerId: "diego", memberIds: ["me", "diego"] }),
    );
  });

  it("sends the shares of a split by amount", async () => {
    const { user } = await renderSheet("/groups/g-1?add=repeat");
    await loaded();
    await type(user, "90");
    await user.click(screen.getByTestId("split-mode"));
    await user.click(screen.getByTestId("split-mode-amounts"));
    const inputs = screen.getAllByTestId("split-amount");
    for (const [index, value] of ["50", "40", ""].entries()) {
      await user.clear(inputs[index]!);
      if (value) await user.type(inputs[index]!, value);
    }
    await user.click(submit());

    await waitFor(() => expect(api.recurring.createRecurringConfig).toHaveBeenCalled());
    expect(api.recurring.createRecurringConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        splitMode: "custom",
        customSplits: JSON.stringify({ me: 5000, bruno: 4000 }),
        memberIds: ["me", "bruno"],
      }),
    );
  });

  it("holds back a split that does not add up", async () => {
    const { user } = await renderSheet("/groups/g-1?add=repeat");
    await loaded();
    await type(user, "90");
    await user.click(screen.getByTestId("split-mode"));
    await user.click(screen.getByTestId("split-mode-amounts"));
    await user.clear(screen.getAllByTestId("split-amount")[0]!);
    await user.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The amounts must add up to the total",
    );
    expect(api.recurring.createRecurringConfig).not.toHaveBeenCalled();
  });

  it("is off for someone who is not an admin, and says why", async () => {
    const { user } = await renderSheet("/groups/g-2?add=repeat");
    await loaded();

    expect(repeat("No")).toHaveAttribute("aria-selected", "true");
    expect(repeat("Every week")).toHaveAttribute("aria-disabled", "true");
    expect(repeat("Every month")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Only the group's admins can add repeating expenses.")).toBeVisible();

    await type(user, "90");
    await user.click(submit());
    await waitFor(() => expect(api.groups.createExpense).toHaveBeenCalled());
    expect(api.recurring.createRecurringConfig).not.toHaveBeenCalled();
  });

  it("is off with several payers, and says why", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await loaded();
    await user.click(screen.getByRole("button", { name: "You paid" }));
    await user.click(screen.getByRole("button", { name: "Several people paid" }));

    expect(repeat("Every month")).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText("A repeating expense has one payer. Choose one person to make it repeat."),
    ).toBeVisible();
  });

  it("does not offer several payers while it repeats", async () => {
    const { user } = await renderSheet("/groups/g-1?add=repeat");
    await loaded();
    await user.click(screen.getByRole("button", { name: "You paid" }));

    expect(screen.getByRole("button", { name: "Several people paid" })).toBeDisabled();
    expect(screen.getByText("A repeating expense has one payer.")).toBeVisible();
  });

  it("goes back to a one-off expense with the same payload as before", async () => {
    const { user } = await renderSheet("/groups/g-1?add=repeat");
    await loaded();
    await type(user, "90", "Taxi");
    await user.click(repeat("No"));
    await user.click(submit());

    await waitFor(() => expect(api.groups.createExpense).toHaveBeenCalled());
    expect(api.groups.createExpense).toHaveBeenCalledWith({
      groupId: "g-1",
      description: "Taxi",
      amount: 9000,
      splitType: "even",
      payers: [{ memberId: "me", amount: 9000 }],
      splits: [
        { memberId: "me", amount: 3000 },
        { memberId: "bruno", amount: 3000 },
        { memberId: "diego", amount: 3000 },
      ],
    });
    expect(vi.mocked(track).mock.calls).toEqual([
      ["expense_created", { splitMode: "even", payerCount: 1, splitMemberCount: 3 }],
    ]);
  });

  it("opens the group it was added to from another screen", async () => {
    const { user, router } = await renderSheet("/wallet?add=1");
    await user.click(await chip("Viaje a Cusco"));
    await loaded();
    await type(user, "90");
    await user.click(repeat("Every month"));
    await user.click(submit());

    await waitFor(() => expect(at(router)).toBe("/groups/g-1"));
  });
});

describe("<AddSheet /> — when the address changes under it", () => {
  it("starts over on the repeat the new address asks for", async () => {
    const { router } = await renderSheet("/groups/g-1?add=1");
    await loaded();

    await act(() =>
      router.navigate({
        to: "/groups/$groupId",
        params: { groupId: "g-1" },
        search: { add: "repeat" } as never,
      }),
    );

    await waitFor(() => expect(repeat("Every month")).toHaveAttribute("aria-selected", "true"));
    await act(() =>
      router.navigate({
        to: "/groups/$groupId",
        params: { groupId: "g-1" },
        search: { add: 1 } as never,
      }),
    );
    await waitFor(() => expect(repeat("No")).toHaveAttribute("aria-selected", "true"));
  });

  it("starts over on the new group, not on what was chosen over the last one", async () => {
    const { user, router } = await renderSheet("/groups/g-1?add=1");
    await loaded();
    await user.click(await chip("My wallet"));

    await act(() =>
      router.navigate({
        to: "/groups/$groupId",
        params: { groupId: "g-2" },
        search: { add: 1 } as never,
      }),
    );

    await waitFor(async () =>
      expect(await chip("Depa Jesús María")).toHaveAttribute("aria-pressed", "true"),
    );
    expect(await chip("My wallet")).toHaveAttribute("aria-pressed", "false");
  });
});

describe("useAddSheet().finish", () => {
  function MonthFinisher() {
    const sheet = useAddSheet();
    return (
      <button type="button" onClick={() => sheet.finish({ screen: "wallet", month: "2026-11" })}>
        finish
      </button>
    );
  }

  it("leaves the recurring tab for the month that was saved to", async () => {
    const { router } = await renderInRouter(<MonthFinisher />, "/wallet?tab=recurring&add=1");

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "finish" })));

    await waitFor(() => expect(router.state.location.search).toEqual({ month: "2026-11" }));
    expect(at(router)).toBe("/wallet");
  });

  function Finisher() {
    const sheet = useAddSheet();
    return (
      <button type="button" onClick={() => sheet.finish({ screen: "wallet" })}>
        finish
      </button>
    );
  }

  it.each([
    {
      path: "/groups?add=1",
      ends: "/wallet",
      does: "shows what was saved while the sheet is open",
    },
    { path: "/groups", ends: "/groups", does: "leaves the screen alone once the sheet is closed" },
  ])("$does", async ({ path, ends }) => {
    const { router } = await renderInRouter(<Finisher />, path);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "finish" })));

    await waitFor(() => expect(at(router)).toBe(ends));
    expect(router.state.location.search).toEqual({});
  });
});

describe("<AddSheet /> — saving from the recurring tab", () => {
  const recurring = "/wallet?tab=recurring";

  /** Opened from the screen, so there is an entry to go back to. */
  async function openFromTheTab() {
    const view = await renderInRouter(<Opener />, recurring);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "open" }));
    await screen.findByRole("dialog", { name: "Add" });
    return { ...view, user };
  }

  function Opener() {
    const sheet = useAddSheet();
    return (
      <>
        <button type="button" onClick={sheet.show}>
          open
        </button>
        <AddSheet />
      </>
    );
  }

  const back = async (router: Router) => {
    await act(async () => router.history.back());
  };

  it.each(["expense", "income"])("shows the month that lists a saved %s", async (kind) => {
    const { user, router } = await openFromTheTab();
    if (kind === "income") await user.click(income());
    await type(user);
    await user.click(submit());

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(at(router)).toBe("/wallet");
    expect(api.wallet.createEntry).toHaveBeenCalledTimes(1);

    // The month took the sheet's place: one Back is the tab, without the sheet.
    await back(router);
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: "recurring" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does the same for a sheet opened by its address", async () => {
    const { user, router } = await renderSheet(`${recurring}&add=1`);
    await type(user);
    await user.click(submit());

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(at(router)).toBe("/wallet");
    expect(router.history.length).toBe(1);
  });

  it("stays on the tab a bill was saved from", async () => {
    const { user, router } = await openFromTheTab();
    await type(user);
    await user.click(repeat("Every month"));
    await user.click(submit());

    await waitFor(() => expect(router.state.location.search).toEqual({ tab: "recurring" }));
    expect(api.wallet.createBill).toHaveBeenCalledTimes(1);
  });
});

describe("<AddSheet /> — when saving fails", () => {
  it.each([
    {
      name: "an entry",
      path: "/wallet?add=1",
      call: () => api.wallet.createEntry,
      message: "Failed to add entry",
      context: { source: "wallet:createEntry" },
    },
    {
      name: "a bill",
      path: "/wallet?add=repeat",
      call: () => api.wallet.createBill,
      message: "Could not add the recurring bill",
      context: { source: "wallet:createBill" },
    },
    {
      name: "a recurring item",
      path: "/groups/g-1?add=repeat",
      call: () => api.recurring.createRecurringConfig,
      message: "Failed to create",
      context: { source: "create_recurring_config", groupId: "g-1" },
    },
  ])("keeps $name in the sheet and reports it once", async ({ path, call, message, context }) => {
    vi.mocked(call()).mockResolvedValue({
      data: null,
      error: { message: "nope" },
    } as never);
    const { user, router } = await renderSheet(path);
    if (path.startsWith("/groups")) await loaded();
    await type(user);
    await user.click(submit());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), context);
    expect(what()).toHaveValue("Internet");
    expect(router.state.location.search).toHaveProperty("add");
    expect(track).not.toHaveBeenCalled();
  });

  it("does not save twice, nor move the screen once the sheet is gone", async () => {
    let answer: (value: unknown) => void = () => {};
    vi.mocked(api.wallet.createEntry).mockReturnValue(
      new Promise((resolve) => (answer = resolve)) as never,
    );
    vi.mocked(api.groups.listGroups).mockResolvedValue(ok([]) as never);
    const { user, router } = await renderSheet("/groups?add=1");
    await chip("My wallet");
    await type(user);
    await user.click(submit());

    const saving = await screen.findByRole("button", { name: "Saving..." });
    expect(saving).toBeDisabled();
    // A form can be submitted while its button is off, as by a script or an extension.
    await act(async () => {
      fireEvent.submit(saving.closest("form")!);
    });
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    await act(async () => answer(ok({ id: "l1" })));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Entry added"));
    expect(api.wallet.createEntry).toHaveBeenCalledTimes(1);
    expect(at(router)).toBe("/groups");
  });
});
