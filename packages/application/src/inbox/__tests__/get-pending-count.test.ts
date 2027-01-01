import { beforeEach, describe, expect, it, vi } from "vitest";
import { Effect, Layer } from "effect";
import { LEDGER_ENTRY_STATUS, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import { makeGroup } from "@rakoi/domain/testing";
import { getPendingCount } from "../get-pending-count";
import {
  FriendshipRepo,
  GroupRepo,
  LedgerEntryRepo,
  MemberRepo,
  PaymentRepo,
  RecurringBillRepo,
} from "../../services";
import {
  mockFriendshipRepo,
  mockGroupRepo,
  mockLedgerEntryRepo,
  mockMemberRepo,
  mockPaymentRepo,
  mockRecurringBillRepo,
} from "../../__tests__/mocks/repos";

const member = mockMemberRepo();
const group = mockGroupRepo();
const payment = mockPaymentRepo();
const bill = mockRecurringBillRepo();
const ledger = mockLedgerEntryRepo();
const friendship = mockFriendshipRepo();

const layer = Layer.mergeAll(
  Layer.succeed(MemberRepo, member),
  Layer.succeed(GroupRepo, group),
  Layer.succeed(PaymentRepo, payment),
  Layer.succeed(RecurringBillRepo, bill),
  Layer.succeed(LedgerEntryRepo, ledger),
  Layer.succeed(FriendshipRepo, friendship),
);

const MID_MONTH = new Date("2026-12-15T17:00:00Z");

const count = (today = "2026-12-15", now = MID_MONTH) =>
  Effect.runPromise(getPendingCount("user-1", today, now).pipe(Effect.provide(layer)));

const card = (billId: string, dueDate: string, status: string = LEDGER_ENTRY_STATUS.PENDING) => ({
  entryId: `entry-${billId}`,
  billEntryId: `bill-entry-${billId}`,
  billId,
  name: billId,
  category: "utilities",
  amount: 1000,
  baseAmount: 1000,
  currency: "PEN",
  dueDate: new Date(`${dueDate}T00:00:00Z`),
  note: null,
  status,
});

const pendingCards = (byMonth: Record<string, ReturnType<typeof card>[]>) =>
  vi
    .mocked(bill.findPendingBillCardsForMonth)
    .mockImplementation(async (_userId, month) => byMonth[month] ?? []);

const membership = (groupId: string, memberId: string) => ({ groupId, memberId, pinnedAt: null });

const request = (friendshipId: string) => ({
  friendshipId,
  userId: `user-${friendshipId}`,
  name: "Ana",
  email: "ana@example.com",
  image: null,
  createdAt: new Date(),
});

/** The months whose missing entries were asked for. */
const ensuredMonths = () =>
  vi.mocked(bill.findEntriesByUserIdAndMonth).mock.calls.map(([, month]) => month);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(member.getGroupIdsForUser).mockResolvedValue([]);
  vi.mocked(group.findByIds).mockResolvedValue([]);
  vi.mocked(payment.countAwaitingConfirmation).mockResolvedValue(0);
  vi.mocked(bill.findActiveBillsByUserId).mockResolvedValue([]);
  pendingCards({});
  vi.mocked(friendship.getPendingReceived).mockResolvedValue([]);
});

describe("getPendingCount", () => {
  it("is zero when nothing is waiting", async () => {
    expect(await count()).toEqual(0);
  });

  it("adds payments to confirm, bills that are due and friend requests", async () => {
    vi.mocked(payment.countAwaitingConfirmation).mockResolvedValue(2);
    pendingCards({ "2026-12": [card("rent", "2026-12-01")] });
    vi.mocked(friendship.getPendingReceived).mockResolvedValue([request("f1"), request("f2")]);

    expect(await count()).toEqual(5);
    expect(friendship.getPendingReceived).toHaveBeenCalledWith("user-1");
  });

  it("asks only about my own memberships in groups that are not archived or deleted", async () => {
    vi.mocked(member.getGroupIdsForUser).mockResolvedValue([
      membership("g-open", "m-open"),
      membership("g-archived", "m-archived"),
      membership("g-deleted", "m-deleted"),
    ]);
    // A deleted group is not returned at all.
    vi.mocked(group.findByIds).mockResolvedValue([
      makeGroup({ id: "g-open" }),
      makeGroup({ id: "g-archived", archivedAt: new Date() }),
    ]);

    await count();

    expect(member.getGroupIdsForUser).toHaveBeenCalledWith("user-1");
    expect(payment.countAwaitingConfirmation).toHaveBeenCalledWith(["m-open"]);
  });

  it("counts the pending expenses of this month and the last that are due by today", async () => {
    pendingCards({
      "2026-11": [card("water", "2026-11-20")],
      "2026-12": [
        card("rent", "2026-12-15"),
        card("power", "2026-12-16"),
        card("gym", "2026-12-01", LEDGER_ENTRY_STATUS.SKIPPED),
      ],
      "2026-10": [card("old", "2026-10-01")],
    });

    expect(await count()).toEqual(2);
    expect(bill.findPendingBillCardsForMonth).toHaveBeenCalledWith("user-1", "2026-12", {
      type: LEDGER_ENTRY_TYPE.EXPENSE,
    });
  });

  it("counts a bill once in a month, however many rows it comes with", async () => {
    pendingCards({
      "2026-12": [card("rent", "2026-12-01"), card("rent", "2026-12-01")],
    });

    expect(await count()).toEqual(1);
  });

  it("creates the missing entries of the current month before counting", async () => {
    vi.mocked(bill.findActiveBillsByUserId).mockResolvedValue([
      { id: "rent", createdAt: new Date("2026-01-10T12:00:00Z") } as never,
    ]);
    vi.mocked(bill.findEntriesByUserIdAndMonth).mockResolvedValue([
      { recurringBillId: "rent" } as never,
    ]);

    await count();

    expect(ensuredMonths()).toEqual(["2026-12"]);
  });

  it("creates last month's too while someone, somewhere, is still in it", async () => {
    vi.mocked(bill.findActiveBillsByUserId).mockResolvedValue([
      // Created in January, Lima time: it owes nothing for December.
      {
        id: "new",
        amount: 100,
        dueDayOfMonth: 1,
        createdAt: new Date("2027-01-01T06:00:00Z"),
      } as never,
    ]);
    vi.mocked(bill.findEntriesByUserIdAndMonth).mockResolvedValue([]);
    vi.mocked(bill.createEntry).mockResolvedValue({ id: "bill-entry" } as never);
    vi.mocked(ledger.create).mockResolvedValue({ id: "ledger-entry" } as never);

    await count("2027-01-01", new Date("2027-01-01T07:00:00Z"));

    expect(ensuredMonths().sort()).toEqual(["2026-12", "2027-01"]);
    expect(vi.mocked(bill.createEntry).mock.calls.map(([data]) => data.month)).toEqual(["2027-01"]);
  });

  it("creates no entry for a day nobody is in", async () => {
    await count("2028-06-10");

    expect(bill.findActiveBillsByUserId).not.toHaveBeenCalled();
  });

  it("still counts when the missing entries cannot be created", async () => {
    vi.mocked(bill.findActiveBillsByUserId).mockRejectedValue(new Error("down"));
    vi.mocked(payment.countAwaitingConfirmation).mockResolvedValue(2);
    pendingCards({ "2026-12": [card("rent", "2026-12-01")] });

    expect(await count()).toEqual(3);
  });

  it("fails rather than give a partial number", async () => {
    vi.mocked(friendship.getPendingReceived).mockRejectedValue(new Error("down"));

    await expect(count()).rejects.toThrow();
  });
});
