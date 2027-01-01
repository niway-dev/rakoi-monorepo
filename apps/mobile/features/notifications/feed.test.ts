import { describe, expect, it } from "vitest";

import { es } from "@/i18n/es";

import type { BalancesData } from "@/features/expenses/types";
import { buildFeed } from "./feed";
import type { NotificationRow } from "./types";

const now = new Date("2026-12-30T20:00:00.000Z");
const group = { id: "g1", name: "Viaje a Cusco" };

const expense = (id: string, payer: string, createdAt: string) => ({
  id,
  description: `Gasto ${id}`,
  amount: 21800,
  splitType: "even",
  createdAt,
  paidBy: [
    {
      memberId: payer,
      displayName: payer === "me" ? "Andrea Salas" : "Lucía Torres",
      amount: 21800,
    },
  ],
  splits: [{ memberId: "me", displayName: "Andrea Salas", amount: 4500, extraAmount: 0 }],
});

const balances = (overrides: Partial<BalancesData> = {}): BalancesData => ({
  currentMemberId: "me",
  currencyCode: "PEN",
  totalExpenses: 0,
  expenses: [],
  memberBreakdown: [],
  simplifiedDebts: [],
  settlements: [],
  ...overrides,
});

const notification: NotificationRow = {
  id: "n1",
  type: "member_joined",
  title: "Lucía joined Viaje a Cusco",
  body: null,
  data: JSON.stringify({ group_id: "g1", group_name: "Viaje a Cusco" }),
  isRead: true,
  createdAt: "2026-12-26T10:00:00.000Z",
};

describe("buildFeed", () => {
  it("mixes payments, expenses of others and notifications, newest first", () => {
    const data = balances({
      expenses: [expense("e1", "lucia", "2026-12-30T15:00:00.000Z")],
      settlements: [
        {
          id: "s1",
          debtorId: "lucia",
          debtorName: "Lucía Torres",
          creditorId: "me",
          creditorName: "Andrea Salas",
          originalAmount: 5000,
          remainingAmount: 5000,
          status: "pending",
          payments: [
            {
              id: "p1",
              amount: 5000,
              method: "yape",
              status: "payment_submitted",
              submittedBy: "u2",
              submitterName: "Lucía Torres",
              note: null,
              createdAt: "2026-12-30T18:00:00.000Z",
            },
          ],
        },
      ],
    });
    const feed = buildFeed([{ group, balances: data }], [notification], null, es, now);
    expect(feed.map((i) => `${i.kind}:${i.id}`)).toEqual([
      "payment:p1",
      "expense:e1",
      "notification:n1",
    ]);
  });

  it("says who paid and what your part is", () => {
    const data = balances({ expenses: [expense("e1", "lucia", "2026-12-30T15:00:00.000Z")] });
    expect(buildFeed([{ group, balances: data }], [], null, es, now)[0]).toMatchObject({
      who: "Lucía Torres",
      title: "Lucía pagó Gasto e1",
      detail: "S/ 218.00, tu parte 45.00",
    });
  });

  it("shows an expense in its own currency, not the group's", () => {
    const data = balances({
      expenses: [
        {
          ...expense("e1", "lucia", "2026-12-30T15:00:00.000Z"),
          amount: 1500,
          currencyCode: "JPY",
          paidBy: [{ memberId: "lucia", displayName: "Lucía Torres", amount: 1500 }],
          splits: [{ memberId: "me", displayName: "Andrea Salas", amount: 1500, extraAmount: 0 }],
        },
      ],
    });
    expect(buildFeed([{ group, balances: data }], [], null, es, now)[0]).toMatchObject({
      detail: "¥ 1,500, tu parte 1,500",
    });
  });

  it("leaves out your own expenses and those older than 30 days", () => {
    const data = balances({
      expenses: [
        expense("mine", "me", "2026-12-30T15:00:00.000Z"),
        expense("old", "lucia", "2026-11-01T15:00:00.000Z"),
      ],
    });
    expect(buildFeed([{ group, balances: data }], [], null, es, now)).toEqual([]);
  });

  it("offers to answer a friend request only while it is pending", () => {
    const request = {
      ...notification,
      type: "friend_request",
      title: "Carla Vega wants to be your friend",
      data: JSON.stringify({ friendship_id: "f1" }),
    };
    const build = (isRead: boolean, pending: Set<string> | null) => {
      const item = buildFeed([], [{ ...request, isRead }], pending, es, now)[0]!;
      return item.kind === "notification" && item.target ? item.detail : null;
    };
    expect(build(true, new Set(["f1"]))).toBe("Toca para responder");
    expect(build(false, new Set())).toBeNull();
    // Not knowing what is pending, an unread request still waits for an answer.
    expect(build(false, null)).toBe("Toca para responder");
    expect(build(true, null)).toBeNull();
  });
});
