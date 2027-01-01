import { Effect } from "effect";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { formatMoneyForNotification } from "@rakoi/domain/money";
import type { Expense } from "@rakoi/domain/types";
import { NotificationRepo } from "../services";

type Member = {
  memberId: string;
  userId: string | null;
  displayName: string;
  isOffline: boolean;
};

/**
 * Tells every other member with an account what their share of a new expense is.
 * Never fails: the expense is already saved, so an error here would only make the
 * client retry and record it twice.
 */
export const notifyExpenseAdded = ({
  expense,
  groupName,
  members,
  splits,
  actorId,
}: {
  expense: Expense;
  groupName: string;
  members: Member[];
  splits: { memberId: string; amount: number }[];
  actorId: string;
}): Effect.Effect<void, never, NotificationRepo> =>
  Effect.gen(function* () {
    const repo = yield* NotificationRepo;

    yield* Effect.tryPromise({
      try: async () => {
        const actorName = members.find((m) => m.userId === actorId)?.displayName ?? "Someone";
        const shares = new Map(splits.map((s) => [s.memberId, s.amount]));

        await repo.createMany(
          members.flatMap(({ memberId, userId, isOffline }) => {
            const share = shares.get(memberId) ?? 0;
            if (!userId || isOffline || userId === actorId || share <= 0) return [];
            const displayShare = formatMoneyForNotification(share, expense.currencyCode);
            return [
              {
                userId,
                type: NOTIFICATION_TYPES.EXPENSE_ADDED,
                title: `${actorName} added ${expense.description}`,
                body: `Your share ${displayShare} in ${groupName}`,
                data: JSON.stringify({
                  group_id: expense.groupId,
                  expense_id: expense.id,
                  amount: share,
                  currency: expense.currencyCode,
                  actor_name: actorName,
                  group_name: groupName,
                  description: expense.description,
                }),
              },
            ];
          }),
        );
      },
      catch: (cause) => cause,
    }).pipe(Effect.ignore({ log: "Warn", message: "Expense notifications were not created" }));
  });
