import { apiFetch } from "@/lib/api-client";
import type {
  ApiEnvelope,
  BalancesData,
  CreateExpenseInput,
  CreateGroupInput,
  Group,
  GroupDetailResult,
  GroupSummary,
  RecurringConfig,
  SavedExpense,
  UpdateExpenseInput,
  UpdateGroupInput,
} from "./types";

import { unwrap } from "./envelope";

export async function listGroups(): Promise<GroupSummary[]> {
  return unwrap(await apiFetch<ApiEnvelope<GroupSummary[]>>("/api/v1/groups"));
}

export async function createGroup(input: CreateGroupInput): Promise<Group> {
  return unwrap(
    await apiFetch<ApiEnvelope<Group>>("/api/v1/groups", { method: "POST", body: input }),
  );
}

export async function updateGroup(groupId: string, input: UpdateGroupInput): Promise<void> {
  unwrap(
    await apiFetch<ApiEnvelope<{ updated: boolean }>>(`/api/v1/groups/${groupId}`, {
      method: "PATCH",
      body: input,
    }),
  );
}

export async function deleteGroup(groupId: string): Promise<void> {
  unwrap(
    await apiFetch<ApiEnvelope<{ deleted: boolean }>>(`/api/v1/groups/${groupId}`, {
      method: "DELETE",
    }),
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
  unwrap(
    await apiFetch<ApiEnvelope<{ removed: boolean }>>(
      `/api/v1/groups/${groupId}/members/${memberId}`,
      { method: "DELETE" },
    ),
  );
}

export async function createSettlement(input: {
  groupId: string;
  debtorId: string;
  creditorId: string;
  amount: number;
  fromCurrency?: string;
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

export async function getGroupRecurring(groupId: string): Promise<RecurringConfig[]> {
  return unwrap(
    await apiFetch<ApiEnvelope<RecurringConfig[]>>(`/api/v1/groups/${groupId}/recurring-configs`),
  );
}

export async function toggleRecurringConfig(
  groupId: string,
  configId: string,
  active: boolean,
): Promise<void> {
  unwrap(
    await apiFetch<ApiEnvelope<{ active: boolean }>>(
      `/api/v1/groups/${groupId}/recurring-configs/${configId}/toggle`,
      { method: "POST", body: { active } },
    ),
  );
}

export async function createExpense(input: CreateExpenseInput): Promise<SavedExpense> {
  const { groupId, ...body } = input;
  return unwrap(
    await apiFetch<ApiEnvelope<SavedExpense>>(`/api/v1/groups/${groupId}/expenses`, {
      method: "POST",
      body,
    }),
  );
}

export async function updateExpense(input: UpdateExpenseInput): Promise<SavedExpense> {
  const { groupId, expenseId, ...body } = input;
  return unwrap(
    await apiFetch<ApiEnvelope<SavedExpense>>(`/api/v1/groups/${groupId}/expenses/${expenseId}`, {
      method: "PUT",
      body,
    }),
  );
}

export async function deleteExpense(groupId: string, expenseId: string): Promise<void> {
  unwrap(
    await apiFetch<ApiEnvelope<{ deleted: boolean }>>(
      `/api/v1/groups/${groupId}/expenses/${expenseId}`,
      { method: "DELETE" },
    ),
  );
}
