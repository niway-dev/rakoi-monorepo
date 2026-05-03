import { Effect } from "effect";
import { GROUP_ROLES } from "@rakoi/domain/constants";
import { GroupRepo, MemberRepo } from "../services";
import { NotMember, NotAdmin, InternalError } from "../errors";

export const updateGroup = (
  groupId: string,
  data: { name: string; category: string },
  actorId: string,
): Effect.Effect<{ updated: true }, NotMember | NotAdmin | InternalError, GroupRepo | MemberRepo> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "updateGroup" }),
    });

    if (!membership) {
      yield* Effect.fail(new NotMember());
    }

    if (membership!.role !== GROUP_ROLES.ADMIN) {
      yield* Effect.fail(new NotAdmin());
    }

    const groupRepo = yield* GroupRepo;
    yield* Effect.tryPromise({
      try: () => groupRepo.update(groupId, { name: data.name.trim(), category: data.category }),
      catch: () => new InternalError({ operation: "updateGroup" }),
    });

    return { updated: true } as const;
  });
