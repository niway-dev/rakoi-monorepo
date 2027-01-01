import { describe, expect, it } from "vitest";
import type { NotificationRow } from "@rakoi/api-contract";
import { parseNews } from "../news";
import { inboxGroup, LUCIA, ME, person } from "./fixtures";

const notification = (
  type: string,
  data: unknown,
  overrides: Partial<NotificationRow> = {},
): NotificationRow => ({
  id: `n-${type}`,
  userId: "u-me",
  type,
  title: `Title of ${type}`,
  body: `Body of ${type}`,
  data: data === null ? null : typeof data === "string" ? data : JSON.stringify(data),
  isRead: false,
  createdAt: "2026-12-31T10:00:00.000Z",
  ...overrides,
});

const cusco = inboxGroup("g1", "Cusco", {
  payments: [{ from: ME, to: LUCIA, id: "p-1", amount: 4000, currency: "USD" }],
});
const parse = (rows: NotificationRow[], groups = [cusco]) => parseNews(rows, groups);
const one = (row: NotificationRow, groups = [cusco]) => parse([row], groups)[0]!;

const added = {
  group_id: "g1",
  expense_id: "e1",
  amount: 4500,
  currency: "PEN",
  actor_name: "Lucía Tapia",
  group_name: "Cusco",
  description: "Cena en San Blas",
};

describe("parseNews", () => {
  it("reads an added expense, calling the person as the group does", () => {
    expect(one(notification("expense_added", added))).toMatchObject({
      kind: "expenseAdded",
      name: "Lucía",
      description: "Cena en San Blas",
      shareMinor: 4500,
      currency: "PEN",
      link: { to: "group", groupId: "g1" },
    });
  });

  it("keeps the full name of someone the group cannot tell apart", () => {
    const group = inboxGroup("g1", "Cusco", {
      people: [ME, LUCIA, person("lucia-2", "Lucía Tapia")],
    });

    expect(one(notification("expense_added", added), [group])).toMatchObject({
      name: "Lucía Tapia",
    });
  });

  it("reads someone joining a group", () => {
    const row = notification(
      "member_joined",
      { group_id: "g1", group_name: "Cusco" },
      { title: "Lucía Tapia joined Cusco" },
    );

    expect(one(row)).toMatchObject({ kind: "memberJoined", name: "Lucía", groupName: "Cusco" });
  });

  it.each([
    ["payment_confirmed", "paymentConfirmed"],
    ["payment_disputed", "paymentDisputed"],
  ])("takes the amount of %s from the payment, not from the title", (type, kind) => {
    const row = notification(
      type,
      { group_id: "g1", settlement_id: "s", payment_id: "p-1" },
      { title: "Lucía confirmed your S/40.00 payment" },
    );

    expect(one(row)).toMatchObject({
      kind,
      name: "Lucía",
      amountMinor: 4000,
      currency: "USD",
      groupName: "Cusco",
    });
  });

  it("reads a reminder, naming who sent it", () => {
    const row = notification(
      "settlement_request",
      { group_id: "g1", amount: 1200, from_member: "lucia", to_member: "me" },
      { title: "Lucía Tapia reminds you: S/12.00" },
    );

    expect(one(row)).toMatchObject({
      kind: "reminder",
      name: "Lucía",
      amount: "S/12.00",
      groupName: "Cusco",
    });
  });

  it("reads an accepted friend request", () => {
    const row = notification("friend_accepted", null, {
      title: "Renzo Díaz accepted your friend request",
    });

    expect(one(row)).toMatchObject({
      kind: "friendAccepted",
      name: "Renzo Díaz",
      link: { to: "friends" },
    });
  });

  it.each([
    ["data that is not JSON", notification("expense_added", "{oops")],
    ["data of another shape", notification("expense_added", [1, 2])],
    ["a field missing", notification("expense_added", { group_id: "g1" })],
    ["a payment that is not there", notification("payment_confirmed", { group_id: "g1" })],
    ["a title in other words", notification("member_joined", { group_id: "g1", group_name: "x" })],
    ["a type it does not know", notification("something_new", { group_id: "g1" })],
  ])("shows what the server wrote when it finds %s", (_, row) => {
    expect(one(row)).toMatchObject({ kind: "plain", title: row.title, body: row.body });
  });

  it("links what it cannot read to its group when it names one", () => {
    expect(one(notification("something_new", { group_id: "g1" })).link).toEqual({
      to: "group",
      groupId: "g1",
    });
    expect(one(notification("something_new", null)).link).toBeNull();
  });

  it("leaves friend requests to their own rows and puts the newest first", () => {
    const rows = [
      notification("group_added", null, { id: "old", createdAt: "2026-12-01T00:00:00.000Z" }),
      notification("friend_request", { friendship_id: "f1" }),
      notification("group_added", null, { id: "new", createdAt: "2026-12-30T00:00:00.000Z" }),
    ];

    expect(parse(rows).map((item) => item.id)).toEqual(["new", "old"]);
  });
});
