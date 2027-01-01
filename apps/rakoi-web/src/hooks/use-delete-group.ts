import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";
import { toast } from "@rakoi/web-ui/v2";
import { api } from "@/lib/api-client";
import { captureException, track } from "@/lib/analytics";
import { useGroupRefresh } from "@/hooks/use-group-refresh";

export function useDeleteGroup() {
  const t = useTranslations("peopleSettings");
  const navigate = useNavigate();
  const refresh = useGroupRefresh();
  return useMutation({
    mutationFn: async (groupId: string) => {
      const result = await api.groups.deleteGroup({ groupId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async () => {
      track("group_deleted");
      toast.success(t("deleted"));
      // Leave first: refreshing a mounted screen of a deleted group would
      // flash its "not found" state.
      await navigate({ to: "/groups" });
      await refresh();
    },
    onError: (error) => {
      captureException(error, { source: "delete_group" });
      toast.error(t("deleteFailed"));
    },
  });
}
