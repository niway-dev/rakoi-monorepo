import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const generateShareSummary = vi.fn();
const getGroupShareLink = vi.fn();
vi.mock("@/server-functions/share-summary", () => ({
  generateShareSummary: (...a: unknown[]) => generateShareSummary(...a),
  getGroupShareLink: (...a: unknown[]) => getGroupShareLink(...a),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ShareSummaryModal } from "../share-summary-modal";

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
    expect(screen.queryByRole("button", { name: /regenerar/i })).not.toBeInTheDocument();
  });

  it("shows Regenerate button for admins", async () => {
    getGroupShareLink.mockResolvedValue({ data: { slug: "abc-trip" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin open onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByText(/\/s\/abc-trip/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /regenerar/i })).toBeInTheDocument();
  });

  it("lazily generates a slug when none exists", async () => {
    getGroupShareLink.mockResolvedValue({ data: null, error: null });
    generateShareSummary.mockResolvedValue({ data: { slug: "new-slug" }, error: null });
    wrap(<ShareSummaryModal groupId="g1" groupName="Trip" isAdmin open onOpenChange={() => {}} />);
    await waitFor(() => expect(generateShareSummary).toHaveBeenCalled());
  });
});
