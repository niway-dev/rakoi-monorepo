import { describe, it, expect, vi, beforeEach } from "vitest";

const verifyActiveMembership = vi.fn();
const addOfflineMemberRepo = vi.fn();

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
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    verifyActiveMembership,
    addOfflineMember: addOfflineMemberRepo,
    listUnclaimedOfflineMembers: vi.fn().mockResolvedValue([]),
    getActiveMembers: vi.fn().mockResolvedValue([]),
  })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { addOfflineMember } from "../add-offline-member";

beforeEach(() => {
  verifyActiveMembership.mockReset();
  addOfflineMemberRepo.mockReset();
});

describe("addOfflineMember", () => {
  it("allows a non-admin member to add an offline placeholder", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "m1", role: "member" });
    addOfflineMemberRepo.mockResolvedValue({ id: "m2", displayName: "Pedro" });
    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });
    expect(res.error).toBeNull();
    expect(addOfflineMemberRepo).toHaveBeenCalled();
  });

  it("rejects when user is not a member of the group", async () => {
    verifyActiveMembership.mockResolvedValue(null);
    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });
    expect(res.error?.message).toMatch(/not a member/i);
    expect(addOfflineMemberRepo).not.toHaveBeenCalled();
  });

  it("rejects empty display names", async () => {
    await expect(
      addOfflineMember({ data: { groupId: "g1", displayName: "  " } }),
    ).rejects.toThrow();
  });

  it("rejects names longer than 80 chars", async () => {
    const tooLong = "x".repeat(81);
    await expect(
      addOfflineMember({ data: { groupId: "g1", displayName: tooLong } }),
    ).rejects.toThrow();
  });
});
