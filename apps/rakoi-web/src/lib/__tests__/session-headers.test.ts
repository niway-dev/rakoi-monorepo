import { describe, expect, it } from "vitest";
import { sessionLookupHeaders } from "@/lib/auth/session-headers";

describe("sessionLookupHeaders", () => {
  it("passes on the cookie and the visitor's address, and nothing else", () => {
    const inbound = new Headers({
      cookie: "a=1",
      "cf-connecting-ip": "203.0.113.7",
      "user-agent": "test",
    });

    expect(sessionLookupHeaders(inbound)).toEqual({
      cookie: "a=1",
      "cf-connecting-ip": "203.0.113.7",
    });
  });

  it("omits the address when there is none, as in local development", () => {
    expect(sessionLookupHeaders(new Headers({ cookie: "a=1" }))).toEqual({ cookie: "a=1" });
  });

  it("returns null when there is no cookie, so no lookup is made", () => {
    expect(sessionLookupHeaders(new Headers({ "cf-connecting-ip": "203.0.113.7" }))).toBeNull();
  });
});
