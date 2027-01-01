import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BalancesData, GroupDetailResult } from "@rakoi/api-contract";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      updateGroup: vi.fn(),
      deleteGroup: vi.fn(),
      addOfflineMember: vi.fn(),
      removeGroupMember: vi.fn(),
      regenerateInviteCode: vi.fn(),
      updateInviteSettings: vi.fn(),
    },
    sharing: { getGroupShareLink: vi.fn(), generateShareSummary: vi.fn() },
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
import { renderInRouter } from "../../shell/__tests__/render-in-router";
import { PeopleSettingsSheet } from "../people-settings-sheet";

// jsdom has no PointerEvent, which Base UI dispatches on some clicks.
window.PointerEvent ??= MouseEvent as unknown as typeof PointerEvent;

type Person = { id: string; name: string; offline?: boolean; role?: string };

// Deliberately out of order: the API returns members in no fixed order.
const PEOPLE: Person[] = [
  { id: "mateo", name: "Mateo Huamán", offline: true },
  { id: "diego", name: "Diego Rojas" },
  { id: "me", name: "Andrea Paredes", role: "admin" },
  { id: "nico", name: "Nico", offline: true },
];

function detail({
  name = "Viaje a Cusco",
  category = "travel",
  role = "admin",
  inviteCode = "CUSC2K7P",
  inviteMaxUses = null,
  inviteExpiresAt = null,
}: {
  name?: string;
  category?: string;
  role?: string;
  inviteCode?: string | null;
  inviteMaxUses?: number | null;
  inviteExpiresAt?: string | null;
} = {}): GroupDetailResult {
  return {
    group: {
      id: "g-1",
      name,
      description: null,
      currencyCode: "PEN",
      inviteCode,
      inviteMaxUses,
      inviteUseCount: 1,
      inviteExpiresAt,
      totalExpenses: 10000,
      expenseCount: 2,
      memberCount: PEOPLE.length,
      userBalance: 0,
      type: "group",
      category,
      userPinnedAt: null,
    },
    members: PEOPLE.map((person) => ({
      id: person.id,
      userId: person.offline ? null : `u-${person.id}`,
      displayName: person.name,
      email: person.offline ? null : `${person.id}@example.com`,
      role: person.id === "me" ? role : "member",
      isOffline: Boolean(person.offline),
      balance: 0,
    })),
    currentMemberId: "me",
  };
}

const share = (memberId: string, amount: number) => ({ memberId, displayName: memberId, amount });

/** Mateo has history and owes in two currencies; Nico has none. */
const balances = {
  currentMemberId: "me",
  currencyCode: "PEN",
  totalExpenses: 10000,
  expenses: [
    {
      id: "e-1",
      description: "Cena",
      amount: 6000,
      splitType: "even",
      currencyCode: "PEN",
      createdAt: "2026-12-30T12:00:00.000Z",
      paidBy: [share("me", 6000)],
      splits: [share("me", 3000), share("mateo", 3000)],
    },
    {
      id: "e-2",
      description: "Taxi",
      amount: 4000,
      splitType: "even",
      currencyCode: "USD",
      createdAt: "2026-12-29T12:00:00.000Z",
      paidBy: [share("me", 4000)],
      splits: [share("me", 2000), share("mateo", 2000)],
    },
  ],
  memberBreakdown: [],
  simplifiedDebts: [],
  settlements: [],
  balancesByCurrency: [
    { memberId: "me", currency: "PEN", amountMinor: 3000 },
    { memberId: "mateo", currency: "PEN", amountMinor: -3000 },
    { memberId: "me", currency: "USD", amountMinor: 2000 },
    { memberId: "mateo", currency: "USD", amountMinor: -2000 },
  ],
  simplifiedDebtsByCurrency: [
    {
      fromMemberId: "mateo",
      fromName: "Mateo Huamán",
      toMemberId: "me",
      toName: "Andrea Paredes",
      currency: "PEN",
      amountMinor: 3000,
    },
    {
      fromMemberId: "mateo",
      fromName: "Mateo Huamán",
      toMemberId: "me",
      toName: "Andrea Paredes",
      currency: "USD",
      amountMinor: 2000,
    },
  ],
} as unknown as BalancesData;

const ok = <T,>(data: T) => ({ data, error: null });
const failed = { data: null, error: { message: "Nope" } };

const onClose = vi.fn();

type DetailProps = NonNullable<Parameters<typeof detail>[0]>;

async function renderSheet(props: DetailProps = {}, data = balances) {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  let current = props;
  let setDetail: (next: GroupDetailResult) => void;
  // Stands in for the group screen: it refetches, and it closes the sheet.
  function Screen() {
    const [shown, setShown] = useState(() => detail(props));
    const [open, setOpen] = useState(true);
    setDetail = setShown;
    return (
      <PeopleSettingsSheet
        detail={shown}
        data={data}
        open={open}
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      />
    );
  }
  const view = await renderInRouter(<Screen />, "/groups/g-1");
  const invalidate = vi.spyOn(view.queryClient, "invalidateQueries");
  const sheet = within(await screen.findByTestId("people-panel"));
  /** What a refetch brings: only the given values change. */
  const refetch = (changes: DetailProps) =>
    act(() => {
      current = { ...current, ...changes };
      setDetail(detail(current));
    });
  return { ...view, user, sheet, writeText, invalidate, refetch };
}

/** A request that answers when the test says so. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Group detail, balances and the list of groups all change together. */
function expectRefresh(invalidate: { mock: { calls: unknown[][] } }) {
  const keys = invalidate.mock.calls.map((call) => (call[0] as { queryKey: string[] }).queryKey[0]);
  expect(keys).toEqual(expect.arrayContaining(["group-detail", "group-balances", "groups"]));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.sharing.getGroupShareLink).mockResolvedValue(ok({ slug: "cusco-1" }));
  vi.mocked(api.sharing.generateShareSummary).mockResolvedValue(ok({ slug: "cusco-1" }));
  vi.mocked(api.groups.updateGroup).mockResolvedValue(ok({ updated: true }));
  vi.mocked(api.groups.deleteGroup).mockResolvedValue(ok({ deleted: true }));
  vi.mocked(api.groups.addOfflineMember).mockResolvedValue(ok({ memberId: "new" }));
  vi.mocked(api.groups.removeGroupMember).mockResolvedValue(ok({ removed: true }));
  vi.mocked(api.groups.regenerateInviteCode).mockResolvedValue(ok({ code: "NEWCODE1" }));
  vi.mocked(api.groups.updateInviteSettings).mockResolvedValue(ok({ success: true }));
});

describe("PeopleSettingsSheet: people", () => {
  it("lists the current member first, then the others by name", async () => {
    const { sheet } = await renderSheet();
    const rows = sheet.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toContain("Andrea");
    expect(rows[1]).toContain("Diego");
    expect(rows[2]).toContain("Mateo");
    expect(rows[3]).toContain("Nico");
  });

  it("says who is who: you, email, or no account yet", async () => {
    const { sheet } = await renderSheet();
    const [me, diego, mateo] = sheet.getAllByRole("listitem");
    expect(me).toHaveTextContent("You · Admin");
    expect(diego).toHaveTextContent("diego@example.com");
    expect(mateo).toHaveTextContent("No account yet");
  });

  it("adds someone without an account and clears the field", async () => {
    const { sheet, user, invalidate } = await renderSheet();
    const input = sheet.getByTestId("add-member-name");
    await user.type(input, "  Offline Alice  ");
    await user.click(sheet.getByTestId("add-member-submit"));

    await waitFor(() =>
      expect(api.groups.addOfflineMember).toHaveBeenCalledWith({
        groupId: "g-1",
        displayName: "Offline Alice",
      }),
    );
    await waitFor(() => expect(input).toHaveValue(""));
    expect(toast.success).toHaveBeenCalledWith("Offline Alice added");
    expectRefresh(invalidate);
  });

  it("keeps the name and reports when adding fails", async () => {
    vi.mocked(api.groups.addOfflineMember).mockResolvedValue(failed);
    const { sheet, user } = await renderSheet();
    await user.type(sheet.getByTestId("add-member-name"), "Alice{Enter}");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't add this person"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "add_offline_member",
    });
    expect(sheet.getByTestId("add-member-name")).toHaveValue("Alice");
  });

  it("removes someone after a confirmation", async () => {
    const { sheet, user, invalidate } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Remove Diego Rojas" }));
    expect(api.groups.removeGroupMember).not.toHaveBeenCalled();

    const confirm = within(await screen.findByRole("alertdialog"));
    await user.click(confirm.getByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(api.groups.removeGroupMember).toHaveBeenCalledWith({
        groupId: "g-1",
        memberId: "diego",
      }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Diego Rojas removed"));
    expectRefresh(invalidate);
  });

  it("warns about an unsettled balance, one figure per currency", async () => {
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Remove Mateo Huamán" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent(/unsettled balance/);
    expect(confirm).toHaveTextContent(/30\.00/);
    expect(confirm).toHaveTextContent(/20\.00/);
    // Never the two added together.
    expect(confirm).not.toHaveTextContent(/50\.00/);
  });

  it("reports when removing fails", async () => {
    vi.mocked(api.groups.removeGroupMember).mockRejectedValue(new Error("boom"));
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Remove Diego Rojas" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't remove this person"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "remove_group_member",
      groupId: "g-1",
    });
  });

  it("announces who was removed, even with another removal started since", async () => {
    const first = deferred<ReturnType<typeof ok<{ removed: boolean }>>>();
    vi.mocked(api.groups.removeGroupMember).mockReturnValueOnce(first.promise);
    const { sheet, user } = await renderSheet();
    for (const name of ["Diego Rojas", "Nico"]) {
      await user.click(sheet.getByRole("button", { name: `Remove ${name}` }));
      await user.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }),
      );
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    }
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Nico removed"));

    first.resolve(ok({ removed: true }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Diego Rojas removed"));
  });

  it("offers an admin to remove anyone but themselves", async () => {
    const { sheet } = await renderSheet();
    expect(sheet.getAllByRole("button", { name: /^Remove / })).toHaveLength(3);
    expect(sheet.queryByRole("button", { name: "Remove Andrea Paredes" })).not.toBeInTheDocument();
  });

  it("offers anyone else only people without an account or history", async () => {
    const { sheet } = await renderSheet({ role: "member" });
    const offered = sheet.getAllByRole("button", { name: /^Remove / });
    expect(offered).toHaveLength(1);
    expect(offered[0]).toHaveAccessibleName("Remove Nico");
  });
});

describe("PeopleSettingsSheet: group", () => {
  it("renames the group on Enter, keeping its category", async () => {
    const { sheet, user, invalidate } = await renderSheet();
    const input = sheet.getByRole("textbox", { name: "Group name" });
    await user.clear(input);
    await user.type(input, "Cusco 2027{Enter}");

    await waitFor(() =>
      expect(api.groups.updateGroup).toHaveBeenCalledWith({
        groupId: "g-1",
        name: "Cusco 2027",
        category: "travel",
      }),
    );
    expect(api.groups.updateGroup).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Group updated"));
    expectRefresh(invalidate);
  });

  it("saves the name when the field loses focus, and only if it changed", async () => {
    const { sheet, user } = await renderSheet();
    const input = sheet.getByRole("textbox", { name: "Group name" });
    await user.click(input);
    await user.tab();
    await user.clear(input);
    await user.tab();
    // An empty name goes back to the saved one.
    expect(input).toHaveValue("Viaje a Cusco");
    expect(api.groups.updateGroup).not.toHaveBeenCalled();

    await user.type(input, " 2");
    await user.tab();
    await waitFor(() => expect(api.groups.updateGroup).toHaveBeenCalledTimes(1));
  });

  it("keeps a name being typed when only the category is refetched", async () => {
    const { sheet, user, refetch } = await renderSheet();
    const input = sheet.getByRole("textbox", { name: "Group name" });
    await user.type(input, " 2");
    refetch({ category: "food" });
    expect(input).toHaveValue("Viaje a Cusco 2");
    expect(sheet.getByRole("button", { name: "Category: Food" })).toBeInTheDocument();
  });

  it("shows a name changed by someone else", async () => {
    const { sheet, refetch } = await renderSheet();
    refetch({ name: "Cusco 2027" });
    expect(sheet.getByRole("textbox", { name: "Group name" })).toHaveValue("Cusco 2027");
  });

  it("keeps a name being typed when someone else renames the group", async () => {
    const { sheet, user, refetch } = await renderSheet();
    const input = sheet.getByRole("textbox", { name: "Group name" });
    await user.type(input, " 2");
    refetch({ name: "Cusco 2027" });
    expect(input).toHaveValue("Viaje a Cusco 2");
  });

  it("saves one change at a time, so a later one never reverts an earlier one", async () => {
    type Updated = ReturnType<typeof ok<{ updated: boolean }>>;
    const rename = deferred<Updated>();
    const recategorise = deferred<Updated>();
    vi.mocked(api.groups.updateGroup)
      .mockReturnValueOnce(rename.promise)
      .mockReturnValueOnce(recategorise.promise);
    const { sheet, user, refetch } = await renderSheet();
    const input = sheet.getByRole("textbox", { name: "Group name" });
    await user.clear(input);
    await user.type(input, "Cusco dos{Enter}");
    await user.click(sheet.getByRole("button", { name: "Category: Trip" }));
    await user.click(sheet.getByRole("button", { name: /Food/ }));
    expect(api.groups.updateGroup).toHaveBeenCalledTimes(1);

    rename.resolve(ok({ updated: true }));
    await waitFor(() => expect(api.groups.updateGroup).toHaveBeenCalledTimes(2));
    // The refetch after the first save, which the second has not reached yet.
    refetch({ name: "Cusco dos", category: "travel" });
    expect(sheet.getByRole("button", { name: "Category: Food" })).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "Cusco tres{Enter}");
    recategorise.resolve(ok({ updated: true }));

    await waitFor(() => expect(api.groups.updateGroup).toHaveBeenCalledTimes(3));
    expect(api.groups.updateGroup).toHaveBeenLastCalledWith({
      groupId: "g-1",
      name: "Cusco tres",
      category: "food",
    });
  });

  it("sends the same category again after it failed", async () => {
    vi.mocked(api.groups.updateGroup).mockResolvedValueOnce(failed);
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Category: Trip" }));
    await user.click(sheet.getByRole("button", { name: /Food/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await user.click(sheet.getByRole("button", { name: /Food/ }));
    await waitFor(() => expect(api.groups.updateGroup).toHaveBeenCalledTimes(2));
  });

  it.each([
    ["Escape", (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}")],
    [
      "the close button",
      (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole("button", { name: "Close" })),
    ],
    [
      "the backdrop",
      (user: ReturnType<typeof userEvent.setup>) =>
        user.click(document.querySelector('[data-slot="dialog-overlay"]')!),
    ],
  ])("saves a typed name when the sheet is closed with %s", async (_how, close) => {
    const { sheet, user } = await renderSheet();
    await user.type(sheet.getByRole("textbox", { name: "Group name" }), " 2");
    await close(user);
    await waitFor(() => expect(screen.queryByTestId("people-panel")).not.toBeInTheDocument());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Group updated"));
    expect(api.groups.updateGroup).toHaveBeenCalledTimes(1);
    expect(api.groups.updateGroup).toHaveBeenCalledWith({
      groupId: "g-1",
      name: "Viaje a Cusco 2",
      category: "travel",
    });
  });

  it("reports when renaming fails", async () => {
    vi.mocked(api.groups.updateGroup).mockResolvedValue(failed);
    const { sheet, user } = await renderSheet();
    await user.type(sheet.getByRole("textbox", { name: "Group name" }), " 2{Enter}");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't update the group"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source: "update_group" });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("changes the category, kept folded away until asked for", async () => {
    const { sheet, user } = await renderSheet();
    const toggle = sheet.getByRole("button", { name: "Category: Trip" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(sheet.queryByRole("button", { name: /Food/ })).not.toBeInTheDocument();
    await user.click(toggle);
    expect(sheet.getByRole("button", { name: /Trip$/, pressed: true })).toBeInTheDocument();
    await user.click(sheet.getByRole("button", { name: /Food/ }));
    await waitFor(() =>
      expect(api.groups.updateGroup).toHaveBeenCalledWith({
        groupId: "g-1",
        name: "Viaje a Cusco",
        category: "food",
      }),
    );
  });

  // Without per-currency debts and with mixed currencies the figures cannot be
  // told apart, but there is still something pending.
  it("still warns of pending debts when the currencies cannot be told apart", async () => {
    const legacy = {
      ...balances,
      simplifiedDebtsByCurrency: undefined,
      simplifiedDebts: [
        { fromMemberId: "mateo", fromName: "Mateo", toMemberId: "me", toName: "Andrea", amount: 5 },
      ],
    };
    const { sheet, user } = await renderSheet({}, legacy);
    await user.click(sheet.getByRole("button", { name: "Delete group" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("1 pending debt");
  });

  it("deletes the group only after its name is typed", async () => {
    const { sheet, user, router } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Delete group" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("4 people");
    expect(dialog).toHaveTextContent("2 expenses");
    expect(dialog).toHaveTextContent("2 pending debts");
    // One total per currency.
    expect(dialog).toHaveTextContent(/60\.00/);
    expect(dialog).toHaveTextContent(/40\.00/);
    expect(dialog).not.toHaveTextContent(/100\.00/);

    const submit = within(dialog).getByRole("button", { name: "Delete group" });
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByRole("textbox"), "Viaje a Cusco");
    await user.click(submit);

    await waitFor(() => expect(api.groups.deleteGroup).toHaveBeenCalledWith({ groupId: "g-1" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/groups"));
    expect(track).toHaveBeenCalledWith("group_deleted");
    expect(toast.success).toHaveBeenCalledWith("Group deleted");
  });

  it("cannot be backed out of while the group is being deleted", async () => {
    vi.mocked(api.groups.deleteGroup).mockReturnValue(new Promise(() => {}));
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Delete group" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.type(within(dialog).getByRole("textbox"), "Viaje a Cusco{Enter}");

    const cancel = within(dialog).getByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toBeDisabled());
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("reports when deleting fails", async () => {
    vi.mocked(api.groups.deleteGroup).mockResolvedValue(failed);
    const { sheet, user, router } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Delete group" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.type(within(dialog).getByRole("textbox"), "Viaje a Cusco{Enter}");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't delete the group"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source: "delete_group" });
    expect(router.state.location.pathname).toBe("/groups/g-1");
  });

  it("hides what only an admin may do", async () => {
    const { sheet } = await renderSheet({ role: "member" });
    expect(sheet.queryByRole("textbox", { name: "Group name" })).not.toBeInTheDocument();
    expect(sheet.getByText("Viaje a Cusco")).toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: /^Category/ })).not.toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: "Delete group" })).not.toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: "Invite settings" })).not.toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: "Update summary" })).not.toBeInTheDocument();
  });
});

describe("PeopleSettingsSheet: sharing", () => {
  it("copies the invite link", async () => {
    const { sheet, user, writeText } = await renderSheet();
    expect(sheet.getByText("Code CUSC2K7P")).toBeInTheDocument();
    await user.click(sheet.getByRole("button", { name: "Copy link for the invitation" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/join/CUSC2K7P`);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Link copied"));
    expect(track).toHaveBeenCalledWith("invite_link_copied");
  });

  it("reports when the clipboard refuses", async () => {
    const { sheet, user, writeText } = await renderSheet();
    writeText.mockRejectedValue(new Error("denied"));
    await user.click(sheet.getByRole("button", { name: "Copy link for the invitation" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't copy the link"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "invite_card_copy",
    });
  });

  it("reports when the clipboard refuses the summary link", async () => {
    const { sheet, user, writeText } = await renderSheet();
    writeText.mockRejectedValue(new Error("denied"));
    await sheet.findByRole("link", { name: "Share the summary on WhatsApp" });
    await user.click(sheet.getByRole("button", { name: "Copy link to the summary" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't copy the link"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "share_summary_modal_copy",
    });
    expect(track).not.toHaveBeenCalledWith("share_summary_copied");
  });

  it("sends the invitation by WhatsApp", async () => {
    const { sheet, user } = await renderSheet();
    const link = sheet.getByRole("link", { name: "Share the invitation on WhatsApp" });
    expect(decodeURIComponent(link.getAttribute("href")!)).toContain("/join/CUSC2K7P");
    expect(link).toHaveAttribute("target", "_blank");
    await user.click(link);
    expect(track).toHaveBeenCalledWith("invite_link_whatsapp_opened");
  });

  it("has no invitation row without a code", async () => {
    const { sheet } = await renderSheet({ inviteCode: null });
    expect(sheet.queryByText("Invitation")).not.toBeInTheDocument();
  });

  it("copies the summary link it already has", async () => {
    const { sheet, user, writeText } = await renderSheet();
    await sheet.findByRole("link", { name: "Share the summary on WhatsApp" });
    await user.click(sheet.getByRole("button", { name: "Copy link to the summary" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/s/cusco-1`);
    expect(api.sharing.generateShareSummary).not.toHaveBeenCalled();
    await waitFor(() => expect(track).toHaveBeenCalledWith("share_summary_copied"));
  });

  it("creates the summary link only when asked for", async () => {
    vi.mocked(api.sharing.getGroupShareLink).mockResolvedValue(ok({ slug: null }));
    const { sheet, user, writeText } = await renderSheet();
    await waitFor(() => expect(api.sharing.getGroupShareLink).toHaveBeenCalled());
    expect(api.sharing.generateShareSummary).not.toHaveBeenCalled();
    expect(
      sheet.queryByRole("link", { name: "Share the summary on WhatsApp" }),
    ).not.toBeInTheDocument();

    await user.click(sheet.getByRole("button", { name: "Copy link to the summary" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/s/cusco-1`),
    );
    expect(api.sharing.generateShareSummary).toHaveBeenCalledWith({ groupId: "g-1" });
    expect(
      await sheet.findByRole("link", { name: "Share the summary on WhatsApp" }),
    ).toBeInTheDocument();
  });

  it("reports when the summary link cannot be created", async () => {
    vi.mocked(api.sharing.getGroupShareLink).mockResolvedValue(ok({ slug: null }));
    vi.mocked(api.sharing.generateShareSummary).mockResolvedValue(failed);
    const { sheet, user } = await renderSheet();
    const copy = sheet.getByRole("button", { name: "Copy link to the summary" });
    await user.click(copy);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't create the link"));
    // The button comes back once the copy has given up too.
    await waitFor(() => expect(copy).toBeEnabled());
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "share_summary_modal_generate",
    });
  });

  it("lets an admin bring the summary up to date", async () => {
    const { sheet, user } = await renderSheet();
    await user.click(await sheet.findByRole("button", { name: "Update summary" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Summary updated"));
    expect(api.sharing.generateShareSummary).toHaveBeenCalledWith({ groupId: "g-1" });
  });
});

describe("PeopleSettingsSheet: invite settings", () => {
  const DAY = 86_400_000;
  const fromNow = (ms: number) => new Date(Date.now() + ms).toISOString();
  const inDays = (days: number) =>
    new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(Date.now() + days * DAY);

  async function openSettings(props: DetailProps = {}) {
    const view = await renderSheet(props);
    await view.user.click(view.sheet.getByRole("button", { name: "Invite settings" }));
    return {
      ...view,
      maxUses: () => view.sheet.getByRole("spinbutton", { name: "Max uses" }),
      days: () => view.sheet.getByRole("spinbutton", { name: "Expires in (days)" }),
      save: () => view.sheet.getByRole("button", { name: "Save limits" }),
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says when a saved expiry would fall, as it counts again from now", async () => {
    const { user, sheet, days } = await openSettings({
      inviteExpiresAt: fromNow(9 * DAY + 60_000),
    });
    expect(days()).toHaveValue(10);
    expect(sheet.getByText(/the days count from now/)).toHaveTextContent(inDays(10));
    await user.clear(days());
    await user.type(days(), "3");
    expect(sheet.getByText(/the days count from now/)).toHaveTextContent(inDays(3));
    await user.clear(days());
    expect(sheet.queryByText(/the days count from now/)).not.toBeInTheDocument();
  });

  it("never revives an expired link unless a new number of days is given", async () => {
    const { user, sheet, maxUses, days, save } = await openSettings({
      inviteMaxUses: 5,
      inviteExpiresAt: fromNow(-DAY),
    });
    expect(sheet.getByText(/This link has expired/)).toBeInTheDocument();
    expect(days()).toHaveValue(null);
    expect(save()).toBeDisabled();
    await user.clear(maxUses());
    await user.type(maxUses(), "8{Enter}");
    expect(save()).toBeDisabled();
    expect(api.groups.updateInviteSettings).not.toHaveBeenCalled();

    await user.type(days(), "7");
    await user.click(save());
    await waitFor(() =>
      expect(api.groups.updateInviteSettings).toHaveBeenCalledWith({
        groupId: "g-1",
        maxUses: 8,
        expiresInDays: 7,
      }),
    );
  });

  it("does not revive a link that expires while the form is open", async () => {
    const now = Date.now();
    const { user, sheet, days, save } = await openSettings({
      inviteExpiresAt: fromNow(3_600_000),
    });
    expect(days()).toHaveValue(1);
    vi.spyOn(Date, "now").mockReturnValue(now + 2 * 3_600_000);
    await user.click(save());

    expect(await sheet.findByText(/This link has expired/)).toBeInTheDocument();
    expect(api.groups.updateInviteSettings).not.toHaveBeenCalled();
    expect(save()).toBeDisabled();
  });

  it("offers only a new code when there is no link", async () => {
    const { sheet } = await renderSheet({ inviteCode: null }).then(async (view) => {
      await view.user.click(view.sheet.getByRole("button", { name: "Invite settings" }));
      return view;
    });
    expect(sheet.getByRole("button", { name: "New code" })).toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: "Save limits" })).not.toBeInTheDocument();
    expect(sheet.queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(sheet.getByText(/no invitation link/)).toBeInTheDocument();
  });

  it("never carries the old limits over to a new code", async () => {
    const { user, sheet, maxUses, days, save, refetch } = await openSettings({
      inviteMaxUses: 5,
      inviteExpiresAt: fromNow(10 * DAY),
    });
    await user.clear(maxUses());
    await user.type(maxUses(), "8");
    await user.click(sheet.getByRole("button", { name: "New code" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("New invite code created"));
    // Until the new code arrives, these limits are the old one's.
    expect(save()).toBeDisabled();

    refetch({ inviteCode: "NEWCODE1", inviteMaxUses: null, inviteExpiresAt: null });
    expect(maxUses()).toHaveValue(null);
    expect(days()).toHaveValue(null);
    expect(save()).toBeEnabled();
  });

  it("saves the limits without dropping the current ones", async () => {
    const inTenDays = new Date(Date.now() + 10 * 86_400_000 - 60_000).toISOString();
    const { sheet, user, invalidate } = await renderSheet({
      inviteMaxUses: 5,
      inviteExpiresAt: inTenDays,
    });
    const toggle = sheet.getByRole("button", { name: "Invite settings" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);

    expect(sheet.getByText("Used 1 of 5")).toBeInTheDocument();
    const maxUses = sheet.getByRole("spinbutton", { name: "Max uses" });
    const days = sheet.getByRole("spinbutton", { name: "Expires in (days)" });
    expect(maxUses).toHaveValue(5);
    expect(days).toHaveValue(10);

    await user.clear(maxUses);
    await user.type(maxUses, "8");
    await user.click(sheet.getByRole("button", { name: "Save limits" }));

    await waitFor(() =>
      expect(api.groups.updateInviteSettings).toHaveBeenCalledWith({
        groupId: "g-1",
        maxUses: 8,
        expiresInDays: 10,
      }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Invite settings saved"));
    expectRefresh(invalidate);
  });

  it("sends no limit for an empty field", async () => {
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Invite settings" }));
    await user.click(sheet.getByRole("button", { name: "Save limits" }));
    await waitFor(() =>
      expect(api.groups.updateInviteSettings).toHaveBeenCalledWith({
        groupId: "g-1",
        maxUses: null,
        expiresInDays: null,
      }),
    );
  });

  it("accepts only whole numbers from one", async () => {
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Invite settings" }));
    const maxUses = sheet.getByRole("spinbutton", { name: "Max uses" });
    const save = sheet.getByRole("button", { name: "Save limits" });
    for (const value of ["0", "1.5", "-2"]) {
      await user.clear(maxUses);
      await user.type(maxUses, value);
      expect(save).toBeDisabled();
      expect(maxUses).toHaveAttribute("aria-invalid", "true");
    }
    await user.clear(maxUses);
    await user.type(maxUses, "3");
    expect(save).toBeEnabled();
    expect(api.groups.updateInviteSettings).not.toHaveBeenCalled();
  });

  it("replaces the invite code", async () => {
    const { sheet, user, invalidate } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Invite settings" }));
    await user.click(sheet.getByRole("button", { name: "New code" }));
    await waitFor(() =>
      expect(api.groups.regenerateInviteCode).toHaveBeenCalledWith({ groupId: "g-1" }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("New invite code created"));
    expectRefresh(invalidate);
  });

  it("reports when the settings cannot be saved", async () => {
    vi.mocked(api.groups.updateInviteSettings).mockRejectedValue(new Error("boom"));
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Invite settings" }));
    await user.click(sheet.getByRole("button", { name: "Save limits" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't save the invite settings"),
    );
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "update_invite_settings",
    });
  });
});

describe("PeopleSettingsSheet: closing", () => {
  // Focusing the name field would raise the keyboard on a phone.
  it("opens with the focus on the sheet, not on a field", async () => {
    await renderSheet();
    await waitFor(() => expect(screen.getByTestId("people-panel")).toHaveFocus());
  });

  it("asks to be closed from its close button", async () => {
    const { sheet, user } = await renderSheet();
    await user.click(sheet.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
