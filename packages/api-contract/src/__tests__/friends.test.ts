import { describe, it, expect } from "vitest";
import type { z } from "zod";
import { friendsContract } from "../friends.contract";

const searchInput = friendsContract.searchUsers["~orpc"].inputSchema as z.ZodType;

describe("friends.contract searchUsers input", () => {
  it.each(["", "@", "a", "%@%", "Alice Findable", "alice@", "@rakoi.test"])(
    "rejects %j",
    (query) => {
      expect(searchInput.safeParse({ query }).success).toBe(false);
    },
  );

  it("accepts a full email and trims it", () => {
    const result = searchInput.safeParse({ query: "  Alice@Rakoi.test \n" });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ query: "Alice@Rakoi.test" });
  });
});
