import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { toast } from "@rakoi/web-ui/v2";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import type { ExpensePayload } from "./expense-model";

/** The server answers a refusal with a body, not with a failed request. */
function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

type Target = { groupId: string };

/**
 * Everything the add sheet writes. What must happen however the sheet ends is
 * here; moving the screen is the caller's, which skips it once the sheet is gone.
 */
export function useExpenseMutations() {
  const t = useTranslations("addSheet");
  const refresh = useGroupRefresh();
  const saved = (message: string) => {
    void refresh();
    toast.success(message);
  };
  const failed = (error: unknown, context: Record<string, string>, message: string) => {
    captureException(error, context);
    toast.error(message);
  };

  const create = useMutation({
    mutationFn: async ({ groupId, expense }: Target & { expense: ExpensePayload }) =>
      unwrap(await api.groups.createExpense({ groupId, ...expense })),
    onSuccess: (_, { expense }) => {
      track("expense_created", {
        splitMode: expense.splitType,
        payerCount: expense.payers.length,
        splitMemberCount: expense.splits.length,
      });
      saved(t("added"));
    },
    onError: (error, { groupId }) =>
      failed(error, { source: "create_expense", groupId }, t("addFailed")),
  });

  const update = useMutation({
    mutationFn: async ({
      groupId,
      expenseId,
      expense,
    }: Target & { expenseId: string; expense: ExpensePayload }) =>
      unwrap(await api.groups.updateExpense({ groupId, expenseId, ...expense })),
    onSuccess: () => saved(t("updated")),
    onError: (error, { groupId, expenseId }) =>
      failed(error, { source: "update_expense", groupId, expenseId }, t("updateFailed")),
  });

  const remove = useMutation({
    mutationFn: async ({ groupId, expenseId }: Target & { expenseId: string }) =>
      unwrap(await api.groups.deleteExpense({ expenseId, groupId })),
    onSuccess: () => saved(t("deleted")),
    onError: (error, { groupId, expenseId }) =>
      failed(error, { source: "delete_expense", groupId, expenseId }, t("deleteFailed")),
  });

  const addPerson = async (groupId: string, name: string) => {
    try {
      unwrap(await api.groups.addOfflineMember({ groupId, displayName: name }));
    } catch (error) {
      failed(error, { source: "add_offline_member", groupId }, t("personFailed"));
      throw error;
    }
    toast.success(t("personAdded", { name }));
    await refresh();
  };

  return { create, update, remove, addPerson };
}
