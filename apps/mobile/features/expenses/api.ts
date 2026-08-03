import { apiFetch } from "@/lib/api-client";
import type {
  ApiEnvelope,
  BalancesData,
  CreateExpenseInput,
  ExpenseRow,
  GroupDetailResult,
  GroupSummary,
  UpdateExpenseInput,
} from "./types";

/** Unwrap the `{ data, error }` envelope, throwing the API message on failure. */
function unwrap<T>(res: ApiEnvelope<T>): T {
  if (res.error || res.data === null) {
    throw new Error(res.error?.message ?? "Request failed");
  }
  return res.data;
}

export async function listGroups(): Promise<GroupSummary[]> {
  return unwrap(await apiFetch<ApiEnvelope<GroupSummary[]>>("/api/v1/groups"));
}

export async function getGroupDetail(groupId: string): Promise<GroupDetailResult> {
  return unwrap(await apiFetch<ApiEnvelope<GroupDetailResult>>(`/api/v1/groups/${groupId}`));
}

/** Expenses live on the balances endpoint (not group detail). */
export async function getGroupExpenses(groupId: string): Promise<BalancesData> {
  return unwrap(await apiFetch<ApiEnvelope<BalancesData>>(`/api/v1/groups/${groupId}/balances`));
}

export async function createExpense(input: CreateExpenseInput): Promise<ExpenseRow> {
  const { groupId, ...body } = input;
  return unwrap(
    await apiFetch<ApiEnvelope<ExpenseRow>>(`/api/v1/groups/${groupId}/expenses`, {
      method: "POST",
      body,
    }),
  );
}

export async function updateExpense(input: UpdateExpenseInput): Promise<ExpenseRow> {
  const { groupId, expenseId, ...body } = input;
  return unwrap(
    await apiFetch<ApiEnvelope<ExpenseRow>>(`/api/v1/groups/${groupId}/expenses/${expenseId}`, {
      method: "PUT",
      body,
    }),
  );
}

export async function deleteExpense(groupId: string, expenseId: string): Promise<void> {
  await apiFetch<ApiEnvelope<{ deleted: boolean }>>(
    `/api/v1/groups/${groupId}/expenses/${expenseId}`,
    { method: "DELETE" },
  );
}
