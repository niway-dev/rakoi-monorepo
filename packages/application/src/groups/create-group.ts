import { Effect } from "effect";
import type { Group } from "@rakoi/domain/types";
import { generateInviteCode } from "@rakoi/domain/constants";
import { GroupRepo, MemberRepo, GroupInviteRepo } from "../services";
import { InternalError } from "../errors";

export type CreateGroupInput = {
  name: string;
  description?: string;
  currencyCode?: string;
};

export const createGroup = (
  data: CreateGroupInput,
  userId: string,
  userName: string,
): Effect.Effect<Group, InternalError, GroupRepo | MemberRepo | GroupInviteRepo> =>
  Effect.gen(function* () {
    const groupRepo = yield* GroupRepo;
    const memberRepo = yield* MemberRepo;
    const inviteRepo = yield* GroupInviteRepo;

    const group = yield* Effect.tryPromise({
      try: () =>
        groupRepo.create({
          name: data.name.trim(),
          description: data.description?.trim() || null,
          currencyCode: data.currencyCode || "PEN",
          createdById: userId,
        }),
      catch: () => new InternalError({ operation: "createGroup" }),
    });

    yield* Effect.tryPromise({
      try: () => memberRepo.addMember(group.id, userId, userName, "admin"),
      catch: () => new InternalError({ operation: "createGroup" }),
    });

    yield* Effect.tryPromise({
      try: () =>
        inviteRepo.create({
          groupId: group.id,
          code: generateInviteCode(),
          createdBy: userId,
        }),
      catch: () => new InternalError({ operation: "createGroup" }),
    });

    return group;
  });
