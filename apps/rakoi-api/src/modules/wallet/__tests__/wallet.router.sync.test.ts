import { beforeEach, describe, expect, it, vi } from "vitest";
import { Effect } from "effect";

const { dbMock, ledgerRepoMock, memberRepoMock, expenseRepoMock, syncLedgerEntryMock } = vi.hoisted(
  () => ({
    dbMock: { select: vi.fn() },
    ledgerRepoMock: { findById: vi.fn() },
    memberRepoMock: { verifyActiveMembership: vi.fn() },
    expenseRepoMock: { getSplitsForExpense: vi.fn() },
    syncLedgerEntryMock: vi.fn(),
  }),
);

vi.mock("../../../env", () => ({
  env: { DATABASE_URL: "postgresql://fake" },
}));

vi.mock("@rakoi/infra-db/client", () => ({
  createDatabaseClient: vi.fn(() => dbMock),
  createTransactionalClient: vi.fn(),
}));

vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  const { LedgerEntryRepo, RecurringBillRepo, MemberRepo, GroupRepo, RecurringConfigRepo } =
    await import("@rakoi/application/services");
  const stub = (tag: never) => vi.fn(() => Layer.succeed(tag, {} as never));
  return {
    LedgerEntryRepoLive: stub(LedgerEntryRepo as never),
    RecurringBillRepoLive: stub(RecurringBillRepo as never),
    MemberRepoLive: stub(MemberRepo as never),
    GroupRepoLive: stub(GroupRepo as never),
    RecurringConfigRepoLive: stub(RecurringConfigRepo as never),
  };
});

vi.mock("@rakoi/infra-db/repositories", () => ({
  LedgerEntryRepository: vi.fn(() => ledgerRepoMock),
  RecurringBillRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => expenseRepoMock),
  GroupMemberRepository: vi.fn(() => memberRepoMock),
}));

vi.mock("@rakoi/application/wallet", async () => {
  const actual = await vi.importActual<typeof import("@rakoi/application/wallet")>(
    "@rakoi/application/wallet",
  );
  return {
    ...actual,
    syncLedgerEntry: (...args: unknown[]) => syncLedgerEntryMock(...args),
  };
});

vi.mock("../../../middleware/auth", () => ({
  authMiddleware: {
    "~orpc": { middlewares: [], inputValidationIndex: 0, outputValidationIndex: 0 },
  },
}));

const { walletRouter } = await import("../wallet.router");

type HandlerOptions = {
  input: unknown;
  context: { user: { id: string } };
};

function callHandler(
  procedure: { "~orpc": { handler: (opts: HandlerOptions) => Promise<unknown> } },
  opts: HandlerOptions,
) {
  return procedure["~orpc"].handler(opts);
}

describe("walletRouter syncEntry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ledgerRepoMock.findById.mockResolvedValue({
      id: "entry1",
      userId: "u1",
      sourceId: "e1",
      amount: 100,
      currency: "PEN",
    });
    dbMock.select.mockReturnValue({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(async () => [{ groupId: "g1", currencyCode: "USD" }]),
        })),
      })),
    });
    memberRepoMock.verifyActiveMembership.mockResolvedValue({ id: "m1" });
    expenseRepoMock.getSplitsForExpense.mockResolvedValue([{ memberId: "m1", amount: 250 }]);
    syncLedgerEntryMock.mockReturnValue(
      Effect.succeed({ id: "entry1", amount: 250, currency: "USD" }),
    );
  });

  it("passes the expense's currency and split amount to the sync use case", async () => {
    const result = await callHandler(walletRouter.syncEntry as never, {
      input: { id: "entry1" },
      context: { user: { id: "u1" } },
    });

    expect(syncLedgerEntryMock).toHaveBeenCalledWith(
      { entryId: "entry1", newAmount: 250, currency: "USD" },
      "u1",
    );
    expect(result).toEqual({ data: { id: "entry1", amount: 250, currency: "USD" }, error: null });
  });

  it("keeps the entry's own amount and currency when the member has no split row", async () => {
    expenseRepoMock.getSplitsForExpense.mockResolvedValue([{ memberId: "m-other", amount: 400 }]);
    syncLedgerEntryMock.mockReturnValue(
      Effect.succeed({ id: "entry1", amount: 100, currency: "PEN" }),
    );

    const result = await callHandler(walletRouter.syncEntry as never, {
      input: { id: "entry1" },
      context: { user: { id: "u1" } },
    });

    expect(syncLedgerEntryMock).toHaveBeenCalledWith(
      { entryId: "entry1", newAmount: 100, currency: "PEN" },
      "u1",
    );
    expect(result).toEqual({
      data: { id: "entry1", amount: 100, currency: "PEN" },
      error: null,
    });
  });
});
