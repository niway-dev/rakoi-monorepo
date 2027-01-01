import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { toast } from "@rakoi/web-ui/v2";
import { captureException } from "@/lib/analytics";
import { orpc } from "@/lib/api-client";
import type { WalletMonthKey } from "./keys";

/** The changes the month screen makes, each saying how it went. */
export function useWalletActions() {
  const t = useTranslations("walletMonth");
  const queryClient = useQueryClient();

  const report = (action: string, done: WalletMonthKey, failed: WalletMonthKey) => ({
    onSuccess: async () => {
      toast.success(t(done));
      await queryClient.invalidateQueries({ queryKey: orpc.wallet.key() });
    },
    onError: (error: Error) => {
      captureException(error, { source: `wallet:${action}` });
      toast.error(t(failed));
    },
  });

  return {
    pay: useMutation(
      orpc.wallet.confirmEntry.mutationOptions(
        report("confirmEntry", "markedPaid", "markPaidFailed"),
      ),
    ),
    skip: useMutation(
      orpc.wallet.skipEntry.mutationOptions(report("skipEntry", "billSkipped", "skipFailed")),
    ),
    unskip: useMutation(
      orpc.wallet.unskipEntry.mutationOptions(report("unskipEntry", "skipUndone", "undoFailed")),
    ),
    unpay: useMutation(
      orpc.wallet.unconfirmBillEntry.mutationOptions(
        report("unconfirmBillEntry", "paymentUndone", "undoFailed"),
      ),
    ),
    // The same call takes back money that came in, where no payment was made.
    unreceive: useMutation(
      orpc.wallet.unconfirmBillEntry.mutationOptions(
        report("unconfirmBillEntry", "notReceived", "undoFailed"),
      ),
    ),
    changeAmount: useMutation(
      orpc.wallet.updateBillEntryOverride.mutationOptions(
        report("updateBillEntryOverride", "amountSaved", "amountFailed"),
      ),
    ),
    sync: useMutation(
      orpc.wallet.syncEntry.mutationOptions(report("syncEntry", "synced", "syncFailed")),
    ),
    remove: useMutation(
      orpc.wallet.deleteEntry.mutationOptions(report("deleteEntry", "deleted", "deleteFailed")),
    ),
  };
}

export type WalletActions = ReturnType<typeof useWalletActions>;
