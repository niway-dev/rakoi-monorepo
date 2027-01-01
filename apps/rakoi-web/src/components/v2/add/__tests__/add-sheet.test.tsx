import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { ExpenseRow, GroupDetailResult } from "@rakoi/api-contract";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      listGroups: vi.fn(),
      getGroupDetail: vi.fn(),
      getBalances: vi.fn(),
      createExpense: vi.fn(),
      updateExpense: vi.fn(),
      deleteExpense: vi.fn(),
      addOfflineMember: vi.fn(),
    },
  },
  orpc: {},
}));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));
vi.mock("@rakoi/web-ui/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui/v2")>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { toast } from "@rakoi/web-ui/v2";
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

/** In the order the API happens to return them, which is none in particular. */
function detail(groupId = "g-1", name = "Viaje a Cusco", currencyCode = "PEN"): GroupDetailResult {
  return {
    group: {
      id: groupId,
      name,
      description: null,
      currencyCode,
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
      role: "member",
      isOffline: false,
      balance: 0,
    })),
    currentMemberId: "me",
  };
}

const part = (memberId: string, amount: number) => ({
  memberId,
  displayName: NAMES[memberId]!,
  amount,
});

const dinner: ExpenseRow = {
  id: "e1",
  description: "Cena en San Blas",
  amount: 9000,
  splitType: "even",
  currencyCode: "PEN",
  createdAt: "2026-12-30T17:00:00.000Z",
  paidBy: [part("diego", 9000)],
  splits: ["diego", "me", "bruno"].map((id) => ({ ...part(id, 3000), extraAmount: 0 })),
};

const balances = (expenses: ExpenseRow[] = [dinner]) => ({
  data: { memberBreakdown: [], simplifiedDebts: [], expenses, settlements: [], payments: [] },
  error: null,
});

const cusco = groupSummary({ id: "g-1", name: "Viaje a Cusco" });
const flat = groupSummary({ id: "g-2", name: "Depa Jesús María" });

const ok = <T,>(data: T) => ({ data, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.groups.listGroups).mockResolvedValue(ok([cusco, flat]) as never);
  vi.mocked(api.groups.getGroupDetail).mockImplementation((async ({
    groupId,
  }: {
    groupId: string;
  }) => ok(groupId === "g-2" ? detail("g-2", flat.name) : detail())) as never);
  vi.mocked(api.groups.getBalances).mockResolvedValue(balances() as never);
  vi.mocked(api.groups.createExpense).mockResolvedValue(ok({ id: "new" }) as never);
  vi.mocked(api.groups.updateExpense).mockResolvedValue(ok({ id: "e1" }) as never);
  vi.mocked(api.groups.deleteExpense).mockResolvedValue(ok({ deleted: true }) as never);
  vi.mocked(api.groups.addOfflineMember).mockResolvedValue(ok({ memberId: "ana" }) as never);
});

function Opener() {
  const sheet = useAddSheet();
  return (
    <button type="button" onClick={sheet.show}>
      open sheet
    </button>
  );
}

async function renderSheet(path: string) {
  const view = await renderInRouter(
    <>
      <Opener />
      <AddSheet />
    </>,
    path,
  );
  return { ...view, user: userEvent.setup() };
}

type Router = Awaited<ReturnType<typeof renderSheet>>["router"];
const at = (router: Router) => ({
  path: router.state.location.pathname,
  search: router.state.location.search as Record<string, unknown>,
});

const dialog = (name = "Add") => screen.findByRole("dialog", { name });
const chip = (name: string) => screen.findByRole("button", { name });
const rows = async () => within(await screen.findByRole("list", { name: "Split" }));
const submit = () => screen.getByTestId("expense-submit");

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("list", { name: "Split" });
  await user.type(screen.getByTestId("expense-amount"), "90");
  await user.type(screen.getByTestId("expense-description"), "Taxi");
}

const taxi = {
  description: "Taxi",
  amount: 9000,
  splitType: "even",
  payers: [{ memberId: "me", amount: 9000 }],
  splits: [
    { memberId: "me", amount: 3000 },
    { memberId: "bruno", amount: 3000 },
    { memberId: "diego", amount: 3000 },
  ],
};

describe("<AddSheet /> — opening", () => {
  it("stays closed until the address asks for it", async () => {
    await renderSheet("/groups/g-1");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.groups.getGroupDetail).not.toHaveBeenCalled();
  });

  it("opens on ?add=1 with the group on screen already picked", async () => {
    await renderSheet("/groups/g-2?add=1");
    await dialog();

    expect(await chip("Depa Jesús María")).toHaveAttribute("aria-pressed", "true");
    expect(await chip("Viaje a Cusco")).toHaveAttribute("aria-pressed", "false");
    expect(api.groups.getGroupDetail).toHaveBeenCalledWith({ groupId: "g-2" });
  });

  it("lists the members you first, then by name, whatever order they arrive in", async () => {
    await renderSheet("/groups/g-1?add=1");

    const names = (await rows())
      .getAllByRole("listitem")
      .map((li) => li.getAttribute("aria-label"));
    expect(names).toEqual(["You", "Bruno", "Diego"]);
  });

  it("asks which group when opened from a screen that is not one", async () => {
    const { user } = await renderSheet("/wallet?add=1");
    await dialog();

    expect(await screen.findByText("Pick a group to split this expense.")).toBeVisible();
    expect(await chip("Viaje a Cusco")).toHaveAttribute("aria-pressed", "false");
    expect(submit()).toBeDisabled();
    expect(api.groups.getGroupDetail).not.toHaveBeenCalled();

    await user.click(await chip("Depa Jesús María"));

    await rows();
    expect(api.groups.getGroupDetail).toHaveBeenCalledWith({ groupId: "g-2" });
  });

  it("picks the only group there is", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue(ok([flat]) as never);
    await renderSheet("/wallet?add=1");

    await rows();
    expect(await chip("Depa Jesús María")).toHaveAttribute("aria-pressed", "true");
  });

  it("leaves archived groups out", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue(
      ok([cusco, { ...flat, archivedAt: "2026-01-01T00:00:00.000Z" }]) as never,
    );
    await renderSheet("/wallet?add=1");

    await chip("Viaje a Cusco");
    expect(screen.queryByRole("button", { name: "Depa Jesús María" })).not.toBeInTheDocument();
  });

  it("says so when the groups cannot be loaded, and tries again", async () => {
    vi.mocked(api.groups.listGroups).mockRejectedValueOnce(new Error("offline"));
    const { user } = await renderSheet("/wallet?add=1");

    expect(await screen.findByText("Failed to load your groups.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await chip("Viaje a Cusco")).toBeVisible();
  });

  it("says so when the group cannot be loaded, and tries again", async () => {
    vi.mocked(api.groups.getGroupDetail).mockResolvedValueOnce({
      data: null,
      error: { message: "Not a member" },
    } as never);
    const { user } = await renderSheet("/groups/g-1?add=1");

    expect(await screen.findByText("Failed to load the group.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    await rows();
  });
});

describe("<AddSheet /> — closing", () => {
  it("replaces the address when a link opened it", async () => {
    const { user, router } = await renderSheet("/groups/g-1?add=1&view=person");
    await dialog();

    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(at(router).search).toEqual({ view: "person" });
    expect(router.history.length).toBe(1);
  });

  it("goes back when it was opened from the screen, so Back needs no extra press", async () => {
    const { user, router } = await renderSheet("/wallet");
    await act(() => router.navigate({ to: "/groups/$groupId", params: { groupId: "g-1" } }));

    await user.click(screen.getByRole("button", { name: "open sheet" }));
    await dialog();
    expect(at(router).search).toEqual({ add: 1 });

    await user.keyboard("{Escape}");
    await waitFor(() => expect(at(router)).toEqual({ path: "/groups/g-1", search: {} }));
    act(() => router.history.back());

    await waitFor(() => expect(at(router).path).toBe("/wallet"));
  });

  it("takes the place of the other sheets", async () => {
    const { user, router } = await renderSheet("/groups/g-1?panel=people&friends=list");

    await user.click(screen.getByRole("button", { name: "open sheet" }));

    await waitFor(() => expect(at(router).search).toEqual({ add: 1 }));
  });
});

describe("<AddSheet /> — a press outside", () => {
  const outside = () => document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]')!;
  const stillOpen = async () => {
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByRole("dialog", { name: /Add|Edit expense/ })).toBeInTheDocument();
  };
  const gone = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  it("closes a form nothing was typed into", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await rows();

    await user.click(outside());

    await gone();
  });

  it.each([
    ["an amount", "expense-amount"],
    ["a description", "expense-description"],
  ])("keeps a form with %s, which Close still discards", async (_what, field) => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await rows();
    await user.type(screen.getByTestId(field), "9");

    await user.click(outside());
    await stillOpen();
    expect(screen.getByTestId(field)).toHaveValue("9");

    await user.click(screen.getByRole("button", { name: "Close" }));
    await gone();
  });

  it("keeps a form where the split was changed", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await user.click((await rows()).getAllByRole("checkbox")[1]!);

    await user.click(outside());

    await stillOpen();
  });

  it("keeps a name typed for someone new", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await rows();
    await user.click(screen.getByRole("button", { name: "Add someone without an account" }));
    await user.type(screen.getByTestId("add-sheet-person-name"), "Ana");

    await user.click(outside());

    await stillOpen();
  });

  it("closes an expense opened and left as it was, and keeps an edited one", async () => {
    const { user } = await renderSheet("/groups/g-1?edit=e1");
    await user.type(await screen.findByTestId("expense-description"), "!");

    await user.click(outside());
    await stillOpen();

    await user.type(screen.getByTestId("expense-description"), "{Backspace}");
    await user.click(outside());
    await gone();
  });

  it("closes a new form again after one with input was closed", async () => {
    const { user } = await renderSheet("/groups/g-1");
    await user.click(screen.getByRole("button", { name: "open sheet" }));
    await user.type(await screen.findByTestId("expense-description"), "Taxi");
    await user.keyboard("{Escape}");
    await gone();

    await user.click(screen.getByRole("button", { name: "open sheet" }));
    await rows();
    await user.click(outside());

    await gone();
  });
});

describe("<AddSheet /> — adding", () => {
  it("saves the expense, tracks it, refreshes and closes", async () => {
    const { user, router, queryClient } = await renderSheet("/groups/g-1?add=1");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await fill(user);

    await user.click(submit());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.groups.createExpense).toHaveBeenCalledTimes(1);
    expect(api.groups.createExpense).toHaveBeenCalledWith({ groupId: "g-1", ...taxi });
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("expense_created", {
      splitMode: "even",
      payerCount: 1,
      splitMemberCount: 3,
    });
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual(
      expect.arrayContaining([["group-detail"], ["group-balances"], ["groups"]]),
    );
    expect(toast.success).toHaveBeenCalledWith("Expense added");
    expect(at(router)).toEqual({ path: "/groups/g-1", search: {} });
  });

  it("goes to the group it saved to", async () => {
    const { user, router } = await renderSheet("/wallet?add=1");
    await user.click(await chip("Depa Jesús María"));
    await fill(user);

    await user.click(submit());

    await waitFor(() => expect(at(router).path).toBe("/groups/g-2"));
    expect(at(router).search).toEqual({});
    expect(api.groups.createExpense).toHaveBeenCalledWith({ groupId: "g-2", ...taxi });
    expect(router.history.length).toBe(1);
  });

  it("keeps what was typed and reports a refusal", async () => {
    vi.mocked(api.groups.createExpense).mockResolvedValue({
      data: null,
      error: { message: "Invalid splits" },
    } as never);
    const { user, router } = await renderSheet("/groups/g-1?add=1");
    await fill(user);

    await user.click(submit());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed to add expense"));
    expect(captureException).toHaveBeenCalledWith(new Error("Invalid splits"), {
      source: "create_expense",
      groupId: "g-1",
    });
    expect(track).not.toHaveBeenCalled();
    expect(at(router).search).toEqual({ add: 1 });
    expect(screen.getByTestId("expense-description")).toHaveValue("Taxi");
    expect(submit()).toBeEnabled();
  });

  // In a browser the sheet stays mounted while it slides away, and a save that
  // ends then still reports back to it.
  it("does not move the screen when it was closed before the save ended", async () => {
    const slide = { finished: new Promise<never>(() => {}) };
    Element.prototype.getAnimations = () => [slide as unknown as Animation];
    onTestFinished(() => {
      delete (Element.prototype as Partial<Element>).getAnimations;
    });
    let finish = (_value: unknown) => {};
    vi.mocked(api.groups.createExpense).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }) as never,
    );
    const { user, router } = await renderSheet("/wallet?add=1");
    await user.click(await chip("Depa Jesús María"));
    await fill(user);
    await user.click(submit());

    await user.keyboard("{Escape}");
    await waitFor(() => expect(at(router).search).toEqual({}));
    expect(screen.getByTestId("expense-submit")).toBeInTheDocument();
    finish(ok({ id: "new" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Expense added"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(at(router).path).toBe("/wallet");
  });

  // Someone added elsewhere a moment ago: the cached group does not have them yet.
  it("waits for the refresh on its way before splitting", async () => {
    let finish = () => {};
    vi.mocked(api.groups.getGroupDetail).mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve(ok(detail()));
      }) as never,
    );
    const { user, queryClient } = await renderSheet("/groups/g-1");
    const stale = detail();
    queryClient.setQueryData(
      ["group-detail", "g-1"],
      ok({ ...stale, members: [stale.members[1]!] }),
    );
    await queryClient.invalidateQueries({ queryKey: ["group-detail"] });
    await user.click(screen.getByRole("button", { name: "open sheet" }));

    await user.type(await screen.findByTestId("expense-amount"), "90");
    await user.type(screen.getByTestId("expense-description"), "Taxi");
    expect(submit()).toBeDisabled();

    finish();
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());

    await waitFor(() =>
      expect(api.groups.createExpense).toHaveBeenCalledWith({ groupId: "g-1", ...taxi }),
    );
  });

  it("adds someone without an account and fetches the members again", async () => {
    const { user } = await renderSheet("/groups/g-1?add=1");
    await rows();
    const before = vi.mocked(api.groups.getGroupDetail).mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Add someone without an account" }));
    await user.type(screen.getByTestId("add-sheet-person-name"), "Ana");
    await user.click(screen.getByTestId("add-sheet-person-submit"));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Ana added"));
    expect(api.groups.addOfflineMember).toHaveBeenCalledWith({
      groupId: "g-1",
      displayName: "Ana",
    });
    expect(vi.mocked(api.groups.getGroupDetail).mock.calls.length).toBeGreaterThan(before);
  });

  it("reports a person who could not be added and keeps the name", async () => {
    vi.mocked(api.groups.addOfflineMember).mockResolvedValue({
      data: null,
      error: { message: "Nope" },
    } as never);
    const { user } = await renderSheet("/groups/g-1?add=1");
    await rows();

    await user.click(screen.getByRole("button", { name: "Add someone without an account" }));
    await user.type(screen.getByTestId("add-sheet-person-name"), "Ana");
    await user.click(screen.getByTestId("add-sheet-person-submit"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't add them"));
    expect(captureException).toHaveBeenCalledWith(new Error("Nope"), {
      source: "add_offline_member",
      groupId: "g-1",
    });
    expect(screen.getByTestId("add-sheet-person-name")).toHaveValue("Ana");
  });
});

describe("<AddSheet /> — editing", () => {
  it("fills the form with the expense and saves it unchanged", async () => {
    const { user, router } = await renderSheet("/groups/g-1?edit=e1");
    await dialog("Edit expense");

    expect(await screen.findByTestId("expense-description")).toHaveValue("Cena en San Blas");
    expect(screen.getByTestId("expense-amount")).toHaveValue("90.00");
    expect(await chip("Viaje a Cusco")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Depa Jesús María" })).not.toBeInTheDocument();

    await user.click(submit());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.groups.updateExpense).toHaveBeenCalledTimes(1);
    expect(api.groups.updateExpense).toHaveBeenCalledWith({
      groupId: "g-1",
      expenseId: "e1",
      description: "Cena en San Blas",
      amount: 9000,
      splitType: "even",
      payers: [{ memberId: "diego", amount: 9000 }],
      splits: taxi.splits,
    });
    expect(api.groups.createExpense).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Expense updated");
    expect(at(router).search).toEqual({});
  });

  it("uses the currency the expense was saved in", async () => {
    vi.mocked(api.groups.getBalances).mockResolvedValue(
      balances([{ ...dinner, currencyCode: "JPY" }]) as never,
    );
    await renderSheet("/groups/g-1?edit=e1");

    expect(await screen.findByTestId("expense-amount")).toHaveValue("9,000");
  });

  it("reports a failed save", async () => {
    vi.mocked(api.groups.updateExpense).mockRejectedValue(new Error("offline"));
    const { user } = await renderSheet("/groups/g-1?edit=e1");
    await screen.findByTestId("expense-description");

    await user.click(submit());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed to update expense"));
    expect(captureException).toHaveBeenCalledWith(new Error("offline"), {
      source: "update_expense",
      groupId: "g-1",
      expenseId: "e1",
    });
    expect(await dialog("Edit expense")).toBeVisible();
  });

  it("deletes after asking", async () => {
    const { user, router } = await renderSheet("/groups/g-1?edit=e1");

    await user.click(await screen.findByTestId("expense-delete-trigger"));
    expect(api.groups.deleteExpense).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("expense-delete-confirm"));

    await waitFor(() => expect(at(router).search).toEqual({}));
    expect(api.groups.deleteExpense).toHaveBeenCalledWith({ expenseId: "e1", groupId: "g-1" });
    expect(toast.success).toHaveBeenCalledWith("Expense deleted");
  });

  it("cannot be backed out of while the delete is on its way", async () => {
    let finish = (_value: unknown) => {};
    vi.mocked(api.groups.deleteExpense).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }) as never,
    );
    const { user, router } = await renderSheet("/groups/g-1?edit=e1");
    await user.click(await screen.findByTestId("expense-delete-trigger"));
    await user.click(screen.getByTestId("expense-delete-confirm"));

    const confirm = within(screen.getByRole("alertdialog"));
    expect(confirm.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(at(router).search).toEqual({ edit: "e1" });

    finish(ok({ deleted: true }));
    await waitFor(() => expect(at(router).search).toEqual({}));
  });

  it("reports a failed delete", async () => {
    vi.mocked(api.groups.deleteExpense).mockResolvedValue({
      data: null,
      error: { message: "Not yours" },
    } as never);
    const { user } = await renderSheet("/groups/g-1?edit=e1");

    await user.click(await screen.findByTestId("expense-delete-trigger"));
    await user.click(screen.getByTestId("expense-delete-confirm"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed to delete expense"));
    expect(captureException).toHaveBeenCalledWith(new Error("Not yours"), {
      source: "delete_expense",
      groupId: "g-1",
      expenseId: "e1",
    });
  });

  it("says so when the expense is gone", async () => {
    await renderSheet("/groups/g-1?edit=nope");

    expect(await screen.findByText("Expense not found")).toBeVisible();
    expect(screen.queryByTestId("expense-submit")).not.toBeInTheDocument();
  });

  it("says so when the expense cannot be loaded, and tries again", async () => {
    vi.mocked(api.groups.getBalances).mockRejectedValueOnce(new Error("offline"));
    const { user } = await renderSheet("/groups/g-1?edit=e1");

    expect(await screen.findByText("Failed to load the group.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByTestId("expense-description")).toHaveValue("Cena en San Blas");
  });
});
