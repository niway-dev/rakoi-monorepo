import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  JoinRequestRepository,
  GroupMemberRepository,
  GroupRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES, isValidGroupRole } from "@rakoi/domain/constants";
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
    const notificationRepo = new NotificationRepository(db);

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

    // Notify group admins
    const admins = await memberRepo.getActiveMembersWithUserInfo(groupId);
    const adminNotifications = admins
      .filter((m) => m.role === "admin" && m.userId && m.userId !== session.user.id)
      .map((m) => ({
        userId: m.userId!,
        type: NOTIFICATION_TYPES.JOIN_REQUEST_RECEIVED,
        title: `${session.user.name} wants to join "${group.name}"`,
        body: message || undefined,
        data: JSON.stringify({ group_id: groupId, request_id: request.id }),
      }));

    if (adminNotifications.length > 0) {
      await notificationRepo.createMany(adminNotifications);
    }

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

export type PendingJoinRequest = {
  id: string;
  groupId: string;
  userId: string;
  message: string | null;
  createdAt: Date;
  userName: string | null;
  userEmail: string | null;
};

export const getPendingJoinRequests = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const joinRequestRepo = new JoinRequestRepository(db);

    const { groupId } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member of this group" } };
    if (membership.role !== "admin")
      return { data: null, error: { message: "Only admins can view join requests" } };

    const requests = await joinRequestRepo.findAllPendingByGroup(groupId);
    return { data: requests, error: null };
  });

export const approveJoinRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { requestId: string; role: string; linkToMemberId?: string }) => {
    if (!input.requestId) throw new Error("Request ID is required");
    if (!input.role) throw new Error("Role is required");
    if (!isValidGroupRole(input.role)) throw new Error("Invalid role");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const joinRequestRepo = new JoinRequestRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const groupRepo = new GroupRepository(db);
    const notificationRepo = new NotificationRepository(db);

    const { requestId, role, linkToMemberId } = ctx.data;

    const request = await joinRequestRepo.findByIdWithUser(requestId);
    if (!request) return { data: null, error: { message: "Join request not found" } };
    if (request.status !== "pending")
      return { data: null, error: { message: "Request is no longer pending" } };

    // Verify caller is admin of the group
    const membership = await memberRepo.verifyActiveMembership(request.groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member of this group" } };
    if (membership.role !== "admin")
      return { data: null, error: { message: "Only admins can approve requests" } };

    // Check if requester is already a member (race condition)
    const existingMembership = await memberRepo.verifyActiveMembership(
      request.groupId,
      request.userId,
    );
    if (existingMembership) {
      await joinRequestRepo.updateStatus(requestId, "approved", session.user.id);
      return { data: { success: true }, error: null };
    }

    if (linkToMemberId) {
      // Verify target member belongs to this group, is offline, and unclaimed
      const targetMember = await memberRepo.findById(linkToMemberId);
      if (
        !targetMember ||
        targetMember.groupId !== request.groupId ||
        !targetMember.isOffline ||
        targetMember.userId !== null ||
        targetMember.leftAt !== null
      ) {
        return { data: null, error: { message: "Invalid offline member to link" } };
      }
      // Link to existing offline member (claim flow) and update role
      await memberRepo.claimMember(linkToMemberId, request.userId);
      await memberRepo.updateRole(linkToMemberId, role);
    } else {
      // Check if previously left and rejoin, or add as new member
      const previousMembership = await memberRepo.findByGroupAndUser(
        request.groupId,
        request.userId,
      );
      if (previousMembership && previousMembership.leftAt) {
        await memberRepo.rejoin(previousMembership.id);
      } else {
        await memberRepo.addMember(
          request.groupId,
          request.userId,
          request.userName || "Member",
          role,
        );
      }
    }

    await joinRequestRepo.updateStatus(requestId, "approved", session.user.id);

    // Notify the requester
    const group = await groupRepo.findById(request.groupId);
    await notificationRepo.create({
      userId: request.userId,
      type: NOTIFICATION_TYPES.JOIN_REQUEST_APPROVED,
      title: `Your request to join "${group?.name ?? "a group"}" was approved`,
      body: `${session.user.name} approved your request`,
      data: JSON.stringify({
        group_id: request.groupId,
        group_name: group?.name,
      }),
    });

    return { data: { success: true }, error: null };
  });

export const rejectJoinRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { requestId: string }) => {
    if (!input.requestId) throw new Error("Request ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const joinRequestRepo = new JoinRequestRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const groupRepo = new GroupRepository(db);
    const notificationRepo = new NotificationRepository(db);

    const { requestId } = ctx.data;

    const request = await joinRequestRepo.findByIdWithUser(requestId);
    if (!request) return { data: null, error: { message: "Join request not found" } };
    if (request.status !== "pending")
      return { data: null, error: { message: "Request is no longer pending" } };

    const membership = await memberRepo.verifyActiveMembership(request.groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member of this group" } };
    if (membership.role !== "admin")
      return { data: null, error: { message: "Only admins can reject requests" } };

    await joinRequestRepo.updateStatus(requestId, "rejected", session.user.id);

    // Notify the requester
    const group = await groupRepo.findById(request.groupId);
    await notificationRepo.create({
      userId: request.userId,
      type: NOTIFICATION_TYPES.JOIN_REQUEST_REJECTED,
      title: `Your request to join "${group?.name ?? "a group"}" was declined`,
      data: JSON.stringify({
        group_id: request.groupId,
        group_name: group?.name,
      }),
    });

    return { data: { success: true }, error: null };
  });

export const cancelJoinRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const joinRequestRepo = new JoinRequestRepository(db);

    await joinRequestRepo.deleteByGroupAndUser(ctx.data.groupId, session.user.id);

    return { data: { success: true }, error: null };
  });
