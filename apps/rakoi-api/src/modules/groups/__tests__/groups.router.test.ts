import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../env", () => ({
  env: { DATABASE_URL: "postgresql://fake" },
}));

vi.mock("@rakoi/infra-db/client", () => ({
  createDatabaseClient: vi.fn(() => ({})),
}));

vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  const {
    MemberRepo,
    PaymentRepo,
    SettlementRepo,
    GroupRepo,
    GroupInviteRepo,
    ExpenseRepo,
    BalanceRepo,
    NotificationRepo,
    LedgerEntryRepo,
  } = await import("@rakoi/application/services");
  const stub = (tag: never) => vi.fn(() => Layer.succeed(tag, {} as never));
  return {
    MemberRepoLive: stub(MemberRepo as never),
    PaymentRepoLive: stub(PaymentRepo as never),
    SettlementRepoLive: stub(SettlementRepo as never),
    GroupRepoLive: stub(GroupRepo as never),
    GroupInviteRepoLive: stub(GroupInviteRepo as never),
    ExpenseRepoLive: stub(ExpenseRepo as never),
    BalanceRepoLive: stub(BalanceRepo as never),
    NotificationRepoLive: stub(NotificationRepo as never),
    LedgerEntryRepoLive: stub(LedgerEntryRepo as never),
  };
});

const memberRepoMock = {
  verifyActiveMembership: vi.fn(),
  getActiveMembers: vi.fn(),
};
const groupRepoMock = { findById: vi.fn() };
const expenseRepoMock = {
  findByGroupId: vi.fn(),
  getPayersForExpense: vi.fn(),
  getSplitsForExpense: vi.fn(),
};
const balanceRepoMock = { getAllMemberBalances: vi.fn() };
const settlementRepoMock = { findByGroupId: vi.fn() };
const paymentRepoMock = { findBySettlementId: vi.fn() };

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  GroupRepository: vi.fn(() => groupRepoMock),
  GroupInviteRepository: vi.fn(() => ({})),
  NotificationRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => expenseRepoMock),
  BalanceRepository: vi.fn(() => balanceRepoMock),
  SettlementRepository: vi.fn(() => settlementRepoMock),
  PaymentRepository: vi.fn(() => paymentRepoMock),
  LedgerEntryRepository: vi.fn(() => ({})),
}));

vi.mock("../../../middleware/auth", () => ({
  authMiddleware: {
    "~orpc": { middlewares: [], inputValidationIndex: 0, outputValidationIndex: 0 },
  },
}));

const { groupsRouter } = await import("../groups.router");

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

const penExpense = {
  id: "e1",
  description: "PEN",
  amount: 1000,
  currencyCode: "PEN",
  splitType: "even",
  createdAt: new Date("2027-01-01T00:00:00Z"),
};
const usdExpense = {
  id: "e2",
  description: "USD",
  amount: 500,
  currencyCode: "USD",
  splitType: "even",
  createdAt: new Date("2027-01-01T00:00:00Z"),
};

function setupBalances() {
  memberRepoMock.verifyActiveMembership.mockResolvedValue({ id: "m1", role: "member" });
  groupRepoMock.findById.mockResolvedValue({ id: "g1", currencyCode: "PEN" });
  memberRepoMock.getActiveMembers.mockResolvedValue([
    { memberId: "m1", userId: "u_1", displayName: "Ana", isOffline: false },
    { memberId: "m2", userId: null, displayName: "Luis", isOffline: true },
  ]);
  expenseRepoMock.findByGroupId.mockResolvedValue([penExpense, usdExpense]);
  expenseRepoMock.getPayersForExpense.mockImplementation(async (id: string) => [
    {
      memberId: "m1",
      displayName: "Ana",
      amount: id === "e1" ? 1000 : 500,
    },
  ]);
  expenseRepoMock.getSplitsForExpense.mockImplementation(async (id: string) => {
    const half = id === "e1" ? 500 : 250;
    return [
      { memberId: "m1", displayName: "Ana", amount: half, extraAmount: 0 },
      { memberId: "m2", displayName: "Luis", amount: half, extraAmount: 0 },
    ];
  });
  balanceRepoMock.getAllMemberBalances.mockResolvedValue({
    m1: { totalPaid: 1000, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: 500 },
    m2: { totalPaid: 0, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: -500 },
  });
  settlementRepoMock.findByGroupId.mockResolvedValue([]);
}

describe("groupsRouter getBalances", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupBalances();
  });

  it("counts only the group currency in old fields and keeps every currency in the new ones", async () => {
    const result = (await callHandler(groupsRouter.getBalances as never, {
      input: { groupId: "g1" },
      context: ctx,
    })) as {
      data: {
        totalExpenses: number;
        memberBreakdown: Array<{ memberId: string; balance: number }>;
        simplifiedDebts: Array<{ amount: number }>;
        balancesByCurrency: Array<{ memberId: string; currency: string; amountMinor: number }>;
        simplifiedDebtsByCurrency: Array<{ currency: string; amountMinor: number }>;
      };
    };

    expect(result.data.totalExpenses).toBe(1000);
    expect(result.data.memberBreakdown).toMatchObject([
      { memberId: "m1", balance: 500 },
      { memberId: "m2", balance: -500 },
    ]);
    expect(result.data.simplifiedDebts).toEqual([expect.objectContaining({ amount: 500 })]);
    expect(result.data.balancesByCurrency).toEqual(
      expect.arrayContaining([
        { memberId: "m1", currency: "PEN", amountMinor: 500 },
        { memberId: "m2", currency: "PEN", amountMinor: -500 },
        { memberId: "m1", currency: "USD", amountMinor: 250 },
        { memberId: "m2", currency: "USD", amountMinor: -250 },
      ]),
    );
    expect(result.data.simplifiedDebtsByCurrency).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: "PEN", amountMinor: 500 }),
        expect.objectContaining({ currency: "USD", amountMinor: 250 }),
      ]),
    );
  });

  it("leaves the PEN debt intact after a confirmed payment on a USD settlement", async () => {
    settlementRepoMock.findByGroupId.mockResolvedValue([
      {
        id: "s1",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 250,
        remainingAmount: 150,
        status: "partial",
        fromCurrency: "USD",
        createdAt: new Date("2027-01-02T00:00:00Z"),
        deletedAt: null,
      },
    ]);
    paymentRepoMock.findBySettlementId.mockResolvedValue([
      {
        id: "p1",
        amount: 100,
        method: "cash",
        status: "confirmed",
        submittedBy: "m1",
        note: null,
        disputeReason: null,
        confirmedAt: new Date("2027-01-02T00:00:00Z"),
        disputedAt: null,
        createdAt: new Date("2027-01-02T00:00:00Z"),
      },
    ]);

    const result = (await callHandler(groupsRouter.getBalances as never, {
      input: { groupId: "g1" },
      context: ctx,
    })) as {
      data: {
        simplifiedDebts: Array<{ amount: number }>;
        simplifiedDebtsByCurrency: Array<{ currency: string; amountMinor: number }>;
      };
    };

    expect(result.data.simplifiedDebts).toEqual([expect.objectContaining({ amount: 500 })]);
    expect(result.data.simplifiedDebtsByCurrency).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: "PEN", amountMinor: 500 }),
        expect.objectContaining({ currency: "USD", amountMinor: 150 }),
      ]),
    );
  });

  it("returns toCurrency, rate and toAmount on settlement rows", async () => {
    settlementRepoMock.findByGroupId.mockResolvedValue([
      {
        id: "s-cross",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 10000,
        remainingAmount: 10000,
        status: "pending",
        fromCurrency: "USD",
        toCurrency: "PEN",
        rate: "3.75000000",
        rateSource: "manual",
        toAmount: 37500,
        createdAt: new Date("2027-01-02T00:00:00Z"),
        deletedAt: null,
      },
    ]);
    paymentRepoMock.findBySettlementId.mockResolvedValue([]);

    const result = (await callHandler(groupsRouter.getBalances as never, {
      input: { groupId: "g1" },
      context: ctx,
    })) as {
      data: {
        settlements: Array<{
          id: string;
          toCurrency?: string | null;
          rate?: string | null;
          toAmount?: number | null;
        }>;
      };
    };

    expect(result.data.settlements[0]).toMatchObject({
      id: "s-cross",
      toCurrency: "PEN",
      rate: "3.75000000",
      toAmount: 37500,
    });
  });

  it("reads a NULL settlement currency as the group's currency", async () => {
    settlementRepoMock.findByGroupId.mockResolvedValue([
      {
        id: "s1",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 500,
        remainingAmount: 400,
        status: "partial",
        fromCurrency: null,
        createdAt: new Date("2027-01-02T00:00:00Z"),
        deletedAt: null,
      },
    ]);
    paymentRepoMock.findBySettlementId.mockResolvedValue([
      {
        id: "p1",
        amount: 100,
        method: "cash",
        status: "confirmed",
        submittedBy: "m1",
        note: null,
        disputeReason: null,
        confirmedAt: new Date("2027-01-02T00:00:00Z"),
        disputedAt: null,
        createdAt: new Date("2027-01-02T00:00:00Z"),
      },
    ]);

    const result = (await callHandler(groupsRouter.getBalances as never, {
      input: { groupId: "g1" },
      context: ctx,
    })) as {
      data: {
        simplifiedDebtsByCurrency: Array<{ currency: string; amountMinor: number }>;
      };
    };

    expect(result.data.simplifiedDebtsByCurrency).toContainEqual(
      expect.objectContaining({ currency: "PEN", amountMinor: 400 }),
    );
  });
});
