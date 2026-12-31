import { useMutation } from "@tanstack/react-query";

import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import { apiFetch } from "@/lib/api-client";
import { env } from "@/lib/env";
import { shareUrl } from "./share-message";

/** Freeze the group's current accounts in a public page and return its URL. */
export function useShareSummary(groupId: string) {
  return useMutation({
    mutationFn: async () => {
      const { slug } = unwrap(
        await apiFetch<ApiEnvelope<{ slug: string }>>(`/api/v1/sharing/${groupId}/generate`, {
          method: "POST",
        }),
      );
      return shareUrl(env.EXPO_PUBLIC_API_URL, slug);
    },
  });
}
