import { beforeEach, describe, expect, it, vi } from "vitest";
import { Effect } from "effect";

vi.mock("../../../env", () => ({
  env: { DATABASE_URL: "postgresql://fake" },
}));

vi.mock("@rakoi/infra-db/client", () => ({
  createDatabaseClient: vi.fn(() => ({})),
}));

vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  return Object.fromEntries(
    [
      "MemberRepoLive",
      "GroupRepoLive",
      "PaymentRepoLive",
      "LedgerEntryRepoLive",
      "RecurringBillRepoLive",
      "FriendshipRepoLive",
    ].map((name) => [name, vi.fn(() => Layer.empty)]),
  );
});

const getPendingCount = vi.fn();
vi.mock("@rakoi/application/inbox", () => ({
  getPendingCount: (...args: unknown[]) => getPendingCount(...args),
}));

vi.mock("../../../middleware/auth", () => ({
  authMiddleware: {
    "~orpc": { middlewares: [], inputValidationIndex: 0, outputValidationIndex: 0 },
  },
}));

const { inboxRouter } = await import("../inbox.router");

type HandlerOptions = { input: unknown; context: { user: { id: string } } };

const call = (input: unknown) =>
  (
    inboxRouter.getPendingCount as unknown as {
      "~orpc": { handler: (opts: HandlerOptions) => Promise<unknown> };
    }
  )["~orpc"].handler({ input, context: { user: { id: "u_1" } } });

describe("inboxRouter getPendingCount", () => {
  beforeEach(() => vi.clearAllMocks());

  it("counts for the signed-in person on the day they are in", async () => {
    getPendingCount.mockReturnValue(Effect.succeed(3));

    // Whatever else is sent, whose count it is comes from the session.
    const result = await call({ today: "2026-12-15", userId: "u_2" });

    expect(result).toEqual({ data: { count: 3 }, error: null });
    expect(getPendingCount).toHaveBeenCalledWith("u_1", "2026-12-15");
  });

  it("answers with an error, not a number, when it cannot count", async () => {
    getPendingCount.mockReturnValue(Effect.fail(new Error("down")));

    await expect(call({ today: "2026-12-15" })).rejects.toThrow("Failed to count pending items");
  });
});
