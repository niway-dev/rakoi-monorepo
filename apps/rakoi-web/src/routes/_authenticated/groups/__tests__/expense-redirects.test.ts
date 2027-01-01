import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({ api: {}, orpc: {} }));

import { Route as EditRoute } from "../$groupId/expenses/$expenseId/edit";
import { Route as NewRoute } from "../$groupId/expenses/new";
import { Route as RecurringRoute } from "../$groupId/recurring";

const load = (route: { options: { beforeLoad?: unknown } }, params: Record<string, string>) => () =>
  (route.options.beforeLoad as (context: unknown) => unknown)({ params });

describe("the old expense pages", () => {
  it("sends the new-expense address to the group with the sheet open", () => {
    expect(load(NewRoute, { groupId: "g-1" })).toThrow(
      expect.objectContaining({
        options: expect.objectContaining({
          to: "/groups/$groupId",
          params: { groupId: "g-1" },
          search: { add: 1 },
          replace: true,
        }),
      }),
    );
  });

  it("sends the edit address to the group with that expense open", () => {
    expect(load(EditRoute, { groupId: "g-1", expenseId: "e1" })).toThrow(
      expect.objectContaining({
        options: expect.objectContaining({
          to: "/groups/$groupId",
          params: { groupId: "g-1" },
          search: { edit: "e1" },
          replace: true,
        }),
      }),
    );
  });
});

describe("the old recurring page", () => {
  it("sends its address to the group, which lists what repeats", () => {
    expect(load(RecurringRoute, { groupId: "g-1" })).toThrow(
      expect.objectContaining({
        options: expect.objectContaining({
          to: "/groups/$groupId",
          params: { groupId: "g-1" },
          replace: true,
        }),
      }),
    );
  });
});
