import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { walletKeys } from "@/features/wallet/query-keys";
import {
  addOfflineMember,
  createExpense,
  createGroup,
  createPayment,
  createSettlement,
  deleteExpense,
  deleteGroup,
  getGroupDetail,
  getGroupExpenses,
  listGroups,
  removeGroupMember,
  updateExpense,
  updateGroup,
} from "./api";
import type {
  CreateExpenseInput,
  CreateGroupInput,
  GroupSummary,
  SettleDebtInput,
  UpdateExpenseInput,
  UpdateGroupInput,
} from "./types";

export const groupKeys = {
  /** The list of groups, and the prefix of every key below. */
  all: ["groups"] as const,
  group: (groupId: string) => ["groups", groupId] as const,
  detail: (groupId: string) => ["groups", groupId, "detail"] as const,
  expenses: (groupId: string) => ["groups", groupId, "expenses"] as const,
};

export function useGroups() {
  return useQuery({ queryKey: groupKeys.all, queryFn: listGroups });
}

export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateGroupInput) => createGroup(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: groupKeys.all }),
  });
}

export function useUpdateGroup(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateGroupInput) => updateGroup(groupId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.all });
      // Fijos names the group of each share.
      qc.invalidateQueries({ queryKey: walletKeys.all });
    },
  });
}

/**
 * Takes a deleted group out of the cache without asking for it again. The order
 * matters: the list first, so nothing keeps reading the group; then `leave`, which
 * closes its screens; only then its queries, and the refetches that stay outside it.
 */
export function forgetDeletedGroup(qc: QueryClient, groupId: string, leave: () => void): void {
  qc.setQueryData<GroupSummary[]>(groupKeys.all, (groups) =>
    groups?.filter((group) => group.id !== groupId),
  );
  leave();
  qc.removeQueries({ queryKey: groupKeys.group(groupId) });
  // Exact, or the prefix would refetch every group, the deleted one too.
  qc.invalidateQueries({ queryKey: groupKeys.all, exact: true });
  qc.invalidateQueries({ queryKey: walletKeys.all });
}

export function useDeleteGroup(groupId: string, leave: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => deleteGroup(groupId),
    onSuccess: () => forgetDeletedGroup(qc, groupId, leave),
  });
}

export function useAddOfflineMember(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (displayName: string) => addOfflineMember(groupId, displayName),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useRemoveMember(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => removeGroupMember(groupId, memberId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
      qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useGroupDetail(groupId: string) {
  return useQuery({
    queryKey: groupKeys.detail(groupId),
    queryFn: () => getGroupDetail(groupId),
    enabled: !!groupId,
  });
}

export function useGroupExpenses(groupId: string) {
  return useQuery({
    queryKey: groupKeys.expenses(groupId),
    queryFn: () => getGroupExpenses(groupId),
    enabled: !!groupId,
  });
}

/** Invalidate everything a new/edited/deleted expense affects: the list, the
 * balances, the group summaries (totals/expenseCount) and the wallet, which
 * copies group expenses. */
function useInvalidateGroup(groupId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: groupKeys.expenses(groupId) });
    qc.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
    qc.invalidateQueries({ queryKey: groupKeys.all });
    qc.invalidateQueries({ queryKey: walletKeys.all });
  };
}

export function useCreateExpense(groupId: string) {
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (input: CreateExpenseInput) => createExpense(input),
    onSuccess: invalidate,
  });
}

export function useUpdateExpense(groupId: string) {
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (input: UpdateExpenseInput) => updateExpense(input),
    onSuccess: invalidate,
  });
}

export function useDeleteExpense(groupId: string) {
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (expenseId: string) => deleteExpense(groupId, expenseId),
    onSuccess: invalidate,
  });
}

/** Balances (member breakdown + simplified debts) come from the same endpoint
 * as the expense list; this alias reads clearer at the call site. */
export const useGroupBalances = useGroupExpenses;

/**
 * Settle a debt = open a settlement for the full debt in the debt's currency,
 * then record the payment (partial allowed) — mirroring the web's two-step flow.
 */
export async function settleDebt(groupId: string, input: SettleDebtInput) {
  const settlement = await createSettlement({
    groupId,
    debtorId: input.debtorId,
    creditorId: input.creditorId,
    amount: input.debtAmount,
    fromCurrency: input.fromCurrency,
  });
  return createPayment({
    groupId,
    settlementId: settlement.id,
    amount: input.payAmount,
    method: input.method,
    note: input.note,
  });
}

/** Settle a debt from a component; the request itself lives in `settleDebt`. */
export function useSettleDebt(groupId: string) {
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (input: SettleDebtInput) => settleDebt(groupId, input),
    onSuccess: invalidate,
  });
}
