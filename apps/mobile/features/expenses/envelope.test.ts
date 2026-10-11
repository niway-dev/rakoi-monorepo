import { describe, expect, it } from "vitest";
import { unwrap } from "./envelope";

describe("unwrap", () => {
  it("returns data on success", () => {
    expect(unwrap({ data: { id: "x" }, error: null })).toEqual({ id: "x" });
  });

  it("throws the API error message when present", () => {
    expect(() => unwrap({ data: null, error: { message: "Boom", code: "X" } })).toThrow("Boom");
  });

  it("throws a generic message when data is null without an error", () => {
    expect(() => unwrap({ data: null, error: null })).toThrow("Request failed");
  });
});
