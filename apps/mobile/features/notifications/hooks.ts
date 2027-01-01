import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import { useI18n } from "@/components/marea/i18n";

import { getGroupExpenses } from "@/features/expenses/api";
import { unwrap } from "@/features/expenses/envelope";
import { groupKeys, useGroups } from "@/features/expenses/hooks";
import type { ApiEnvelope } from "@/features/expenses/types";
import { apiFetch } from "@/lib/api-client";
import { buildFeed } from "./feed";
import type { GroupBalances } from "./feed";
import type { NotificationRow } from "./types";

const pendingRequestsKey = ["friends", "pending"] as const;

const PAGE_SIZE = 50;

const notificationKeys = {
  all: ["notifications"] as const,
  list: ["notifications", "list"] as const,
  unread: ["notifications", "unread-count"] as const,
};

const post = async (path: string, body?: unknown) =>
  unwrap(await apiFetch<ApiEnvelope<unknown>>(path, { method: "POST", body }));

/** Balances of every group, for what the notifications endpoint does not report. */
export function useAllBalances() {
  const groups = useGroups();
  return useQueries({
    queries: (groups.data ?? []).map((group) => ({
      queryKey: groupKeys.expenses(group.id),
      queryFn: () => getGroupExpenses(group.id),
    })),
    combine: (results) => ({
      isPending: groups.isPending || results.some((r) => r.isPending),
      isError: groups.isError || results.some((r) => r.isError),
      refetch: () => Promise.all([groups.refetch(), ...results.map((r) => r.refetch())]),
      groups: groups.data,
      data: results.flatMap((r, i): GroupBalances[] => {
        const group = groups.data?.[i];
        return group && r.data ? [{ group, balances: r.data }] : [];
      }),
    }),
  });
}

export interface PendingFriendRequest {
  friendshipId: string;
  userId: string;
  name: string | null;
  email: string | null;
  image: string | null;
  createdAt: string;
}

/** Friend requests someone sent you and that still wait for an answer. */
export function usePendingRequests() {
  return useQuery({
    queryKey: pendingRequestsKey,
    queryFn: async () =>
      unwrap(
        await apiFetch<ApiEnvelope<{ received: PendingFriendRequest[] }>>(
          "/api/v1/friends/pending",
        ),
      ),
    select: (data) => data.received,
  });
}

/**
 * The activity screen's list. It shows what loaded even when one source fails;
 * `isError` then tells the screen to say that something is missing.
 */
export function useFeed() {
  const { t } = useI18n();
  const balances = useAllBalances();
  const notifications = useQuery({
    queryKey: notificationKeys.list,
    queryFn: async () =>
      unwrap(
        await apiFetch<ApiEnvelope<NotificationRow[]>>("/api/v1/notifications", {
          params: { limit: PAGE_SIZE },
        }),
      ),
  });
  const pendingRequests = usePendingRequests();
  const pendingIds = pendingRequests.data
    ? new Set(pendingRequests.data.map((r) => r.friendshipId))
    : null;
  return {
    items: buildFeed(balances.data, notifications.data ?? [], pendingIds, t),
    isPending: balances.isPending || notifications.isPending,
    isError: balances.isError || notifications.isError,
    refetch: () =>
      Promise.all([balances.refetch(), notifications.refetch(), pendingRequests.refetch()]),
  };
}

export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unread,
    queryFn: async () =>
      unwrap(await apiFetch<ApiEnvelope<{ count: number }>>("/api/v1/notifications/unread-count"))
        .count,
  });
}

function useInvalidateNotifications() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: notificationKeys.all });
}

export function useMarkRead() {
  const invalidate = useInvalidateNotifications();
  return useMutation({
    mutationFn: (id: string) => post(`/api/v1/notifications/${id}/read`),
    onSuccess: invalidate,
  });
}

export function useMarkAllRead() {
  const invalidate = useInvalidateNotifications();
  return useMutation({
    mutationFn: () => post("/api/v1/notifications/read-all"),
    onSuccess: invalidate,
  });
}

/** Answer a payment someone says they made to you. */
export function useAnswerPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { paymentId: string; groupId: string; received: boolean }) =>
      post(`/api/v1/payments/${i.paymentId}/${i.received ? "confirm" : "dispute"}`, {}),
    onSuccess: (_data, { groupId }) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: groupKeys.expenses(groupId) }),
        qc.invalidateQueries({ queryKey: groupKeys.detail(groupId) }),
        qc.invalidateQueries({ queryKey: groupKeys.all, exact: true }),
      ]),
  });
}

export function useAnswerFriendRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { friendshipId: string; accept: boolean }) =>
      post(`/api/v1/friends/${i.friendshipId}/${i.accept ? "accept" : "reject"}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: pendingRequestsKey }),
  });
}
