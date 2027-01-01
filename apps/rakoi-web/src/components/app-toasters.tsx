import { useTranslations } from "@rakoi/i18n";
import { Toaster } from "@rakoi/web-ui";

export function AppToasters() {
  const t = useTranslations("publicPages");
  const tCommon = useTranslations("common");

  return <Toaster richColors label={t("notifications")} closeLabel={tCommon("close")} />;
}
