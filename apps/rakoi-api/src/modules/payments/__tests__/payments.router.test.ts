import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../env", () => ({
  env: { DATABASE_URL: "postgresql://fake" },
}));

vi.mock("@rakoi/infra-db/client", () => ({
  createDatabaseClient: vi.fn(() => ({})),
}));

vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  const { MemberRepo, PaymentRepo, SettlementRepo, GroupRepo, NotificationRepo, ExpenseRepo } =
    await import("@rakoi/application/services");
  const stubMemberRepo = {} as unknown as InstanceType<typeof MemberRepo>;
  const stubPaymentRepo = {} as unknown as InstanceType<typeof PaymentRepo>;
  const stubSettlementRepo = {} as unknown as InstanceType<typeof SettlementRepo>;
  const stubGroupRepo = {} as unknown as InstanceType<typeof GroupRepo>;
  const stubNotificationRepo = {} as unknown as InstanceType<typeof NotificationRepo>;
  const stubExpenseRepo = {} as unknown as InstanceType<typeof ExpenseRepo>;
  return {
    MemberRepoLive: vi.fn(() => Layer.succeed(MemberRepo, stubMemberRepo)),
    PaymentRepoLive: vi.fn(() => Layer.succeed(PaymentRepo, stubPaymentRepo)),
    SettlementRepoLive: vi.fn(() => Layer.succeed(SettlementRepo, stubSettlementRepo)),
    GroupRepoLive: vi.fn(() => Layer.succeed(GroupRepo, stubGroupRepo)),
    NotificationRepoLive: vi.fn(() => Layer.succeed(NotificationRepo, stubNotificationRepo)),
    ExpenseRepoLive: vi.fn(() => Layer.succeed(ExpenseRepo, stubExpenseRepo)),
  };
});

const memberRepoMock = {
  verifyActiveMembership: vi.fn(),
  getActiveMembers: vi.fn(),
};
const groupRepoMock = {
  findById: vi.fn(),
};
const notificationRepoMock = {
  findRecentByType: vi.fn(),
  create: vi.fn(),
};

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  GroupRepository: vi.fn(() => groupRepoMock),
  NotificationRepository: vi.fn(() => notificationRepoMock),
}));

vi.mock("../../../middleware/auth", () => ({
  authMiddleware: {
    "~orpc": { middlewares: [], inputValidationIndex: 0, outputValidationIndex: 0 },
  },
}));

const { paymentsRouter } = await import("../payments.router");

type HandlerOptions = {
  input: unknown;
  context: { user: { id: string; name: string }; headers?: Headers };
};

function callHandler(
  procedure: { "~orpc": { handler: (opts: HandlerOptions) => Promise<unknown> } },
  opts: HandlerOptions,
) {
  return procedure["~orpc"].handler(opts);
}

const ctx = { user: { id: "u_1", name: "Ana" } };

const baseInput = { groupId: "g_1", debtorMemberId: "m_2", amount: 1250 };

describe("paymentsRouter sendReminder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    memberRepoMock.verifyActiveMembership.mockResolvedValue({ id: "m_1" });
    memberRepoMock.getActiveMembers.mockResolvedValue([
      { memberId: "m_2", userId: "u_2", displayName: "Luis", isOffline: false },
    ]);
    groupRepoMock.findById.mockResolvedValue({
      id: "g_1",
      name: "Depa",
      currencyCode: "PEN",
    });
    notificationRepoMock.findRecentByType.mockResolvedValue([]);
    notificationRepoMock.create.mockResolvedValue({});
  });

  it("formats the reminder with the group currency when currency is omitted", async () => {
    const result = await callHandler(paymentsRouter.sendReminder as never, {
      input: baseInput,
      context: ctx,
    });

    expect(result).toEqual({ data: { success: true }, error: null });
    expect(notificationRepoMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Ana reminds you: S/12.50",
        body: "You owe S/12.50 in Depa",
      }),
    );
  });

  it("formats the reminder with the provided currency over the group currency", async () => {
    await callHandler(paymentsRouter.sendReminder as never, {
      input: { ...baseInput, currency: "USD" },
      context: ctx,
    });

    expect(notificationRepoMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Ana reminds you: US$12.50",
        body: "You owe US$12.50 in Depa",
      }),
    );
  });

  it("stores the reminder's currency in the notification data", async () => {
    await callHandler(paymentsRouter.sendReminder as never, {
      input: baseInput,
      context: ctx,
    });
    await callHandler(paymentsRouter.sendReminder as never, {
      input: { ...baseInput, currency: "USD" },
      context: ctx,
    });

    const datas = notificationRepoMock.create.mock.calls.map(
      (call) => JSON.parse((call[0] as { data: string }).data) as { currency?: string },
    );
    expect(datas.map((data) => data.currency)).toEqual(["PEN", "USD"]);
  });

  it("allows a USD reminder after a PEN one in the same group", async () => {
    notificationRepoMock.findRecentByType.mockResolvedValue([
      { data: JSON.stringify({ group_id: "g_1", currency: "PEN" }) },
    ]);

    const result = await callHandler(paymentsRouter.sendReminder as never, {
      input: { ...baseInput, currency: "USD" },
      context: ctx,
    });

    expect(result).toEqual({ data: { success: true }, error: null });
    expect(notificationRepoMock.create).toHaveBeenCalledTimes(1);
  });

  it("blocks a second USD reminder after a USD one", async () => {
    notificationRepoMock.findRecentByType.mockResolvedValue([
      { data: JSON.stringify({ group_id: "g_1", currency: "USD" }) },
    ]);

    await expect(
      callHandler(paymentsRouter.sendReminder as never, {
        input: { ...baseInput, currency: "USD" },
        context: ctx,
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(notificationRepoMock.create).not.toHaveBeenCalled();
  });

  it("counts a stored reminder without currency as the group's currency", async () => {
    notificationRepoMock.findRecentByType.mockResolvedValue([
      { data: JSON.stringify({ group_id: "g_1" }) },
    ]);

    await expect(
      callHandler(paymentsRouter.sendReminder as never, {
        input: baseInput,
        context: ctx,
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });

    const result = await callHandler(paymentsRouter.sendReminder as never, {
      input: { ...baseInput, currency: "USD" },
      context: ctx,
    });
    expect(result).toEqual({ data: { success: true }, error: null });
  });

  it("counts a stored reminder without currency as a non-PEN group's currency", async () => {
    groupRepoMock.findById.mockResolvedValue({
      id: "g_1",
      name: "Depa",
      currencyCode: "USD",
    });
    notificationRepoMock.findRecentByType.mockResolvedValue([
      { data: JSON.stringify({ group_id: "g_1" }) },
    ]);

    await expect(
      callHandler(paymentsRouter.sendReminder as never, {
        input: baseInput,
        context: ctx,
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("treats an empty stored currency as the group's currency", async () => {
    groupRepoMock.findById.mockResolvedValue({
      id: "g_1",
      name: "Depa",
      currencyCode: "USD",
    });
    notificationRepoMock.findRecentByType.mockResolvedValue([
      { data: JSON.stringify({ group_id: "g_1", currency: "" }) },
    ]);

    await expect(
      callHandler(paymentsRouter.sendReminder as never, {
        input: baseInput,
        context: ctx,
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});
