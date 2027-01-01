import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { toast } from "@rakoi/web-ui/v2";
import { api } from "@/lib/api-client";
import { captureException } from "@/lib/analytics";
import { useGroupRefresh } from "@/hooks/use-group-refresh";

export function useUpdateGroup(groupId: string) {
  const t = useTranslations("peopleSettings");
  const refresh = useGroupRefresh();
  return useMutation({
    // One at a time: two saves in flight could arrive in either order.
    scope: { id: `update-group:${groupId}` },
    mutationFn: async (data: { name: string; category: string }) => {
      const result = await api.groups.updateGroup({ groupId, ...data });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success(t("groupUpdated"));
      return refresh();
    },
    onError: (error) => {
      captureException(error, { source: "update_group" });
      toast.error(t("updateFailed"));
    },
  });
}
