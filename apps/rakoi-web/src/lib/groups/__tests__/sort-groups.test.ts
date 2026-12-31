import { describe, it, expect } from "vitest";
import { sortWithPinnedFirst } from "../sort-groups";

const makeGroup = (id: string, pinnedAt: string | null = null) => ({ id, pinnedAt });

describe("sortWithPinnedFirst", () => {
  it("pinned groups come before unpinned", () => {
    const groups = [makeGroup("1"), makeGroup("2", new Date().toISOString()), makeGroup("3")];

    expect(sortWithPinnedFirst(groups)[0]!.id).toBe("2");
  });

  it("does not change relative order of non-pinned groups", () => {
    const groups = [makeGroup("1"), makeGroup("2"), makeGroup("3")];

    expect(sortWithPinnedFirst(groups).map((g) => g.id)).toEqual(["1", "2", "3"]);
  });
});
