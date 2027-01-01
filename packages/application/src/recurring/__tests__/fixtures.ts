import { vi } from "vitest";
import { Layer } from "effect";
import {
  makeBillingPeriod,
  makeExpense,
  makeGroup,
  makeMember,
  makeRecurringConfig,
} from "@rakoi/domain/testing";
import type { RecurringConfig } from "@rakoi/domain/types";
import {
  BillingPeriodRepo,
  GroupRepo,
  MemberRepo,
  RecurringConfigRepo,
  RecurringCycleRepo,
} from "../../services";
import {
  mockBillingPeriodRepo,
  mockGroupRepo,
  mockMemberRepo,
  mockRecurringConfigRepo,
  mockRecurringCycleRepo,
} from "../../__tests__/mocks/repos";

export const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

export const ana = { memberId: "m-ana", userId: "u-ana", displayName: "Ana", isOffline: false };
export const beto = { memberId: "m-beto", userId: "u-beto", displayName: "Beto", isOffline: false };
export const caro = { memberId: "m-caro", userId: null, displayName: "Caro", isOffline: true };

export const group = makeGroup({
  id: "g1",
  name: "Depa",
  currencyCode: "USD",
  createdById: "u-founder",
});

export const config = (overrides: Partial<RecurringConfig> = {}) =>
  makeRecurringConfig({
    id: "c1",
    groupId: "g1",
    name: "Rent",
    amount: 900,
    frequency: "monthly",
    billingDay: 1,
    payerId: ana.memberId,
    startDate: day("2027-01-01"),
    nextDueDate: day("2027-02-01"),
    ...overrides,
  });

/** Repositories for a group of Ana (pays), Beto and Caro, with one monthly rent. */
export function setup() {
  const memberRepo = mockMemberRepo();
  const groupRepo = mockGroupRepo();
  const configRepo = mockRecurringConfigRepo();
  const periodRepo = mockBillingPeriodRepo();
  const cycleRepo = mockRecurringCycleRepo();

  vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(
    makeMember({ id: beto.memberId, groupId: "g1", userId: beto.userId, role: "admin" }),
  );
  vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([ana, beto, caro] as never);
  vi.mocked(groupRepo.findById).mockResolvedValue(group);
  vi.mocked(configRepo.findById).mockResolvedValue(config());
  vi.mocked(periodRepo.findLatestByConfigId).mockResolvedValue(null);
  vi.mocked(cycleRepo.createCycle).mockResolvedValue({
    status: "created",
    billingPeriod: makeBillingPeriod({ id: "bp-1" }),
    expense: makeExpense({ id: "exp-1" }),
  });

  const layer = Layer.mergeAll(
    Layer.succeed(MemberRepo, memberRepo),
    Layer.succeed(GroupRepo, groupRepo),
    Layer.succeed(RecurringConfigRepo, configRepo),
    Layer.succeed(BillingPeriodRepo, periodRepo),
    Layer.succeed(RecurringCycleRepo, cycleRepo),
  );

  /** The cycles the use case asked to write, in order. */
  const written = () => vi.mocked(cycleRepo.createCycle).mock.calls.map(([cycle]) => cycle);

  return { layer, memberRepo, groupRepo, configRepo, periodRepo, cycleRepo, written };
}
