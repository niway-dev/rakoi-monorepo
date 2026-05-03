import { Effect } from "effect";
import { GROUP_ROLES } from "@rakoi/domain/constants";
import { GroupRepo, MemberRepo } from "../services";
import { NotMember, NotAdmin, InternalError } from "../errors";

export const deleteGroup = (
  groupId: string,
  actorId: string,
): Effect.Effect<{ deleted: true }, NotMember | NotAdmin | InternalError, GroupRepo | MemberRepo> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "deleteGroup" }),
    });

    if (!membership) {
      yield* Effect.fail(new NotMember());
    }

    if (membership!.role !== GROUP_ROLES.ADMIN) {
      yield* Effect.fail(new NotAdmin());
    }

    const groupRepo = yield* GroupRepo;
    yield* Effect.tryPromise({
      try: () => groupRepo.delete(groupId),
      catch: () => new InternalError({ operation: "deleteGroup" }),
    });

    return { deleted: true } as const;
  });
