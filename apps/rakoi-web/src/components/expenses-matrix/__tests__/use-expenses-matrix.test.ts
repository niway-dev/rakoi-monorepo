import { describe, it, expect } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useExpensesMatrix } from "../use-expenses-matrix";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";

const members: GroupMember[] = [
  {
    id: "m1",
    userId: "u1",
    displayName: "Alice",
    email: null,
    role: "admin",
    isOffline: false,
    inviteToken: null,
    balance: 0,
  },
  {
    id: "m2",
    userId: "u2",
    displayName: "Bob",
    email: null,
    role: "member",
    isOffline: false,
    inviteToken: null,
    balance: 0,
  },
];

const expenses: ExpenseRow[] = [
  {
    id: "e1",
    description: "Cena",
    amount: 3000,
    splitType: "equal",
    createdAt: new Date("2026-04-01T12:00:00Z"),
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 3000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1500, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 1500, extraAmount: 0 },
    ],
  },
];

describe("useExpensesMatrix", () => {
  it("defaults selectedMemberId to currentMemberId", () => {
    const { result } = renderHook(() =>
      useExpensesMatrix({ expenses, members, currentMemberId: "m1" }),
    );
    expect(result.current.selectedMemberId).toBe("m1");
    expect(result.current.selected.id).toBe("m1");
    expect(result.current.isYouSelected).toBe(true);
  });

  it("updates selectedMemberId via setSelectedMemberId", () => {
    const { result } = renderHook(() =>
      useExpensesMatrix({ expenses, members, currentMemberId: "m1" }),
    );
    act(() => result.current.setSelectedMemberId("m2"));
    expect(result.current.selectedMemberId).toBe("m2");
    expect(result.current.selected.id).toBe("m2");
    expect(result.current.isYouSelected).toBe(false);
  });

  it("falls back to the first member when selectedMemberId is missing from members", () => {
    const { result } = renderHook(() =>
      useExpensesMatrix({ expenses, members, currentMemberId: "ghost" }),
    );
    expect(result.current.selected.id).toBe("m1");
  });

  it("computes memberShares and grandTotal", () => {
    const { result } = renderHook(() =>
      useExpensesMatrix({ expenses, members, currentMemberId: "m1" }),
    );
    expect(result.current.memberShares).toEqual({ m1: 1500, m2: 1500 });
    expect(result.current.grandTotal).toBe(3000);
  });

  it("computes selectedStats for the selected member", () => {
    const { result } = renderHook(() =>
      useExpensesMatrix({ expenses, members, currentMemberId: "m1" }),
    );
    expect(result.current.selectedStats).toEqual({ paid: 3000, share: 1500, net: 1500 });
    act(() => result.current.setSelectedMemberId("m2"));
    expect(result.current.selectedStats).toEqual({ paid: 0, share: 1500, net: -1500 });
  });

  it("exposes a non-empty selectedColor for any member", () => {
    const { result } = renderHook(() =>
      useExpensesMatrix({ expenses, members, currentMemberId: "m1" }),
    );
    expect(result.current.selectedColor.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(result.current.selectedColor.tw.bg).toMatch(/^bg-/);
    expect(result.current.selectedColor.tw.text).toMatch(/^text-/);
  });
});
