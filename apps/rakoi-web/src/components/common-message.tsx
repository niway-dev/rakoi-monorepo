import { useTranslations } from "@rakoi/i18n";

/**
 * A shared message for code outside React, such as the query cache. It is drawn
 * inside the toaster, so it follows the language on screen.
 */
export function CommonMessage({ name }: { name: "error" | "retry" }) {
  const t = useTranslations("common");
  return <>{t(name)}</>;
}
