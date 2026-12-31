import { useMutation } from "@tanstack/react-query";

import { useI18n } from "@/components/marea/i18n";
import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import { useAllBalances, usePendingRequests } from "@/features/notifications/hooks";
import { useWalletDashboard } from "@/features/wallet/hooks";
import { apiFetch } from "@/lib/api-client";
import { monthKey } from "@/lib/dates";

import { buildTodo } from "./todo";

/** Everything Inicio needs: group balances, friend requests and the wallet month. */
export function useHomeTodo() {
  const { locale, t } = useI18n();
  const balances = useAllBalances();
  const friends = usePendingRequests();
  const wallet = useWalletDashboard(monthKey());
  const todo = buildTodo({
    balances: balances.data,
    friends: friends.data ?? [],
    wallet: wallet.data ?? null,
    locale,
    t,
  });
  return {
    todo,
    groups: balances.groups,
    isPending: balances.isPending || friends.isPending || wallet.isPending,
    isError: balances.isError || friends.isError || wallet.isError,
    hasData:
      balances.groups !== undefined || friends.data !== undefined || wallet.data !== undefined,
    refetch: () => Promise.all([balances.refetch(), friends.refetch(), wallet.refetch()]),
  };
}

export interface RemindInput {
  groupId: string;
  debtorMemberId: string;
  amount: number;
  currency: string;
}

/** Ask someone who owes you to pay up; the API refuses a second reminder within a day. */
export function useRemindDebt() {
  return useMutation({
    mutationFn: async (input: RemindInput) =>
      unwrap(
        await apiFetch<ApiEnvelope<{ success: boolean }>>("/api/v1/payments/remind", {
          method: "POST",
          body: input,
        }),
      ),
  });
}
