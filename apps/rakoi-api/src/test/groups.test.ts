import { describe, expect, it } from "vitest";
import { signUpAndGetCookie, uniqueEmail, uniqueName } from "./helpers";
import { api, createGroup, type Group, type GroupDetailResult, type GroupSummary } from "./support";

describe("POST /api/v1/groups (createGroup)", () => {
  it("creates a group for the authenticated user", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("create-group"));
    const name = uniqueName("Trip");

    const { status, body } = await api<Group>(cookie, "/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description: "A test trip" }),
    });

    expect(status).toBe(201);
    expect(body.error).toBeNull();
    expect(body.data?.name).toBe(name);
    expect(body.data?.description).toBe("A test trip");
    expect(typeof body.data?.id).toBe("string");
  });

  it("returns 401 without auth", async () => {
    const { status } = await api<Group>(null, "/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: uniqueName("NoAuth") }),
    });
    expect(status).toBe(401);
  });

  it("rejects empty name", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("empty-name"));
    const { status } = await api<Group>(cookie, "/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });
    expect(status).toBe(400);
  });
});

describe("GET /api/v1/groups (listGroups)", () => {
  it("lists groups the user belongs to", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("list-groups"));
    const a = await createGroup(cookie, uniqueName("ListA"));
    const b = await createGroup(cookie, uniqueName("ListB"));

    const { status, body } = await api<GroupSummary[]>(cookie, "/groups");

    expect(status).toBe(200);
    const ids = body.data?.map((g) => g.id) ?? [];
    expect(ids).toContain(a.id);
    expect(ids).toContain(b.id);
  });

  it("returns empty list for a fresh user", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("empty-list"));
    const { status, body } = await api<GroupSummary[]>(cookie, "/groups");
    expect(status).toBe(200);
    expect(body.data).toEqual([]);
  });

  it("returns 401 without auth", async () => {
    const { status } = await api<GroupSummary[]>(null, "/groups");
    expect(status).toBe(401);
  });
});

describe("GET /api/v1/groups/{groupId} (getGroupDetail)", () => {
  it("returns group with members and currentMemberId", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("group-detail"));
    const group = await createGroup(cookie);

    const { status, body } = await api<GroupDetailResult>(cookie, `/groups/${group.id}`);

    expect(status).toBe(200);
    expect(body.data?.group.id).toBe(group.id);
    expect(body.data?.members.length).toBe(1);
    expect(body.data?.currentMemberId).toBe(body.data?.members[0]?.id);
  });

  it("returns 404 or 403 for unknown group id", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("unknown-group"));
    const { status } = await api<GroupDetailResult>(cookie, "/groups/non-existent-id");
    expect([403, 404]).toContain(status);
  });

  it("forbids access from a non-member", async () => {
    const ownerCookie = await signUpAndGetCookie(uniqueEmail("group-owner"));
    const outsiderCookie = await signUpAndGetCookie(uniqueEmail("outsider"));
    const group = await createGroup(ownerCookie);

    const { status } = await api<GroupDetailResult>(outsiderCookie, `/groups/${group.id}`);

    expect([403, 404]).toContain(status);
  });
});

describe("PATCH /api/v1/groups/{groupId} (updateGroup)", () => {
  it("updates the group name and category", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("update-group"));
    const group = await createGroup(cookie);
    const newName = uniqueName("Renamed");

    const { status, body } = await api<{ updated: boolean }>(cookie, `/groups/${group.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: group.id, name: newName, category: "trip" }),
    });

    expect(status).toBe(200);
    expect(body.data?.updated).toBe(true);

    const detail = await api<GroupDetailResult>(cookie, `/groups/${group.id}`);
    expect(detail.body.data?.group.name).toBe(newName);
  });
});

describe("DELETE /api/v1/groups/{groupId} (deleteGroup)", () => {
  it("removes the group from the user's list", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("delete-group"));
    const group = await createGroup(cookie);

    const { status, body } = await api<{ deleted: boolean }>(cookie, `/groups/${group.id}`, {
      method: "DELETE",
    });
    expect(status).toBe(200);
    expect(body.data?.deleted).toBe(true);

    const list = await api<GroupSummary[]>(cookie, "/groups");
    const ids = list.body.data?.map((g) => g.id) ?? [];
    expect(ids).not.toContain(group.id);
  });
});

describe("offline members", () => {
  it("adds and then removes an offline member", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("offline-member"));
    const group = await createGroup(cookie);

    const addRes = await api<{ memberId: string }>(cookie, `/groups/${group.id}/members/offline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: group.id, displayName: "Offline Alice" }),
    });
    expect(addRes.status).toBe(201);
    const memberId = addRes.body.data?.memberId;
    expect(typeof memberId).toBe("string");

    const detail = await api<GroupDetailResult>(cookie, `/groups/${group.id}`);
    const names = detail.body.data?.members.map((m) => m.displayName) ?? [];
    expect(names).toContain("Offline Alice");

    const removeRes = await api<{ removed: boolean }>(
      cookie,
      `/groups/${group.id}/members/${memberId}`,
      { method: "DELETE" },
    );
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data?.removed).toBe(true);
  });
});

describe("invite & join flow", () => {
  it("regenerates an invite code, previews it, and lets a second user join", async () => {
    const hostCookie = await signUpAndGetCookie(uniqueEmail("invite-host"));
    const guestCookie = await signUpAndGetCookie(uniqueEmail("invite-guest"));
    const group = await createGroup(hostCookie, uniqueName("Inviteable"));

    const regen = await api<{ code: string }>(hostCookie, `/groups/${group.id}/invite/regenerate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(regen.status).toBe(200);
    const code = regen.body.data?.code;
    expect(typeof code).toBe("string");
    expect(code).toBeTruthy();

    const preview = await api<{
      group: { id: string; name: string };
      userMembershipStatus: "active" | "left" | "none";
    }>(guestCookie, `/groups/invite/${code}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data?.group.id).toBe(group.id);
    expect(preview.body.data?.userMembershipStatus).toBe("none");

    const join = await api<{ groupId: string; groupName: string }>(guestCookie, "/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: code }),
    });
    expect(join.status).toBe(201);
    expect(join.body.data?.groupId).toBe(group.id);

    const guestDetail = await api<GroupDetailResult>(guestCookie, `/groups/${group.id}`);
    expect(guestDetail.status).toBe(200);
    expect(guestDetail.body.data?.members.length).toBe(2);
  });
});

describe("POST /api/v1/groups/{groupId}/pin", () => {
  it("toggles the pinned flag on and off", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("toggle-pin"));
    const group = await createGroup(cookie);

    const first = await api<{ pinned: boolean }>(cookie, `/groups/${group.id}/pin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: group.id }),
    });
    expect(first.status).toBe(200);
    expect(first.body.data?.pinned).toBe(true);

    const second = await api<{ pinned: boolean }>(cookie, `/groups/${group.id}/pin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: group.id }),
    });
    expect(second.status).toBe(200);
    expect(second.body.data?.pinned).toBe(false);
  });
});
