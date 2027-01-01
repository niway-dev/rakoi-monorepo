import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({ api: {}, orpc: {} }));

import { Route } from "../$slug";

type HeadOptions = {
  loaderData: {
    data: {
      group_name: string;
      currency: string;
      total_expenses: number;
      total_expenses_by_currency?: Array<{ currency: string; amountMinor: number }>;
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

  it("lists each currency's total in the description", () => {
    const head = Route.options.head as unknown as (opts: HeadOptions) => {
      meta: Array<{ name?: string; content?: string }>;
    };
    const meta = head({
      loaderData: {
        data: {
          group_name: "Viaje a Tokio",
          currency: "PEN",
          total_expenses: 150000,
          total_expenses_by_currency: [
            { currency: "PEN", amountMinor: 100000 },
            { currency: "JPY", amountMinor: 50000 },
          ],
          members: [],
          settlements: [],
        },
      },
    }).meta;
    const description = meta.find((m) => m.name === "description")?.content ?? "";
    expect(description).toContain("S/1,000.00");
    expect(description).toContain("¥50,000");
    expect(description).not.toContain("S/1,500.00");
  });
});
