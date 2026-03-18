import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  JoinRequestRepository,
  GroupMemberRepository,
  GroupRepository,
} from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const requestToJoinGroup = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string; message?: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const groupRepo = new GroupRepository(db);
    const joinRequestRepo = new JoinRequestRepository(db);

    const { groupId, message } = ctx.data;

    const group = await groupRepo.findById(groupId);
    if (!group) return { data: null, error: { message: "Group not found" } };

    // Check if already a member
    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (membership)
      return { data: null, error: { message: "You are already a member of this group" } };

    // Check if there's already a pending request
    const existingRequest = await joinRequestRepo.findPendingByGroupAndUser(
      groupId,
      session.user.id,
    );
    if (existingRequest)
      return { data: null, error: { message: "You already have a pending request" } };

    const request = await joinRequestRepo.create({
      groupId,
      userId: session.user.id,
      message: message || null,
    });

    return { data: { id: request.id, status: request.status }, error: null };
  });

export const getJoinRequestStatus = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: null };

    const db = createDatabaseClient(env.DATABASE_URL);
    const joinRequestRepo = new JoinRequestRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const { groupId } = ctx.data;

    // Check if already a member
    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (membership) return { data: { status: "member" as const }, error: null };

    const request = await joinRequestRepo.findPendingByGroupAndUser(groupId, session.user.id);
    if (request) return { data: { status: "pending" as const }, error: null };

    return { data: { status: "none" as const }, error: null };
  });
