import { Effect } from "effect";
import type { GroupMember } from "@rakoi/domain/types";
import { MemberRepo } from "../services";
import { NotMember, InternalError } from "../errors";

export const addOfflineMember = (
  groupId: string,
  displayName: string,
  actorId: string,
): Effect.Effect<GroupMember, NotMember | InternalError, MemberRepo> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "addOfflineMember.verifyMembership" }),
    });

    if (!membership) yield* Effect.fail(new NotMember());

    const member = yield* Effect.tryPromise({
      try: () => memberRepo.addOfflineMember(groupId, displayName, actorId),
      catch: () => new InternalError({ operation: "addOfflineMember.addMember" }),
    });

    return member;
  });
