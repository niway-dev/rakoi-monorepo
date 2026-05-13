import { useTranslations } from "@rakoi/i18n";
import { Users } from "lucide-react";

export function GroupsPreviewEmptyState() {
  const t = useTranslations("groups");
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-8 py-16">
      <div className="size-12 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center mb-4">
        <Users className="size-5 text-accent" />
      </div>
      <h2 className="font-bold text-base text-fg mb-1">{t("previewEmpty.title")}</h2>
      <p className="text-fg-muted text-xs max-w-xs">{t("previewEmpty.desc")}</p>
    </div>
  );
}
