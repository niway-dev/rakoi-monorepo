import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { toast } from "@rakoi/web-ui/v2";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { recurringKeys } from "@/hooks/use-recurring-configs";
import { captureException, track } from "@/lib/analytics";
import { api, orpc } from "@/lib/api-client";
import type { RecurringPayload } from "./recurring-model";
import { unwrap } from "./unwrap";
import type { BillPayload, EntryPayload } from "./wallet-model";

/**
 * What the add sheet creates besides a one-off group expense: wallet entries and
 * bills, and recurring group items. As there, what must happen however the sheet
 * ends is here, and moving the screen is the caller's.
 */
export function useCreationMutations() {
  const t = useTranslations("addSheet");
  const queryClient = useQueryClient();
  const refreshGroup = useGroupRefresh();
  // Every month of the dashboard and the list of bills.
  const savedToWallet = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: orpc.wallet.key() });
    toast.success(message);
  };
  const failed = (error: unknown, context: Record<string, string>, message: string) => {
    captureException(error, context);
    toast.error(message);
  };

  const entry = useMutation({
    mutationFn: async (payload: EntryPayload) => unwrap(await api.wallet.createEntry(payload)),
    onSuccess: () => savedToWallet(t("entryAdded")),
    onError: (error) => failed(error, { source: "wallet:createEntry" }, t("entryAddFailed")),
  });

  const bill = useMutation({
    mutationFn: async (payload: BillPayload) => unwrap(await api.wallet.createBill(payload)),
    onSuccess: () => savedToWallet(t("billCreated")),
    onError: (error) => failed(error, { source: "wallet:createBill" }, t("billFailed")),
  });

  const recurring = useMutation({
    mutationFn: async ({ groupId, config }: { groupId: string; config: RecurringPayload }) =>
      unwrap(await api.recurring.createRecurringConfig({ groupId, ...config })),
    onSuccess: () => {
      track("recurring_config_created");
      void queryClient.invalidateQueries({ queryKey: recurringKeys.all });
      // My share of it shows on the wallet's recurring tab.
      void queryClient.invalidateQueries({ queryKey: orpc.wallet.key() });
      void refreshGroup();
      toast.success(t("recurringCreated"));
    },
    onError: (error, { groupId }) =>
      failed(error, { source: "create_recurring_config", groupId }, t("recurringFailed")),
  });

  return { entry, bill, recurring };
}
