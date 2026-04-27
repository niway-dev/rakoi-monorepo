# Invitation Flow Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collapse 4 invitation entry paths into a single shareable group invite link that forces claiming an offline placeholder when one exists. Remove the merge UI, the per-member claim-token flow, the join-request flow, and the privacy-mode toggle. Open up routine actions (invite, share summary, add offline member) to all members; gatekeep only destructive operations behind admin role.

**Architecture:** TanStack Start server functions (`apps/rakoi-web/src/server-functions/`) backed by `@rakoi/infra-db` repositories. All claim/addMember/rejoin logic collapses into one server function `joinGroup({ code, claimMemberId? })`. The new `/join/:code` page renders one of five mutually exclusive UI states based on `getGroupByInviteCode`'s richer envelope. Group home grows an "Acciones" section housing the new invite card + action tiles. Members drawer drops to ~20% of its current surface area.

**Tech Stack:** React 19, TanStack Router + Query, TanStack Start (Vinxi), Drizzle + Neon Postgres, Better Auth, Vitest, Playwright, `@rakoi/web-ui` (Base UI), TailwindCSS.

**Spec:** `docs/superpowers/specs/2026-04-26-invitation-flow-redesign-design.md`

---

## File structure

### Create

- `apps/rakoi-web/src/components/invite-card.tsx` — group invite link card (copy + WhatsApp).
- `apps/rakoi-web/src/components/share-summary-modal.tsx` — public summary share modal (admin-only Regenerate).
- `apps/rakoi-web/src/components/actions-tiles.tsx` — tile grid (Compartir resumen, Recurrentes, Miembros).
- `apps/rakoi-web/src/components/__tests__/invite-card.test.tsx`
- `apps/rakoi-web/src/components/__tests__/share-summary-modal.test.tsx`
- `apps/rakoi-web/src/components/__tests__/actions-tiles.test.tsx`
- `apps/rakoi-web/src/components/__tests__/members-drawer.test.tsx`
- `apps/rakoi-web/src/routes/_authenticated/join/__tests__/join-page.test.tsx`
- `packages/infra-db/drizzle/<timestamp>_invitation_redesign_cleanup.sql` — DB migration.

### Modify

- `apps/rakoi-web/src/server-functions/get-group-by-invite-code.ts` — new envelope.
- `apps/rakoi-web/src/server-functions/join-group.ts` — unified claim/add/rejoin.
- `apps/rakoi-web/src/server-functions/add-offline-member.ts` — drop admin gate.
- `apps/rakoi-web/src/server-functions/remove-group-member.ts` — granular permissions.
- `apps/rakoi-web/src/server-functions/share-summary.ts` — admin-only regenerate.
- `apps/rakoi-web/src/routes/_authenticated/join/$inviteCode.tsx` — 5-case UI.
- `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx` — new layout.
- `apps/rakoi-web/src/components/members-drawer.tsx` — heavy simplification.
- `apps/rakoi-web/src/hooks/use-groups.ts` — `useJoinGroup` accepts `claimMemberId`.
- `packages/domain/src/types/entities.ts` — drop `inviteToken` from `GroupMember`, drop `privacyMode` from `Group`.
- `packages/domain/src/repositories/group-member.repository.ts` — drop `findByInviteToken`, `regenerateInviteToken`, drop `inviteToken` from member shape.
- `packages/domain/src/index.ts` — drop join-request + privacy exports.
- `packages/domain/src/constants/index.ts` — drop privacy-mode + join-request-status exports.
- `packages/infra-db/src/schema/group-member.ts` — drop `inviteToken` column + unique index.
- `packages/infra-db/src/schema/group.ts` — drop `privacyMode` column.
- `packages/infra-db/src/schema/index.ts` — drop join_request export.
- `packages/infra-db/src/repositories/group-member.repository.ts` — drop `findByInviteToken`/`regenerateInviteToken`; rewrite `claimMember` (transactional).
- `packages/infra-db/src/repositories/index.ts` — drop join-request export.
- `packages/application/src/__tests__/mocks/repos.ts` — drop deleted methods from member repo mock.
- `apps/rakoi-api/src/contract/groups.contract.ts` — drop `inviteToken` and `privacyMode` schema fields if surfaced.

### Delete

- `apps/rakoi-web/src/routes/_authenticated/claim/$token.tsx` — entire route.
- `apps/rakoi-web/src/server-functions/claim-member.ts`
- `apps/rakoi-web/src/server-functions/merge-members.ts`
- `apps/rakoi-web/src/server-functions/regenerate-invite-token.ts`
- `apps/rakoi-web/src/server-functions/add-registered-member.ts`
- `apps/rakoi-web/src/server-functions/join-request.ts`
- `apps/rakoi-web/src/server-functions/update-privacy-mode.ts`
- `apps/rakoi-web/src/lib/server/member-merge.ts`
- `packages/domain/src/constants/privacy-mode.ts`
- `packages/domain/src/constants/join-request-status.ts`
- `packages/infra-db/src/schema/join-request.ts`
- `packages/infra-db/src/repositories/join-request.repository.ts`

---

## Phase 1 — Server-side new contracts (parallel-safe)

**Tasks 1–4 are independent and can run in parallel agents.** They add new behavior; they do NOT delete fields yet (cleanup is Phase 5).

---

### Task 1: `getGroupByInviteCode` returns the new envelope

**Files:**

- Modify: `apps/rakoi-web/src/server-functions/get-group-by-invite-code.ts`
- Create: `apps/rakoi-web/src/server-functions/__tests__/get-group-by-invite-code.test.ts`

**Context:** The current return is `{ id, name, description, memberCount, currencyCode, isAlreadyMember }`. The new shape lets the join page render all five UI cases without further roundtrips.

- [ ] **Step 1: Write failing tests for the new envelope**

```ts
// apps/rakoi-web/src/server-functions/__tests__/get-group-by-invite-code.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const findActiveByCode = vi.fn();
const findById = vi.fn();
const getActiveMemberCount = vi.fn();
const findByGroupAndUser = vi.fn();
const listUnclaimedOfflineMembers = vi.fn();

vi.mock("@rakoi/infra-db/client", () => ({
  createDatabaseClient: () => ({}),
}));
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupInviteRepository: vi.fn().mockImplementation(() => ({ findActiveByCode })),
  GroupRepository: vi.fn().mockImplementation(() => ({ findById })),
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    getActiveMemberCount,
    findByGroupAndUser,
    listUnclaimedOfflineMembers,
  })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1", name: "User" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { getGroupByInviteCode } from "../get-group-by-invite-code";

beforeEach(() => {
  findActiveByCode.mockReset();
  findById.mockReset();
  getActiveMemberCount.mockReset();
  findByGroupAndUser.mockReset();
  listUnclaimedOfflineMembers.mockReset();
});

describe("getGroupByInviteCode", () => {
  it("returns userMembershipStatus='active' when user is an active member", async () => {
    findActiveByCode.mockResolvedValue({ id: "i1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G", description: null, currencyCode: "PEN" });
    getActiveMemberCount.mockResolvedValue(3);
    findByGroupAndUser.mockResolvedValue({ id: "m1", leftAt: null });
    listUnclaimedOfflineMembers.mockResolvedValue([]);
    const res = await getGroupByInviteCode({ data: { inviteCode: "ABC123" } });
    expect(res.data?.userMembershipStatus).toBe("active");
    expect(res.data?.offlineMembers).toEqual([]);
  });

  it("returns userMembershipStatus='left' when leftAt is set", async () => {
    findActiveByCode.mockResolvedValue({ id: "i1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G", description: null, currencyCode: "PEN" });
    getActiveMemberCount.mockResolvedValue(3);
    findByGroupAndUser.mockResolvedValue({ id: "m1", leftAt: new Date() });
    listUnclaimedOfflineMembers.mockResolvedValue([]);
    const res = await getGroupByInviteCode({ data: { inviteCode: "ABC123" } });
    expect(res.data?.userMembershipStatus).toBe("left");
  });

  it("returns userMembershipStatus='none' and offlineMembers when not a member", async () => {
    findActiveByCode.mockResolvedValue({ id: "i1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G", description: null, currencyCode: "PEN" });
    getActiveMemberCount.mockResolvedValue(3);
    findByGroupAndUser.mockResolvedValue(null);
    listUnclaimedOfflineMembers.mockResolvedValue([
      { id: "m2", displayName: "newton" },
      { id: "m3", displayName: "jp" },
    ]);
    const res = await getGroupByInviteCode({ data: { inviteCode: "ABC123" } });
    expect(res.data?.userMembershipStatus).toBe("none");
    expect(res.data?.offlineMembers).toHaveLength(2);
    expect(res.data?.offlineMembers[0]).toMatchObject({ id: "m2", displayName: "newton" });
  });

  it("returns 404-style error when code is unknown", async () => {
    findActiveByCode.mockResolvedValue(null);
    const res = await getGroupByInviteCode({ data: { inviteCode: "BAD" } });
    expect(res.error).not.toBeNull();
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/get-group-by-invite-code.test.ts`
Expected: FAIL — `listUnclaimedOfflineMembers` does not exist on repo / shape mismatch.

- [ ] **Step 3: Add `listUnclaimedOfflineMembers` to `GroupMemberRepository`**

Edit `packages/infra-db/src/repositories/group-member.repository.ts`. Add method (use existing imports):

```ts
  async listUnclaimedOfflineMembers(groupId: string) {
    return this.db
      .select({
        id: groupMemberTable.id,
        displayName: groupMemberTable.displayName,
      })
      .from(groupMemberTable)
      .where(
        and(
          eq(groupMemberTable.groupId, groupId),
          eq(groupMemberTable.isOffline, true),
          isNull(groupMemberTable.userId),
          isNull(groupMemberTable.leftAt),
        ),
      );
  }
```

Mirror in `packages/domain/src/repositories/group-member.repository.ts` interface:

```ts
  listUnclaimedOfflineMembers(groupId: string): Promise<Array<{ id: string; displayName: string }>>;
```

- [ ] **Step 4: Rewrite `get-group-by-invite-code.ts` to return the new envelope**

```ts
// apps/rakoi-web/src/server-functions/get-group-by-invite-code.ts
import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
} from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export type GroupInvitePreview = {
  group: {
    id: string;
    name: string;
    description: string | null;
    memberCount: number;
    currencyCode: string;
  };
  userMembershipStatus: "active" | "left" | "none";
  offlineMembers: Array<{ id: string; displayName: string }>;
};

export const getGroupByInviteCode = createServerFn({ method: "GET" })
  .inputValidator((input: { inviteCode: string }) => {
    if (!input.inviteCode || input.inviteCode.trim().length === 0) {
      throw new Error("Invite code is required");
    }
    return { inviteCode: input.inviteCode.trim().toUpperCase() };
  })
  .handler(
    withErrorHandling("getGroupByInviteCode", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;
      const inviteRepo = new GroupInviteRepository(db);
      const groupRepo = new GroupRepository(db);
      const memberRepo = new GroupMemberRepository(db);

      const invite = await inviteRepo.findActiveByCode(ctx.data.inviteCode);
      if (!invite) throw Errors.notFound("Invite code");

      const group = await groupRepo.findById(invite.groupId);
      if (!group) throw Errors.notFound("Group");

      const memberCount = await memberRepo.getActiveMemberCount(group.id);
      const existing = await memberRepo.findByGroupAndUser(group.id, userId);

      let userMembershipStatus: "active" | "left" | "none" = "none";
      if (existing && !existing.leftAt) userMembershipStatus = "active";
      else if (existing && existing.leftAt) userMembershipStatus = "left";

      const offlineMembers =
        userMembershipStatus === "none"
          ? await memberRepo.listUnclaimedOfflineMembers(group.id)
          : [];

      const preview: GroupInvitePreview = {
        group: {
          id: group.id,
          name: group.name,
          description: group.description,
          memberCount,
          currencyCode: group.currencyCode,
        },
        userMembershipStatus,
        offlineMembers,
      };
      return preview;
    }),
  );
```

- [ ] **Step 5: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/get-group-by-invite-code.test.ts`
Expected: 4 PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/server-functions/get-group-by-invite-code.ts \
        apps/rakoi-web/src/server-functions/__tests__/get-group-by-invite-code.test.ts \
        packages/infra-db/src/repositories/group-member.repository.ts \
        packages/domain/src/repositories/group-member.repository.ts
git commit -m "feat(invite): return offline members + membership status from getGroupByInviteCode"
```

---

### Task 2: Unified `joinGroup({ code, claimMemberId? })`

**Files:**

- Modify: `apps/rakoi-web/src/server-functions/join-group.ts`
- Create: `apps/rakoi-web/src/server-functions/__tests__/join-group.test.ts`
- Modify: `packages/infra-db/src/repositories/group-member.repository.ts` — add transactional `claimOfflineMember`.
- Modify: `packages/domain/src/repositories/group-member.repository.ts` — interface for it.

**Context:** Three sub-cases:

1. `claimMemberId` provided → claim flow with `SELECT ... FOR UPDATE` re-check.
2. No `claimMemberId`, fresh user → existing addMember path.
3. No `claimMemberId`, prior `leftAt` → rejoin path.

- [ ] **Step 1: Write failing tests**

```ts
// apps/rakoi-web/src/server-functions/__tests__/join-group.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const findActiveByCode = vi.fn();
const incrementUseCount = vi.fn();
const findById = vi.fn();
const findByGroupAndUser = vi.fn();
const addMember = vi.fn();
const rejoin = vi.fn();
const claimOfflineMember = vi.fn();
const getActiveMembersWithUserInfo = vi.fn().mockResolvedValue([]);
const createMany = vi.fn().mockResolvedValue(undefined);

vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: () => ({}) }));
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupInviteRepository: vi.fn().mockImplementation(() => ({ findActiveByCode, incrementUseCount })),
  GroupRepository: vi.fn().mockImplementation(() => ({ findById })),
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    findByGroupAndUser,
    addMember,
    rejoin,
    claimOfflineMember,
    getActiveMembersWithUserInfo,
  })),
  NotificationRepository: vi.fn().mockImplementation(() => ({ createMany })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "user-1", name: "Alice" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { joinGroup } from "../join-group";

beforeEach(() => {
  findActiveByCode.mockReset();
  incrementUseCount.mockReset();
  findById.mockReset();
  findByGroupAndUser.mockReset();
  addMember.mockReset();
  rejoin.mockReset();
  claimOfflineMember.mockReset();
});

describe("joinGroup", () => {
  it("claims an offline member when claimMemberId provided", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue(null);
    claimOfflineMember.mockResolvedValue({ memberId: "m1", groupId: "g1" });

    const res = await joinGroup({ data: { inviteCode: "CODE", claimMemberId: "m1" } });

    expect(claimOfflineMember).toHaveBeenCalledWith({
      groupId: "g1",
      memberId: "m1",
      userId: "user-1",
    });
    expect(incrementUseCount).toHaveBeenCalledWith("inv1");
    expect(res.data).toMatchObject({ groupId: "g1" });
  });

  it("rejects claim when claim repo throws conflict", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue(null);
    claimOfflineMember.mockRejectedValue(new Error("Member already claimed"));

    const res = await joinGroup({ data: { inviteCode: "CODE", claimMemberId: "m1" } });
    expect(res.error?.message).toMatch(/already claimed/i);
    expect(incrementUseCount).not.toHaveBeenCalled();
  });

  it("calls addMember when no claimMemberId and no prior membership", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue(null);

    const res = await joinGroup({ data: { inviteCode: "CODE" } });

    expect(addMember).toHaveBeenCalledWith("g1", "user-1", "Alice", "member");
    expect(claimOfflineMember).not.toHaveBeenCalled();
    expect(res.data).toMatchObject({ groupId: "g1" });
  });

  it("calls rejoin when leftAt is set and no claimMemberId", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue({ id: "m9", leftAt: new Date() });

    await joinGroup({ data: { inviteCode: "CODE" } });

    expect(rejoin).toHaveBeenCalledWith("m9");
    expect(addMember).not.toHaveBeenCalled();
  });

  it("returns early when user already an active member and no claimMemberId", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue({ id: "m9", leftAt: null });

    await joinGroup({ data: { inviteCode: "CODE" } });

    expect(addMember).not.toHaveBeenCalled();
    expect(rejoin).not.toHaveBeenCalled();
    expect(claimOfflineMember).not.toHaveBeenCalled();
    expect(incrementUseCount).not.toHaveBeenCalled();
  });

  it("rejects claim when user is already an active member", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue({ id: "m9", leftAt: null });

    const res = await joinGroup({ data: { inviteCode: "CODE", claimMemberId: "m1" } });
    expect(res.error?.message).toMatch(/already a member/i);
    expect(claimOfflineMember).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/join-group.test.ts`
Expected: FAIL — handler shape and `claimOfflineMember` repo method don't yet exist.

- [ ] **Step 3: Add `claimOfflineMember` to infra-db repo (transactional with row lock)**

Edit `packages/infra-db/src/repositories/group-member.repository.ts`. Replace `claimMember` with this transactional version (keep the import of `sql`/`eq`/`and`/`isNull` already present):

```ts
  async claimOfflineMember(input: { groupId: string; memberId: string; userId: string }) {
    return await this.db.transaction(async (tx) => {
      const [locked] = await tx.execute(sql`
        SELECT id, "group_id" as "groupId", "is_offline" as "isOffline",
               "user_id" as "userId", "claimed_at" as "claimedAt", "left_at" as "leftAt"
        FROM "group_member"
        WHERE id = ${input.memberId}
        FOR UPDATE
      `);

      if (!locked) throw new Error("Member not found");
      if (locked.groupId !== input.groupId) throw new Error("Member belongs to a different group");
      if (!locked.isOffline) throw new Error("Member already claimed");
      if (locked.userId !== null) throw new Error("Member already claimed");
      if (locked.leftAt !== null) throw new Error("Member already left the group");

      const [conflict] = await tx
        .select()
        .from(groupMemberTable)
        .where(
          and(
            eq(groupMemberTable.groupId, input.groupId),
            eq(groupMemberTable.userId, input.userId),
            isNull(groupMemberTable.leftAt),
          ),
        )
        .limit(1);
      if (conflict) throw new Error("You are already a member of this group");

      await tx
        .update(groupMemberTable)
        .set({
          userId: input.userId,
          isOffline: false,
          claimedAt: new Date(),
        })
        .where(eq(groupMemberTable.id, input.memberId));

      return { memberId: input.memberId, groupId: input.groupId };
    });
  }
```

Also update the domain interface in `packages/domain/src/repositories/group-member.repository.ts`:

```ts
  claimOfflineMember(input: {
    groupId: string;
    memberId: string;
    userId: string;
  }): Promise<{ memberId: string; groupId: string }>;
```

(Leave the old `claimMember(memberId, userId)` for now — Phase 5 deletes it together with `inviteToken`.)

- [ ] **Step 4: Rewrite `join-group.ts`**

```ts
// apps/rakoi-web/src/server-functions/join-group.ts
import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type JoinGroupInput = {
  inviteCode: string;
  claimMemberId?: string;
};

export const joinGroup = createServerFn({ method: "POST" })
  .inputValidator((input: JoinGroupInput) => {
    if (!input.inviteCode || input.inviteCode.trim().length === 0) {
      throw new Error("Invite code is required");
    }
    return {
      inviteCode: input.inviteCode.trim().toUpperCase(),
      claimMemberId: input.claimMemberId,
    };
  })
  .handler(
    withErrorHandling("joinGroup", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;
      const inviteRepo = new GroupInviteRepository(db);
      const groupRepo = new GroupRepository(db);
      const memberRepo = new GroupMemberRepository(db);

      const invite = await inviteRepo.findActiveByCode(ctx.data.inviteCode);
      if (!invite) throw Errors.notFound("Invite code");

      const group = await groupRepo.findById(invite.groupId);
      if (!group) throw Errors.notFound("Group");

      const existing = await memberRepo.findByGroupAndUser(group.id, userId);

      // Claim flow
      if (ctx.data.claimMemberId) {
        if (existing && !existing.leftAt) {
          throw Errors.validation("You are already a member of this group");
        }
        await memberRepo.claimOfflineMember({
          groupId: group.id,
          memberId: ctx.data.claimMemberId,
          userId,
        });
        await inviteRepo.incrementUseCount(invite.id);
        return { groupId: group.id, groupName: group.name };
      }

      // Already-active short-circuit
      if (existing && !existing.leftAt) {
        return { groupId: group.id, groupName: group.name };
      }

      // Rejoin
      if (existing && existing.leftAt) {
        await memberRepo.rejoin(existing.id);
      } else {
        await memberRepo.addMember(group.id, userId, session.user.name, "member");
      }
      await inviteRepo.incrementUseCount(invite.id);

      // Admin notifications (best effort)
      const notificationRepo = new NotificationRepository(db);
      const admins = await memberRepo.getActiveMembersWithUserInfo(group.id);
      const adminNotifications = admins
        .filter((m) => m.role === "admin" && m.userId && m.userId !== userId)
        .map((m) => ({
          userId: m.userId!,
          type: NOTIFICATION_TYPES.MEMBER_JOINED,
          title: `${session.user.name} joined ${group.name}`,
          data: JSON.stringify({ group_id: group.id, group_name: group.name }),
        }));
      if (adminNotifications.length > 0) {
        await notificationRepo.createMany(adminNotifications);
      }

      return { groupId: group.id, groupName: group.name };
    }),
  );
```

- [ ] **Step 5: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/join-group.test.ts`
Expected: 6 PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/server-functions/join-group.ts \
        apps/rakoi-web/src/server-functions/__tests__/join-group.test.ts \
        packages/infra-db/src/repositories/group-member.repository.ts \
        packages/domain/src/repositories/group-member.repository.ts
git commit -m "feat(invite): unify joinGroup with claim/add/rejoin sub-cases"
```

---

### Task 3: `addOfflineMember` allows non-admin members

**Files:**

- Modify: `apps/rakoi-web/src/server-functions/add-offline-member.ts`
- Create: `apps/rakoi-web/src/server-functions/__tests__/add-offline-member.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
// apps/rakoi-web/src/server-functions/__tests__/add-offline-member.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const verifyActiveMembership = vi.fn();
const addOfflineMemberRepo = vi.fn();

vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: () => ({}) }));
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    verifyActiveMembership,
    addOfflineMember: addOfflineMemberRepo,
    listUnclaimedOfflineMembers: vi.fn().mockResolvedValue([]),
    getActiveMembers: vi.fn().mockResolvedValue([]),
  })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { addOfflineMember } from "../add-offline-member";

beforeEach(() => {
  verifyActiveMembership.mockReset();
  addOfflineMemberRepo.mockReset();
});

describe("addOfflineMember", () => {
  it("allows a non-admin member to add an offline placeholder", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "m1", role: "member" });
    addOfflineMemberRepo.mockResolvedValue({ id: "m2", displayName: "Pedro" });
    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });
    expect(res.error).toBeNull();
    expect(addOfflineMemberRepo).toHaveBeenCalled();
  });

  it("rejects when user is not a member of the group", async () => {
    verifyActiveMembership.mockResolvedValue(null);
    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });
    expect(res.error?.message).toMatch(/not a member/i);
    expect(addOfflineMemberRepo).not.toHaveBeenCalled();
  });

  it("rejects empty display names", async () => {
    await expect(addOfflineMember({ data: { groupId: "g1", displayName: "  " } })).rejects.toThrow();
  });

  it("rejects names longer than 80 chars", async () => {
    const tooLong = "x".repeat(81);
    await expect(
      addOfflineMember({ data: { groupId: "g1", displayName: tooLong } }),
    ).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/add-offline-member.test.ts`
Expected: FAIL — current code blocks non-admin and uses 100-char limit.

- [ ] **Step 3: Update `add-offline-member.ts`**

```ts
// apps/rakoi-web/src/server-functions/add-offline-member.ts
import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type AddOfflineMemberInput = {
  groupId: string;
  displayName: string;
};

export const addOfflineMember = createServerFn({ method: "POST" })
  .inputValidator((input: AddOfflineMemberInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    const trimmed = input.displayName?.trim() ?? "";
    if (trimmed.length === 0) throw new Error("Name is required");
    if (trimmed.length > 80) throw new Error("Name must be 80 characters or less");
    return { groupId: input.groupId, displayName: trimmed };
  })
  .handler(
    withErrorHandling("addOfflineMember", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);

      const membership = await memberRepo.verifyActiveMembership(
        ctx.data.groupId,
        session.user.id,
      );
      if (!membership) throw Errors.forbidden("Not a member of this group");

      const member = await memberRepo.addOfflineMember(
        ctx.data.groupId,
        ctx.data.displayName,
        session.user.id,
      );
      return member;
    }),
  );
```

- [ ] **Step 4: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/add-offline-member.test.ts`
Expected: 4 PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/server-functions/add-offline-member.ts \
        apps/rakoi-web/src/server-functions/__tests__/add-offline-member.test.ts
git commit -m "feat(members): allow any member to add offline placeholders"
```

---

### Task 4: `removeGroupMember` granular permissions

**Files:**

- Modify: `apps/rakoi-web/src/server-functions/remove-group-member.ts`
- Create: `apps/rakoi-web/src/server-functions/__tests__/remove-group-member.test.ts`
- Modify: `packages/infra-db/src/repositories/group-member.repository.ts` — add `hasExpenseHistory`.
- Modify: `packages/domain/src/repositories/group-member.repository.ts` — interface.

**Context:** New permission rules from the spec:

- Offline member, no expense/settlement history: any member can remove.
- Offline member with history OR registered member: admin only.

- [ ] **Step 1: Write failing tests**

```ts
// apps/rakoi-web/src/server-functions/__tests__/remove-group-member.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const verifyActiveMembership = vi.fn();
const findById = vi.fn();
const removeMember = vi.fn();
const hasExpenseHistory = vi.fn();

vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: () => ({}) }));
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    verifyActiveMembership,
    findById,
    removeMember,
    hasExpenseHistory,
  })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { removeGroupMember } from "../remove-group-member";

beforeEach(() => {
  verifyActiveMembership.mockReset();
  findById.mockReset();
  removeMember.mockReset();
  hasExpenseHistory.mockReset();
});

describe("removeGroupMember", () => {
  it("lets a non-admin remove an offline member with no history", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "member" });
    findById.mockResolvedValue({
      id: "m2",
      groupId: "g1",
      isOffline: true,
      userId: null,
      leftAt: null,
    });
    hasExpenseHistory.mockResolvedValue(false);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error).toBeNull();
    expect(removeMember).toHaveBeenCalledWith("m2");
  });

  it("blocks a non-admin from removing an offline member with history", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "member" });
    findById.mockResolvedValue({ id: "m2", groupId: "g1", isOffline: true, userId: null, leftAt: null });
    hasExpenseHistory.mockResolvedValue(true);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error?.message).toMatch(/admin/i);
    expect(removeMember).not.toHaveBeenCalled();
  });

  it("blocks a non-admin from removing a registered member", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "member" });
    findById.mockResolvedValue({ id: "m2", groupId: "g1", isOffline: false, userId: "u9", leftAt: null });
    hasExpenseHistory.mockResolvedValue(false);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error?.message).toMatch(/admin/i);
    expect(removeMember).not.toHaveBeenCalled();
  });

  it("admin can remove any member", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "admin" });
    findById.mockResolvedValue({ id: "m2", groupId: "g1", isOffline: false, userId: "u9", leftAt: null });
    hasExpenseHistory.mockResolvedValue(true);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error).toBeNull();
    expect(removeMember).toHaveBeenCalledWith("m2");
  });

  it("rejects removing yourself via this endpoint", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "admin", userId: "u1" });
    findById.mockResolvedValue({ id: "self", groupId: "g1", isOffline: false, userId: "u1", leftAt: null });
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "self" } });
    expect(res.error?.message).toMatch(/yourself/i);
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/remove-group-member.test.ts`
Expected: FAIL — `hasExpenseHistory` missing, current code is admin-only flat.

- [ ] **Step 3: Add `hasExpenseHistory` to repo**

Edit `packages/infra-db/src/repositories/group-member.repository.ts`. Add (using existing `expenseSplitTable`, `expensePayerTable`, `settlementTable` imports — add imports if not present):

```ts
// at top, alongside other schema imports
import { expensePayerTable, expenseSplitTable } from "../schema";
import { settlementTable } from "../schema/settlement";
```

```ts
  async hasExpenseHistory(memberId: string): Promise<boolean> {
    const [splitsRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(expenseSplitTable)
      .where(eq(expenseSplitTable.memberId, memberId));
    if ((splitsRow?.count ?? 0) > 0) return true;

    const [payerRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(expensePayerTable)
      .where(eq(expensePayerTable.memberId, memberId));
    if ((payerRow?.count ?? 0) > 0) return true;

    const [settlementRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(settlementTable)
      .where(
        sql`(${settlementTable.debtorId} = ${memberId} OR ${settlementTable.creditorId} = ${memberId}) AND ${settlementTable.deletedAt} IS NULL`,
      );
    return (settlementRow?.count ?? 0) > 0;
  }
```

(Verify the actual `expensePayerTable`/`expenseSplitTable` member-FK column names by reading `packages/infra-db/src/schema/expense.ts`. If the column is `groupMemberId` instead of `memberId`, replace accordingly.)

Add to interface in `packages/domain/src/repositories/group-member.repository.ts`:

```ts
  hasExpenseHistory(memberId: string): Promise<boolean>;
```

- [ ] **Step 4: Update `remove-group-member.ts`**

```ts
// apps/rakoi-web/src/server-functions/remove-group-member.ts
import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const removeGroupMember = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string; memberId: string }) => {
    if (!input.groupId) throw new Error("groupId is required");
    if (!input.memberId) throw new Error("memberId is required");
    return input;
  })
  .handler(
    withErrorHandling("removeGroupMember", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const { groupId, memberId } = ctx.data;

      const me = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!me) throw Errors.forbidden("Not a member of this group");

      const target = await memberRepo.findById(memberId);
      if (!target || target.groupId !== groupId) throw Errors.notFound("Member");
      if (target.leftAt) throw Errors.validation("Member has already been removed");
      if (target.userId === session.user.id) throw Errors.validation("Cannot remove yourself");

      const isAdmin = me.role === "admin";
      if (!isAdmin) {
        if (!target.isOffline || target.userId !== null) {
          throw Errors.forbidden("Only admins can remove registered members");
        }
        const hasHistory = await memberRepo.hasExpenseHistory(memberId);
        if (hasHistory) {
          throw Errors.forbidden("Only admins can remove members with expense history");
        }
      }

      await memberRepo.removeMember(memberId);
      return { memberId };
    }),
  );
```

- [ ] **Step 5: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/server-functions/__tests__/remove-group-member.test.ts`
Expected: 5 PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/server-functions/remove-group-member.ts \
        apps/rakoi-web/src/server-functions/__tests__/remove-group-member.test.ts \
        packages/infra-db/src/repositories/group-member.repository.ts \
        packages/domain/src/repositories/group-member.repository.ts
git commit -m "feat(members): allow non-admins to remove history-less offline members"
```

---

## Phase 2 — New UI components (parallel-safe)

**Tasks 5–7 are independent components.** They consume server-function outputs; they don't depend on each other.

---

### Task 5: `InviteCard` component

**Files:**

- Create: `apps/rakoi-web/src/components/invite-card.tsx`
- Create: `apps/rakoi-web/src/components/__tests__/invite-card.test.tsx`

**Context:** Full-width card at the top of the "Acciones" section showing the group invite URL with Copy + WhatsApp actions. Replaces the per-user picker that the current members drawer offers.

- [ ] **Step 1: Write failing tests**

```tsx
// apps/rakoi-web/src/components/__tests__/invite-card.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { InviteCard } from "../invite-card";

const writeText = vi.fn().mockResolvedValue(undefined);
beforeEach(() => {
  Object.assign(navigator, { clipboard: { writeText } });
  writeText.mockClear();
});

describe("<InviteCard />", () => {
  it("renders the full invite URL", () => {
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    expect(screen.getByText(/\/join\/ABC123/)).toBeInTheDocument();
  });

  it("copies the URL when Copiar is clicked", async () => {
    const user = userEvent.setup();
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    await user.click(screen.getByRole("button", { name: /copiar/i }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/join/ABC123"));
  });

  it("renders a WhatsApp share button with prefilled message", () => {
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    const wa = screen.getByRole("link", { name: /whatsapp/i });
    expect(wa.getAttribute("href")).toMatch(/wa\.me\/\?text=/);
    expect(decodeURIComponent(wa.getAttribute("href")!)).toContain("Trip");
    expect(decodeURIComponent(wa.getAttribute("href")!)).toContain("/join/ABC123");
  });

  it("does not render when inviteCode is null", () => {
    const { container } = render(<InviteCard inviteCode={null} groupName="Trip" />);
    expect(container.firstChild).toBeNull();
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/invite-card.test.tsx`
Expected: FAIL — file does not exist.

- [ ] **Step 3: Create the component**

```tsx
// apps/rakoi-web/src/components/invite-card.tsx
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, Card, CardContent } from "@rakoi/web-ui";
import { Copy, Check, MessageCircle } from "lucide-react";
import { captureException, track } from "@/lib/analytics";

type Props = {
  inviteCode: string | null;
  groupName: string;
};

export function InviteCard({ inviteCode, groupName }: Props) {
  const [copied, setCopied] = useState(false);

  const inviteUrl = useMemo(() => {
    if (!inviteCode) return null;
    if (typeof window === "undefined") return `/join/${inviteCode}`;
    return `${window.location.origin}/join/${inviteCode}`;
  }, [inviteCode]);

  if (!inviteCode || !inviteUrl) return null;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Te invito a *${groupName}* en Rakoi.\n\nÚnete: ${inviteUrl}`,
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success("Link copiado");
      track("invite_link_copied");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "invite_card_copy" });
      toast.error("No se pudo copiar el link");
    }
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-fg-muted font-semibold">
            Invita al grupo
          </p>
          <code className="block mt-1.5 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
            {inviteUrl}
          </code>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleCopy} className="flex-1">
            {copied ? <Check className="text-positive" /> : <Copy className="size-3.5" />}
            {copied ? "Copiado" : "Copiar"}
          </Button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("invite_link_whatsapp_opened")}
            className="flex-1"
            aria-label="WhatsApp"
          >
            <Button variant="outline" size="sm" className="w-full" asChild={false}>
              <MessageCircle className="size-3.5" />
              WhatsApp
            </Button>
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/invite-card.test.tsx`
Expected: 4 PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/invite-card.tsx \
        apps/rakoi-web/src/components/__tests__/invite-card.test.tsx
git commit -m "feat(group-home): add InviteCard component"
```

---

### Task 6: `ShareSummaryModal` component

**Files:**

- Create: `apps/rakoi-web/src/components/share-summary-modal.tsx`
- Create: `apps/rakoi-web/src/components/__tests__/share-summary-modal.test.tsx`

**Context:** Modal showing the public summary URL with copy/WhatsApp + admin-only Regenerate. Lazily generates a slug if none exists yet by calling `generateShareSummary`.

- [ ] **Step 1: Write failing tests**

```tsx
// apps/rakoi-web/src/components/__tests__/share-summary-modal.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const generateShareSummary = vi.fn();
const getGroupShareLink = vi.fn();
vi.mock("@/server-functions/share-summary", () => ({
  generateShareSummary: (...a: unknown[]) => generateShareSummary(...a),
  getGroupShareLink: (...a: unknown[]) => getGroupShareLink(...a),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ShareSummaryModal } from "../share-summary-modal";

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  generateShareSummary.mockReset();
  getGroupShareLink.mockReset();
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe("<ShareSummaryModal />", () => {
  it("shows the existing share URL when one exists", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "abc-trip" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin={false} open onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByText(/\/s\/abc-trip/)).toBeInTheDocument());
  });

  it("hides Regenerate button for non-admins", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "abc-trip" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin={false} open onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByText(/\/s\/abc-trip/)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /regenerar/i })).not.toBeInTheDocument();
  });

  it("shows Regenerate button for admins", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "abc-trip" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin open onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByText(/\/s\/abc-trip/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /regenerar/i })).toBeInTheDocument();
  });

  it("lazily generates a slug when none exists", async () => {
    getGroupShareLink.mockResolvedValue({ data: null, error: null });
    generateShareSummary.mockResolvedValue({ data: { slug: "new-slug" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin open onOpenChange={() => {}} />);
    await waitFor(() => expect(generateShareSummary).toHaveBeenCalled());
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/share-summary-modal.test.tsx`
Expected: FAIL — file does not exist.

- [ ] **Step 3: Create the component**

```tsx
// apps/rakoi-web/src/components/share-summary-modal.tsx
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@rakoi/web-ui";
import { Copy, Check, MessageCircle, RefreshCw, Loader2 } from "lucide-react";
import { generateShareSummary, getGroupShareLink } from "@/server-functions/share-summary";
import { captureException, track } from "@/lib/analytics";

type Props = {
  groupId: string;
  groupName: string;
  isAdmin: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ShareSummaryModal({ groupId, groupName, isAdmin, open, onOpenChange }: Props) {
  const [copied, setCopied] = useState(false);
  const queryClient = useQueryClient();

  const linkQuery = useQuery({
    queryKey: ["group-share-link", groupId],
    queryFn: () => getGroupShareLink({ data: { groupId } }),
    enabled: open,
  });
  const slug = linkQuery.data?.data?.slug ?? null;
  const shareUrl =
    slug && typeof window !== "undefined" ? `${window.location.origin}/s/${slug}` : null;

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await generateShareSummary({ data: { groupId } });
      if (res.error) throw new Error(res.error.message);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-share-link", groupId] });
    },
    onError: (err) => {
      captureException(err, { source: "share_summary_modal_generate" });
      toast.error("No se pudo generar el link");
    },
  });

  // Lazy-generate when modal opens and no slug exists
  useEffect(() => {
    if (open && !linkQuery.isLoading && !slug && !generateMutation.isPending) {
      generateMutation.mutate();
    }
  }, [open, linkQuery.isLoading, slug, generateMutation]);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link copiado");
      track("share_summary_copied");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "share_summary_modal_copy" });
      toast.error("No se pudo copiar");
    }
  };

  const whatsappHref = shareUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `Mira los gastos de *${groupName}* en Rakoi (sin cuenta): ${shareUrl}`,
      )}`
    : "#";

  const handleRegenerate = () => {
    if (!confirm("Esto invalidará el link anterior. ¿Continuar?")) return;
    generateMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartir resumen del grupo</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-xs text-fg-secondary">
            Cualquiera con este link puede ver los gastos del grupo en modo solo lectura. No
            requiere cuenta.
          </p>

          {linkQuery.isLoading || generateMutation.isPending ? (
            <p className="flex items-center gap-2 text-xs text-fg-muted">
              <Loader2 className="animate-spin size-3.5" /> Generando link…
            </p>
          ) : shareUrl ? (
            <code className="block text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
              {shareUrl}
            </code>
          ) : null}

          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy} disabled={!shareUrl}>
              {copied ? <Check className="text-positive" /> : <Copy className="size-3.5" />}
              Copiar link
            </Button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              className={shareUrl ? "" : "pointer-events-none opacity-50"}
            >
              <Button variant="outline" size="sm" asChild={false}>
                <MessageCircle className="size-3.5" />
                Compartir WhatsApp
              </Button>
            </a>
          </div>

          {isAdmin && shareUrl && (
            <div className="border-t border-border pt-3 space-y-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRegenerate}
                disabled={generateMutation.isPending}
              >
                {generateMutation.isPending ? (
                  <Loader2 className="animate-spin size-3.5" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Regenerar link
              </Button>
              <p className="text-[11px] text-fg-muted">Esto invalida el link anterior.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 4: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/share-summary-modal.test.tsx`
Expected: 4 PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/share-summary-modal.tsx \
        apps/rakoi-web/src/components/__tests__/share-summary-modal.test.tsx
git commit -m "feat(group-home): add ShareSummaryModal component"
```

---

### Task 7: `ActionsTiles` component

**Files:**

- Create: `apps/rakoi-web/src/components/actions-tiles.tsx`
- Create: `apps/rakoi-web/src/components/__tests__/actions-tiles.test.tsx`

**Context:** Three tiles in a responsive grid:

1. **Compartir resumen** — opens the share summary modal (passed via prop).
2. **Recurrentes** — `<Link to="/groups/$groupId/recurring" />`.
3. **Miembros** — opens the members drawer (passed via prop).

- [ ] **Step 1: Write failing tests**

```tsx
// apps/rakoi-web/src/components/__tests__/actions-tiles.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: { children: React.ReactNode }) => <a {...rest}>{children}</a>,
}));

import { ActionsTiles } from "../actions-tiles";

describe("<ActionsTiles />", () => {
  it("renders three tiles", () => {
    render(
      <ActionsTiles
        groupId="g1"
        onShareSummary={() => {}}
        onMembers={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /compartir resumen/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /recurrentes/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /miembros/i })).toBeInTheDocument();
  });

  it("calls onShareSummary when the tile is clicked", async () => {
    const onShareSummary = vi.fn();
    render(<ActionsTiles groupId="g1" onShareSummary={onShareSummary} onMembers={() => {}} />);
    await userEvent.setup().click(screen.getByRole("button", { name: /compartir resumen/i }));
    expect(onShareSummary).toHaveBeenCalled();
  });

  it("calls onMembers when the Miembros tile is clicked", async () => {
    const onMembers = vi.fn();
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={onMembers} />);
    await userEvent.setup().click(screen.getByRole("button", { name: /miembros/i }));
    expect(onMembers).toHaveBeenCalled();
  });

  it("links Recurrentes tile to the recurring route", () => {
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={() => {}} />);
    const link = screen.getByRole("link", { name: /recurrentes/i });
    expect(link.getAttribute("to") || link.getAttribute("href")).toMatch(/recurring/);
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/actions-tiles.test.tsx`
Expected: FAIL — file does not exist.

- [ ] **Step 3: Create the component**

```tsx
// apps/rakoi-web/src/components/actions-tiles.tsx
import { Link } from "@tanstack/react-router";
import { Card, CardContent } from "@rakoi/web-ui";
import { Share2, Repeat, Users } from "lucide-react";

type Props = {
  groupId: string;
  onShareSummary: () => void;
  onMembers: () => void;
};

export function ActionsTiles({ groupId, onShareSummary, onMembers }: Props) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <button
        type="button"
        onClick={onShareSummary}
        className="text-left"
        aria-label="Compartir resumen"
      >
        <Card className="hover:bg-surface-raised transition-colors">
          <CardContent className="p-3 flex flex-col items-start gap-1">
            <Share2 className="size-4 text-fg-muted" />
            <span className="text-xs font-medium text-fg">Compartir resumen</span>
          </CardContent>
        </Card>
      </button>

      <Link
        to="/groups/$groupId/recurring"
        params={{ groupId }}
        aria-label="Recurrentes"
      >
        <Card className="hover:bg-surface-raised transition-colors">
          <CardContent className="p-3 flex flex-col items-start gap-1">
            <Repeat className="size-4 text-fg-muted" />
            <span className="text-xs font-medium text-fg">Recurrentes</span>
          </CardContent>
        </Card>
      </Link>

      <button type="button" onClick={onMembers} className="text-left" aria-label="Miembros">
        <Card className="hover:bg-surface-raised transition-colors">
          <CardContent className="p-3 flex flex-col items-start gap-1">
            <Users className="size-4 text-fg-muted" />
            <span className="text-xs font-medium text-fg">Miembros</span>
          </CardContent>
        </Card>
      </button>
    </div>
  );
}
```

- [ ] **Step 4: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/actions-tiles.test.tsx`
Expected: 4 PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/actions-tiles.tsx \
        apps/rakoi-web/src/components/__tests__/actions-tiles.test.tsx
git commit -m "feat(group-home): add ActionsTiles component"
```

---

## Phase 3 — Page rewires (sequential)

Tasks 8–11 update consumers; they assume Phase 1 + Phase 2 have landed.

---

### Task 8: Rewrite `/join/:code` page (5-case UI)

**Files:**

- Modify: `apps/rakoi-web/src/routes/_authenticated/join/$inviteCode.tsx`
- Create: `apps/rakoi-web/src/routes/_authenticated/join/__tests__/join-page.test.tsx`
- Modify: `apps/rakoi-web/src/hooks/use-groups.ts` — `useJoinGroup` accepts `claimMemberId`.

- [ ] **Step 1: Write failing tests for the join page**

```tsx
// apps/rakoi-web/src/routes/_authenticated/join/__tests__/join-page.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: { children: React.ReactNode }) => <a {...rest}>{children}</a>,
  useNavigate: () => navigate,
  createFileRoute: () => () => ({ useParams: () => ({ inviteCode: "ABC123" }) }),
}));

const getGroupByInviteCode = vi.fn();
const joinGroup = vi.fn();
vi.mock("@/server-functions/get-group-by-invite-code", () => ({
  getGroupByInviteCode: (...a: unknown[]) => getGroupByInviteCode(...a),
}));
vi.mock("@/server-functions/join-group", () => ({
  joinGroup: (...a: unknown[]) => joinGroup(...a),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { JoinPage } from "../$inviteCode";

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  getGroupByInviteCode.mockReset();
  joinGroup.mockReset();
  navigate.mockReset();
});

describe("JoinPage", () => {
  it("renders 'Ya eres miembro' when status is active", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: { id: "g1", name: "Trip", description: null, memberCount: 5, currencyCode: "PEN" },
        userMembershipStatus: "active",
        offlineMembers: [],
      },
      error: null,
    });
    wrap(<JoinPage />);
    await waitFor(() => expect(screen.getByText(/ya eres miembro/i)).toBeInTheDocument());
  });

  it("renders 'Bienvenido de vuelta' when status is left", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: { id: "g1", name: "Trip", description: null, memberCount: 5, currencyCode: "PEN" },
        userMembershipStatus: "left",
        offlineMembers: [],
      },
      error: null,
    });
    wrap(<JoinPage />);
    await waitFor(() => expect(screen.getByText(/bienvenido de vuelta/i)).toBeInTheDocument());
  });

  it("renders the picker when status is none and offlineMembers exist", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: { id: "g1", name: "Trip", description: null, memberCount: 5, currencyCode: "PEN" },
        userMembershipStatus: "none",
        offlineMembers: [
          { id: "m1", displayName: "newton" },
          { id: "m2", displayName: "jp" },
        ],
      },
      error: null,
    });
    wrap(<JoinPage />);
    await waitFor(() => expect(screen.getByText(/quién eres/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /newton/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /jp/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /no estoy en la lista/i })).toBeInTheDocument();
  });

  it("renders single 'Unirme al grupo' CTA when status none and no offline members", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: { id: "g1", name: "Trip", description: null, memberCount: 5, currencyCode: "PEN" },
        userMembershipStatus: "none",
        offlineMembers: [],
      },
      error: null,
    });
    wrap(<JoinPage />);
    await waitFor(() => expect(screen.getByRole("button", { name: /unirme al grupo/i })).toBeInTheDocument());
  });

  it("requires a confirmation step before claiming", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: { id: "g1", name: "Trip", description: null, memberCount: 5, currencyCode: "PEN" },
        userMembershipStatus: "none",
        offlineMembers: [{ id: "m1", displayName: "newton" }],
      },
      error: null,
    });
    joinGroup.mockResolvedValue({ data: { groupId: "g1" }, error: null });
    wrap(<JoinPage />);
    const user = userEvent.setup();

    await waitFor(() => screen.getByRole("button", { name: /newton/i }));
    await user.click(screen.getByRole("button", { name: /newton/i }));
    expect(screen.getByText(/confirmas que eres newton/i)).toBeInTheDocument();
    expect(joinGroup).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /confirmar/i }));
    expect(joinGroup).toHaveBeenCalledWith({
      data: { inviteCode: "ABC123", claimMemberId: "m1" },
    });
  });

  it("renders error state when invite code is invalid", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: null,
      error: { message: "Invite code not found" },
    });
    wrap(<JoinPage />);
    await waitFor(() => expect(screen.getByText(/no válido o expirado/i)).toBeInTheDocument());
  });
});
```

- [ ] **Step 2: Update `useJoinGroup` to accept `claimMemberId`**

Edit `apps/rakoi-web/src/hooks/use-groups.ts`:

```ts
export function useJoinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { inviteCode: string; claimMemberId?: string }) => {
      const result = await joinGroup({ data: input });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("group_joined");
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
    onError: (error) => {
      track("group_join_failed");
      captureException(error, { source: "join_group" });
    },
  });
}
```

- [ ] **Step 3: Run tests, verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/routes/_authenticated/join/__tests__/join-page.test.tsx`
Expected: FAIL — page logic not yet rewritten.

- [ ] **Step 4: Rewrite `$inviteCode.tsx`**

```tsx
// apps/rakoi-web/src/routes/_authenticated/join/$inviteCode.tsx
import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Avatar, AvatarFallback, Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { Users, ArrowRight } from "lucide-react";
import { getGroupByInviteCode } from "@/server-functions/get-group-by-invite-code";
import { useJoinGroup } from "@/hooks/use-groups";
import { track } from "@/lib/analytics";

const joinPreviewQueryOptions = (inviteCode: string) =>
  queryOptions({
    queryKey: ["join-preview", inviteCode],
    queryFn: () => getGroupByInviteCode({ data: { inviteCode } }),
  });

export const Route = createFileRoute("/_authenticated/join/$inviteCode")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(joinPreviewQueryOptions(params.inviteCode)),
  component: JoinPage,
});

type ConfirmTarget =
  | { kind: "claim"; memberId: string; displayName: string }
  | { kind: "self" }
  | null;

export function JoinPage() {
  const { inviteCode } = Route.useParams();
  const { data: response, isPending } = useQuery(joinPreviewQueryOptions(inviteCode));
  const joinGroup = useJoinGroup();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<ConfirmTarget>(null);

  const preview = response?.data;

  useEffect(() => {
    if (preview) {
      track("invite_link_viewed", {
        membershipStatus: preview.userMembershipStatus,
        offlineCount: preview.offlineMembers.length,
      });
    }
  }, [preview]);

  if (isPending) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-4xl mb-4">🔗</p>
            <h1 className="text-xl font-semibold mb-2">Link no válido o expirado</h1>
            <p className="text-fg-secondary mb-6">Este link es inválido o ya expiró.</p>
            <Link to="/groups">
              <Button variant="outline">Ir a grupos</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { group, userMembershipStatus, offlineMembers } = preview;

  const finishJoin = (groupId: string) => {
    track("group_joined_via_link");
    navigate({ to: "/groups/$groupId", params: { groupId } });
  };

  const submitClaim = (memberId: string) => {
    joinGroup.mutate(
      { inviteCode, claimMemberId: memberId },
      {
        onSuccess: (data) => data?.groupId && finishJoin(data.groupId),
      },
    );
  };

  const submitSelfAdd = () => {
    joinGroup.mutate(
      { inviteCode },
      {
        onSuccess: (data) => data?.groupId && finishJoin(data.groupId),
      },
    );
  };

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <Card>
        <CardContent className="p-8 text-center space-y-4">
          <p className="text-4xl">👥</p>
          <h1 className="text-2xl font-bold">{group.name}</h1>
          {group.description && <p className="text-fg-secondary">{group.description}</p>}
          <div className="flex items-center justify-center gap-2 text-sm text-fg-secondary">
            <Users className="h-4 w-4" />
            <span>
              {group.memberCount} miembro{group.memberCount !== 1 ? "s" : ""}
            </span>
          </div>

          {userMembershipStatus === "active" && (
            <div>
              <p className="text-sm text-fg-secondary mb-4">Ya eres miembro de este grupo.</p>
              <Link to="/groups/$groupId" params={{ groupId: group.id }}>
                <Button>
                  Ir al grupo <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </div>
          )}

          {userMembershipStatus === "left" && (
            <div className="space-y-3">
              <p className="text-sm text-fg-secondary">Bienvenido de vuelta a este grupo.</p>
              <Button onClick={submitSelfAdd} disabled={joinGroup.isPending} className="w-full">
                {joinGroup.isPending ? "Volviendo…" : "Volver al grupo"}
              </Button>
            </div>
          )}

          {userMembershipStatus === "none" && offlineMembers.length === 0 && (
            <Button onClick={submitSelfAdd} disabled={joinGroup.isPending} className="w-full">
              {joinGroup.isPending ? "Uniendo…" : "Unirme al grupo"}
            </Button>
          )}

          {userMembershipStatus === "none" && offlineMembers.length > 0 && !confirm && (
            <div className="space-y-3 text-left">
              <p className="text-sm text-fg-secondary text-center">
                Alguien te invitó a {group.name}. ¿Quién eres?
              </p>
              <div className="space-y-2">
                {offlineMembers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setConfirm({ kind: "claim", memberId: m.id, displayName: m.displayName })}
                    className="w-full flex items-center gap-3 px-3 py-2 border border-border rounded-lg hover:bg-surface-raised transition-colors"
                  >
                    <Avatar size="sm">
                      <AvatarFallback className="bg-gold-muted text-gold-400 font-bold">
                        {m.displayName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-medium">{m.displayName}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setConfirm({ kind: "self" })}
                className="block w-full text-center text-xs text-fg-muted hover:text-fg underline pt-2"
              >
                No estoy en la lista — agregarme como nuevo
              </button>
            </div>
          )}

          {confirm && confirm.kind === "claim" && (
            <div className="space-y-3 text-left">
              <p className="text-sm">
                ¿Confirmas que eres <strong>{confirm.displayName}</strong>? Vas a heredar el
                historial asignado a ese nombre.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setConfirm(null)}
                  disabled={joinGroup.isPending}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => submitClaim(confirm.memberId)}
                  disabled={joinGroup.isPending}
                >
                  {joinGroup.isPending ? "Confirmando…" : "Confirmar"}
                </Button>
              </div>
            </div>
          )}

          {confirm && confirm.kind === "self" && (
            <div className="space-y-3 text-left">
              <p className="text-sm">
                Vas a agregarte como nuevo miembro a <strong>{group.name}</strong>.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setConfirm(null)}
                  disabled={joinGroup.isPending}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={submitSelfAdd}
                  disabled={joinGroup.isPending}
                >
                  {joinGroup.isPending ? "Uniendo…" : "Confirmar"}
                </Button>
              </div>
            </div>
          )}

          {joinGroup.isError && (
            <p className="text-xs text-negative">No se pudo unir al grupo. Intenta de nuevo.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 5: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/routes/_authenticated/join/__tests__/join-page.test.tsx`
Expected: 6 PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/routes/_authenticated/join/$inviteCode.tsx \
        apps/rakoi-web/src/routes/_authenticated/join/__tests__/join-page.test.tsx \
        apps/rakoi-web/src/hooks/use-groups.ts
git commit -m "feat(join): rewrite /join/:code with 5-case UI + claim picker"
```

---

### Task 9: Simplify `MembersDrawer`

**Files:**

- Modify: `apps/rakoi-web/src/components/members-drawer.tsx` — heavy reduction.
- Create: `apps/rakoi-web/src/components/__tests__/members-drawer.test.tsx`

**Context:** Remove from the drawer: per-offline Claim button, per-offline link icon, regenerate icon, "..." → Merge action, add-by-email form, invite link section, share summary section, pending join requests section, privacy mode toggle. Keep: members list, add-offline form, "..." menu with Borrar (per-permission), self "Salir del grupo".

- [ ] **Step 1: Write failing tests**

```tsx
// apps/rakoi-web/src/components/__tests__/members-drawer.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

const addOfflineMember = vi.fn();
const removeGroupMember = vi.fn();
vi.mock("@/server-functions/add-offline-member", () => ({
  addOfflineMember: (...a: unknown[]) => addOfflineMember(...a),
}));
vi.mock("@/server-functions/remove-group-member", () => ({
  removeGroupMember: (...a: unknown[]) => removeGroupMember(...a),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { MembersDrawer } from "../members-drawer";

const baseMembers = [
  {
    id: "self",
    groupId: "g1",
    userId: "u1",
    displayName: "Me",
    role: "admin",
    isOffline: false,
    inviteToken: null,
    email: "me@x.com",
    balance: 0,
  },
  {
    id: "off1",
    groupId: "g1",
    userId: null,
    displayName: "newton",
    role: "member",
    isOffline: true,
    inviteToken: null,
    email: null,
    balance: 0,
  },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  addOfflineMember.mockReset();
  removeGroupMember.mockReset();
});

describe("<MembersDrawer />", () => {
  it("does not render Claim, share-summary, invite-link, privacy, join-requests, or add-by-email sections", () => {
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /claim/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/share summary/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/invite link/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/privacy/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/pending requests/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
  });

  it("renders the add-offline form for non-admin members", async () => {
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        onClose={() => {}}
      />,
    );
    expect(screen.getByPlaceholderText(/nombre/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /agregar/i })).toBeInTheDocument();
  });

  it("calls addOfflineMember when the Agregar button is clicked", async () => {
    addOfflineMember.mockResolvedValue({ data: { id: "new" }, error: null });
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        onClose={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText(/nombre/i), "Pedro");
    await user.click(screen.getByRole("button", { name: /agregar/i }));
    await waitFor(() =>
      expect(addOfflineMember).toHaveBeenCalledWith({
        data: { groupId: "g1", displayName: "Pedro" },
      }),
    );
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/members-drawer.test.tsx`
Expected: FAIL — current drawer renders many of those forbidden sections.

- [ ] **Step 3: Replace the drawer with a simplified version**

Replace the entire file content:

```tsx
// apps/rakoi-web/src/components/members-drawer.tsx
import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
} from "@rakoi/web-ui";
import { Loader2, MoreHorizontal, Trash2, UserPlus, LogOut } from "lucide-react";
import { formatAmount } from "@/lib/format";
import type { GroupMember } from "@/server-functions/get-group";
import { addOfflineMember } from "@/server-functions/add-offline-member";
import { removeGroupMember } from "@/server-functions/remove-group-member";
import { captureException } from "@/lib/analytics";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold text-fg-muted uppercase tracking-wider px-5 pt-4 pb-2">
      {children}
    </p>
  );
}

export type MembersDrawerProps = {
  members: GroupMember[];
  currencyCode: string;
  currentMemberId: string | undefined;
  groupId: string;
  groupName: string;
  isAdmin?: boolean;
  onClose: () => void;
};

export function MembersDrawer({
  members,
  currencyCode,
  currentMemberId,
  groupId,
  groupName: _groupName,
  isAdmin,
  onClose: _onClose,
}: MembersDrawerProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [offlineName, setOfflineName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const queryClient = useQueryClient();

  const removeMutation = useMutation({
    mutationFn: (memberId: string) => removeGroupMember({ data: { groupId, memberId } }),
    onSuccess: (result) => {
      if (result.error) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Miembro eliminado");
      queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
    },
    onError: (err: Error) => {
      captureException(err, { source: "remove_group_member", groupId });
      toast.error("No se pudo eliminar el miembro");
    },
  });

  const handleAddOffline = async () => {
    if (!offlineName.trim()) return;
    setIsAdding(true);
    try {
      const result = await addOfflineMember({
        data: { groupId, displayName: offlineName.trim() },
      });
      if (result.error) {
        toast.error(result.error.message);
      } else {
        toast.success(`Agregado ${offlineName.trim()}`);
        setOfflineName("");
        queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
      }
    } catch (err) {
      captureException(err, { source: "add_offline_member" });
      toast.error("No se pudo agregar el miembro");
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <>
      <SectionLabel>Members</SectionLabel>
      <div className="px-5">
        {members.map((member) => {
          const isMe = member.id === currentMemberId;
          const isMenuOpen = openMenuId === member.id;
          const canShowDelete = !isMe;

          return (
            <div key={member.id}>
              <div className="flex items-center gap-2.5 py-2.5">
                <Avatar size="sm">
                  <AvatarFallback
                    className={
                      member.isOffline
                        ? "bg-gold-muted text-gold-400 font-bold"
                        : "bg-accent-muted text-accent font-bold"
                    }
                  >
                    {member.displayName?.charAt(0)?.toUpperCase() ?? "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-fg flex items-center gap-1.5">
                    {isMe ? "You" : member.displayName}
                    {member.role === "admin" && (
                      <Badge variant="accent" className="text-[10px]">
                        admin
                      </Badge>
                    )}
                    {member.isOffline && (
                      <Badge className="text-[10px] bg-gold-muted text-gold-400 border-gold-border">
                        offline
                      </Badge>
                    )}
                  </p>
                  {member.email && (
                    <p className="text-[11px] text-fg-muted mt-0.5">{member.email}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canShowDelete && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setOpenMenuId(isMenuOpen ? null : member.id)}
                      aria-label="Acciones"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <MemberBalance balance={member.balance} currencyCode={currencyCode} />
                </div>
              </div>

              {isMenuOpen && canShowDelete && (
                <div className="mb-2 p-2 bg-surface-raised border border-border rounded-lg space-y-1">
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 text-xs text-negative px-2 py-1.5 rounded-md hover:bg-negative/10"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Eliminar a "${member.displayName}" del grupo? Esta acción no se puede deshacer.`,
                        )
                      ) {
                        removeMutation.mutate(member.id);
                      }
                      setOpenMenuId(null);
                    }}
                    disabled={removeMutation.isPending}
                  >
                    {removeMutation.isPending ? (
                      <Loader2 className="animate-spin size-3.5" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                    Borrar
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <hr className="border-border my-3" />

      <SectionLabel>Add people</SectionLabel>
      <div className="px-5 pb-5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Nombre…"
            value={offlineName}
            maxLength={80}
            onChange={(e) => setOfflineName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddOffline()}
            className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg text-fg placeholder:text-fg-muted outline-none focus:border-accent"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={handleAddOffline}
            disabled={!offlineName.trim() || isAdding}
          >
            {isAdding ? <Loader2 className="animate-spin" /> : <UserPlus className="size-3.5" />}
            Agregar
          </Button>
        </div>
      </div>

      {/* Future: admin-only group settings (rename, delete group) go here */}
    </>
  );
}

function MemberBalance({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) return <span className="text-xs text-fg-muted">Settled</span>;
  const cls = balance > 0 ? "text-positive" : "text-negative";
  return (
    <span className={`text-xs font-display font-bold ${cls}`}>
      {balance > 0 ? "+" : ""}
      {formatAmount(balance, currencyCode)}
    </span>
  );
}
```

- [ ] **Step 4: Run tests, verify all pass**

Run: `bunx vitest run apps/rakoi-web/src/components/__tests__/members-drawer.test.tsx`
Expected: 3 PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/members-drawer.tsx \
        apps/rakoi-web/src/components/__tests__/members-drawer.test.tsx
git commit -m "refactor(members-drawer): drop claim/share/merge/privacy/join-requests"
```

---

### Task 10: Update group home page (Acciones section, drop Settings header)

**Files:**

- Modify: `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`

**Context:** Adds the InviteCard + ActionsTiles + ShareSummaryModal. Removes the header "Settings" button. Removes pending join-requests query (the feature is being deleted in Phase 4). Keeps the existing balance cards, primary "Add Expense" CTA, and expenses list.

- [ ] **Step 1: Update the page to wire new components**

Replace the page body (preserving the Loader/error states and other sections). Key shape:

```tsx
import { useState, lazy, Suspense } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, CardContent, Skeleton, Drawer, DrawerContent } from "@rakoi/web-ui";
import { ArrowLeft, Plus, Users } from "lucide-react";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { InviteCard } from "@/components/invite-card";
import { ActionsTiles } from "@/components/actions-tiles";
import { ShareSummaryModal } from "@/components/share-summary-modal";
import {
  SettlementsSection,
  settlementsBalancesQueryOptions,
} from "@/components/settlements/settlements-section";
import { ExpensesMatrix } from "@/components/expenses-matrix";

const MembersDrawer = lazy(() =>
  import("@/components/members-drawer").then((m) => ({ default: m.MembersDrawer })),
);

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
      context.queryClient.ensureQueryData(settlementsBalancesQueryOptions(params.groupId)),
    ]),
  component: GroupDetailPage,
  pendingComponent: LoadingSkeleton,
  pendingMs: 0,
});

function GroupDetailPage() {
  const { groupId } = Route.useParams();
  const { data: response, isPending, error } = useGroupDetail(groupId);
  const { data: balancesResponse } = useQuery(settlementsBalancesQueryOptions(groupId));
  const [showMembers, setShowMembers] = useState(false);
  const [showShareSummary, setShowShareSummary] = useState(false);

  const isAdmin = response?.data
    ? response.data.members.find((m) => m.id === response.data!.currentMemberId)?.role === "admin"
    : false;

  if (isPending) return <LoadingSkeleton />;
  if (error || !response?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative">Failed to load group</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { group, members, currentMemberId, inviteCode } = response.data;
  const expenses = balancesResponse?.data?.expenses ?? [];

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl space-y-6">
      <div className="flex items-center gap-2">
        <Link to="/groups">
          <Button variant="ghost" size="icon-sm">
            <ArrowLeft />
          </Button>
        </Link>
        <h1 className="font-display font-bold text-xl text-fg tracking-tight">
          <span className="text-fg-muted font-normal">Group:</span> {group.name}
        </h1>
        <span className="text-xs text-fg-muted ml-1">
          <Users className="inline size-3 mr-1" />
          {group.memberCount}
        </span>
      </div>

      {/* Existing balance summary cards + primary CTA stay here — preserve them */}

      <Link to="/groups/$groupId/expenses/new" params={{ groupId }}>
        <Button className="w-full" size="lg">
          <Plus className="size-4 mr-1" />
          Agregar gasto
        </Button>
      </Link>

      <section className="space-y-3">
        <p className="text-[11px] uppercase tracking-wider text-fg-muted font-semibold px-1">
          Acciones
        </p>
        <InviteCard inviteCode={inviteCode ?? null} groupName={group.name} />
        <ActionsTiles
          groupId={groupId}
          onShareSummary={() => setShowShareSummary(true)}
          onMembers={() => setShowMembers(true)}
        />
      </section>

      <SettlementsSection groupId={groupId} />
      <ExpensesMatrix expenses={expenses} members={members} currentMemberId={currentMemberId} />

      <Drawer open={showMembers} onOpenChange={setShowMembers}>
        <DrawerContent>
          <Suspense fallback={<Skeleton className="h-64" />}>
            <MembersDrawer
              members={members}
              currencyCode={group.currencyCode}
              currentMemberId={currentMemberId}
              groupId={groupId}
              groupName={group.name}
              isAdmin={isAdmin}
              onClose={() => setShowMembers(false)}
            />
          </Suspense>
        </DrawerContent>
      </Drawer>

      <ShareSummaryModal
        groupId={groupId}
        groupName={group.name}
        isAdmin={isAdmin}
        open={showShareSummary}
        onOpenChange={setShowShareSummary}
      />
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <Skeleton className="h-96" />
    </div>
  );
}
```

(Adjust to preserve the existing balance summary card layout near the top — read the existing file and keep those sections; only replace the header + add the Acciones block + drop pending-requests + drop privacyMode badge.)

- [ ] **Step 2: Verify type-checking**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: No errors related to invite-card, actions-tiles, share-summary-modal, members-drawer, group home.

- [ ] **Step 3: Run the full vitest suite for rakoi-web**

Run: `bun run test:web`
Expected: PASS for the new components and updated drawer/join page.

- [ ] **Step 4: Commit**

```bash
git add apps/rakoi-web/src/routes/_authenticated/groups/\$groupId/index.tsx
git commit -m "feat(group-home): add Acciones section, drop Settings header"
```

---

## Phase 4 — Cleanup deletions (parallel-safe)

**Tasks 11–14 are independent.** They delete files that are no longer referenced after Phase 3. Each subagent: search for residual imports, delete files, fix any callers, run type-check.

---

### Task 11: Delete claim flow

**Files to delete:**

- `apps/rakoi-web/src/routes/_authenticated/claim/$token.tsx`
- `apps/rakoi-web/src/server-functions/claim-member.ts`

- [ ] **Step 1: Search for residual imports**

Run: `grep -rn "claim-member\|/claim/\$token\|claimMember\b\|getClaimPreview" apps/rakoi-web/src packages 2>/dev/null`
Expected: No imports outside the files being deleted (members-drawer was already cleaned up in Task 9).

- [ ] **Step 2: Delete files**

```bash
rm apps/rakoi-web/src/routes/_authenticated/claim/$token.tsx
rm apps/rakoi-web/src/server-functions/claim-member.ts
rmdir apps/rakoi-web/src/routes/_authenticated/claim 2>/dev/null || true
```

- [ ] **Step 3: Verify type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add -A apps/rakoi-web/src/routes/_authenticated/claim apps/rakoi-web/src/server-functions/claim-member.ts
git commit -m "chore: remove per-token claim route and server function"
```

---

### Task 12: Delete merge flow

**Files to delete:**

- `apps/rakoi-web/src/server-functions/merge-members.ts`
- `apps/rakoi-web/src/lib/server/member-merge.ts`

- [ ] **Step 1: Search for residual imports**

Run: `grep -rn "merge-members\|mergeMembers\|getMergePreview\|member-merge" apps packages 2>/dev/null`
Expected: No remaining references.

- [ ] **Step 2: Delete files**

```bash
rm apps/rakoi-web/src/server-functions/merge-members.ts
rm apps/rakoi-web/src/lib/server/member-merge.ts
```

- [ ] **Step 3: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add -A apps/rakoi-web/src/server-functions/merge-members.ts apps/rakoi-web/src/lib/server/member-merge.ts
git commit -m "chore: remove member merge flow"
```

---

### Task 13: Delete regenerate-invite-token, add-registered-member, update-privacy-mode

**Files to delete:**

- `apps/rakoi-web/src/server-functions/regenerate-invite-token.ts`
- `apps/rakoi-web/src/server-functions/add-registered-member.ts`
- `apps/rakoi-web/src/server-functions/update-privacy-mode.ts`

- [ ] **Step 1: Search for residual imports**

Run: `grep -rn "regenerate-invite-token\|add-registered-member\|update-privacy-mode\|regenerateInviteToken\|addRegisteredMember\|updatePrivacyMode" apps packages 2>/dev/null`
Expected: No remaining references.

- [ ] **Step 2: Delete files**

```bash
rm apps/rakoi-web/src/server-functions/regenerate-invite-token.ts
rm apps/rakoi-web/src/server-functions/add-registered-member.ts
rm apps/rakoi-web/src/server-functions/update-privacy-mode.ts
```

- [ ] **Step 3: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add -A apps/rakoi-web/src/server-functions
git commit -m "chore: remove regenerate-invite, add-registered-member, privacy-mode server fns"
```

---

### Task 14: Delete join-request flow

**Files to delete:**

- `apps/rakoi-web/src/server-functions/join-request.ts`
- `packages/infra-db/src/schema/join-request.ts`
- `packages/infra-db/src/repositories/join-request.repository.ts`
- `packages/domain/src/constants/join-request-status.ts`

**Files to modify (drop exports):**

- `packages/infra-db/src/schema/index.ts`
- `packages/infra-db/src/repositories/index.ts`
- `packages/domain/src/constants/index.ts`

- [ ] **Step 1: Search for residual imports**

Run: `grep -rn "join-request\|JoinRequest\|getPendingJoinRequests\|approveJoinRequest\|rejectJoinRequest\|JOIN_REQUEST_STATUS" apps packages 2>/dev/null`
Expected: No remaining references in app code (group home page already removed pending-requests Query in Task 10).

- [ ] **Step 2: Delete files and update barrel exports**

```bash
rm apps/rakoi-web/src/server-functions/join-request.ts
rm packages/infra-db/src/schema/join-request.ts
rm packages/infra-db/src/repositories/join-request.repository.ts
rm packages/domain/src/constants/join-request-status.ts
```

Edit `packages/infra-db/src/schema/index.ts` — remove the `export * from "./join-request"` line.
Edit `packages/infra-db/src/repositories/index.ts` — remove the join-request repository export.
Edit `packages/domain/src/constants/index.ts` — remove `export * from "./join-request-status"`.

- [ ] **Step 3: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json && bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: remove join-request feature (route, repo, schema, constants)"
```

---

## Phase 5 — Domain + DB cleanup (sequential)

---

### Task 15: Drop `inviteToken` and `privacyMode` from domain + infra-db code

**Files:**

- Modify: `packages/domain/src/types/entities.ts` — drop `inviteToken` from `GroupMember`, drop `privacyMode` from `Group`.
- Modify: `packages/domain/src/repositories/group-member.repository.ts` — drop `findByInviteToken`, `regenerateInviteToken`, `claimMember` (the legacy one); drop `inviteToken` from any return shape.
- Modify: `packages/domain/src/index.ts` — drop privacy-mode export if present.
- Modify: `packages/domain/src/constants/index.ts` — drop `privacy-mode` export.
- Delete: `packages/domain/src/constants/privacy-mode.ts`.
- Modify: `packages/infra-db/src/schema/group-member.ts` — drop `inviteToken` column + unique index.
- Modify: `packages/infra-db/src/schema/group.ts` — drop `privacyMode` column.
- Modify: `packages/infra-db/src/repositories/group-member.repository.ts` — drop `findByInviteToken`, `regenerateInviteToken`, the legacy `claimMember`; drop the `inviteToken` field from `getActiveMembersWithUserInfo`'s SELECT, drop the `inviteToken: generateInviteCode()` insert in `addOfflineMember`.
- Modify: `apps/rakoi-web/src/server-functions/share-summary.ts` — drop the `if (group.privacyMode === "private")` guard.
- Modify: `apps/rakoi-web/src/server-functions/get-group.ts` — drop `inviteToken` and `privacyMode` from any returned shape.
- Modify: `apps/rakoi-api/src/contract/groups.contract.ts` — drop `inviteToken` and `privacyMode` schema fields.
- Modify: `packages/application/src/__tests__/mocks/repos.ts` — drop deleted methods from the member-repo mock.

- [ ] **Step 1: Drop fields from domain types**

In `packages/domain/src/types/entities.ts`:

- Remove `privacyMode: string;` from `Group`.
- Remove `inviteToken: string | null;` from `GroupMember`.

- [ ] **Step 2: Drop methods from domain repository interface**

In `packages/domain/src/repositories/group-member.repository.ts` remove:

- `findByInviteToken`
- `regenerateInviteToken`
- the legacy `claimMember(memberId, userId)` (the new one is `claimOfflineMember`).
- `inviteToken` field from any return shape (e.g., `getActiveMembersWithUserInfo`).

- [ ] **Step 3: Delete privacy-mode constant**

```bash
rm packages/domain/src/constants/privacy-mode.ts
```

Edit `packages/domain/src/constants/index.ts` to drop the export.

- [ ] **Step 4: Drop columns from infra-db schemas**

`packages/infra-db/src/schema/group-member.ts` — delete the `inviteToken` field and the `uniqueIndex("groupMember_inviteToken_idx")` line.

`packages/infra-db/src/schema/group.ts` — delete the `privacyMode: text("privacy_mode").notNull().default("open"),` field.

- [ ] **Step 5: Update infra-db repo**

In `packages/infra-db/src/repositories/group-member.repository.ts`:

- Delete `findByInviteToken` method.
- Delete `regenerateInviteToken` method.
- Delete the legacy `claimMember(memberId, userId)` method (we already use `claimOfflineMember`).
- In `getActiveMembersWithUserInfo`, drop the `inviteToken: groupMemberTable.inviteToken,` SELECT field.
- In `addOfflineMember`, drop `inviteToken: generateInviteCode(),` from the insert. Drop the `import { generateInviteCode }` if no longer used.

- [ ] **Step 6: Update domain mocks**

In `packages/application/src/__tests__/mocks/repos.ts`, drop `findByInviteToken`, `regenerateInviteToken`, `claimMember`, and add `claimOfflineMember`, `listUnclaimedOfflineMembers`, `hasExpenseHistory`.

- [ ] **Step 7: Drop privacy guard and surfaced fields**

`apps/rakoi-web/src/server-functions/share-summary.ts` — delete the `if (group.privacyMode === "private")` block.

`apps/rakoi-web/src/server-functions/get-group.ts` — read the file and drop `inviteToken` from each member return shape and `privacyMode` from the group return shape.

`apps/rakoi-api/src/contract/groups.contract.ts` — delete the `inviteToken: z.string().nullable(),` and the two `privacyMode: z.string(),` lines.

- [ ] **Step 8: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json && bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json`
Expected: No errors.

- [ ] **Step 9: Run unit tests**

Run: `bun run test:unit && bun run test:web`
Expected: All previously written tests still pass.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "refactor: drop inviteToken + privacyMode from domain, infra-db, web, api"
```

---

### Task 16: DB migration

**Files:**

- Create: `packages/infra-db/drizzle/<timestamp>_invitation_redesign_cleanup.sql`

**Context:** The user runs `bun run db:push` manually (per memory). This task generates the SQL migration but does not apply it.

- [ ] **Step 1: Generate the migration**

Run: `bun run --filter @rakoi/infra-db drizzle:generate -- --name invitation_redesign_cleanup`
(Or whatever generation script is wired — confirm by reading `packages/infra-db/package.json`.)

Expected: A new file appears under `packages/infra-db/drizzle/`. Inspect it.

- [ ] **Step 2: Verify the migration content**

The generated SQL should contain (in order):

```sql
DROP INDEX IF EXISTS "groupMember_inviteToken_idx";
ALTER TABLE "group_member" DROP COLUMN IF EXISTS "invite_token";
ALTER TABLE "group" DROP COLUMN IF EXISTS "privacy_mode";
DROP TABLE IF EXISTS "join_request";
```

If the order differs or any statement is missing, hand-edit the file to match.

- [ ] **Step 3: Commit (do NOT run db:push)**

```bash
git add packages/infra-db/drizzle
git commit -m "chore(db): migration to drop invite_token, privacy_mode, join_request"
```

- [ ] **Step 4: Notify the user**

Output a message: "Migration generated at `packages/infra-db/drizzle/<filename>`. Run `bun run db:push` from the repo root to apply." Do NOT run it.

---

### Task 17: Audit `apps/rakoi-api/src/modules/`

**Files:**

- Modify: `apps/rakoi-api/src/contract/groups.contract.ts`
- Modify: `apps/rakoi-api/src/modules/groups/groups.router.ts`

**Context:** The Phase 5 already dropped `inviteToken` / `privacyMode` from contracts. This task verifies the router doesn't expose endpoints for the deleted features.

- [ ] **Step 1: Search the api module for deleted concepts**

Run: `grep -nE "claim|merge|regenerateInvite|joinRequest|join_request|privacyMode|privacy_mode|inviteToken|invite_token" apps/rakoi-api/src/contract apps/rakoi-api/src/modules 2>/dev/null`

- [ ] **Step 2: Delete or update any matches**

For any contract route + router handler matching `claim*`, `merge*`, `regenerateInvite*`, `joinRequest*`, `privacyMode*`: delete the contract entry and the router method. Update the OpenAPI surface accordingly.

- [ ] **Step 3: Type-check + build the worker**

Run: `bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json && bun run build --filter rakoi-api`
Expected: No errors; build succeeds.

- [ ] **Step 4: Commit**

```bash
git add apps/rakoi-api/src
git commit -m "chore(api): remove deleted concepts from contract + router"
```

---

## Phase 6 — Final verification

---

### Task 18: Full test suite + smoke

- [ ] **Step 1: Run all unit + component tests**

Run: `bun run test`
Expected: All PASS.

- [ ] **Step 2: Type-check both apps**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json && bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json`
Expected: No errors.

- [ ] **Step 3: Manual smoke (user runs)**

Notify the user to run:

1. `bun run db:push` to apply the migration.
2. `bun run dev --filter rakoi-web` and visit a group page.
3. Verify: invite card, action tiles, members drawer simplified, /join/:code picker, claim flow.

- [ ] **Step 4: Final commit (none if no diff)**

```bash
git status
```

If the working tree is clean, the redesign is complete.

---

## Open testing TODOs (out of scope for this plan, document for follow-up)

- E2E Playwright test for end-to-end claim across two browser contexts (race condition).
- E2E Playwright test for non-admin attempting to delete an offline member with history.
- Application-layer use-case tests if/when `joinGroup` logic moves into a use case (currently lives in the server function per the MVP-first workflow).
