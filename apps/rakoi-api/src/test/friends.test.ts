import { describe, expect, it } from "vitest";
import { signUpAndGetCookie, uniqueEmail, uniqueName } from "./helpers";
import { api } from "./support";

type FriendUser = { userId: string; name: string | null; email: string | null };
type Pending = {
  received: Array<{ friendshipId: string; userId: string; name: string | null }>;
  sent: Array<{ friendshipId: string; userId: string; name: string | null }>;
};

describe("GET /api/v1/friends (listFriends)", () => {
  it("returns an empty list for a fresh user", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("no-friends"));
    const { status, body } = await api<FriendUser[]>(cookie, "/friends");
    expect(status).toBe(200);
    expect(body.data).toEqual([]);
  });

  it("returns 401 without auth", async () => {
    const { status } = await api<FriendUser[]>(null, "/friends");
    expect(status).toBe(401);
  });
});

describe("GET /api/v1/users/search (searchUsers)", () => {
  it("finds users matching a search query", async () => {
    const aliceEmail = uniqueEmail("alice-find");
    await signUpAndGetCookie(aliceEmail, "password123", "Alice Findable");
    const searcherCookie = await signUpAndGetCookie(uniqueEmail("searcher"));

    const { status, body } = await api<FriendUser[]>(
      searcherCookie,
      `/users/search?query=${encodeURIComponent(aliceEmail)}`,
    );

    expect(status).toBe(200);
    const emails = body.data?.map((u) => u.email) ?? [];
    expect(emails).toContain(aliceEmail);
  });

  it("returns nothing for a partial email or a name", async () => {
    const name = uniqueName("Hidden");
    const email = uniqueEmail("hidden");
    await signUpAndGetCookie(email, "password123", name);
    const cookie = await signUpAndGetCookie(uniqueEmail("searcher"));

    // Well-formed addresses that must not match: two substrings of the real one
    // and one that would match it if `%` were treated as a wildcard.
    const wildcard = `%@${email.split("@")[1]}`;
    for (const partial of [email.slice(2), email.slice(0, -2), wildcard]) {
      const { status, body } = await api<FriendUser[]>(
        cookie,
        `/users/search?query=${encodeURIComponent(partial)}`,
      );
      expect(status).toBe(200);
      expect(body.data).toEqual([]);
    }

    const byName = await api<FriendUser[]>(
      cookie,
      `/users/search?query=${encodeURIComponent(name)}`,
    );
    expect(byName.status).toBe(400);
    expect(JSON.stringify(byName.body)).not.toContain(email);
  });

  it("finds a user by the full email in another case", async () => {
    const email = uniqueEmail("any-case");
    await signUpAndGetCookie(email, "password123", "Any Case");
    const cookie = await signUpAndGetCookie(uniqueEmail("searcher"));

    const { status, body } = await api<FriendUser[]>(
      cookie,
      `/users/search?query=${encodeURIComponent(email.toUpperCase())}`,
    );

    expect(status).toBe(200);
    expect(body.data?.map((u) => u.email)).toEqual([email]);
  });

  it("rejects empty query", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("empty-query"));
    const { status } = await api<FriendUser[]>(cookie, "/users/search?query=");
    expect(status).toBe(400);
  });
});

describe("friend request flow", () => {
  it("sends, lists, and accepts a friend request", async () => {
    const aliceEmail = uniqueEmail("alice-fr");
    const bobEmail = uniqueEmail("bob-fr");

    // Sign up Alice first so we know her user ID via search; then Bob.
    await signUpAndGetCookie(aliceEmail, "password123", "Alice");
    const bobCookie = await signUpAndGetCookie(bobEmail, "password123", "Bob");

    const search = await api<FriendUser[]>(
      bobCookie,
      `/users/search?query=${encodeURIComponent(aliceEmail)}`,
    );
    const aliceId = search.body.data?.[0]?.userId;
    expect(aliceId).toBeTruthy();

    // Bob sends a request to Alice
    const send = await api<{ id: string }>(bobCookie, "/friends/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addresseeId: aliceId }),
    });
    expect(send.status).toBe(201);
    expect(typeof send.body.data?.id).toBe("string");

    // Alice sees the pending request
    const aliceCookie = await signUpAndGetCookie(aliceEmail).catch(async () => {
      const { signInAndGetCookie } = await import("./helpers");
      return signInAndGetCookie(aliceEmail);
    });
    const pending = await api<Pending>(aliceCookie, "/friends/pending");
    expect(pending.status).toBe(200);
    const fromBob = pending.body.data?.received.find((p) => p.friendshipId === send.body.data?.id);
    expect(fromBob).toBeTruthy();

    // Alice accepts
    const accept = await api<{ accepted: boolean }>(
      aliceCookie,
      `/friends/${send.body.data?.id}/accept`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendshipId: send.body.data?.id }),
      },
    );
    expect(accept.status).toBe(200);
    expect(accept.body.data?.accepted).toBe(true);

    // Both now list each other as friends
    const aliceFriends = await api<FriendUser[]>(aliceCookie, "/friends");
    const bobFriends = await api<FriendUser[]>(bobCookie, "/friends");
    expect(aliceFriends.body.data?.length).toBe(1);
    expect(bobFriends.body.data?.length).toBe(1);
  });

  it("rejects a friend request", async () => {
    const aEmail = uniqueEmail("a-rej");
    const bEmail = uniqueEmail("b-rej");
    await signUpAndGetCookie(aEmail, "password123", "A");
    const bCookie = await signUpAndGetCookie(bEmail, "password123", "B");

    const search = await api<FriendUser[]>(
      bCookie,
      `/users/search?query=${encodeURIComponent(aEmail)}`,
    );
    const aId = search.body.data?.[0]?.userId;

    const send = await api<{ id: string }>(bCookie, "/friends/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addresseeId: aId }),
    });

    const { signInAndGetCookie } = await import("./helpers");
    const aCookie = await signInAndGetCookie(aEmail);

    const reject = await api<{ rejected: boolean }>(
      aCookie,
      `/friends/${send.body.data?.id}/reject`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendshipId: send.body.data?.id }),
      },
    );
    expect(reject.status).toBe(200);
    expect(reject.body.data?.rejected).toBe(true);

    const aFriends = await api<FriendUser[]>(aCookie, "/friends");
    expect(aFriends.body.data).toEqual([]);
  });
});
