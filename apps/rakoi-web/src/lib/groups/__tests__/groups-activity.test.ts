import { describe, it, expect } from "vitest";
import { deriveRecentActivity } from "../groups-activity";

// ── Minimal fixture factories ─────────────────────────────────────────────────

type MinExpense = Parameters<typeof deriveRecentActivity>[0][number];
type MinSettlement = Parameters<typeof deriveRecentActivity>[1][number];

const expense = (
  id: string,
  description: string,
  paidBy: { memberId: string; displayName: string }[],
  createdAt: Date,
  amount = 10000,
): MinExpense => ({ id, description, amount, createdAt, paidBy });

const settlement = (
  id: string,
  debtorId: string,
  debtorName: string,
  creditorId: string,
  creditorName: string,
  createdAt: Date,
  originalAmount = 5000,
): MinSettlement => ({
  id,
  debtorId,
  debtorName,
  creditorId,
  creditorName,
  originalAmount,
  createdAt,
});

const ME = "member-me";
const OTHER = "member-other";
const d = (iso: string) => new Date(iso);

// ── Expense label rules ───────────────────────────────────────────────────────

describe("deriveRecentActivity — expense labels", () => {
  it("returns { kind: 'expense_you_added' } when current member is the sole payer", () => {
    const items = deriveRecentActivity(
      [expense("e1", "Lunch", [{ memberId: ME, displayName: "Me" }], d("2026-04-28T10:00:00Z"))],
      [],
      ME,
    );
    expect(items[0]?.label).toEqual({ kind: "expense_you_added", description: "Lunch" });
  });

  it("returns { kind: 'expense_paid', payer: 'Alice' } when someone else is the sole payer", () => {
    const items = deriveRecentActivity(
      [
        expense(
          "e1",
          "Hotel",
          [{ memberId: OTHER, displayName: "Alice" }],
          d("2026-04-28T10:00:00Z"),
        ),
      ],
      [],
      ME,
    );
    expect(items[0]?.label).toEqual({ kind: "expense_paid", payer: "Alice", description: "Hotel" });
  });

  it("returns { kind: 'expense_multiple' } when there are multiple payers", () => {
    const items = deriveRecentActivity(
      [
        expense(
          "e1",
          "Dinner",
          [
            { memberId: ME, displayName: "Me" },
            { memberId: OTHER, displayName: "Alice" },
          ],
          d("2026-04-28T10:00:00Z"),
        ),
      ],
      [],
      ME,
    );
    expect(items[0]?.label).toEqual({ kind: "expense_multiple", description: "Dinner" });
  });

  it("maps expense type correctly", () => {
    const items = deriveRecentActivity(
      [expense("e1", "Lunch", [{ memberId: ME, displayName: "Me" }], d("2026-04-28T10:00:00Z"))],
      [],
      ME,
    );
    expect(items[0]?.type).toBe("expense");
  });

  it("falls back to 'Someone' displayName when payer is undefined", () => {
    const items = deriveRecentActivity(
      [expense("e1", "Snacks", [], d("2026-04-28T10:00:00Z"))],
      [],
      ME,
    );
    expect(items[0]?.label).toEqual({
      kind: "expense_paid",
      payer: "Someone",
      description: "Snacks",
    });
  });
});

// ── Settlement label rules ────────────────────────────────────────────────────

describe("deriveRecentActivity — settlement labels", () => {
  it("returns { kind: 'settlement_you_settled' } when current member is the debtor", () => {
    const items = deriveRecentActivity(
      [],
      [settlement("s1", ME, "Me", OTHER, "Alice", d("2026-04-29T10:00:00Z"))],
      ME,
    );
    expect(items[0]?.label).toEqual({ kind: "settlement_you_settled", creditor: "Alice" });
  });

  it("returns { kind: 'settlement_settled_with_you' } when current member is the creditor", () => {
    const items = deriveRecentActivity(
      [],
      [settlement("s1", OTHER, "Bob", ME, "Me", d("2026-04-29T10:00:00Z"))],
      ME,
    );
    expect(items[0]?.label).toEqual({ kind: "settlement_settled_with_you", debtor: "Bob" });
  });

  it("returns { kind: 'settlement_third_party' } when current member is neither", () => {
    const items = deriveRecentActivity(
      [],
      [settlement("s1", "m-bob", "Bob", "m-alice", "Alice", d("2026-04-29T10:00:00Z"))],
      ME,
    );
    expect(items[0]?.label).toEqual({
      kind: "settlement_third_party",
      debtor: "Bob",
      creditor: "Alice",
    });
  });

  it("maps settlement type correctly", () => {
    const items = deriveRecentActivity(
      [],
      [settlement("s1", OTHER, "Bob", ME, "Me", d("2026-04-29T10:00:00Z"))],
      ME,
    );
    expect(items[0]?.type).toBe("settlement");
  });
});

// ── Merge, sort, slice ────────────────────────────────────────────────────────

describe("deriveRecentActivity — ordering and limit", () => {
  it("returns items sorted newest first", () => {
    const items = deriveRecentActivity(
      [
        expense(
          "e1",
          "Old",
          [{ memberId: OTHER, displayName: "Alice" }],
          d("2026-04-26T10:00:00Z"),
        ),
      ],
      [settlement("s1", OTHER, "Bob", ME, "Me", d("2026-04-29T10:00:00Z"))],
      ME,
    );
    expect(items[0]?.id).toBe("s1");
    expect(items[1]?.id).toBe("e1");
  });

  it("slices to the default limit of 3", () => {
    const expenses = Array.from({ length: 5 }, (_, i) =>
      expense(
        `e${i}`,
        `E${i}`,
        [{ memberId: OTHER, displayName: "Alice" }],
        d(`2026-04-${20 + i}T10:00:00Z`),
      ),
    );
    const items = deriveRecentActivity(expenses, [], ME);
    expect(items).toHaveLength(3);
  });

  it("respects a custom limit", () => {
    const expenses = Array.from({ length: 5 }, (_, i) =>
      expense(
        `e${i}`,
        `E${i}`,
        [{ memberId: OTHER, displayName: "Alice" }],
        d(`2026-04-${20 + i}T10:00:00Z`),
      ),
    );
    const items = deriveRecentActivity(expenses, [], ME, 2);
    expect(items).toHaveLength(2);
  });

  it("returns empty array when both inputs are empty", () => {
    expect(deriveRecentActivity([], [], ME)).toEqual([]);
  });

  it("works when currentMemberId is null", () => {
    const items = deriveRecentActivity(
      [
        expense(
          "e1",
          "Lunch",
          [{ memberId: OTHER, displayName: "Alice" }],
          d("2026-04-28T10:00:00Z"),
        ),
      ],
      [],
      null,
    );
    expect(items[0]?.label).toEqual({ kind: "expense_paid", payer: "Alice", description: "Lunch" });
  });
});
