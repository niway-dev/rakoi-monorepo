import { describe, it, expect, vi } from "vitest";
import { listGroups } from "../list-groups";
import {
  mockGroupRepo,
  mockMemberRepo,
  mockBalanceRepo,
  mockExpenseRepo,
} from "../../__tests__/mocks/repos";
import { makeGroup, makeMemberBalance } from "@rakoi/domain/testing";

describe("listGroups", () => {
  it("returns empty when user has no memberships", async () => {
    const groupRepo = mockGroupRepo();
    const memberRepo = mockMemberRepo();
    const balanceRepo = mockBalanceRepo();
    const expenseRepo = mockExpenseRepo();

    vi.mocked(memberRepo.getGroupIdsForUser).mockResolvedValue([]);

    const result = await listGroups({ groupRepo, memberRepo, balanceRepo, expenseRepo }, "user-1");

    expect(result.data).toEqual([]);
    expect(result.error).toBeNull();
    expect(groupRepo.findByIds).not.toHaveBeenCalled();
  });

  it("returns summaries with member previews and balance", async () => {
    const groupRepo = mockGroupRepo();
    const memberRepo = mockMemberRepo();
    const balanceRepo = mockBalanceRepo();
    const expenseRepo = mockExpenseRepo();

    const group = makeGroup({ id: "g1", name: "Viaje" });
    vi.mocked(memberRepo.getGroupIdsForUser).mockResolvedValue([{ groupId: "g1", memberId: "m1" }]);
    vi.mocked(groupRepo.findByIds).mockResolvedValue([group]);
    vi.mocked(memberRepo.getActiveMemberCount).mockResolvedValue(3);
    vi.mocked(expenseRepo.getStats).mockResolvedValue({ totalExpenses: 9000, expenseCount: 3 });
    vi.mocked(balanceRepo.getMemberBalance).mockResolvedValue(makeMemberBalance({ balance: -500 }));
    vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "Alice Paredes", userId: "u1", role: "admin" } as never,
      { memberId: "m2", displayName: "Bob Ruiz", userId: "u2", role: "member" } as never,
      { memberId: "m3", displayName: "Carol", userId: "u3", role: "member" } as never,
      { memberId: "m4", displayName: "Ignored Person", userId: "u4", role: "member" } as never,
    ]);

    const result = await listGroups({ groupRepo, memberRepo, balanceRepo, expenseRepo }, "user-1");

    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(1);
    const summary = result.data![0]!;
    expect(summary.memberCount).toBe(3);
    expect(summary.totalExpenses).toBe(9000);
    expect(summary.userBalance).toBe(-500);
    expect(summary.memberPreviews).toHaveLength(3);
    expect(summary.memberPreviews[0]).toEqual({
      memberId: "m1",
      displayName: "Alice Paredes",
      initials: "AP",
    });
    expect(summary.memberPreviews[2]!.initials).toBe("CA");
  });
});
