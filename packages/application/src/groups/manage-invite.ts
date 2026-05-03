import { Effect } from "effect";
import { generateInviteCode } from "@rakoi/domain/constants";
import { MemberRepo, GroupInviteRepo } from "../services";
import { NotAdmin, InviteNotFound } from "../errors/groups.errors";
import { NotMember, InternalError } from "../errors/payment.errors";

export const updateInviteSettings = (
  groupId: string,
  settings: { maxUses: number | null; expiresInDays: number | null },
  actorId: string,
): Effect.Effect<
  { updated: true },
  NotMember | NotAdmin | InviteNotFound | InternalError,
  MemberRepo | GroupInviteRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const inviteRepo = yield* GroupInviteRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "updateInviteSettings/verifyActiveMembership" }),
    });
    if (!membership) return yield* Effect.fail(new NotMember());
    if (membership.role !== "admin") return yield* Effect.fail(new NotAdmin());

    const invite = yield* Effect.tryPromise({
      try: () => inviteRepo.findActiveByGroupId(groupId),
      catch: () => new InternalError({ operation: "updateInviteSettings/findActiveByGroupId" }),
    });
    if (!invite) return yield* Effect.fail(new InviteNotFound());

    const expiresAt = settings.expiresInDays
      ? new Date(Date.now() + settings.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    yield* Effect.tryPromise({
      try: () => inviteRepo.updateSettings(invite.id, { maxUses: settings.maxUses, expiresAt }),
      catch: () => new InternalError({ operation: "updateInviteSettings/updateSettings" }),
    });

    return { updated: true } as const;
  });

export const regenerateInviteCode = (
  groupId: string,
  actorId: string,
): Effect.Effect<
  { code: string },
  NotMember | NotAdmin | InternalError,
  MemberRepo | GroupInviteRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const inviteRepo = yield* GroupInviteRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "regenerateInviteCode/verifyActiveMembership" }),
    });
    if (!membership) return yield* Effect.fail(new NotMember());
    if (membership.role !== "admin") return yield* Effect.fail(new NotAdmin());

    const oldInvite = yield* Effect.tryPromise({
      try: () => inviteRepo.findActiveByGroupId(groupId),
      catch: () => new InternalError({ operation: "regenerateInviteCode/findActiveByGroupId" }),
    });

    if (oldInvite) {
      yield* Effect.tryPromise({
        try: () => inviteRepo.deactivate(oldInvite.id),
        catch: () => new InternalError({ operation: "regenerateInviteCode/deactivate" }),
      });
    }

    const newInvite = yield* Effect.tryPromise({
      try: () => inviteRepo.create({ groupId, code: generateInviteCode(), createdBy: actorId }),
      catch: () => new InternalError({ operation: "regenerateInviteCode/create" }),
    });

    return { code: newInvite.code };
  });
