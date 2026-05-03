import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { generateBillingPeriod } from "../generate-billing-period";
import {
  MemberRepo,
  GroupRepo,
  ExpenseRepo,
  SettlementRepo,
  BillingPeriodRepo,
  RecurringConfigRepo,
  NotificationRepo,
} from "../../services";
import {
  mockMemberRepo,
  mockGroupRepo,
  mockExpenseRepo,
  mockSettlementRepo,
  mockBillingPeriodRepo,
  mockRecurringConfigRepo,
  mockNotificationRepo,
} from "../../__tests__/mocks/repos";
import { makeMember, makeGroup, makeExpense } from "@rakoi/domain/testing";
import type { RecurringConfig, BillingPeriod } from "@rakoi/domain/types";

const groupId = "grp-1";
const configId = "cfg-1";
const actorId = "usr-actor";
const actorMemberId = "mem-actor";
const payerMemberId = "mem-payer";
const member2Id = "mem-2";

const testMembership = makeMember({ id: actorMemberId, groupId, userId: actorId });
const testGroup = makeGroup({ id: groupId, name: "Test Group", currencyCode: "PEN" });

const testConfig: RecurringConfig = {
  id: configId,
  groupId,
  name: "Monthly Rent",
  amount: 30000,
  frequency: "monthly",
  billingDay: 1,
  splitMode: "even",
  customSplits: null,
  payerId: payerMemberId,
  memberIds: null,
  startDate: new Date("2026-01-01"),
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const testBillingPeriod: BillingPeriod = {
  id: "bp-1",
  groupId,
  periodStart: new Date(),
  periodEnd: new Date(),
  totalAmount: 30000,
  expenseId: null,
  status: "active",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const testExpense = makeExpense({ id: "exp-1", groupId, amount: 30000 });

function makeLayer(
  overrides: Partial<{
    memberRepo: ReturnType<typeof mockMemberRepo>;
    groupRepo: ReturnType<typeof mockGroupRepo>;
    expenseRepo: ReturnType<typeof mockExpenseRepo>;
    settlementRepo: ReturnType<typeof mockSettlementRepo>;
    billingPeriodRepo: ReturnType<typeof mockBillingPeriodRepo>;
    configRepo: ReturnType<typeof mockRecurringConfigRepo>;
    notificationRepo: ReturnType<typeof mockNotificationRepo>;
  }> = {},
) {
  const memberRepo = overrides.memberRepo ?? mockMemberRepo();
  const groupRepo = overrides.groupRepo ?? mockGroupRepo();
  const expenseRepo = overrides.expenseRepo ?? mockExpenseRepo();
  const settlementRepo = overrides.settlementRepo ?? mockSettlementRepo();
  const billingPeriodRepo = overrides.billingPeriodRepo ?? mockBillingPeriodRepo();
  const configRepo = overrides.configRepo ?? mockRecurringConfigRepo();
  const notificationRepo = overrides.notificationRepo ?? mockNotificationRepo();

  // Apply defaults only if a test hasn't already pre-configured the mock.
  const ensureMock = <T extends (...args: any[]) => any>(fn: T, value: any) => {
    const m = vi.mocked(fn);
    if (m.getMockImplementation() === undefined && m.mock.results.length === 0) {
      m.mockResolvedValue(value);
    }
  };

  ensureMock(memberRepo.verifyActiveMembership, testMembership);
  ensureMock(memberRepo.getActiveMembers, [
    { memberId: payerMemberId, userId: "usr-payer", displayName: "Payer", isOffline: false },
    { memberId: member2Id, userId: "usr-2", displayName: "Member 2", isOffline: false },
  ]);
  ensureMock(groupRepo.findById, testGroup);
  ensureMock(configRepo.findById, testConfig);
  ensureMock(billingPeriodRepo.create, testBillingPeriod);
  ensureMock(billingPeriodRepo.updateExpenseId, undefined);
  ensureMock(expenseRepo.create, testExpense);
  ensureMock(settlementRepo.create, {
    id: "set-1",
    groupId,
    debtorId: member2Id,
    creditorId: payerMemberId,
    originalAmount: 15000,
    remainingAmount: 15000,
    overpaymentAmount: 0,
    status: "pending",
    billingPeriodId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    resolvedAt: null,
    deletedAt: null,
  });
  ensureMock(notificationRepo.create, {
    id: "n1",
    userId: "usr-2",
    type: "expense_added",
    title: "",
    body: null,
    data: null,
    isRead: false,
    createdAt: new Date(),
  });

  return Layer.mergeAll(
    Layer.succeed(MemberRepo, memberRepo),
    Layer.succeed(GroupRepo, groupRepo),
    Layer.succeed(ExpenseRepo, expenseRepo),
    Layer.succeed(SettlementRepo, settlementRepo),
    Layer.succeed(BillingPeriodRepo, billingPeriodRepo),
    Layer.succeed(RecurringConfigRepo, configRepo),
    Layer.succeed(NotificationRepo, notificationRepo),
  );
}

function run<T, E>(
  effect: Effect.Effect<
    T,
    E,
    | MemberRepo
    | GroupRepo
    | ExpenseRepo
    | SettlementRepo
    | BillingPeriodRepo
    | RecurringConfigRepo
    | NotificationRepo
  >,
  layer = makeLayer(),
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

describe("generateBillingPeriod", () => {
  it("returns billingPeriod and expense on happy path", async () => {
    const result = await run(generateBillingPeriod(configId, groupId, actorId));
    expect(result.billingPeriod).toBeDefined();
    expect(result.expense).toBeDefined();
  });

  it("creates one settlement per non-payer split with amount > 0", async () => {
    const settlementRepo = mockSettlementRepo();
    const layer = makeLayer({ settlementRepo });
    await run(generateBillingPeriod(configId, groupId, actorId), layer);
    // payerMemberId is skipped, member2Id gets a settlement
    expect(vi.mocked(settlementRepo.create)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(settlementRepo.create)).toHaveBeenCalledWith(
      expect.objectContaining({ debtorId: member2Id, creditorId: payerMemberId }),
    );
  });

  it("links expense to billing period via updateExpenseId", async () => {
    const billingPeriodRepo = mockBillingPeriodRepo();
    const layer = makeLayer({ billingPeriodRepo });
    await run(generateBillingPeriod(configId, groupId, actorId), layer);
    expect(vi.mocked(billingPeriodRepo.updateExpenseId)).toHaveBeenCalledWith(
      testBillingPeriod.id,
      testExpense.id,
    );
  });

  it("fails with NotMember when actor is not in group", async () => {
    const memberRepo = mockMemberRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(null);
    const layer = makeLayer({ memberRepo });
    await expect(
      run(generateBillingPeriod(configId, groupId, actorId), layer),
    ).rejects.toMatchObject({
      _tag: "NotMember",
    });
  });

  it("fails with ConfigNotFound when config belongs to different group", async () => {
    const configRepo = mockRecurringConfigRepo();
    vi.mocked(configRepo.findById).mockResolvedValue({
      ...testConfig,
      groupId: "other-group",
    });
    const layer = makeLayer({ configRepo });
    await expect(
      run(generateBillingPeriod(configId, groupId, actorId), layer),
    ).rejects.toMatchObject({
      _tag: "ConfigNotFound",
    });
  });

  it("fails with ConfigInactive when config.isActive is false", async () => {
    const configRepo = mockRecurringConfigRepo();
    vi.mocked(configRepo.findById).mockResolvedValue({ ...testConfig, isActive: false });
    const layer = makeLayer({ configRepo });
    await expect(
      run(generateBillingPeriod(configId, groupId, actorId), layer),
    ).rejects.toMatchObject({
      _tag: "ConfigInactive",
    });
  });

  it("does not notify the actor", async () => {
    const notificationRepo = mockNotificationRepo();
    const memberRepo = mockMemberRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(testMembership);
    vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
      { memberId: actorMemberId, userId: actorId, displayName: "Actor", isOffline: false },
      { memberId: member2Id, userId: "usr-2", displayName: "Member 2", isOffline: false },
    ]);
    const layer = makeLayer({ memberRepo, notificationRepo });
    await run(generateBillingPeriod(configId, groupId, actorId), layer);
    const calls = vi.mocked(notificationRepo.create).mock.calls;
    expect(calls.every((call) => call[0].userId !== actorId)).toBe(true);
  });
});
