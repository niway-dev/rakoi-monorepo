import { Effect } from "effect";
import { MemberRepo } from "../services";
import { NotMember, InternalError } from "../errors";

export const toggleGroupPin = (
  groupId: string,
  actorId: string,
): Effect.Effect<{ pinnedAt: Date | null }, NotMember | InternalError, MemberRepo> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "toggleGroupPin.verifyMembership" }),
    });

    if (!membership) yield* Effect.fail(new NotMember());

    const newPinnedAt = membership!.pinnedAt ? null : new Date();

    yield* Effect.tryPromise({
      try: () => memberRepo.setPinnedAt(membership!.id, newPinnedAt),
      catch: () => new InternalError({ operation: "toggleGroupPin.setPinnedAt" }),
    });

    return { pinnedAt: newPinnedAt };
  });
