import { describe, it, expect, vi } from "vitest";
import { deleteExpense } from "../delete-expense";
import { mockMemberRepo, mockExpenseRepo } from "../../__tests__/mocks/repos";
import { makeExpense } from "@rakoi/domain/testing";

describe("deleteExpense", () => {
  it("allows the creator to delete", async () => {
    const memberRepo = mockMemberRepo();
    const expenseRepo = mockExpenseRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expenseRepo.findByIdAndGroup).mockResolvedValue(
      makeExpense({ id: "e1", groupId: "g1", createdById: "user-1" }),
    );
    vi.mocked(expenseRepo.delete).mockResolvedValue(undefined as never);

    const result = await deleteExpense(
      { memberRepo, expenseRepo },
      { expenseId: "e1", groupId: "g1" },
      "user-1",
    );

    expect(result.error).toBeNull();
    expect(expenseRepo.delete).toHaveBeenCalledWith("e1");
  });

  it("allows an admin (non-creator) to delete", async () => {
    const memberRepo = mockMemberRepo();
    const expenseRepo = mockExpenseRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(expenseRepo.findByIdAndGroup).mockResolvedValue(
      makeExpense({ id: "e1", groupId: "g1", createdById: "someone-else" }),
    );
    vi.mocked(expenseRepo.delete).mockResolvedValue(undefined as never);

    const result = await deleteExpense(
      { memberRepo, expenseRepo },
      { expenseId: "e1", groupId: "g1" },
      "user-1",
    );

    expect(result.error).toBeNull();
  });

  it("forbids a non-creator non-admin", async () => {
    const memberRepo = mockMemberRepo();
    const expenseRepo = mockExpenseRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expenseRepo.findByIdAndGroup).mockResolvedValue(
      makeExpense({ id: "e1", groupId: "g1", createdById: "someone-else" }),
    );

    const result = await deleteExpense(
      { memberRepo, expenseRepo },
      { expenseId: "e1", groupId: "g1" },
      "user-1",
    );

    expect(result.error?.code).toBe("FORBIDDEN");
  });
});
