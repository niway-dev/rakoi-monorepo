import { apiFetch } from "@/lib/api-client";
import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import type { InvitePreview, JoinGroupResult } from "./types";

export async function getInvitePreview(code: string): Promise<InvitePreview> {
  return unwrap(
    await apiFetch<ApiEnvelope<InvitePreview>>(`/api/v1/groups/invite/${encodeURIComponent(code)}`),
  );
}

export async function joinGroup(input: {
  inviteCode: string;
  claimMemberId?: string;
}): Promise<JoinGroupResult> {
  return unwrap(
    await apiFetch<ApiEnvelope<JoinGroupResult>>("/api/v1/groups/join", {
      method: "POST",
      body: input,
    }),
  );
}

export async function regenerateInviteCode(groupId: string): Promise<string> {
  const res = unwrap(
    await apiFetch<ApiEnvelope<{ code: string }>>(`/api/v1/groups/${groupId}/invite/regenerate`, {
      method: "POST",
    }),
  );
  return res.code;
}
