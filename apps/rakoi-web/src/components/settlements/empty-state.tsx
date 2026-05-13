// apps/rakoi-web/src/components/settlements/empty-state.tsx
import { useTranslations } from "@rakoi/i18n";
import { Card, CardContent } from "@rakoi/web-ui";

export function EmptyState({ message }: { message?: string }) {
  const t = useTranslations("settlements");
  return (
    <Card>
      <CardContent className="p-8 text-center">
        <p className="text-fg-secondary text-sm">{message ?? t("allSettled")}</p>
      </CardContent>
    </Card>
  );
}
