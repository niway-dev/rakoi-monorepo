import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { makeGroup, makeRecurringConfig } from "@rakoi/domain/testing";
import { getGroupRecurring } from "../get-group-recurring";
import { MemberRepo, GroupRepo, RecurringConfigRepo } from "../../services";
import {
  mockMemberRepo,
  mockGroupRepo,
  mockRecurringConfigRepo,
} from "../../__tests__/mocks/repos";

const group = (overrides = {}) =>
  makeGroup({
    id: "g1",
    name: "Depa",
    currencyCode: "PEN",
    createdById: "u1",
    ...overrides,
  });

const config = (overrides = {}) =>
  makeRecurringConfig({
    id: "c1",
    groupId: "g1",
    name: "Internet",
    amount: 9000,
    frequency: "monthly",
    billingDay: 5,
    splitMode: "even",
    payerId: "m1",
    ...overrides,
  });

const members = [
  { memberId: "m1", userId: "u1", displayName: "Ana", isOffline: false },
  { memberId: "m2", userId: "u2", displayName: "Luis", isOffline: false },
];

function runUseCase(userId = "u1") {
  const memberRepo = mockMemberRepo();
  const groupRepo = mockGroupRepo();
  const configRepo = mockRecurringConfigRepo();
  return {
    memberRepo,
    groupRepo,
    configRepo,
    effect: getGroupRecurring(userId).pipe(
      Effect.provide(Layer.succeed(MemberRepo, memberRepo)),
      Effect.provide(Layer.succeed(GroupRepo, groupRepo)),
      Effect.provide(Layer.succeed(RecurringConfigRepo, configRepo)),
    ),
  };
}

describe("getGroupRecurring", () => {
  it("returns active recurring configs from active groups with the user's share", async () => {
    const { memberRepo, groupRepo, configRepo, effect } = runUseCase();
    vi.mocked(memberRepo.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m1", pinnedAt: null },
    ]);
    vi.mocked(groupRepo.findByIds).mockResolvedValue([group()]);
    vi.mocked(configRepo.findActiveByGroupId).mockResolvedValue([config()]);
    vi.mocked(memberRepo.getActiveMembersByGroupIds).mockResolvedValue({ g1: members });

    const result = await Effect.runPromise(effect);

    expect(result).toEqual([
      {
        configId: "c1",
        groupId: "g1",
        groupName: "Depa",
        name: "Internet",
        amount: 9000,
        currency: "PEN",
        frequency: "monthly",
        userShare: 4500,
      },
    ]);
    expect(memberRepo.getGroupIdsForUser).toHaveBeenCalledWith("u1");
    expect(configRepo.findActiveByGroupId).toHaveBeenCalledWith("g1");
  });

  it("uses custom splits and participating members", async () => {
    const { memberRepo, groupRepo, configRepo, effect } = runUseCase("u2");
    vi.mocked(memberRepo.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m2", pinnedAt: null },
    ]);
    vi.mocked(groupRepo.findByIds).mockResolvedValue([group({ currencyCode: "USD" })]);
    vi.mocked(configRepo.findActiveByGroupId).mockResolvedValue([
      config({
        amount: 10000,
        splitMode: "custom",
        customSplits: JSON.stringify({ m2: 3000, m3: 7000 }),
        memberIds: JSON.stringify(["m2", "m3"]),
      }),
    ]);
    vi.mocked(memberRepo.getActiveMembersByGroupIds).mockResolvedValue({
      g1: [
        { memberId: "m2", userId: "u2", displayName: "Luis", isOffline: false },
        { memberId: "m3", userId: null, displayName: "Offline", isOffline: true },
        { memberId: "m1", userId: "u1", displayName: "Ana", isOffline: false },
      ],
    });

    const result = await Effect.runPromise(effect);

    expect(result[0]).toMatchObject({ currency: "USD", userShare: 3000 });
  });

  it("skips configs the user does not participate in", async () => {
    const { memberRepo, groupRepo, configRepo, effect } = runUseCase("u1");
    vi.mocked(memberRepo.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m1", pinnedAt: null },
    ]);
    vi.mocked(groupRepo.findByIds).mockResolvedValue([group()]);
    vi.mocked(configRepo.findActiveByGroupId).mockResolvedValue([
      config({ id: "c2", memberIds: JSON.stringify(["m2"]) }),
    ]);
    vi.mocked(memberRepo.getActiveMembersByGroupIds).mockResolvedValue({ g1: members });

    const result = await Effect.runPromise(effect);

    expect(result).toEqual([]);
  });

  it("loads active members for all groups in one call", async () => {
    const { memberRepo, groupRepo, configRepo, effect } = runUseCase("u1");
    vi.mocked(memberRepo.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m1", pinnedAt: null },
      { groupId: "g2", memberId: "m4", pinnedAt: null },
    ]);
    vi.mocked(groupRepo.findByIds).mockResolvedValue([
      group({ id: "g1", name: "Depa" }),
      group({ id: "g2", name: "Viaje" }),
    ]);
    vi.mocked(memberRepo.getActiveMembersByGroupIds).mockResolvedValue({
      g1: members,
      g2: [
        { memberId: "m4", userId: "u1", displayName: "Ana", isOffline: false },
        { memberId: "m5", userId: "u3", displayName: "Eva", isOffline: false },
      ],
    });
    vi.mocked(configRepo.findActiveByGroupId).mockImplementation(async (groupId) =>
      groupId === "g1"
        ? [config()]
        : [config({ id: "c2", groupId: "g2", name: "Luz", amount: 6000 })],
    );

    const result = await Effect.runPromise(effect);

    expect(memberRepo.getActiveMembersByGroupIds).toHaveBeenCalledTimes(1);
    expect(memberRepo.getActiveMembersByGroupIds).toHaveBeenCalledWith(["g1", "g2"]);
    expect(memberRepo.getActiveMembers).not.toHaveBeenCalled();
    expect(result.map((item) => [item.groupId, item.groupName, item.userShare])).toEqual([
      ["g1", "Depa", 4500],
      ["g2", "Viaje", 3000],
    ]);
  });

  it("returns an empty list when the user has no active groups", async () => {
    const { memberRepo, groupRepo, configRepo, effect } = runUseCase();
    vi.mocked(memberRepo.getGroupIdsForUser).mockResolvedValue([]);

    const result = await Effect.runPromise(effect);

    expect(result).toEqual([]);
    expect(groupRepo.findByIds).not.toHaveBeenCalled();
    expect(configRepo.findActiveByGroupId).not.toHaveBeenCalled();
  });
});
