import { Link } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";
import { Card, CardContent } from "@rakoi/web-ui";
import { Share2, Repeat, Users } from "lucide-react";

type Props = {
  groupId: string;
  onShareSummary: () => void;
  onMembers: () => void;
};

function TileContent({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <CardContent className="p-4 md:px-4 md:py-3 flex flex-col md:flex-row items-center justify-center md:justify-start gap-2.5 h-full">
      <div className="p-2 rounded-lg bg-accent-muted shrink-0">{icon}</div>
      <span className="text-xs font-medium text-fg text-center md:text-left leading-tight">
        {label}
      </span>
    </CardContent>
  );
}

export function ActionsTiles({ groupId, onShareSummary, onMembers }: Props) {
  const t = useTranslations("members");
  return (
    <div className="grid grid-cols-3 gap-2 items-stretch">
      <button
        type="button"
        onClick={onShareSummary}
        className="block h-full"
        aria-label={t("actionsTiles.shareSummary")}
      >
        <Card className="hover:bg-surface-raised transition-colors h-full">
          <TileContent
            icon={<Share2 className="size-5 text-accent" />}
            label={t("actionsTiles.shareSummary")}
          />
        </Card>
      </button>

      <Link
        to="/groups/$groupId/recurring"
        params={{ groupId }}
        aria-label={t("actionsTiles.recurring")}
        className="block h-full"
      >
        <Card className="hover:bg-surface-raised transition-colors h-full">
          <TileContent
            icon={<Repeat className="size-5 text-accent" />}
            label={t("actionsTiles.recurring")}
          />
        </Card>
      </Link>

      <button
        type="button"
        onClick={onMembers}
        data-testid="open-members"
        className="block h-full"
        aria-label={t("actionsTiles.members")}
      >
        <Card className="hover:bg-surface-raised transition-colors h-full">
          <TileContent
            icon={<Users className="size-5 text-accent" />}
            label={t("actionsTiles.members")}
          />
        </Card>
      </button>
    </div>
  );
}
