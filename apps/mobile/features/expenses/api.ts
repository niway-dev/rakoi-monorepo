import { apiFetch } from "@/lib/api-client";
import type {
  ApiEnvelope,
  BalancesData,
  CreateExpenseInput,
  CreateGroupInput,
  ExpenseRow,
  Group,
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

export async function createGroup(input: CreateGroupInput): Promise<Group> {
  return unwrap(
    await apiFetch<ApiEnvelope<Group>>("/api/v1/groups", { method: "POST", body: input }),
  );
}

export async function addOfflineMember(groupId: string, displayName: string): Promise<string> {
  const res = unwrap(
    await apiFetch<ApiEnvelope<{ memberId: string }>>(`/api/v1/groups/${groupId}/members/offline`, {
      method: "POST",
      body: { displayName },
    }),
  );
  return res.memberId;
}

export async function removeGroupMember(groupId: string, memberId: string): Promise<void> {
  await apiFetch<ApiEnvelope<{ removed: boolean }>>(
    `/api/v1/groups/${groupId}/members/${memberId}`,
    { method: "DELETE" },
  );
}

export async function createSettlement(input: {
  groupId: string;
  debtorId: string;
  creditorId: string;
  amount: number;
}): Promise<{ id: string }> {
  const { groupId, ...body } = input;
  return unwrap(
    await apiFetch<ApiEnvelope<{ id: string }>>(`/api/v1/groups/${groupId}/settlements`, {
      method: "POST",
      body,
    }),
  );
}

export async function createPayment(input: {
  groupId: string;
  settlementId: string;
  amount: number;
  method: string;
  note?: string;
}): Promise<{ id: string }> {
  const { groupId, settlementId, ...body } = input;
  return unwrap(
    await apiFetch<ApiEnvelope<{ id: string }>>(
      `/api/v1/groups/${groupId}/settlements/${settlementId}/payments`,
      { method: "POST", body },
    ),
  );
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
