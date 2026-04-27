import { Link } from "@tanstack/react-router";
import { Card, CardContent } from "@rakoi/web-ui";
import { Share2, Repeat, Users } from "lucide-react";

type Props = {
  groupId: string;
  onShareSummary: () => void;
  onMembers: () => void;
};

export function ActionsTiles({ groupId, onShareSummary, onMembers }: Props) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <button
        type="button"
        onClick={onShareSummary}
        className="text-left"
        aria-label="Compartir resumen"
      >
        <Card className="hover:bg-surface-raised transition-colors">
          <CardContent className="p-3 flex flex-col items-start gap-1">
            <Share2 className="size-4 text-fg-muted" />
            <span className="text-xs font-medium text-fg">Compartir resumen</span>
          </CardContent>
        </Card>
      </button>

      <Link to="/groups/$groupId/recurring" params={{ groupId }} aria-label="Recurrentes">
        <Card className="hover:bg-surface-raised transition-colors">
          <CardContent className="p-3 flex flex-col items-start gap-1">
            <Repeat className="size-4 text-fg-muted" />
            <span className="text-xs font-medium text-fg">Recurrentes</span>
          </CardContent>
        </Card>
      </Link>

      <button type="button" onClick={onMembers} className="text-left" aria-label="Miembros">
        <Card className="hover:bg-surface-raised transition-colors">
          <CardContent className="p-3 flex flex-col items-start gap-1">
            <Users className="size-4 text-fg-muted" />
            <span className="text-xs font-medium text-fg">Miembros</span>
          </CardContent>
        </Card>
      </button>
    </div>
  );
}
