import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { groupKeys } from "@/features/expenses/hooks";
import { getInvitePreview, joinGroup, regenerateInviteCode } from "./api";

export const inviteKeys = {
  preview: (code: string) => ["invites", code] as const,
};

export function useInvitePreview(code: string | null) {
  return useQuery({
    queryKey: inviteKeys.preview(code ?? ""),
    queryFn: () => getInvitePreview(code!),
    enabled: !!code,
    retry: false,
  });
}

export function useJoinGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: joinGroup,
    onSuccess: () => qc.invalidateQueries({ queryKey: groupKeys.all }),
  });
}

export function useRegenerateInvite(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => regenerateInviteCode(groupId),
    onSuccess: () => qc.invalidateQueries({ queryKey: groupKeys.detail(groupId) }),
  });
}
