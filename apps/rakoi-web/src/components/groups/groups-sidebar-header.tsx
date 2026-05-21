import { Plus, UserPlus } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { CreateGroupDialog } from "./create-group-dialog";
import { JoinGroupDialog } from "./join-group-dialog";

export type GroupsSidebarHeaderProps = {
  totalGroups: number;
};

export function GroupsSidebarHeader({ totalGroups }: GroupsSidebarHeaderProps) {
  const t = useTranslations("groups");
  return (
    <div className="px-4 pt-4 pb-3 border-b border-border space-y-3">
      <div>
        <div className="text-base font-bold tracking-tight">{t("sidebarHeader.myGroups")}</div>
        <div className="text-[11px] text-fg-muted mt-0.5">
          {t("sidebarHeader.active", { count: String(totalGroups) })}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <CreateGroupDialog
          trigger={
            <button
              type="button"
              data-testid="create-group-trigger"
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-accent/40 bg-gradient-to-br from-accent/15 to-accent/5 text-left cursor-pointer text-fg w-full"
            >
              <span className="size-7 rounded-md bg-accent text-fg-inverse flex items-center justify-center shrink-0">
                <Plus className="size-4" strokeWidth={2.4} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-bold text-accent leading-tight">
                  {t("sidebarHeader.startNew")}
                </span>
                <span className="block text-[10.5px] text-fg-muted mt-0.5 truncate">
                  {t("sidebarHeader.startSubtitle")}
                </span>
              </span>
            </button>
          }
        />
        <JoinGroupDialog
          trigger={
            <button
              type="button"
              title={t("sidebarHeader.joinTitle")}
              className="flex flex-col items-center justify-center gap-0.5 px-3 rounded-lg border border-border text-fg-muted cursor-pointer min-w-14"
            >
              <UserPlus className="size-3.5" />
              <span className="text-[10px]">{t("sidebarHeader.join")}</span>
            </button>
          }
        />
      </div>
    </div>
  );
}
