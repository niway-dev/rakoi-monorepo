import { useTranslations } from "@rakoi/i18n";
import { Toaster as LegacyToaster } from "@rakoi/web-ui";
import { Toaster } from "@rakoi/web-ui/v2";

/**
 * One toaster per component library while both are in use: screens on the old
 * components call sonner, screens on the new ones call `toast` from v2.
 */
export function AppToasters() {
  const t = useTranslations("publicPages");
  const tCommon = useTranslations("common");

  return (
    <>
      <LegacyToaster richColors />
      <Toaster richColors label={t("notifications")} closeLabel={tCommon("close")} />
    </>
  );
}
