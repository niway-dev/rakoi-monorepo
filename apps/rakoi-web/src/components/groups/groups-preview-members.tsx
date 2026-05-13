import { useTranslations } from "@rakoi/i18n";
import { getMemberColor } from "@/lib/member-color";
import { formatNet } from "@/lib/format";

export type PreviewMember = {
  memberId: string;
  displayName: string;
  balance: number;
  isOffline: boolean;
};

export type GroupsPreviewMembersProps = {
  members: readonly PreviewMember[] | null;
  currentMemberId: string | null;
  currencyCode: string;
  loading?: boolean;
};

export function GroupsPreviewMembers({
  members,
  currentMemberId,
  currencyCode,
  loading,
}: GroupsPreviewMembersProps) {
  const t = useTranslations("groups");
  const tCommon = useTranslations("common");
  return (
    <div className="bg-surface border border-border rounded-xl px-3.5 py-3">
      <div className="text-[9px] font-mono text-fg-muted tracking-wider uppercase mb-2.5">
        {t("members")}
      </div>
      {loading || !members ? (
        <div data-testid="members-loading" className="flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <div className="size-5 rounded-full bg-fg/10 animate-pulse shrink-0" />
              <div
                className="h-3 rounded-full bg-fg/10 animate-pulse flex-1"
                style={{ maxWidth: `${55 + (i % 3) * 15}%` }}
              />
              <div className="h-3 w-12 rounded-full bg-fg/10 animate-pulse shrink-0" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {members.map((m) => {
            const isYou = m.memberId === currentMemberId;
            const color = getMemberColor(m.memberId);
            const initials = getInitials(m.displayName);
            return (
              <div key={m.memberId} className="flex items-center gap-2.5">
                <span
                  className={[
                    "size-5 rounded-full flex items-center justify-center text-[10px] font-bold",
                    color.tw.bg,
                    color.tw.text,
                  ].join(" ")}
                  aria-hidden
                >
                  {initials}
                </span>
                <span className={`text-xs flex-1 ${isYou ? "font-semibold" : ""}`}>
                  {isYou ? tCommon("you") : m.displayName}
                </span>
                <span
                  className={[
                    "text-[11px] font-mono tabular-nums font-bold",
                    m.balance > 0
                      ? "text-positive"
                      : m.balance < 0
                        ? "text-negative"
                        : "text-fg-muted",
                  ].join(" ")}
                >
                  {formatNet(m.balance, currencyCode)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}
