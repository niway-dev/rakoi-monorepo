import { Effect } from "effect";
import { MemberRepo } from "../services";
import { NotMember, MemberNotFound, NotAdmin, InternalError } from "../errors";

export const removeGroupMember = (
  groupId: string,
  memberId: string,
  actorId: string,
): Effect.Effect<
  { memberId: string },
  NotMember | MemberNotFound | NotAdmin | InternalError,
  MemberRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;

    const actor = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "removeGroupMember.verifyMembership" }),
    });

    if (!actor) {
      yield* Effect.fail(new NotMember());
      return undefined as never;
    }

    const target = yield* Effect.tryPromise({
      try: () => memberRepo.findById(memberId),
      catch: () => new InternalError({ operation: "removeGroupMember.findById" }),
    });

    if (!target || target.groupId !== groupId) {
      yield* Effect.fail(new MemberNotFound());
      return undefined as never;
    }

    if (target.leftAt)
      yield* Effect.fail(new InternalError({ operation: "removeGroupMember.alreadyRemoved" }));

    if (target.userId === actorId)
      yield* Effect.fail(new InternalError({ operation: "removeGroupMember.cannotRemoveSelf" }));

    const isAdmin = actor!.role === "admin";

    if (!isAdmin) {
      if (!target.isOffline || target.userId !== null) {
        yield* Effect.fail(new NotAdmin());
      }

      const hasHistory = yield* Effect.tryPromise({
        try: () => memberRepo.hasExpenseHistory(memberId),
        catch: () => new InternalError({ operation: "removeGroupMember.hasExpenseHistory" }),
      });

      if (hasHistory) yield* Effect.fail(new NotAdmin());
    }

    yield* Effect.tryPromise({
      try: () => memberRepo.removeMember(memberId),
      catch: () => new InternalError({ operation: "removeGroupMember.removeMember" }),
    });

    return { memberId };
  });
