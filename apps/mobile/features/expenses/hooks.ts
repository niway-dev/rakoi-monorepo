import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { walletKeys } from "@/features/wallet/query-keys";
import {
  addOfflineMember,
  createExpense,
  createGroup,
  createPayment,
  createSettlement,
  deleteExpense,
  getGroupDetail,
  getGroupExpenses,
  listGroups,
  removeGroupMember,
  updateExpense,
} from "./api";
import type {
  CreateExpenseInput,
  CreateGroupInput,
  SettleDebtInput,
  UpdateExpenseInput,
} from "./types";

export const groupKeys = {
  all: ["groups"] as const,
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
 * Settle a debt = open a settlement for the full debt, then record the payment
 * (partial allowed) — mirroring the web's two-step flow.
 */
export function useSettleDebt(groupId: string) {
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: async (input: SettleDebtInput) => {
      const settlement = await createSettlement({
        groupId,
        debtorId: input.debtorId,
        creditorId: input.creditorId,
        amount: input.debtAmount,
      });
      return createPayment({
        groupId,
        settlementId: settlement.id,
        amount: input.payAmount,
        method: input.method,
        note: input.note,
      });
    },
    onSuccess: invalidate,
  });
}
