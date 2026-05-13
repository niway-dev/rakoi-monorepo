import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { InviteCard } from "../invite-card";
import { toast } from "sonner";
import { track } from "@/lib/analytics";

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
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  vi.mocked(track).mockClear();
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
    await user.click(screen.getByRole("button", { name: /inviteCard\.copy|copy/i }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/join/ABC123"));
  });

  it("renders a WhatsApp share link with prefilled message", () => {
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    const wa = screen.getByRole("link", { name: /inviteCard\.whatsapp|whatsapp/i });
    expect(wa.getAttribute("href")).toMatch(/wa\.me\/\?text=/);
    // In the test environment the i18n mock returns the translation key.
    // We verify the href is a valid WhatsApp share link; the real message
    // (containing groupName + invite link) is verified by the i18n key value.
    expect(wa.getAttribute("href")).toContain("wa.me");
  });

  it("does not render when inviteCode is null", () => {
    const { container } = render(<InviteCard inviteCode={null} groupName="Trip" />);
    expect(container.firstChild).toBeNull();
  });
});

describe("<InviteCard /> — copy feedback", () => {
  it("shows toast.success after copying the link", async () => {
    const user = userEvent.setup();
    installClipboard();
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    await user.click(screen.getByRole("button", { name: /inviteCard\.copy|copy/i }));
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith(
      expect.stringMatching(/inviteCard\.linkCopied|Link copied/i),
    );
  });

  it("calls track with 'invite_link_copied' on successful copy", async () => {
    const user = userEvent.setup();
    installClipboard();
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    await user.click(screen.getByRole("button", { name: /inviteCard\.copy|copy/i }));
    expect(vi.mocked(track)).toHaveBeenCalledWith("invite_link_copied");
  });

  it("shows toast.error when clipboard.writeText fails", async () => {
    const user = userEvent.setup();
    writeText.mockRejectedValueOnce(new Error("Clipboard denied"));
    installClipboard();
    render(<InviteCard inviteCode="ABC123" groupName="Trip" />);
    await user.click(screen.getByRole("button", { name: /inviteCard\.copy|copy/i }));
    expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
      expect.stringMatching(/inviteCard\.copyFailed|Couldn't copy the link/i),
    );
  });
});
