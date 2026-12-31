import { describe, expect, it } from "vitest";

import { es } from "@/i18n/es";

import { canRemoveMember, isGroupAdmin, removeMemberFailure } from "./permissions";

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

describe("removeMemberFailure", () => {
  it("tells a non-admin why the API may refuse", () => {
    expect(removeMemberFailure(members, "l", es)).toBe(
      "No pudimos quitar a esa persona. Si ya tiene gastos, solo un admin puede hacerlo.",
    );
  });

  it("does not blame permissions when you are the admin", () => {
    expect(removeMemberFailure(members, "a", es)).toBe(
      "No pudimos quitar a esa persona. Inténtalo otra vez.",
    );
  });
});
