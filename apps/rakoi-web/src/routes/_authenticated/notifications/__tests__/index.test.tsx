import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({ loader: undefined, component: undefined }),
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  api: {
    notifications: {
      getNotifications: vi.fn(),
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
    },
  },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/format", () => ({
  getNotificationUrl: vi.fn().mockReturnValue(null),
}));

import { api } from "@/lib/api-client";
import { toast } from "sonner";
// NotificationsPage will be exported from the route file after i18n extraction.
import { NotificationsPage } from "../index";

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const makeNotification = (overrides: object = {}) => ({
  id: "n1",
  userId: "u1",
  type: "group_invite",
  title: "You were added to Group A",
  body: null,
  data: null,
  isRead: false,
  createdAt: new Date().toISOString(),
  ...overrides,
});

describe("NotificationsPage", () => {
  it("renders title via i18n key", async () => {
    vi.mocked(api.notifications.getNotifications).mockResolvedValue({
      data: [],
      error: null,
    });

    renderWithQuery(<NotificationsPage />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    });
    // "title" not in I18N_KEY_MAP → raw key "title"
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("title");
  });

  it("shows empty state via i18n keys when no notifications", async () => {
    vi.mocked(api.notifications.getNotifications).mockResolvedValue({
      data: [],
      error: null,
    });

    renderWithQuery(<NotificationsPage />);

    await waitFor(() => {
      // "empty" → raw key "empty"
      expect(screen.getByText("empty")).toBeInTheDocument();
      // "emptyDesc" → raw key "emptyDesc"
      expect(screen.getByText("emptyDesc")).toBeInTheDocument();
    });
  });

  it("shows loadFailed key when query errors", async () => {
    vi.mocked(api.notifications.getNotifications).mockRejectedValue(new Error("err"));

    renderWithQuery(<NotificationsPage />);

    await waitFor(() => {
      // "loadFailed" → raw key "loadFailed"
      expect(screen.getByText("loadFailed")).toBeInTheDocument();
    });
  });

  it("shows markAllRead button when there are unread notifications", async () => {
    vi.mocked(api.notifications.getNotifications).mockResolvedValue({
      data: [makeNotification({ isRead: false })],
      error: null,
    });

    renderWithQuery(<NotificationsPage />);

    await waitFor(() => {
      // "markAllRead" → raw key "markAllRead"
      expect(screen.getByRole("button", { name: /markAllRead/i })).toBeInTheDocument();
    });
  });

  it("shows marking key while markAllAsRead is pending", async () => {
    vi.mocked(api.notifications.getNotifications).mockResolvedValue({
      data: [makeNotification({ isRead: false })],
      error: null,
    });
    // Never resolve so we can inspect pending state
    vi.mocked(api.notifications.markAllAsRead).mockReturnValue(new Promise(() => {}));

    renderWithQuery(<NotificationsPage />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /markAllRead/i })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /markAllRead/i }));

    await waitFor(() => {
      // "marking" → raw key "marking"
      expect(screen.getByRole("button", { name: /marking/i })).toBeInTheDocument();
    });
  });

  it("fires allMarkedRead toast key on success", async () => {
    vi.mocked(api.notifications.getNotifications).mockResolvedValue({
      data: [makeNotification({ isRead: false })],
      error: null,
    });
    vi.mocked(api.notifications.markAllAsRead).mockResolvedValue({
      data: { success: true },
      error: null,
    });

    renderWithQuery(<NotificationsPage />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /markAllRead/i })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /markAllRead/i }));

    await waitFor(() => {
      // "allMarkedRead" → raw key "allMarkedRead"
      expect(vi.mocked(toast.success)).toHaveBeenCalledWith("allMarkedRead");
    });
  });

  it("fires markAllFailed toast key on error", async () => {
    vi.mocked(api.notifications.getNotifications).mockResolvedValue({
      data: [makeNotification({ isRead: false })],
      error: null,
    });
    vi.mocked(api.notifications.markAllAsRead).mockRejectedValue(new Error("fail"));

    renderWithQuery(<NotificationsPage />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /markAllRead/i })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /markAllRead/i }));

    await waitFor(() => {
      // "markAllFailed" → raw key "markAllFailed"
      expect(vi.mocked(toast.error)).toHaveBeenCalledWith("markAllFailed");
    });
  });
});
