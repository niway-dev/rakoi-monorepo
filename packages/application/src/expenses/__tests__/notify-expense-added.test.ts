import { describe, expect, it } from "vitest";
import { Effect, Layer } from "effect";
import { notifyExpenseAdded } from "../notify-expense-added";
import { NotificationRepo } from "../../services";
import { mockNotificationRepo } from "../../__tests__/mocks/repos";
import { makeExpense } from "@rakoi/domain/testing";

const members = [
  { memberId: "m-1", userId: "u-1", displayName: "Ana", isOffline: false },
  { memberId: "m-2", userId: "u-2", displayName: "Luis", isOffline: false },
];

async function run(currencyCode: string) {
  const repo = mockNotificationRepo();
  const layer = Layer.succeed(NotificationRepo, repo);
  await Effect.runPromise(
    notifyExpenseAdded({
      expense: makeExpense({
        id: "e-1",
        groupId: "g-1",
        description: "Cena",
        amount: 5000,
        currencyCode,
      }),
      groupName: "Cusco",
      members,
      splits: [{ memberId: "m-2", amount: 5000 }],
      actorId: "u-1",
    }).pipe(Effect.provide(layer)),
  );
  return repo;
}

describe("notifyExpenseAdded", () => {
  it("words the share in the expense's currency exponent", async () => {
    const repo = await run("JPY");
    expect(repo.createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        userId: "u-2",
        title: "Ana added Cena",
        body: "Your share ¥5000 in Cusco",
      }),
    ]);
  });

  it("still notifies when the currency is unknown", async () => {
    const repo = await run("ZZZ");
    expect(repo.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ body: "Your share ZZZ50.00 in Cusco" }),
    ]);
  });
});
