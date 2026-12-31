import { useTranslations } from "@rakoi/i18n";
import { Button } from "@rakoi/web-ui";
import { Settings, Share2 } from "lucide-react";
import { InviteCard } from "@/components/invite-card";
import { MembersDrawer, type MembersDrawerProps } from "@/components/members-drawer";

export type GroupPeoplePanelProps = MembersDrawerProps & {
  inviteCode: string | null;
  isAdmin: boolean;
  onShareSummary: () => void;
  onSettings: () => void;
};

/**
 * What "People & settings" opens until it is rebuilt: the members drawer, with
 * the invite link, the share summary and the settings that used to sit on the
 * group screen. Still on the legacy library, like the drawer it extends.
 */
export function GroupPeoplePanel({
  inviteCode,
  onShareSummary,
  onSettings,
  ...drawer
}: GroupPeoplePanelProps) {
  const t = useTranslations("members");
  const tGroups = useTranslations("groups");

  return (
    <div className="h-full overflow-y-auto" data-testid="people-panel">
      <MembersDrawer {...drawer} />
      <div className="px-5 pb-6 space-y-3">
        <InviteCard inviteCode={inviteCode} groupName={drawer.groupName} />
        <Button variant="outline" className="w-full" onClick={onShareSummary}>
          <Share2 />
          {t("actionsTiles.shareSummary")}
        </Button>
        {drawer.isAdmin && (
          <Button variant="outline" className="w-full" onClick={onSettings}>
            <Settings />
            {tGroups("settings")}
          </Button>
        )}
      </div>
    </div>
  );
}
