import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({
  api: { groups: { listGroups: vi.fn(), createGroup: vi.fn(), joinGroup: vi.fn() } },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { api } from "@/lib/api-client";
import { groupSummary, renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { GroupsIndex } from "../index";

beforeEach(() => vi.clearAllMocks());

describe("/groups", () => {
  it("asks to pick a group, and stays on the page", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue({ data: [groupSummary()], error: null });
    const { router } = await renderInRouter(<GroupsIndex />);

    expect(await screen.findByRole("heading", { name: "Pick a group" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/groups");
  });

  it("offers to create or join when there is no group to pick", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue({
      data: [groupSummary({ archivedAt: "2026-12-01T00:00:00.000Z" })],
      error: null,
    });
    const user = userEvent.setup();
    await renderInRouter(<GroupsIndex />);

    expect(
      await screen.findByRole("heading", { name: "You're not in a group yet" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Join with a code" }));
    expect(await screen.findByRole("dialog", { name: "Join a group" })).toBeInTheDocument();
  });

  it("opens the new group dialog from the empty state", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue({ data: [], error: null });
    const user = userEvent.setup();
    await renderInRouter(<GroupsIndex />);

    await user.click(await screen.findByRole("button", { name: "New group" }));

    expect(await screen.findByTestId("group-name-input")).toBeInTheDocument();
  });

  it("says so when the response carries an error", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue({ data: null, error: { message: "x" } });
    await renderInRouter(<GroupsIndex />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load groups.");
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("says when the groups cannot be loaded", async () => {
    vi.mocked(api.groups.listGroups).mockRejectedValue(new Error("down"));
    await renderInRouter(<GroupsIndex />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load groups.");
  });
});
