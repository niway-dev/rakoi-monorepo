import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { InviteCard } from "../invite-card";

const writeText = vi.fn().mockResolvedValue(undefined);
const installClipboard = () => {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
    writable: true,
  });
};
beforeEach(() => {
  installClipboard();
  writeText.mockClear();
});

describe("<InviteCard />", () => {
  it("renders the full invite URL", () => {
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    expect(screen.getByText(/\/join\/ABC123/)).toBeInTheDocument();
  });

  it("copies the URL when Copiar is clicked", async () => {
    const user = userEvent.setup();
    // userEvent.setup() installs its own clipboard — re-install our spy after.
    installClipboard();
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    await user.click(screen.getByRole("button", { name: /copiar/i }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/join/ABC123"));
  });

  it("renders a WhatsApp share link with prefilled message", () => {
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    const wa = screen.getByRole("link", { name: /whatsapp/i });
    expect(wa.getAttribute("href")).toMatch(/wa\.me\/\?text=/);
    expect(decodeURIComponent(wa.getAttribute("href")!)).toContain("Trip");
    expect(decodeURIComponent(wa.getAttribute("href")!)).toContain("/join/ABC123");
  });

  it("does not render when inviteCode is null", () => {
    const { container } = render(<InviteCard inviteCode={null} groupName="Trip" />);
    expect(container.firstChild).toBeNull();
  });
});
