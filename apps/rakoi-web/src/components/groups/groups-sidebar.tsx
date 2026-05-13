import { useMemo } from "react";
import { useTranslations } from "@rakoi/i18n";
import type { GroupsListRowGroup } from "./groups-list-row";
import { GroupsListRow } from "./groups-list-row";
import { GroupsBadgeFilters } from "./groups-badge-filters";
import { GroupsSidebarHeader } from "./groups-sidebar-header";
import { GroupsSearch } from "./groups-search";
import { useGroupsShell } from "./use-groups-shell";
import {
  FIXED_BADGES,
  computeDynamicBadges,
  applyBadgeFilter,
  sortWithPinnedFirst,
  type BadgeFilter,
} from "@/lib/groups/groups-badge-filters";

export type GroupsSidebarProps = {
  groups: readonly GroupsListRowGroup[];
  filter: BadgeFilter;
  onFilterChange: (next: BadgeFilter) => void;
  search: string;
  onSearchChange: (next: string) => void;
  selectedId: string | null;
  onSelectGroup: (id: string) => void;
};

export function GroupsSidebar({
  groups,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  selectedId,
  onSelectGroup,
}: GroupsSidebarProps) {
  const t = useTranslations("groups");
  const { isMobile, close } = useGroupsShell();

  const categoryBadges = useMemo(() => computeDynamicBadges(groups), [groups]);

  const visible = useMemo(() => {
    const filtered = applyBadgeFilter(groups, filter, search);
    return sortWithPinnedFirst(filtered);
  }, [groups, filter, search]);

  const handleSelect = (id: string) => {
    onSelectGroup(id);
    if (isMobile) close();
  };

  return (
    <div className="flex flex-col h-full bg-bg overflow-hidden">
      <GroupsSidebarHeader totalGroups={groups.length} />

      <div className="px-3 pt-2.5 pb-2 border-b border-border space-y-2">
        <GroupsBadgeFilters
          fixedBadges={FIXED_BADGES}
          categoryBadges={categoryBadges}
          active={filter}
          onChange={onFilterChange}
        />
        <GroupsSearch value={search} onChange={onSearchChange} />
      </div>

      <div className="flex-1 overflow-y-auto py-1.5 pb-4">
        {visible.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-fg-muted">
            {t("noSearchResults")}
          </p>
        ) : (
          visible.map((g) => (
            <GroupsListRow
              key={g.id}
              group={g}
              selected={g.id === selectedId}
              onSelect={handleSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}
