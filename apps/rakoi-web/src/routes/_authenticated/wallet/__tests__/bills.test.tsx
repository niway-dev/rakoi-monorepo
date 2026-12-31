import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const listBills = vi.fn();

vi.mock("@/lib/api-client", () => ({
  orpc: {
    wallet: {
      listBills: {
        queryOptions: () => ({ queryKey: ["wallet", "bills"], queryFn: () => listBills() }),
      },
      updateBill: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      deleteBill: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { BillsPage } from "../bills";

const bill = {
  id: "b1",
  userId: "u1",
  name: "Netflix",
  amount: 1599,
  currency: "PEN",
  category: "entertainment",
  dueDayOfMonth: 15,
  active: true,
  createdAt: "2026-05-01T00:00:00.000Z",
};

describe("<BillsPage /> — adding", () => {
  it.each([
    ["with bills", [bill], 1],
    ["with none yet", [], 2],
  ])("opens the sheet on a monthly bill %s", async (_case, bills, buttons) => {
    listBills.mockResolvedValue({ data: bills, error: null });
    const { router } = await renderInRouter(<BillsPage />, "/wallet/bills");

    const add = await screen.findAllByRole("button", { name: /newBill/ });
    expect(add).toHaveLength(buttons);
    await userEvent.click(add.at(-1)!);

    await waitFor(() => expect(router.state.location.search).toEqual({ add: "repeat" }));
  });
});

describe("<BillsPage /> — the wallet's tabs", () => {
  it("is on Recurring, and goes back to the month", async () => {
    listBills.mockResolvedValue({ data: [bill], error: null });
    const { router } = await renderInRouter(<BillsPage />, "/wallet/bills");

    expect(await screen.findByRole("heading", { level: 1, name: "My wallet" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Recurring" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: "This month" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/wallet"));
  });
});
