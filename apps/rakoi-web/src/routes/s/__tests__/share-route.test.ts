import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({ api: {}, orpc: {} }));

import { Route } from "../$slug";

type HeadOptions = {
  loaderData: {
    data: {
      group_name: string;
      currency: string;
      total_expenses: number;
      members: unknown[];
      settlements: unknown[];
    };
  };
};

describe("/s/$slug head", () => {
  it("shows a zero-decimal currency total at its true magnitude", () => {
    const head = Route.options.head as unknown as (opts: HeadOptions) => {
      meta: Array<{ name?: string; property?: string; content?: string; title?: string }>;
    };

    const meta = head({
      loaderData: {
        data: {
          group_name: "Viaje a Tokio",
          currency: "JPY",
          total_expenses: 5000,
          members: [],
          settlements: [],
        },
      },
    }).meta;
    const description = meta.find((m) => m.name === "description")?.content ?? "";

    expect(description).toContain("¥5,000");
    expect(description).not.toContain("¥50");
  });
});
