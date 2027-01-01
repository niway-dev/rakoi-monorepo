import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { toast } from "@rakoi/web-ui/v2";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { errorKey } from "./error-key";

/** Says a payment reported to me did arrive. It cannot be taken back. */
export function useConfirmPayment(groupId: string, paymentId: string) {
  const t = useTranslations("settleUp");
  const refresh = useGroupRefresh();

  return useMutation({
    mutationFn: async () => {
      const result = await api.payments.confirmPayment({ paymentId });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => {
      track("payment_confirmed");
      toast.success(t("confirmed"));
    },
    onError: (error: Error) => {
      captureException(error, { source: "confirm_payment", groupId });
      toast.error(t(errorKey(error, "confirmFailed")));
    },
    onSettled: refresh,
  });
}
