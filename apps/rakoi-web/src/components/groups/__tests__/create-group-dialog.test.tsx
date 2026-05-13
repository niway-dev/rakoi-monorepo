import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreateGroupDialog } from "../create-group-dialog";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/hooks/use-groups", () => ({
  useCreateGroup: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/lib/analytics", () => ({
  captureException: vi.fn(),
}));

function withProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("CreateGroupDialog", () => {
  it("renders default trigger with createTrigger text", () => {
    render(withProviders(<CreateGroupDialog />));
    // The trigger button text is "Create group" (or the i18n key "createDialog.createTrigger")
    expect(
      screen.getByRole("button", { name: /createDialog\.createTrigger|Create group/i }),
    ).toBeInTheDocument();
  });

  it("opens and shows dialog title", async () => {
    const user = userEvent.setup();
    render(withProviders(<CreateGroupDialog />));
    const trigger = screen.getByRole("button", {
      name: /createDialog\.createTrigger|Create group/i,
    });
    await user.click(trigger);
    // Dialog title heading should be present
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
  });

  it("shows name label after opening", async () => {
    const user = userEvent.setup();
    render(withProviders(<CreateGroupDialog />));
    const trigger = screen.getByRole("button", {
      name: /createDialog\.createTrigger|Create group/i,
    });
    await user.click(trigger);
    // Label for group-name input
    expect(screen.getByLabelText(/group-name|createDialog\.nameLabel|^Name$/i)).toBeInTheDocument();
  });

  it("shows submit button with create text after opening", async () => {
    const user = userEvent.setup();
    render(withProviders(<CreateGroupDialog />));
    const trigger = screen.getByRole("button", {
      name: /createDialog\.createTrigger|Create group/i,
    });
    await user.click(trigger);
    // Submit button - matches either key or readable value
    expect(
      screen.getByRole("button", {
        name: /createDialog\.create$|^Create$|^createDialog\.creating$|Creating\.\.\./i,
      }),
    ).toBeInTheDocument();
  });
});
