import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslations } from "@rakoi/i18n";
import { GroupsShell } from "@/components/groups/groups-shell";
import { GroupsSidebar } from "@/components/groups/groups-sidebar";
import { GroupsPreviewPane } from "@/components/groups/groups-preview-pane";
import { GroupsPreviewEmptyState } from "@/components/groups/groups-preview-empty-state";
import type { BadgeFilter } from "@/lib/groups/groups-badge-filters";
import { useGroups, groupsQueryOptions } from "@/hooks/use-groups";

export const Route = createFileRoute("/_authenticated/groups/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(groupsQueryOptions()),
  component: GroupsPage,
});

function GroupsPage() {
  const t = useTranslations("groups");
  const { data: groupsResponse, isPending, error } = useGroups();
  const groups = groupsResponse?.data ?? [];
  const navigate = useNavigate();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<BadgeFilter>("all");
  const [search, setSearch] = useState("");

  const visibleGroups = useMemo(() => groups.filter((g) => g.archivedAt === null), [groups]);

  const selected = useMemo(
    () => visibleGroups.find((g) => g.id === selectedId) ?? null,
    [visibleGroups, selectedId],
  );

  const handleOpenGroup = (id: string) => {
    navigate({ to: "/groups/$groupId", params: { groupId: id } });
  };

  if (isPending) {
    return <div className="p-8 text-fg-muted text-sm">{t("loadingGroups")}</div>;
  }
  if (error) {
    return <div className="p-8 text-negative text-sm">{t("failedToLoad")}</div>;
  }

  return (
    <GroupsShell
      sidebar={
        <GroupsSidebar
          groups={visibleGroups}
          filter={filter}
          onFilterChange={setFilter}
          search={search}
          onSearchChange={setSearch}
          selectedId={selectedId}
          onSelectGroup={setSelectedId}
        />
      }
      content={
        selected ? (
          <GroupsPreviewPane
            group={{
              id: selected.id,
              name: selected.name,
              category: selected.category,
              memberCount: selected.memberCount,
              expenseCount: selected.expenseCount,
              totalExpenses: selected.totalExpenses,
              currencyCode: selected.currencyCode,
              userBalance: selected.userBalance,
              pinnedAt: selected.pinnedAt,
            }}
            isAdmin={false}
            onOpenGroup={handleOpenGroup}
          />
        ) : (
          <GroupsPreviewEmptyState />
        )
      }
    />
  );
}
