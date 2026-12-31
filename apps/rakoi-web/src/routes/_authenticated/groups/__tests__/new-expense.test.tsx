import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({
    ...options,
    useParams: () => ({ groupId: "g1" }),
  }),
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  api: { groups: { getGroupDetail: vi.fn(), createExpense: vi.fn() } },
  orpc: {},
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));
vi.mock("@/components/members-drawer", () => ({ MembersDrawer: () => null }));

import { groupDetailKeys } from "@/hooks/use-group-detail";
import { api } from "@/lib/api-client";
import { Route } from "../$groupId/expenses/new";

const AddExpensePage = (Route as unknown as { component: ComponentType }).component;

const alice = { id: "m1", displayName: "Alice", role: "admin" };
const bob = { id: "m2", displayName: "Bob", role: "member" };

function groupWith(members: (typeof alice)[]) {
  return {
    data: {
      group: { id: "g1", name: "Trip", currencyCode: "PEN" },
      members,
      currentMemberId: "m1",
    },
    error: null,
  } as unknown as Awaited<ReturnType<typeof api.groups.getGroupDetail>>;
}

const getSaveButton = () => screen.getByTestId("expense-submit");

beforeEach(() => {
  vi.mocked(api.groups.getGroupDetail).mockReset();
  vi.mocked(api.groups.createExpense).mockReset();
});

describe("AddExpensePage", () => {
  it("splits with a member added a moment ago, whose refresh is still on its way", async () => {
    let finishRefresh!: () => void;
    vi.mocked(api.groups.getGroupDetail).mockReturnValue(
      new Promise((resolve) => {
        finishRefresh = () => resolve(groupWith([alice, bob]));
      }),
    );
    vi.mocked(api.groups.createExpense).mockResolvedValue({
      data: { expenseId: "e1" },
      error: null,
    } as unknown as Awaited<ReturnType<typeof api.groups.createExpense>>);

    // The members drawer added Bob and invalidated the group: the cache still holds only Alice.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(groupDetailKeys.detail("g1"), groupWith([alice]));
    await queryClient.invalidateQueries({ queryKey: groupDetailKeys.detail("g1") });

    render(
      <QueryClientProvider client={queryClient}>
        <AddExpensePage />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/description/i), "Dinner");
    await user.type(screen.getByLabelText(/amount/i), "100");
    expect(getSaveButton()).toBeDisabled();

    act(() => finishRefresh());
    await waitFor(() => expect(getSaveButton()).toBeEnabled());
    await user.click(getSaveButton());

    await waitFor(() => expect(api.groups.createExpense).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.groups.createExpense).mock.calls[0]![0]).toMatchObject({
      splits: [
        { memberId: "m1", amount: 5000 },
        { memberId: "m2", amount: 5000 },
      ],
    });
  });
});
