import { useMutation } from "@tanstack/react-query";

import { useI18n } from "@/components/marea/i18n";
import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import { useAllBalances, usePendingRequests } from "@/features/notifications/hooks";
import { useWalletDashboard } from "@/features/wallet/hooks";
import { apiFetch } from "@/lib/api-client";
import { monthKey, previousMonthKey } from "@/lib/dates";

import { buildTodo } from "./todo";

/**
 * Everything Inicio needs: group balances, friend requests and this month's
 * wallet plus the previous month's, so an unpaid bill survives the 1st.
 */
export function useHomeTodo() {
  const { locale, t } = useI18n();
  const balances = useAllBalances();
  const friends = usePendingRequests();
  const month = monthKey();
  const wallet = useWalletDashboard(month);
  const previousWallet = useWalletDashboard(previousMonthKey(month));
  const todo = buildTodo({
    balances: balances.data,
    friends: friends.data ?? [],
    wallet: wallet.data ?? null,
    previousWallet: previousWallet.data ?? null,
    locale,
    t,
  });
  return {
    todo,
    groups: balances.groups,
    isPending:
      balances.isPending || friends.isPending || wallet.isPending || previousWallet.isPending,
    isError: balances.isError || friends.isError || wallet.isError || previousWallet.isError,
    hasData:
      balances.groups !== undefined ||
      friends.data !== undefined ||
      wallet.data !== undefined ||
      previousWallet.data !== undefined,
    refetch: () =>
      Promise.all([
        balances.refetch(),
        friends.refetch(),
        wallet.refetch(),
        previousWallet.refetch(),
      ]),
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
