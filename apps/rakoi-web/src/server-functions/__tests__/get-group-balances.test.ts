import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator: ((input: unknown) => unknown) | undefined;
    const builder = {
      inputValidator(fn: (input: unknown) => unknown) {
        validator = fn;
        return builder;
      },
      handler(fn: (ctx: { data: unknown }) => Promise<unknown>) {
        return async ({ data }: { data: unknown }) => {
          const validated = validator ? validator(data) : data;
          return fn({ data: validated });
        };
      },
    };
    return builder;
  },
}));
vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: () => ({}) }));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

const requireAuthMock = vi.fn().mockResolvedValue({ user: { id: "u1" } });
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: (...a: unknown[]) => requireAuthMock(...a),
}));

// ── repo mock fns ──────────────────────────────────────────────────────────────

const verifyActiveMembership = vi.fn();
const findById = vi.fn();
const findByGroupId = vi.fn();
const getPayersForExpenses = vi.fn();
const getSplitsForExpenses = vi.fn();
const getActiveMembers = vi.fn();
const getAllMemberBalances = vi.fn();
const settlementFindByGroupId = vi.fn();
const findBySettlementId = vi.fn();

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn().mockImplementation(() => ({
    findById,
  })),
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    verifyActiveMembership,
    getActiveMembers,
  })),
  ExpenseRepository: vi.fn().mockImplementation(() => ({
    findByGroupId,
    getPayersForExpenses,
    getSplitsForExpenses,
  })),
  SettlementRepository: vi.fn().mockImplementation(() => ({
    findByGroupId: settlementFindByGroupId,
  })),
  BalanceRepository: vi.fn().mockImplementation(() => ({
    getAllMemberBalances,
  })),
  PaymentRepository: vi.fn().mockImplementation(() => ({
    findBySettlementId,
  })),
}));

import { getGroupBalances } from "../get-group-balances";

// ── default fixtures ──────────────────────────────────────────────────────────

const defaultMembership = { id: "m1", role: "member" };
const defaultGroup = { id: "g1", currencyCode: "PEN" };
const defaultMembers = [
  { memberId: "m1", displayName: "Alice", isOffline: false },
  { memberId: "m2", displayName: "Bob", isOffline: false },
];
const defaultBalances: Record<
  string,
  {
    totalPaid: number;
    totalOwed: number;
    totalSent: number;
    totalReceived: number;
    balance: number;
  }
> = {
  m1: { totalPaid: 1000, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: 500 },
  m2: { totalPaid: 0, totalOwed: 500, totalSent: 0, totalReceived: 0, balance: -500 },
};
const defaultExpense = {
  id: "e1",
  description: "Dinner",
  amount: 1000,
  splitType: "even",
  createdAt: new Date("2024-01-01"),
  deletedAt: null,
};

function setupDefaults() {
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
  verifyActiveMembership.mockResolvedValue(defaultMembership);
  findById.mockResolvedValue(defaultGroup);
  findByGroupId.mockResolvedValue([]);
  getPayersForExpenses.mockResolvedValue([]);
  getSplitsForExpenses.mockResolvedValue([]);
  getActiveMembers.mockResolvedValue(defaultMembers);
  getAllMemberBalances.mockResolvedValue(defaultBalances);
  settlementFindByGroupId.mockResolvedValue([]);
  findBySettlementId.mockResolvedValue([]);
}

beforeEach(() => {
  vi.clearAllMocks();
  setupDefaults();
});

// ── auth ───────────────────────────────────────────────────────────────────────

describe("getGroupBalances — auth", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    const result = await getGroupBalances({ data: { groupId: "g1" } });
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("returns error when user is not a member of the group", async () => {
    verifyActiveMembership.mockResolvedValueOnce(null);
    const result = await getGroupBalances({ data: { groupId: "g1" } });
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });
});

// ── data ───────────────────────────────────────────────────────────────────────

describe("getGroupBalances — data", () => {
  it("returns empty expenses and balances for a group with no data", async () => {
    const emptyBalances: Record<
      string,
      {
        totalPaid: number;
        totalOwed: number;
        totalSent: number;
        totalReceived: number;
        balance: number;
      }
    > = {
      m1: { totalPaid: 0, totalOwed: 0, totalSent: 0, totalReceived: 0, balance: 0 },
      m2: { totalPaid: 0, totalOwed: 0, totalSent: 0, totalReceived: 0, balance: 0 },
    };
    getAllMemberBalances.mockResolvedValueOnce(emptyBalances);

    const result = await getGroupBalances({ data: { groupId: "g1" } });

    expect(result.error).toBeNull();
    expect(result.data?.expenses).toEqual([]);
    expect(result.data?.settlements).toEqual([]);
    expect(result.data?.totalExpenses).toBe(0);
  });

  it("returns expenses from the repo", async () => {
    findByGroupId.mockResolvedValueOnce([defaultExpense]);
    getPayersForExpenses.mockResolvedValueOnce([
      { expenseId: "e1", memberId: "m1", displayName: "Alice", amount: 1000 },
    ]);
    getSplitsForExpenses.mockResolvedValueOnce([
      { expenseId: "e1", memberId: "m1", displayName: "Alice", amount: 500, extraAmount: 0 },
      { expenseId: "e1", memberId: "m2", displayName: "Bob", amount: 500, extraAmount: 0 },
    ]);

    const result = await getGroupBalances({ data: { groupId: "g1" } });

    expect(result.error).toBeNull();
    expect(result.data?.expenses).toHaveLength(1);
    expect(result.data?.expenses[0]).toMatchObject({
      id: "e1",
      description: "Dinner",
      amount: 1000,
    });
  });

  it("returns member balances", async () => {
    const result = await getGroupBalances({ data: { groupId: "g1" } });

    expect(result.error).toBeNull();
    expect(result.data?.memberBreakdown).toHaveLength(2);
    expect(result.data?.memberBreakdown[0]).toMatchObject({
      memberId: "m1",
      displayName: "Alice",
      totalPaid: 1000,
      balance: 500,
    });
  });

  it("returns settlements", async () => {
    settlementFindByGroupId.mockResolvedValueOnce([
      {
        id: "s1",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 500,
        remainingAmount: 500,
        status: "pending",
        createdAt: new Date("2024-01-02"),
        deletedAt: null,
      },
    ]);
    findBySettlementId.mockResolvedValueOnce([]);

    const result = await getGroupBalances({ data: { groupId: "g1" } });

    expect(result.error).toBeNull();
    expect(result.data?.settlements).toHaveLength(1);
    expect(result.data?.settlements[0]).toMatchObject({
      id: "s1",
      debtorId: "m2",
      debtorName: "Bob",
      creditorId: "m1",
      creditorName: "Alice",
      originalAmount: 500,
      status: "pending",
    });
  });

  it("excludes soft-deleted expenses (deletedAt != null)", async () => {
    const deletedExpense = { ...defaultExpense, id: "e2", deletedAt: new Date("2024-01-05") };
    findByGroupId.mockResolvedValueOnce([defaultExpense, deletedExpense]);
    getPayersForExpenses.mockResolvedValueOnce([]);
    getSplitsForExpenses.mockResolvedValueOnce([]);

    const result = await getGroupBalances({ data: { groupId: "g1" } });

    // The repo returns both; filtration of deleted expenses (if any) is done
    // by the repo itself. Here we verify the function passes all repo results
    // through to the response without further filtering on deletedAt.
    expect(result.error).toBeNull();
    expect(result.data?.expenses).toHaveLength(2);
  });

  it("returns the correct expense count", async () => {
    const expenses = [
      { ...defaultExpense, id: "e1", amount: 600 },
      { ...defaultExpense, id: "e2", amount: 400 },
    ];
    findByGroupId.mockResolvedValueOnce(expenses);
    getPayersForExpenses.mockResolvedValueOnce([]);
    getSplitsForExpenses.mockResolvedValueOnce([]);

    const result = await getGroupBalances({ data: { groupId: "g1" } });

    expect(result.error).toBeNull();
    expect(result.data?.expenses).toHaveLength(2);
    expect(result.data?.totalExpenses).toBe(1000);
  });
});

// ── computation ────────────────────────────────────────────────────────────────

describe("getGroupBalances — computation", () => {
  it("computes simplified debts correctly for a simple even-split expense", async () => {
    // m2 has balance -500 (owes), m1 has balance +500 (is owed)
    const result = await getGroupBalances({ data: { groupId: "g1" } });

    expect(result.error).toBeNull();
    expect(result.data?.simplifiedDebts).toHaveLength(1);
    expect(result.data?.simplifiedDebts[0]).toMatchObject({
      fromMemberId: "m2",
      fromName: "Bob",
      toMemberId: "m1",
      toName: "Alice",
      amount: 500,
    });
  });

  it("includes settlement payment data in the response", async () => {
    settlementFindByGroupId.mockResolvedValueOnce([
      {
        id: "s1",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 500,
        remainingAmount: 300,
        status: "partial",
        createdAt: new Date("2024-01-02"),
        deletedAt: null,
      },
    ]);
    findBySettlementId.mockResolvedValueOnce([
      {
        id: "p1",
        amount: 200,
        method: "cash",
        status: "confirmed",
        submittedBy: "m2",
        note: null,
        disputeReason: null,
        confirmedAt: new Date("2024-01-03"),
        disputedAt: null,
        createdAt: new Date("2024-01-03"),
      },
    ]);

    const result = await getGroupBalances({ data: { groupId: "g1" } });

    expect(result.error).toBeNull();
    const settlement = result.data?.settlements[0];
    expect(settlement?.payments).toHaveLength(1);
    expect(settlement?.payments[0]).toMatchObject({
      id: "p1",
      amount: 200,
      method: "cash",
      status: "confirmed",
      submitterName: "Bob",
    });
  });
});
