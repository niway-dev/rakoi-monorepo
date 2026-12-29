import { describe, expect, it, vi } from "vitest";
import { getCookies } from "better-auth/cookies";
import { baseConfig } from "@rakoi/infra-auth";

vi.mock("@rakoi/infra-db/client", () => ({ db: {} }));

describe("session cookie", () => {
  it("is SameSite=Lax, Secure and HttpOnly", () => {
    expect(getCookies(baseConfig).sessionToken.attributes).toMatchObject({
      sameSite: "lax",
      secure: true,
      httpOnly: true,
    });
  });
});
