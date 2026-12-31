import { describe, expect, it } from "vitest";

import { canRemoveMember, isGroupAdmin } from "./permissions";

const members = [
  { id: "a", role: "admin", isOffline: false },
  { id: "l", role: "member", isOffline: false },
  { id: "s", role: "member", isOffline: true },
];
const [admin, lucia, sofia] = members;

describe("isGroupAdmin", () => {
  it("looks up your own role", () => {
    expect(isGroupAdmin(members, "a")).toBe(true);
    expect(isGroupAdmin(members, "l")).toBe(false);
    expect(isGroupAdmin(members, "x")).toBe(false);
  });
});

describe("canRemoveMember", () => {
  it("lets an admin remove anyone but themselves", () => {
    expect(canRemoveMember(members, "a", lucia!)).toBe(true);
    expect(canRemoveMember(members, "a", sofia!)).toBe(true);
    expect(canRemoveMember(members, "a", admin!)).toBe(false);
  });

  it("lets the rest remove only people without an account", () => {
    expect(canRemoveMember(members, "l", admin!)).toBe(false);
    expect(canRemoveMember(members, "l", sofia!)).toBe(true);
  });
});
