import { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationRow } from "@rakoi/api-contract";

const api = vi.hoisted(() => ({
  groups: {
    listGroups: vi.fn(),
    getBalances: vi.fn(),
    createSettlement: vi.fn(),
    createPayment: vi.fn(),
  },
  payments: { confirmPayment: vi.fn(), disputePayment: vi.fn(), sendReminder: vi.fn() },
  friends: {
    listPendingRequests: vi.fn(),
    acceptFriendRequest: vi.fn(),
    rejectFriendRequest: vi.fn(),
  },
  notifications: { getNotifications: vi.fn(), markAllAsRead: vi.fn() },
}));

const wallet = vi.hoisted(() => ({
  getDashboard: vi.fn(),
  listBills: vi.fn(),
  confirmEntry: vi.fn(),
  unconfirmBillEntry: vi.fn(),
}));

vi.mock("@/lib/api-client", () => {
  const query = (name: "getDashboard" | "listBills") => ({
    queryOptions: ({ input }: { input: unknown }) => ({
      queryKey: ["wallet", name, input],
      queryFn: () => wallet[name](input),
    }),
  });
  const mutation = (name: "confirmEntry" | "unconfirmBillEntry") => ({
    mutationOptions: (options: object = {}) => ({
      mutationFn: (input: unknown) => wallet[name](input),
      ...options,
    }),
  });
  const unused = { mutationOptions: (options: object = {}) => options };
  return {
    api,
    orpc: {
      wallet: {
        key: () => ["wallet"],
        getDashboard: query("getDashboard"),
        listBills: query("listBills"),
        confirmEntry: mutation("confirmEntry"),
        unconfirmBillEntry: mutation("unconfirmBillEntry"),
        skipEntry: unused,
        unskipEntry: unused,
        syncEntry: unused,
        deleteEntry: unused,
        updateBillEntryOverride: unused,
      },
    },
  };
});

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@rakoi/web-ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui")>()),
  toast,
}));

vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { renderInRouter, groupSummary } from "@/components/v2/shell/__tests__/render-in-router";
import { captureException, track } from "@/lib/analytics";
import { formatShellMoney } from "../../shell/money";
import { billRow, dashboard, pendingRow } from "../../wallet/__tests__/fixtures";
import { InboxScreen } from "../inbox-screen";
import type { InboxGroup } from "../inbox-model";
import { inboxGroup, LUCIA, MATEO, ME, person, RENZO, request } from "./fixtures";

const ok = <T,>(data: T) => ({ data, error: null });
const refused = (message: string) => ({ data: null, error: { message } });

const cusco = () =>
  inboxGroup("g-cusco", "Viaje a Cusco", {
    debts: [
      [MATEO, ME, 32300],
      [LUCIA, ME, 5000],
    ],
    payments: [{ from: LUCIA, to: ME, id: "p-1", amount: 5000 }],
  });
const depa = () => inboxGroup("g-depa", "Depa en Miraflores", { debts: [[ME, RENZO, 18540]] });

const music = billRow({ id: "b-music", name: "Música", amount: 2090, dueDayOfMonth: 2 });

const notification = (overrides: Partial<NotificationRow> = {}): NotificationRow => ({
  id: "n-1",
  userId: "u-me",
  type: "expense_added",
  title: "Lucía Tapia added an expense",
  body: null,
  data: JSON.stringify({
    group_id: "g-cusco",
    actor_name: "Lucía Tapia",
    description: "Cena en San Blas",
    amount: 4500,
    currency: "PEN",
  }),
  isRead: false,
  createdAt: "2026-12-31T10:00:00.000Z",
  ...overrides,
});

/** What the server holds; a change made on the screen changes it. */
const server = {
  groups: [] as InboxGroup[],
  paid: false,
  requests: [request("f-1")],
  news: [notification()],
};

function serve(groups: InboxGroup[] = [cusco(), depa()]) {
  server.groups = groups;
  server.paid = false;
  server.requests = [request("f-1")];
  server.news = [notification()];

  api.groups.listGroups.mockImplementation(async () =>
    ok([
      ...server.groups.map((group) => groupSummary({ id: group.id, name: group.name })),
      groupSummary({ id: "g-old", name: "Viaje viejo", archivedAt: "2026-01-01T00:00:00.000Z" }),
    ]),
  );
  api.groups.getBalances.mockImplementation(async ({ groupId }: { groupId: string }) =>
    ok(server.groups.find((group) => group.id === groupId)!.balances),
  );
  api.friends.listPendingRequests.mockImplementation(async () =>
    ok({ received: server.requests, sent: [] }),
  );
  api.notifications.getNotifications.mockImplementation(async () => ok(server.news));
  api.notifications.markAllAsRead.mockImplementation(async () => {
    server.news = server.news.map((row) => ({ ...row, isRead: true }));
    return ok({ success: true });
  });
  wallet.getDashboard.mockImplementation(async ({ month }: { month: string }) =>
    ok(
      dashboard({
        month,
        pendingBills: month === "2026-12" && !server.paid ? [pendingRow()] : [],
      }),
    ),
  );
  wallet.listBills.mockResolvedValue(ok([music]));
}

// The `friends` words are not real here: those tests read the keys.
const show = (client?: QueryClient) => renderInRouter(<InboxScreen />, "/inbox", client);

const region = (name: string) => screen.findByRole("region", { name });
const now = () => region("Your turn now");
const later = () => region("No rush");
const rows = (section: HTMLElement) => within(section).queryAllByRole("listitem");
const rowWith = (section: HTMLElement, text: RegExp) => {
  const row = rows(section).find((item) => text.test(item.textContent ?? ""));
  if (!row) throw new Error(`no row says ${text}`);
  return row;
};

// The day on screen is the person's own, so the machine's zone must not pick it.
const zone = process.env.TZ;

beforeEach(() => {
  process.env.TZ = "America/Lima";
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-31T15:00:00.000Z"));
  serve();
});

afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("InboxScreen", () => {
  it("says today's date and where I stand across my groups", async () => {
    await show();

    expect(await screen.findByRole("heading", { level: 1, name: "Inbox" })).toBeInTheDocument();
    expect(screen.getByText("Thursday, December 31")).toBeInTheDocument();
    const card = await screen.findByRole("group", { name: "In your favor" });
    // 323.00 + 50.00 owed to me, 185.40 that I owe.
    expect(card).toHaveTextContent("187.60");
    expect(card).toHaveTextContent(/You're owed S\/\s373\.00/);
    expect(card).toHaveTextContent(/You owe S\/\s185\.40/);
  });

  it("asks only for groups that are not archived, each once", async () => {
    await show();
    await now();

    expect(api.groups.getBalances.mock.calls.map(([input]) => input.groupId).sort()).toEqual([
      "g-cusco",
      "g-depa",
    ]);
  });

  it("lists what is waiting on me, then what can wait", async () => {
    await show();

    const turn = rows(await now()).map((row) => row.textContent);
    expect(turn).toHaveLength(3);
    expect(turn[0]).toMatch(/Lucía says they paid you S\/\s50\.00.*Viaje a Cusco, via Yape/);
    expect(turn[1]).toMatch(/Luz, S\/\s112\.40.*My wallet, due yesterday/);
    expect(turn[2]).toMatch(/Carla Vega sent you a friend request.*carla@example\.com/);

    const wait = rows(await later()).map((row) => row.textContent);
    expect(wait).toHaveLength(3);
    expect(wait[0]).toMatch(/Música, S\/\s20\.90.*My wallet, due in 2 days/);
    expect(wait[1]).toMatch(/You owe S\/\s185\.40 to Renzo.*Depa en Miraflores/);
    expect(wait[2]).toMatch(/Mateo owes you S\/\s323\.00.*Viaje a Cusco/);
  });

  it("shows more than three of what can wait only when asked", async () => {
    serve([
      inboxGroup("g-cusco", "Viaje a Cusco", {
        people: [ME, MATEO, LUCIA, RENZO],
        debts: [
          [MATEO, ME, 300],
          [LUCIA, ME, 200],
          [RENZO, ME, 100],
        ],
      }),
    ]);
    const user = userEvent.setup();
    await show();

    const section = await later();
    expect(rows(section)).toHaveLength(3);

    await user.click(within(section).getByRole("button", { name: "See 1 more" }));
    expect(rows(section)).toHaveLength(4);

    await user.click(within(section).getByRole("button", { name: "See less" }));
    expect(rows(section)).toHaveLength(3);
  });

  describe("a payment reported to me", () => {
    it("counts once I confirm it, and leaves the list", async () => {
      api.payments.confirmPayment.mockImplementation(async () => {
        server.groups = [inboxGroup("g-cusco", "Viaje a Cusco"), depa()];
        return ok({ success: true });
      });
      const user = userEvent.setup();
      await show();

      const row = await within(await now()).findByTestId("pending-payment");
      await user.click(within(row).getByRole("button", { name: "Yes, I got it" }));

      await waitFor(() => expect(screen.queryByTestId("pending-payment")).not.toBeInTheDocument());
      expect(api.payments.confirmPayment).toHaveBeenCalledWith({ paymentId: "p-1" });
      expect(track).toHaveBeenCalledWith("payment_confirmed");
      expect(toast.success).toHaveBeenCalledWith("Payment confirmed");
    });

    it("stays, and says why, when the confirmation is refused", async () => {
      api.payments.confirmPayment.mockResolvedValue(refused("nope"));
      const user = userEvent.setup();
      await show();

      const row = await within(await now()).findByTestId("pending-payment");
      await user.click(within(row).getByRole("button", { name: "Yes, I got it" }));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Could not confirm the payment"),
      );
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
        source: "confirm_payment",
        groupId: "g-cusco",
      });
      expect(screen.getByTestId("pending-payment")).toBeInTheDocument();
    });

    it("says on each button which payment it acts on", async () => {
      serve([
        inboxGroup("g-cusco", "Viaje a Cusco", {
          debts: [
            [LUCIA, ME, 5000],
            [MATEO, ME, 1200],
          ],
          payments: [
            { from: LUCIA, to: ME, id: "p-1", amount: 5000 },
            { from: MATEO, to: ME, id: "p-2", amount: 1200 },
          ],
        }),
      ]);
      await show();

      const [lucia, mateo] = await within(await now()).findAllByTestId("pending-payment");
      for (const name of ["Yes, I got it", "Dispute"]) {
        expect(within(lucia!).getByRole("button", { name })).toHaveAccessibleDescription(
          /Lucía says they paid you S\/\s50\.00/,
        );
        expect(within(mateo!).getByRole("button", { name })).toHaveAccessibleDescription(
          /Mateo says they paid you S\/\s12\.00/,
        );
      }
    });

    it("can be disputed", async () => {
      api.payments.disputePayment.mockResolvedValue(ok({ success: true }));
      const user = userEvent.setup();
      await show();

      const row = await within(await now()).findByTestId("pending-payment");
      await user.click(within(row).getByRole("button", { name: "Dispute" }));
      const sheet = await screen.findByRole("dialog", { name: "Dispute this payment" });
      await user.click(within(sheet).getByRole("button", { name: "Dispute payment" }));

      await waitFor(() =>
        expect(api.payments.disputePayment).toHaveBeenCalledWith({
          paymentId: "p-1",
          reason: undefined,
        }),
      );
      expect(track).toHaveBeenCalledWith("payment_disputed");
    });
  });

  describe("a bill", () => {
    const paying = () =>
      wallet.confirmEntry.mockImplementation(async () => {
        server.paid = true;
        return ok({ success: true });
      });

    it("is marked as paid, stays as done, and can be undone", async () => {
      paying();
      wallet.unconfirmBillEntry.mockImplementation(async () => {
        server.paid = false;
        return ok({ success: true });
      });
      const user = userEvent.setup();
      await show();

      await user.click(
        within(rowWith(await now(), /Luz/)).getByRole("button", { name: "I paid it" }),
      );

      const undo = await screen.findByRole("button", { name: "Undo Luz" });
      expect(wallet.confirmEntry).toHaveBeenCalledWith({ id: "e-luz", amount: 11240 });
      expect(rowWith(await now(), /Luz/)).toHaveTextContent("Done");
      expect(toast.success).toHaveBeenCalledWith("Marked as paid");

      await user.click(undo);

      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Undo Luz" })).not.toBeInTheDocument(),
      );
      expect(wallet.unconfirmBillEntry).toHaveBeenCalledWith({ id: "e-luz" });
      expect(
        within(rowWith(await now(), /Luz/)).getByRole("button", { name: "I paid it" }),
      ).toBeEnabled();
    });

    it("keeps the keyboard on the row when its button changes", async () => {
      paying();
      const user = userEvent.setup();
      await show();

      await user.click(
        within(rowWith(await now(), /Luz/)).getByRole("button", { name: "I paid it" }),
      );

      const undo = await screen.findByRole("button", { name: "Undo Luz" });
      await waitFor(() => expect(undo).toHaveFocus());
    });

    it("can be paid again later when marking it failed", async () => {
      wallet.confirmEntry.mockRejectedValue(new Error("down"));
      const user = userEvent.setup();
      await show();

      const button = within(rowWith(await now(), /Luz/)).getByRole("button", {
        name: "I paid it",
      });
      await user.click(button);

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not mark it as paid"));
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
        source: "wallet:confirmEntry",
      });
      await waitFor(() => expect(button).toBeEnabled());
      expect(screen.queryByRole("button", { name: "Undo Luz" })).not.toBeInTheDocument();
    });

    it("cannot be paid before its month has an entry, and links to the recurring bills", async () => {
      await show();

      const row = rowWith(await later(), /Música/);
      expect(within(row).queryByRole("button")).not.toBeInTheDocument();
      expect(within(row).getByRole("link", { name: "See bill: Música" })).toHaveAttribute(
        "href",
        "/wallet?tab=recurring",
      );
    });
  });

  describe("a friend request", () => {
    const answering = async () => {
      server.requests = [];
      return ok({ success: true });
    };

    it.each([
      ["Accept Carla Vega", "acceptFriendRequest", "accepted"],
      ["Reject Carla Vega", "rejectFriendRequest", "rejected"],
    ] as const)("%s answers it and takes it off the list", async (button, call, said) => {
      api.friends[call].mockImplementation(answering);
      const user = userEvent.setup();
      await show();

      await user.click(within(await now()).getByRole("button", { name: button }));

      await waitFor(() =>
        expect(screen.queryByText(/sent you a friend request/)).not.toBeInTheDocument(),
      );
      expect(api.friends[call]).toHaveBeenCalledWith({ friendshipId: "f-1" });
      expect(toast.success).toHaveBeenCalledWith(said);
    });

    it("stays when accepting it fails", async () => {
      api.friends.acceptFriendRequest.mockResolvedValue(refused("nope"));
      const user = userEvent.setup();
      await show();

      await user.click(within(await now()).getByRole("button", { name: "Accept Carla Vega" }));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("acceptFailed"));
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
        source: "accept_friend_request",
      });
      expect(screen.getByText(/sent you a friend request/)).toBeInTheDocument();
    });
  });

  describe("a debt", () => {
    it("is recorded in the payment sheet", async () => {
      const user = userEvent.setup();
      await show();

      const row = rowWith(await later(), /You owe/);
      await user.click(within(row).getByTestId("settle-trigger"));

      expect(
        await screen.findByRole("dialog", { name: "Record your payment to Renzo" }),
      ).toBeInTheDocument();
    });

    it("owed to me gets a reminder, in its own currency", async () => {
      serve([inboxGroup("g-cusco", "Viaje a Cusco", { debts: [[MATEO, ME, 1200, "USD"]] })]);
      api.payments.sendReminder.mockResolvedValue(ok({ success: true }));
      const user = userEvent.setup();
      await show();

      const row = rowWith(await later(), /Mateo owes you/);
      await user.click(within(row).getByRole("button", { name: "Remind Mateo" }));

      expect(await within(row).findByRole("button", { name: "Reminder sent" })).toBeDisabled();
      expect(api.payments.sendReminder).toHaveBeenCalledWith({
        groupId: "g-cusco",
        debtorMemberId: "mateo",
        amount: 1200,
        currency: "USD",
      });
    });

    it("shows a yen debt as whole yen and reminds in JPY", async () => {
      serve([inboxGroup("g-tokyo", "Viaje a Tokio", { debts: [[MATEO, ME, 5000, "JPY"]] })]);
      api.payments.sendReminder.mockResolvedValue(ok({ success: true }));
      const user = userEvent.setup();
      await show();

      const row = rowWith(await later(), /Mateo owes you/);
      expect(row).toHaveTextContent(formatShellMoney(5000, "JPY").replace(/\u00a0/g, " "));
      expect(row).not.toHaveTextContent("50.00");
      await user.click(within(row).getByRole("button", { name: "Remind Mateo" }));

      expect(api.payments.sendReminder).toHaveBeenCalledWith({
        groupId: "g-tokyo",
        debtorMemberId: "mateo",
        amount: 5000,
        currency: "JPY",
      });
    });

    it("says why a reminder did not go out", async () => {
      api.payments.sendReminder.mockRejectedValue(new Error("down"));
      const user = userEvent.setup();
      await show();

      const row = rowWith(await later(), /Mateo owes you/);
      await user.click(within(row).getByRole("button", { name: "Remind Mateo" }));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not send the reminder"));
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
        source: "send_reminder",
        groupId: "g-cusco",
      });
    });

    it("owed by someone without an account is reminded on WhatsApp", async () => {
      const guest = person("guest", "Nico Rey", true);
      serve([
        inboxGroup("g-cusco", "Viaje a Cusco", {
          people: [ME, guest],
          debts: [[guest, ME, 1000]],
        }),
      ]);
      const open = vi.spyOn(window, "open").mockImplementation(() => null);
      const user = userEvent.setup();
      await show();

      const row = rowWith(await later(), /Nico owes you/);
      await user.click(within(row).getByRole("button", { name: "Remind Nico on WhatsApp" }));

      expect(open).toHaveBeenCalledWith(
        expect.stringContaining("https://wa.me/?text=Hey%20Nico"),
        "_blank",
        "noopener",
      );
      expect(api.payments.sendReminder).not.toHaveBeenCalled();
    });
  });

  describe("news", () => {
    it("says what happened, how long ago, and links to the group", async () => {
      await show();

      const news = await region("News");
      const link = await within(news).findByRole("link", { name: /Lucía added Cena en San Blas/ });
      expect(link).toHaveAttribute("href", "/groups/g-cusco");
      expect(link).toHaveTextContent(/Your share S\/\s45\.00 · 5 hr\. ago/);
    });

    it("marks it as read once seen", async () => {
      await show();

      await waitFor(() => expect(api.notifications.markAllAsRead).toHaveBeenCalledTimes(1));
    });

    it("leaves it unread while the Friends sheet covers it", async () => {
      const { router } = await renderInRouter(<InboxScreen />, "/inbox?friends=list");
      await within(await region("News")).findByRole("link");
      expect(api.notifications.markAllAsRead).not.toHaveBeenCalled();

      await act(() => router.navigate({ to: "/inbox" }));

      await waitFor(() => expect(api.notifications.markAllAsRead).toHaveBeenCalledTimes(1));
    });

    it("sends nothing on a later visit", async () => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const first = await show(client);
      await waitFor(() => expect(api.notifications.markAllAsRead).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(client.isMutating()).toBe(0));
      first.unmount();

      await show(client);
      await within(await region("News")).findByRole("link");
      await waitFor(() => expect(client.isFetching()).toBe(0));

      expect(api.notifications.markAllAsRead).toHaveBeenCalledTimes(1);
    });

    it("does not mark anything when all of it was read", async () => {
      server.news = [notification({ isRead: true })];
      await show();

      await within(await region("News")).findByRole("link");
      expect(api.notifications.markAllAsRead).not.toHaveBeenCalled();
    });

    it("reports a failure to mark it as read", async () => {
      api.notifications.markAllAsRead.mockRejectedValue(new Error("down"));
      await show();

      await waitFor(() =>
        expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
          source: "mark_all_notifications_read",
        }),
      );
      expect(toast.error).toHaveBeenCalledWith("Could not mark the news as read");
    });

    it("shows five, and the rest when asked", async () => {
      server.news = Array.from({ length: 7 }, (_, i) =>
        notification({ id: `n-${i}`, isRead: true }),
      );
      const user = userEvent.setup();
      await show();

      const news = await region("News");
      await within(news).findAllByRole("link");
      expect(rows(news)).toHaveLength(5);
      const more = within(news).getByRole("button", { name: "See 2 more" });
      expect(more).toHaveAttribute("aria-expanded", "false");
      await user.click(more);
      expect(rows(news)).toHaveLength(7);
      expect(within(news).getByRole("button", { name: "See less" })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });

    it("can be tried again when it does not load", async () => {
      api.notifications.getNotifications.mockRejectedValueOnce(new Error("down"));
      const user = userEvent.setup();
      await show();

      const news = await region("News");
      const alert = await within(news).findByRole("alert");
      expect(alert).toHaveTextContent("Couldn't load the news.");
      await user.click(within(alert).getByRole("button", { name: "Try again" }));

      expect(await within(news).findByRole("link")).toBeInTheDocument();
    });
  });

  describe("once the last row is answered", () => {
    const nothingElse = () => {
      server.paid = true;
      wallet.listBills.mockResolvedValue(ok([]));
    };
    const accepting = () =>
      api.friends.acceptFriendRequest.mockImplementation(async () => {
        server.requests = [];
        return ok({ success: true });
      });
    const focused = (name: string, level: number) =>
      waitFor(() => expect(screen.getByRole("heading", { level, name })).toHaveFocus());

    it("moves the keyboard to where it says there is nothing left", async () => {
      serve([
        inboxGroup("g-cusco", "Viaje a Cusco", {
          debts: [[LUCIA, ME, 5000]],
          payments: [{ from: LUCIA, to: ME, id: "p-1", amount: 5000 }],
        }),
      ]);
      server.requests = [];
      nothingElse();
      api.payments.confirmPayment.mockImplementation(async () => {
        server.groups = [inboxGroup("g-cusco", "Viaje a Cusco")];
        return ok({ success: true });
      });
      const user = userEvent.setup();
      await show();

      await user.click(await screen.findByRole("button", { name: "Yes, I got it" }));

      await focused("Nothing to sort out", 2);
    });

    it("moves it to the first-group offer for someone with no group", async () => {
      serve([]);
      nothingElse();
      accepting();
      const user = userEvent.setup();
      await show();

      await user.click(await screen.findByRole("button", { name: "Accept Carla Vega" }));

      await focused("You're not in a group yet", 2);
    });

    it("moves it to the page title when a load failure leaves no section", async () => {
      serve([inboxGroup("g-cusco", "Viaje a Cusco")]);
      wallet.getDashboard.mockResolvedValue(refused("down"));
      wallet.listBills.mockResolvedValue(ok([]));
      accepting();
      const user = userEvent.setup();
      await show();

      await user.click(await screen.findByRole("button", { name: "Accept Carla Vega" }));

      await focused("Inbox", 1);
    });
  });

  it("asks for friend requests again while it stays open", async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-31T15:00:00.000Z"));
    server.requests = [];
    await show();
    await now();
    expect(screen.queryByText(/sent you a friend request/)).not.toBeInTheDocument();

    server.requests = [request("f-2", { name: "Diego Rojas" })];
    await act(() => vi.advanceTimersByTimeAsync(120_000));

    expect(await screen.findByText("Diego Rojas sent you a friend request")).toBeInTheDocument();
  });

  describe("states", () => {
    it("waits for everything before listing any of it", async () => {
      api.groups.getBalances.mockReturnValue(new Promise(() => {}));
      await show();

      expect(screen.getByRole("status", { name: "Loading your inbox" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Your turn now" })).not.toBeInTheDocument();
      expect(screen.queryByText("Nothing to sort out")).not.toBeInTheDocument();
    });

    it("says there is nothing to sort out", async () => {
      serve([inboxGroup("g-cusco", "Viaje a Cusco")]);
      server.requests = [];
      server.paid = true;
      wallet.listBills.mockResolvedValue(ok([]));
      await show();

      expect(
        await screen.findByRole("heading", { name: "Nothing to sort out" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("group", { name: "All square" })).toHaveTextContent("0.00");
    });

    it("offers a first group to someone who has none", async () => {
      serve([]);
      server.requests = [];
      server.paid = true;
      wallet.listBills.mockResolvedValue(ok([]));
      const user = userEvent.setup();
      await show();

      await user.click(await screen.findByRole("button", { name: "New group" }));

      expect(await screen.findByRole("dialog", { name: "Create Group" })).toBeInTheDocument();
      expect(screen.getByText("Join with a code")).toBeInTheDocument();
    });

    it("shows no empty section when something did not load", async () => {
      api.groups.listGroups.mockResolvedValue(refused("down"));
      api.friends.listPendingRequests.mockResolvedValue(refused("down"));
      wallet.getDashboard.mockResolvedValue(refused("down"));
      await show();

      expect(await screen.findAllByRole("alert")).toHaveLength(3);
      expect(screen.queryByRole("region", { name: "Your turn now" })).not.toBeInTheDocument();
      // A section that still has rows stays.
      expect(rows(await later())).toHaveLength(1);
    });

    it("names a group that did not load, keeps the rest, and gives no total", async () => {
      api.groups.getBalances.mockImplementation(async ({ groupId }: { groupId: string }) =>
        groupId === "g-depa" ? refused("down") : ok(cusco().balances),
      );
      const user = userEvent.setup();
      await show();

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(
        "Couldn't load Depa en Miraflores. Debts and payments there are missing.",
      );
      expect(screen.getByTestId("pending-payment")).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "In your favor" })).not.toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "You owe overall" })).not.toBeInTheDocument();

      serve();
      await user.click(within(alert).getByRole("button", { name: "Try again" }));

      expect(await screen.findByRole("group", { name: "In your favor" })).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it.each([
      ["the groups", () => api.groups.listGroups, "Couldn't load your groups."],
      ["the bills", () => wallet.getDashboard, "Couldn't load your bills."],
      ["the friend requests", () => api.friends.listPendingRequests, "loadRequestsFailed"],
    ])("says when %s did not load, and tries again", async (_, call, message) => {
      call().mockResolvedValue(refused("down"));
      const user = userEvent.setup();
      await show();

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(message);
      expect(screen.queryByText("Nothing to sort out")).not.toBeInTheDocument();

      serve();
      await user.click(within(alert).getByRole("button", { name: "Try again" }));

      await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    });
  });
});
