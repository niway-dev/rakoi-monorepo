import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createExpense } from "../create-expense";
import { GroupRepo, MemberRepo, ExpenseRepo, NotificationRepo } from "../../services";
import {
  mockGroupRepo,
  mockMemberRepo,
  mockExpenseRepo,
  mockNotificationRepo,
} from "../../__tests__/mocks/repos";
import {
  NotMember,
  GroupNotFound,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
  InternalError,
} from "../../errors";
import { makeGroup, makeExpense } from "@rakoi/domain/testing";

function makeLayer(
  overrides: {
    group?: ReturnType<typeof mockGroupRepo>;
    member?: ReturnType<typeof mockMemberRepo>;
    expense?: ReturnType<typeof mockExpenseRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  const expense = overrides.expense ?? mockExpenseRepo();
  const notification = mockNotificationRepo();
  vi.mocked(notification.createMany).mockResolvedValue(undefined);
  return {
    layer: Layer.mergeAll(
      Layer.succeed(GroupRepo, group),
      Layer.succeed(MemberRepo, member),
      Layer.succeed(ExpenseRepo, expense),
      Layer.succeed(NotificationRepo, notification),
    ),
    group,
    member,
    expense,
    notification,
  };
}

type Services = GroupRepo | MemberRepo | ExpenseRepo | NotificationRepo;

function run<A, E>(effect: Effect.Effect<A, E, Services>, layer: Layer.Layer<Services>) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

const BASE_INPUT = {
  groupId: "g1",
  description: "Pizza",
  amount: 1000,
  payers: [{ memberId: "m1", amount: 1000 }],
};

describe("createExpense — auth / membership", () => {
  it("fails with NotMember when user is not a member", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(createExpense(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });
});

describe("createExpense — group lookup", () => {
  it("fails with GroupNotFound when group does not exist", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(null);

    await expect(run(createExpense(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(GroupNotFound);
  });
});

describe("createExpense — payer validation", () => {
  it("fails with InvalidPayers when payer is not an active member", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
    ]);

    const input = {
      ...BASE_INPUT,
      payers: [{ memberId: "m-unknown", amount: 1000 }],
    };

    await expect(run(createExpense(input, "u1"), layer)).rejects.toBeInstanceOf(InvalidPayers);
  });
});

describe("createExpense — even split", () => {
  it("auto-computes equal splits when splits omitted", async () => {
    const { layer, member, group, expense } = makeLayer();
    const grp = makeGroup({ id: "g1", currencyCode: "PEN" });
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(grp);
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);
    vi.mocked(expense.create).mockResolvedValue(makeExpense({ groupId: "g1" }));

    await run(createExpense(BASE_INPUT, "u1"), layer);

    const createCall = vi.mocked(expense.create).mock.calls[0]![0]!;
    expect(createCall.splits).toEqual([
      { memberId: "m1", amount: 334 },
      { memberId: "m2", amount: 333 },
      { memberId: "m3", amount: 333 },
    ]);
    expect(createCall.splitType).toBe("even");
  });
});

describe("createExpense — currency", () => {
  function setup(expenseCurrency = "PEN", groupCurrency = "PEN") {
    const ctx = makeLayer();
    vi.mocked(ctx.member.verifyActiveMembership).mockResolvedValue({ id: "m1" } as never);
    vi.mocked(ctx.group.findById).mockResolvedValue(
      makeGroup({ id: "g1", name: "Viaje", currencyCode: groupCurrency }),
    );
    vi.mocked(ctx.member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", userId: "u1", displayName: "Ana", isOffline: false },
      { memberId: "m2", userId: "u2", displayName: "Luis", isOffline: false },
    ]);
    vi.mocked(ctx.expense.create).mockResolvedValue(
      makeExpense({
        id: "e1",
        groupId: "g1",
        currencyCode: expenseCurrency,
        amount: 1000,
      }),
    );
    return ctx;
  }

  it("stores the requested currency in a group that uses another", async () => {
    const { layer, expense } = setup("USD");

    await run(createExpense({ ...BASE_INPUT, currencyCode: "USD" }, "u1"), layer);

    expect(vi.mocked(expense.create).mock.calls[0]![0]!.currencyCode).toBe("USD");
  });

  it("uses the group's currency when the input has none", async () => {
    const { layer, expense } = setup();

    await run(createExpense(BASE_INPUT, "u1"), layer);

    expect(vi.mocked(expense.create).mock.calls[0]![0]!.currencyCode).toBe("PEN");
  });

  it("uses a non-PEN group's currency when the input has none", async () => {
    const { layer, expense } = setup("USD", "USD");

    await run(createExpense(BASE_INPUT, "u1"), layer);

    expect(vi.mocked(expense.create).mock.calls[0]![0]!.currencyCode).toBe("USD");
  });

  it("notifies with the created expense's currency, not the group's", async () => {
    const { layer, notification } = setup("USD");

    await run(createExpense({ ...BASE_INPUT, currencyCode: "USD" }, "u1"), layer);

    const rows = vi.mocked(notification.createMany).mock.calls.flatMap(([sent]) => sent);
    expect(rows[0]!.body).toBe("Your share US$5.00 in Viaje");
    expect(JSON.parse(rows[0]!.data!).currency).toBe("USD");
  });
});

describe("createExpense — amounts split", () => {
  it("accepts splits that sum to the total", async () => {
    const { layer, member, group, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);
    vi.mocked(expense.create).mockResolvedValue(makeExpense({ groupId: "g1" }));

    const result = await run(
      createExpense(
        {
          groupId: "g1",
          description: "Cena",
          amount: 1000,
          splitType: "amounts",
          payers: [{ memberId: "m1", amount: 1000 }],
          splits: [
            { memberId: "m1", amount: 600 },
            { memberId: "m2", amount: 250 },
            { memberId: "m3", amount: 150 },
          ],
        },
        "u1",
      ),
      layer,
    );

    expect(result).toBeDefined();
    expect(vi.mocked(expense.create).mock.calls[0]![0]!.splitType).toBe("amounts");
  });

  it("fails with InvalidSplits when splits don't sum to the total", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);

    await expect(
      run(
        createExpense(
          {
            groupId: "g1",
            description: "Cena",
            amount: 1000,
            splitType: "amounts",
            payers: [{ memberId: "m1", amount: 1000 }],
            splits: [
              { memberId: "m1", amount: 500 },
              { memberId: "m2", amount: 300 },
              { memberId: "m3", amount: 100 },
            ],
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidSplits);
  });

  it("fails with InvalidSplits when splits include non-active members", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);

    await expect(
      run(
        createExpense(
          {
            groupId: "g1",
            description: "Cena",
            amount: 1000,
            splitType: "amounts",
            payers: [{ memberId: "m1", amount: 1000 }],
            splits: [
              { memberId: "m1", amount: 500 },
              { memberId: "m99", amount: 500 },
            ],
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidSplits);
  });
});

describe("createExpense — extras split", () => {
  it("accepts when extras < total and splits sum to total", async () => {
    const { layer, member, group, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);
    vi.mocked(expense.create).mockResolvedValue(makeExpense({ groupId: "g1" }));

    const result = await run(
      createExpense(
        {
          groupId: "g1",
          description: "Hotel",
          amount: 900,
          splitType: "extras",
          payers: [{ memberId: "m1", amount: 900 }],
          splits: [
            { memberId: "m1", amount: 367, extraAmount: 100 },
            { memberId: "m2", amount: 267, extraAmount: 0 },
            { memberId: "m3", amount: 266, extraAmount: 0 },
          ],
        },
        "u1",
      ),
      layer,
    );

    expect(result).toBeDefined();
  });

  it("fails with InvalidExtras when extras exceed total", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);

    await expect(
      run(
        createExpense(
          {
            groupId: "g1",
            description: "Hotel",
            amount: 500,
            splitType: "extras",
            payers: [{ memberId: "m1", amount: 500 }],
            splits: [
              { memberId: "m1", amount: 500, extraAmount: 600 },
              { memberId: "m2", amount: 0 },
              { memberId: "m3", amount: 0 },
            ],
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidExtras);
  });
});

describe("createExpense — notifications", () => {
  const roster = [
    { memberId: "m1", userId: "u1", displayName: "Lucía", isOffline: false },
    { memberId: "m2", userId: "u2", displayName: "Marco", isOffline: false },
    { memberId: "m3", userId: "u3", displayName: "Sofía", isOffline: false },
    { memberId: "m4", userId: null, displayName: "No account", isOffline: true },
    { memberId: "m5", userId: "u5", displayName: "Offline", isOffline: true },
    { memberId: "m6", userId: "u6", displayName: "Not in split", isOffline: false },
  ];

  const INPUT = {
    groupId: "g1",
    description: "  Dinner in San Blas ",
    amount: 18000,
    splitType: "amounts" as const,
    payers: [{ memberId: "m1", amount: 18000 }],
    splits: [
      { memberId: "m1", amount: 4500 },
      { memberId: "m2", amount: 4500 },
      { memberId: "m3", amount: 9000 },
      { memberId: "m4", amount: 0 },
      { memberId: "m5", amount: 0 },
      { memberId: "m6", amount: 0 },
    ],
  };

  function setup(currencyCode = "PEN") {
    const ctx = makeLayer();
    vi.mocked(ctx.member.verifyActiveMembership).mockResolvedValue({ id: "m1" } as never);
    vi.mocked(ctx.group.findById).mockResolvedValue(
      makeGroup({ id: "g1", name: "Trip to Cusco", currencyCode }),
    );
    vi.mocked(ctx.member.getActiveMembers).mockResolvedValue(roster);
    vi.mocked(ctx.expense.create).mockResolvedValue(
      makeExpense({
        id: "e1",
        groupId: "g1",
        description: "Dinner in San Blas",
        amount: 18000,
        currencyCode,
      }),
    );
    return ctx;
  }

  const sent = (notification: ReturnType<typeof mockNotificationRepo>) =>
    vi.mocked(notification.createMany).mock.calls.flatMap(([rows]) => rows);

  it("notifies every other member with an account of their own share", async () => {
    const { layer, notification } = setup();

    await run(createExpense(INPUT, "u1"), layer);

    const rows = sent(notification);
    expect(rows.map((r) => r.userId)).toEqual(["u2", "u3"]);
    expect(rows[0]).toMatchObject({
      type: "expense_added",
      title: "Lucía added Dinner in San Blas",
      body: "Your share S/45.00 in Trip to Cusco",
    });
    expect(JSON.parse(rows[1]!.data!)).toEqual({
      group_id: "g1",
      expense_id: "e1",
      amount: 9000,
      currency: "PEN",
      actor_name: "Lucía",
      group_name: "Trip to Cusco",
      description: "Dinner in San Blas",
    });
  });

  it("formats the share with the group's currency", async () => {
    const { layer, notification } = setup("USD");

    await run(createExpense(INPUT, "u1"), layer);

    const rows = sent(notification);
    expect(rows[0]!.body).toBe("Your share US$45.00 in Trip to Cusco");
    expect(JSON.parse(rows[0]!.data!).currency).toBe("USD");
  });

  it("notifies the payer when someone else records the expense", async () => {
    const { layer, notification } = setup();

    await run(createExpense(INPUT, "u2"), layer);

    expect(sent(notification).map((r) => r.userId)).toEqual(["u1", "u3"]);
  });

  it("uses the auto-computed share when splits are omitted", async () => {
    const { layer, notification } = setup();

    await run(createExpense(BASE_INPUT, "u1"), layer);

    // 1000 across 6 active members: 167 for the first four, 166 for the rest.
    expect(sent(notification).map((r) => [r.userId, JSON.parse(r.data!).amount])).toEqual([
      ["u2", 167],
      ["u3", 167],
      ["u6", 166],
    ]);
  });

  it("still returns the created expense when the notification insert fails", async () => {
    const { layer, notification } = setup();
    vi.mocked(notification.createMany).mockRejectedValue(new Error("db down"));

    await expect(run(createExpense(INPUT, "u1"), layer)).resolves.toMatchObject({ id: "e1" });
    expect(notification.createMany).toHaveBeenCalled();
  });

  it("sends nothing when the expense is not created", async () => {
    const { layer, expense, notification } = setup();
    vi.mocked(expense.create).mockRejectedValue(new Error("db down"));

    await expect(run(createExpense(INPUT, "u1"), layer)).rejects.toBeInstanceOf(InternalError);
    expect(notification.createMany).not.toHaveBeenCalled();
  });
});
