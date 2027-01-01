import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { buildInviteMessage, extractInviteCode, inviteLimits } from "./invite-code";

describe("extractInviteCode", () => {
  it("accepts a bare code and normalizes it to uppercase", () => {
    expect(extractInviteCode("  abcd2345 ")).toBe("ABCD2345");
  });

  it("extracts the code from a web invite link", () => {
    expect(extractInviteCode("https://rakoi.app/join/ABCD2345")).toBe("ABCD2345");
  });

  it("extracts the code from an app deep link with a trailing slash/query", () => {
    expect(extractInviteCode("mobile://join/abcd2345/?ref=wa")).toBe("ABCD2345");
  });

  it("extracts the code from a whole pasted message", () => {
    expect(extractInviteCode("mobile://join/ABCD2345 te espero")).toBe("ABCD2345");
    expect(extractInviteCode(buildInviteMessage("Cenas 50/50", "ABCD2345", es))).toBe("ABCD2345");
  });

  it("rejects input that is not an 8-char invite code", () => {
    expect(extractInviteCode("")).toBeNull();
    expect(extractInviteCode("ABC")).toBeNull();
    expect(extractInviteCode("ABCD23456")).toBeNull();
    // 0, 1, I and O are excluded from the invite alphabet
    expect(extractInviteCode("ABCD0123")).toBeNull();
    expect(extractInviteCode("https://rakoi.app/groups/ABCD2345")).toBeNull();
  });
});

describe("buildInviteMessage", () => {
  it("includes the group name, the code and the deep link", () => {
    const msg = buildInviteMessage("Viaje a Cusco", "ABCD2345", es);
    expect(msg).toContain('Únete a "Viaje a Cusco" en Rakoi');
    expect(msg).toContain("Viaje a Cusco");
    expect(msg).toContain("ABCD2345");
    expect(msg).toContain("mobile://join/ABCD2345");
    const english = buildInviteMessage("Trip", "ABCD2345", en);
    expect(english).toContain('Join "Trip" on Rakoi');
    expect(english).toContain("Code: ABCD2345");
  });
});

describe("inviteLimits", () => {
  const open = { inviteMaxUses: null, inviteUseCount: 0, inviteExpiresAt: null };

  it("is empty when the code has no limits", () => {
    expect(inviteLimits(open, "es", es)).toBe("");
  });

  it("counts the uses, with one in singular", () => {
    expect(inviteLimits({ ...open, inviteMaxUses: 1 }, "es", es)).toBe("Usado 0 de 1 vez");
    expect(inviteLimits({ ...open, inviteMaxUses: 5, inviteUseCount: 2 }, "es", es)).toBe(
      "Usado 2 de 5 veces",
    );
    expect(inviteLimits({ ...open, inviteMaxUses: 5, inviteUseCount: 2 }, "en", en)).toBe(
      "Used 2 of 5 times",
    );
  });

  it("shows the expiry in the chosen language", () => {
    const expires = "2026-12-30T00:00:00.000Z";
    expect(inviteLimits({ ...open, inviteExpiresAt: expires }, "es", es)).toBe("Vence el 30 dic.");
    expect(inviteLimits({ ...open, inviteExpiresAt: expires }, "en", en)).toBe("Expires 30 Dec");
  });
});
