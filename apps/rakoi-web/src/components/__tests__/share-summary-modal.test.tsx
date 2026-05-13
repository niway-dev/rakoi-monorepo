import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const getGroupShareLink = vi.fn();
const generateShareSummary = vi.fn();

vi.mock("@/lib/api-client", () => ({
  api: {
    sharing: {
      getGroupShareLink: (...a: unknown[]) => getGroupShareLink(...a),
      generateShareSummary: (...a: unknown[]) => generateShareSummary(...a),
    },
  },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ShareSummaryModal } from "../share-summary-modal";

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  generateShareSummary.mockReset();
  getGroupShareLink.mockReset();
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe("<ShareSummaryModal />", () => {
  it("shows the existing share URL when one exists", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "abc-trip" }, error: null });
    wrap(
      <ShareSummaryModal
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        open
        onOpenChange={() => {}}
      />,
    );
    await waitFor(() => expect(screen.getByText(/\/s\/abc-trip/)).toBeInTheDocument());
  });

  it("hides Regenerate button for non-admins", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "abc-trip" }, error: null });
    wrap(
      <ShareSummaryModal
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        open
        onOpenChange={() => {}}
      />,
    );
    await waitFor(() => expect(screen.getByText(/\/s\/abc-trip/)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /regenerate/i })).not.toBeInTheDocument();
  });

  it("shows Regenerate button for admins", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "abc-trip" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin open onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByText(/\/s\/abc-trip/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /regenerate/i })).toBeInTheDocument();
  });

  it("lazily generates a slug when none exists", async () => {
    getGroupShareLink.mockResolvedValue({ data: null, error: null });
    generateShareSummary.mockResolvedValue({ data: { slug: "new-slug" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin open onOpenChange={() => {}} />);
    await waitFor(() => expect(generateShareSummary).toHaveBeenCalled());
  });
});

import { toast } from "sonner";

describe("<ShareSummaryModal /> — error path", () => {
  it("shows toast.error when generateShareSummary rejects", async () => {
    getGroupShareLink.mockResolvedValue({ data: null, error: null });
    generateShareSummary.mockRejectedValue(new Error("Server error"));
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin open onOpenChange={() => {}} />);
    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalled());
  });
});

describe("<ShareSummaryModal /> — copy actions", () => {
  it("writes the share URL to clipboard and shows toast.success when copy button clicked", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "test-slug" }, error: null });
    const { getByRole } = wrap(
      <ShareSummaryModal
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        open
        onOpenChange={() => {}}
      />,
    );
    await waitFor(() => expect(screen.getByText(/\/s\/test-slug/)).toBeInTheDocument());
    getByRole("button", { name: /shareSummary\.copyLink|copy link/i }).click();
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining("test-slug"),
      );
      expect(vi.mocked(toast.success)).toHaveBeenCalled();
    });
  });

  it("shows toast.error if clipboard.writeText fails", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "test-slug" }, error: null });
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Clipboard denied")) },
    });
    const { getByRole } = wrap(
      <ShareSummaryModal
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        open
        onOpenChange={() => {}}
      />,
    );
    await waitFor(() => expect(screen.getByText(/\/s\/test-slug/)).toBeInTheDocument());
    getByRole("button", { name: /shareSummary\.copyLink|copy link/i }).click();
    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalled());
  });
});
