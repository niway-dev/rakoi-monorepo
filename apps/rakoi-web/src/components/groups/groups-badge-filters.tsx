import { useTranslations } from "@rakoi/i18n";
import type { BadgeFilter, FixedBadge, CategoryBadge } from "@/lib/groups/groups-badge-filters";

const FIXED_BADGE_KEYS = {
  all: "filterAll",
  pinned: "filterPinned",
  owe: "filterYouOwe",
  owed: "filterOwedToYou",
} as const;

type Props = {
  fixedBadges: FixedBadge[];
  categoryBadges: CategoryBadge[];
  active: BadgeFilter;
  onChange: (filter: BadgeFilter) => void;
};

export function GroupsBadgeFilters({ fixedBadges, categoryBadges, active, onChange }: Props) {
  const t = useTranslations("groups");
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none flex-nowrap">
      {fixedBadges.map((badge) => (
        <BadgeButton
          key={badge.value}
          label={t(FIXED_BADGE_KEYS[badge.value])}
          value={badge.value}
          active={active === badge.value}
          onClick={onChange}
          variant={
            badge.value === "owe" ? "negative" : badge.value === "owed" ? "positive" : "default"
          }
        />
      ))}
      {categoryBadges.map((badge) => (
        <BadgeButton
          key={badge.value}
          label={`${badge.emoji} ${badge.label}`}
          value={badge.value}
          active={active === badge.value}
          onClick={onChange}
          variant="default"
        />
      ))}
    </div>
  );
}

type BadgeButtonProps = {
  label: string;
  value: BadgeFilter;
  active: boolean;
  onClick: (v: BadgeFilter) => void;
  variant: "default" | "negative" | "positive";
};

function BadgeButton({ label, value, active, onClick, variant }: BadgeButtonProps) {
  const base =
    "px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer border";
  const styles = {
    default: active
      ? "bg-fg text-bg border-fg"
      : "bg-transparent text-fg-muted border-border hover:border-fg/30 hover:text-fg",
    negative: active
      ? "bg-negative/20 text-negative border-negative/40"
      : "bg-transparent text-fg-muted border-border hover:text-negative hover:border-negative/30",
    positive: active
      ? "bg-positive/20 text-positive border-positive/40"
      : "bg-transparent text-fg-muted border-border hover:text-positive hover:border-positive/30",
  };
  return (
    <button
      type="button"
      className={`${base} ${styles[variant]}`}
      onClick={() => onClick(active ? "all" : value)}
    >
      {label}
    </button>
  );
}
