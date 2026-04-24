import { describe, it, expect, vi } from "vitest";
import { createGroup } from "../create-group";
import { mockGroupRepo, mockMemberRepo } from "../../__tests__/mocks/repos";
import { makeGroup } from "@rakoi/domain/testing";

describe("createGroup", () => {
  it("creates the group and adds the creator as admin", async () => {
    const groupRepo = mockGroupRepo();
    const memberRepo = mockMemberRepo();
    const created = makeGroup({ name: "Viaje Cusco", currencyCode: "PEN" });

    vi.mocked(groupRepo.create).mockResolvedValue(created);
    vi.mocked(memberRepo.addMember).mockResolvedValue(undefined as never);

    const result = await createGroup(
      { groupRepo, memberRepo },
      { name: "  Viaje Cusco  ", description: "  trip  " },
      "user-1",
      "Alice",
    );

    expect(result.error).toBeNull();
    expect(result.data).toEqual(created);
    expect(groupRepo.create).toHaveBeenCalledWith({
      name: "Viaje Cusco",
      description: "trip",
      currencyCode: "PEN",
      createdById: "user-1",
    });
    expect(memberRepo.addMember).toHaveBeenCalledWith(created.id, "user-1", "Alice", "admin");
  });

  it("defaults currencyCode to PEN when not provided", async () => {
    const groupRepo = mockGroupRepo();
    const memberRepo = mockMemberRepo();
    vi.mocked(groupRepo.create).mockResolvedValue(makeGroup());
    vi.mocked(memberRepo.addMember).mockResolvedValue(undefined as never);

    await createGroup({ groupRepo, memberRepo }, { name: "X" }, "u", "n");

    expect(vi.mocked(groupRepo.create).mock.calls[0]![0]!.currencyCode).toBe("PEN");
  });

  it("returns INTERNAL_ERROR when repo throws", async () => {
    const groupRepo = mockGroupRepo();
    const memberRepo = mockMemberRepo();
    vi.mocked(groupRepo.create).mockRejectedValue(new Error("db down"));

    const result = await createGroup({ groupRepo, memberRepo }, { name: "X" }, "u", "n");

    expect(result.data).toBeNull();
    expect(result.error).toEqual({ code: "INTERNAL_ERROR", message: "Failed to create group" });
  });
});
