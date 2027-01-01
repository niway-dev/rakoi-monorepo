import { beforeEach, describe, expect, it, vi } from "vitest";
import { Effect } from "effect";

import {
  CurrencyChangedConcurrently,
  CurrencyLockedBySettlements,
} from "@rakoi/application/errors";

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
const expenseRepoMock = {
  findByGroupId: vi.fn(),
  getPayersForExpense: vi.fn(),
  getSplitsForExpense: vi.fn(),
};
const ledgerRepoMock = {
  markOutOfSyncBySourceId: vi.fn(),
};

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  GroupRepository: vi.fn(() => ({})),
  GroupInviteRepository: vi.fn(() => ({})),
  NotificationRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => expenseRepoMock),
  BalanceRepository: vi.fn(() => ({})),
  SettlementRepository: vi.fn(() => ({})),
  PaymentRepository: vi.fn(() => ({})),
  LedgerEntryRepository: vi.fn(() => ledgerRepoMock),
}));

const updateExpenseMock = vi.fn();
const createExpenseMock = vi.fn();

vi.mock("@rakoi/application/expenses", async () => {
  const actual = await vi.importActual<typeof import("@rakoi/application/expenses")>(
    "@rakoi/application/expenses",
  );
  return {
    ...actual,
    createExpense: (...args: unknown[]) => createExpenseMock(...args),
    updateExpense: (...args: unknown[]) => updateExpenseMock(...args),
  };
});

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

const updateInput = {
  groupId: "g1",
  expenseId: "e1",
  description: "Cena",
  amount: 1000,
  payers: [{ memberId: "m1", amount: 1000 }],
  currencyCode: "USD",
};

describe("groupsRouter updateExpense", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ledgerRepoMock.markOutOfSyncBySourceId.mockResolvedValue(undefined);
  });

  it("maps CurrencyLockedBySettlements to 409 CURRENCY_LOCKED_BY_SETTLEMENTS", async () => {
    updateExpenseMock.mockReturnValue(Effect.fail(new CurrencyLockedBySettlements()));

    await expect(
      callHandler(groupsRouter.updateExpense as never, { input: updateInput, context: ctx }),
    ).rejects.toMatchObject({
      status: 409,
      code: "CURRENCY_LOCKED_BY_SETTLEMENTS",
    });
  });

  it("maps CurrencyChangedConcurrently to 409 CURRENCY_CHANGED_CONCURRENTLY", async () => {
    updateExpenseMock.mockReturnValue(Effect.fail(new CurrencyChangedConcurrently()));

    await expect(
      callHandler(groupsRouter.updateExpense as never, { input: updateInput, context: ctx }),
    ).rejects.toMatchObject({
      status: 409,
      code: "CURRENCY_CHANGED_CONCURRENTLY",
    });
  });

  it("passes the chosen currency to the use case", async () => {
    updateExpenseMock.mockReturnValue(Effect.succeed({ id: "e1", currencyCode: "USD" }));

    await callHandler(groupsRouter.updateExpense as never, { input: updateInput, context: ctx });

    expect(updateExpenseMock).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: "g1", expenseId: "e1", currencyCode: "USD" }),
      "u_1",
    );
  });
});

describe("groupsRouter createExpense", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes the chosen currency to the use case", async () => {
    createExpenseMock.mockReturnValue(Effect.succeed({ id: "e1", currencyCode: "USD" }));
    memberRepoMock.getActiveMembers.mockResolvedValue([]);
    expenseRepoMock.getSplitsForExpense.mockResolvedValue([]);

    await callHandler(groupsRouter.createExpense as never, { input: updateInput, context: ctx });

    expect(createExpenseMock).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: "g1", currencyCode: "USD" }),
      "u_1",
    );
  });
});
