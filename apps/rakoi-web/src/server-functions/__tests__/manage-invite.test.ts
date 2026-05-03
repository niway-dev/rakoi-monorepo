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

const generateInviteCodeMock = vi.fn().mockReturnValue("NEWCODE");
vi.mock("@rakoi/domain/constants", () => ({
  generateInviteCode: (...a: unknown[]) => generateInviteCodeMock(...a),
}));

const memberRepoMock = { verifyActiveMembership: vi.fn() };
const inviteRepoMock = {
  findActiveByGroupId: vi.fn(),
  updateSettings: vi.fn().mockResolvedValue(undefined),
  deactivate: vi.fn().mockResolvedValue(undefined),
  create: vi.fn().mockResolvedValue({ code: "NEWCODE" }),
};
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  GroupInviteRepository: vi.fn(() => inviteRepoMock),
}));

import { updateInviteSettings } from "../update-invite-settings";
import { regenerateInviteCode } from "../regenerate-invite-code";

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
  memberRepoMock.verifyActiveMembership.mockResolvedValue({ id: "m1", role: "admin" });
  inviteRepoMock.findActiveByGroupId.mockResolvedValue({ id: "inv1", code: "OLDCODE" });
  inviteRepoMock.updateSettings.mockResolvedValue(undefined);
  inviteRepoMock.deactivate.mockResolvedValue(undefined);
  inviteRepoMock.create.mockResolvedValue({ code: "NEWCODE" });
  generateInviteCodeMock.mockReturnValue("NEWCODE");
});

describe("updateInviteSettings", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValue(
      Object.assign(new Error("Not authenticated"), {
        name: "AppError",
        code: "UNAUTHORIZED",
        userMessage: "Please sign in to continue.",
      }),
    );
    const res = await updateInviteSettings({
      data: { groupId: "g1", maxUses: 5, expiresInDays: 7 },
    });
    expect(res.error).not.toBeNull();
    expect(inviteRepoMock.updateSettings).not.toHaveBeenCalled();
  });

  it("returns error when user is not an admin", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValue({ id: "m1", role: "member" });
    const res = await updateInviteSettings({
      data: { groupId: "g1", maxUses: 5, expiresInDays: 7 },
    });
    expect(res.error).not.toBeNull();
    expect(inviteRepoMock.updateSettings).not.toHaveBeenCalled();
  });

  it("calls inviteRepo.updateSettings with maxUses and expiresAt on success", async () => {
    const res = await updateInviteSettings({
      data: { groupId: "g1", maxUses: 5, expiresInDays: 7 },
    });
    expect(res.error).toBeNull();
    expect(inviteRepoMock.updateSettings).toHaveBeenCalledWith(
      "inv1",
      expect.objectContaining({ maxUses: 5, expiresAt: expect.any(Date) }),
    );
  });
});

describe("regenerateInviteCode", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValue(
      Object.assign(new Error("Not authenticated"), {
        name: "AppError",
        code: "UNAUTHORIZED",
        userMessage: "Please sign in to continue.",
      }),
    );
    const res = await regenerateInviteCode({ data: { groupId: "g1" } });
    expect(res.error).not.toBeNull();
    expect(inviteRepoMock.create).not.toHaveBeenCalled();
  });

  it("returns error when user is not an admin", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValue({ id: "m1", role: "member" });
    const res = await regenerateInviteCode({ data: { groupId: "g1" } });
    expect(res.error).not.toBeNull();
    expect(inviteRepoMock.create).not.toHaveBeenCalled();
  });

  it("deactivates old invite, creates new one with generateInviteCode(), returns new code", async () => {
    const res = await regenerateInviteCode({ data: { groupId: "g1" } });
    expect(res.error).toBeNull();
    expect(inviteRepoMock.deactivate).toHaveBeenCalledWith("inv1");
    expect(inviteRepoMock.create).toHaveBeenCalledWith({
      code: "NEWCODE",
      groupId: "g1",
      createdBy: "u1",
    });
    expect(res.data).toEqual(expect.objectContaining({ code: "NEWCODE" }));
  });
});
