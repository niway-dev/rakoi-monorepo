import { beforeEach, describe, expect, it, vi } from "vitest";
import { shareSnapshotSchema } from "@rakoi/api-contract";

vi.mock("../../../env", () => ({
  env: { DATABASE_URL: "postgresql://fake" },
}));

vi.mock("@rakoi/infra-db/client", () => ({
  createDatabaseClient: vi.fn(() => ({})),
}));

const memberRepoMock = {
  verifyActiveMembership: vi.fn(),
  getActiveMembers: vi.fn(),
};
const groupRepoMock = { findById: vi.fn() };
const balanceRepoMock = {
  getAllMemberBalances: vi.fn(),
  getBalancesByCurrencyForMembers: vi.fn(),
};
const expenseRepoMock = { getStats: vi.fn() };
const shareSummaryRepoMock = {
  findActiveByGroupId: vi.fn(),
  create: vi.fn(),
  updateSnapshot: vi.fn(),
};

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn(() => groupRepoMock),
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  BalanceRepository: vi.fn(() => balanceRepoMock),
  ShareSummaryRepository: vi.fn(() => shareSummaryRepoMock),
  ExpenseRepository: vi.fn(() => expenseRepoMock),
}));

vi.mock("../../../middleware/auth", () => ({
  authMiddleware: {
    "~orpc": { middlewares: [], inputValidationIndex: 0, outputValidationIndex: 0 },
  },
}));

const { sharingRouter } = await import("../sharing.router");

type HandlerOptions = {
  input: unknown;
  context: { user: { id: string; name: string } };
};

function callHandler(
  procedure: { "~orpc": { handler: (opts: HandlerOptions) => Promise<unknown> } },
  opts: HandlerOptions,
) {
  return procedure["~orpc"].handler(opts);
}

const ctx = { user: { id: "u_1", name: "Ana" } };

describe("sharingRouter generateShareSummary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    memberRepoMock.verifyActiveMembership.mockResolvedValue({ id: "m1" });
    memberRepoMock.getActiveMembers.mockResolvedValue([
      { memberId: "m1", userId: "u_1", displayName: "Ana", isOffline: false },
      { memberId: "m2", userId: null, displayName: "Luis", isOffline: true },
    ]);
    groupRepoMock.findById.mockResolvedValue({ id: "g1", name: "Viaje", currencyCode: "PEN" });
    balanceRepoMock.getAllMemberBalances.mockResolvedValue({
      m1: { totalPaid: 1000, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: 500 },
      m2: { totalPaid: 0, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: -500 },
    });
    balanceRepoMock.getBalancesByCurrencyForMembers.mockResolvedValue([
      { groupId: "g1", memberId: "m1", currency: "PEN", amountMinor: 500 },
      { groupId: "g1", memberId: "m2", currency: "PEN", amountMinor: -500 },
      { groupId: "g1", memberId: "m1", currency: "USD", amountMinor: 250 },
      { groupId: "g1", memberId: "m2", currency: "USD", amountMinor: -250 },
    ]);
    expenseRepoMock.getStats.mockResolvedValue({
      totalExpenses: 1000,
      expenseCount: 2,
      totalsByCurrency: [
        { currency: "PEN", amountMinor: 1000 },
        { currency: "USD", amountMinor: 500 },
      ],
    });
    shareSummaryRepoMock.findActiveByGroupId.mockResolvedValue(null);
    shareSummaryRepoMock.create.mockImplementation(async (data: Record<string, unknown>) => ({
      id: "ss1",
      slug: data.slug,
      ...data,
    }));
  });

  it("stores old PEN-only fields beside totals, balances and debts per currency", async () => {
    const result = (await callHandler(sharingRouter.generateShareSummary as never, {
      input: { groupId: "g1" },
      context: ctx,
    })) as { data: { slug: string } };

    expect(result.data.slug).toContain("viaje");
    expect(expenseRepoMock.getStats).toHaveBeenCalledWith("g1");
    expect(balanceRepoMock.getBalancesByCurrencyForMembers).toHaveBeenCalledWith([
      { groupId: "g1", memberId: "m1" },
      { groupId: "g1", memberId: "m2" },
    ]);

    const created = shareSummaryRepoMock.create.mock.calls[0]![0] as { snapshot: string };
    const snapshot = shareSnapshotSchema.parse(JSON.parse(created.snapshot));

    expect(snapshot.total_expenses).toBe(1000);
    expect(snapshot.members.map((m) => ({ id: m.member_id, balance: m.balance }))).toEqual([
      { id: "m1", balance: 500 },
      { id: "m2", balance: -500 },
    ]);
    expect(snapshot.settlements).toEqual([
      expect.objectContaining({
        from_member_id: "m2",
        to_member_id: "m1",
        amount: 500,
      }),
    ]);
    expect(snapshot.total_expenses_by_currency).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 500 },
    ]);
    expect(snapshot.balances_by_currency).toEqual(
      expect.arrayContaining([
        { member_id: "m1", currency: "PEN", amountMinor: 500 },
        { member_id: "m2", currency: "USD", amountMinor: -250 },
      ]),
    );
    expect(snapshot.simplified_debts_by_currency).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: "PEN", amountMinor: 500 }),
        expect.objectContaining({ currency: "USD", amountMinor: 250 }),
      ]),
    );
  });

  it("uses the group-currency expense total even when a payer left the group", async () => {
    balanceRepoMock.getAllMemberBalances.mockResolvedValue({
      m1: { totalPaid: 500, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: 0 },
      m2: { totalPaid: 0, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: -500 },
    });

    await callHandler(sharingRouter.generateShareSummary as never, {
      input: { groupId: "g1" },
      context: ctx,
    });

    const created = shareSummaryRepoMock.create.mock.calls[0]![0] as { snapshot: string };
    const snapshot = shareSnapshotSchema.parse(JSON.parse(created.snapshot));

    expect(snapshot.total_expenses).toBe(1000);
    expect(snapshot.total_expenses_by_currency).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 500 },
    ]);
  });
});
