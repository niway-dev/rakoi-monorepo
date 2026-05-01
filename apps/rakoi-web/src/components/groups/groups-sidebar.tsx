import { useMemo } from "react";
import type { GroupsListRowGroup } from "./groups-list-row";
import { GroupsListRow } from "./groups-list-row";
import { GroupsSegment } from "./groups-segment";
import { GroupsSidebarHeader } from "./groups-sidebar-header";
import { GroupsSummaryTiles } from "./groups-summary-tiles";
import { GroupsSearch } from "./groups-search";
import { useGroupsShell } from "./use-groups-shell";
import { applyGroupsFilter, segmentGroups, type GroupsFilter } from "@/lib/groups/groups-segments";
import { computeGroupsSummary } from "@/lib/groups/groups-summary";

export type GroupsSidebarProps = {
  groups: readonly GroupsListRowGroup[];
  currencyCode: string;
  filter: GroupsFilter;
  onFilterChange: (next: GroupsFilter) => void;
  search: string;
  onSearchChange: (next: string) => void;
  selectedId: string | null;
  onSelectGroup: (id: string) => void;
};

export function GroupsSidebar({
  groups,
  currencyCode,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  selectedId,
  onSelectGroup,
}: GroupsSidebarProps) {
  const { isMobile, close } = useGroupsShell();
  const summary = useMemo(() => computeGroupsSummary(groups), [groups]);
  const filtered = useMemo(
    () => applyGroupsFilter(groups, filter, search),
    [groups, filter, search],
  );
  const segments = useMemo(() => segmentGroups(filtered), [filtered]);

  const handleSelect = (id: string) => {
    onSelectGroup(id);
    if (isMobile) close();
  };

  return (
    <div className="flex flex-col h-full bg-bg overflow-hidden">
      <GroupsSidebarHeader totalGroups={summary.totalGroups} />

      <div className="px-4 pt-3 pb-2 space-y-2.5 border-b border-border">
        <GroupsSummaryTiles
          summary={summary}
          filter={filter}
          onFilterChange={onFilterChange}
          currencyCode={currencyCode}
        />
        <GroupsSearch value={search} onChange={onSearchChange} />
      </div>

      {filter !== "all" && (
        <div
          className={[
            "px-4 py-2 text-[11px] flex items-center justify-between border-b border-border",
            filter === "owe" ? "bg-negative/[0.05]" : "bg-positive/[0.05]",
          ].join(" ")}
        >
          <span className="text-fg-muted">
            Showing{" "}
            <span
              className={
                filter === "owe" ? "text-negative font-semibold" : "text-positive font-semibold"
              }
            >
              {filter === "owe" ? "groups you owe in" : "groups that owe you"}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onFilterChange("all")}
            className="text-[11px] text-fg-muted underline cursor-pointer bg-transparent border-none"
          >
            Clear
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto py-1.5 pb-4">
        {segments.actionNeeded.length > 0 && (
          <GroupsSegment
            title="Action needed"
            count={segments.actionNeeded.length}
            accent="negative"
          >
            {segments.actionNeeded.map((g) => (
              <GroupsListRow
                key={g.id}
                group={g}
                selected={g.id === selectedId}
                onSelect={handleSelect}
              />
            ))}
          </GroupsSegment>
        )}
        {segments.theyOweYou.length > 0 && (
          <GroupsSegment title="They owe you" count={segments.theyOweYou.length} accent="positive">
            {segments.theyOweYou.map((g) => (
              <GroupsListRow
                key={g.id}
                group={g}
                selected={g.id === selectedId}
                onSelect={handleSelect}
              />
            ))}
          </GroupsSegment>
        )}
        {segments.settled.length > 0 && filter === "all" && (
          <GroupsSegment title="Settled up" count={segments.settled.length} accent="muted" muted>
            {segments.settled.map((g) => (
              <GroupsListRow
                key={g.id}
                group={g}
                selected={g.id === selectedId}
                onSelect={handleSelect}
              />
            ))}
          </GroupsSegment>
        )}
        {segments.actionNeeded.length === 0 &&
          segments.theyOweYou.length === 0 &&
          segments.settled.length === 0 && (
            <p className="px-4 py-8 text-center text-xs text-fg-muted">
              No groups match your search.
            </p>
          )}
      </div>
    </div>
  );
}
