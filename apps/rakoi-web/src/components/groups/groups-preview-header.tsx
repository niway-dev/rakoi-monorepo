import { ArrowRight, ChevronLeft, Pin, PinOff, Settings } from "lucide-react";
import { Button } from "@rakoi/web-ui";
import { useTranslations } from "@rakoi/i18n";
import { formatAmount } from "@/lib/format";
import { getCategoryIcon } from "@/lib/groups/group-category";
import { usePinGroup } from "@/hooks/use-pin-group";

export type GroupsPreviewHeaderGroup = {
  id: string;
  name: string;
  category: string;
  memberCount: number;
  expenseCount: number;
  totalExpenses: number;
  currencyCode: string;
  pinnedAt: string | null;
};

export type GroupsPreviewHeaderProps = {
  group: GroupsPreviewHeaderGroup;
  isAdmin: boolean;
  onOpen: (id: string) => void;
  onBack?: () => void;
  onOpenSettings?: () => void;
};

export function GroupsPreviewHeader({
  group,
  isAdmin,
  onOpen,
  onBack,
  onOpenSettings,
}: GroupsPreviewHeaderProps) {
  const t = useTranslations("groups");
  const icon = getCategoryIcon(group.category);
  const isPinned = !!group.pinnedAt;
  const pinGroup = usePinGroup();

  return (
    <div className="flex items-center gap-2.5 mb-4">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={t("previewHeader.backToGroups")}
          className="size-8 -ml-1 rounded-lg flex items-center justify-center text-fg-muted bg-transparent border-none cursor-pointer shrink-0 hover:bg-fg/8 transition-colors"
        >
          <ChevronLeft className="size-5" />
        </button>
      )}
      <div
        className={`size-12 rounded-xl flex items-center justify-center text-2xl shrink-0 ${icon.bg}`}
      >
        {icon.emoji}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xl font-bold tracking-tight">{group.name}</div>
        <div className="text-[11px] text-fg-muted mt-0.5">
          {t("previewHeader.stats", {
            members: String(group.memberCount),
            expenses: String(group.expenseCount),
            total: formatAmount(group.totalExpenses, group.currencyCode),
          })}
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => pinGroup.mutate(group.id)}
          aria-label={isPinned ? t("previewHeader.unpinGroup") : t("previewHeader.pinGroup")}
          title={isPinned ? t("previewHeader.unpinGroup") : t("previewHeader.pinGroup")}
        >
          {isPinned ? <PinOff className="size-4 text-yellow-400" /> : <Pin className="size-4" />}
        </Button>
        {isAdmin && onOpenSettings && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onOpenSettings}
            aria-label={t("previewHeader.groupSettings")}
            title={t("previewHeader.groupSettings")}
          >
            <Settings className="size-4" />
          </Button>
        )}
        <Button type="button" size="sm" onClick={() => onOpen(group.id)} className="rounded-full">
          {t("previewHeader.openGroup")} <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
