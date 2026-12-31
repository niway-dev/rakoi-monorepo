import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({ api: {}, orpc: {} }));

import { Route } from "../$groupId/index";

const validate = Route.options.validateSearch as (search: Record<string, unknown>) => unknown;

describe("group page search params", () => {
  it("keeps the view and the open panel, and nothing unknown", () => {
    expect(validate({ view: "person", panel: "people", other: "x" })).toEqual({
      view: "person",
      panel: "people",
    });
    expect(validate({ view: "mine", panel: "nope" })).toEqual({});
  });
});
