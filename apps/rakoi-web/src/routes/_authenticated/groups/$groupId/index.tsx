import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton, Drawer, DrawerContent } from "@rakoi/web-ui";
import { ArrowLeft, Lock, SearchX } from "lucide-react";
import { useState, lazy, Suspense } from "react";
import { useTranslations } from "@rakoi/i18n";
import { useQuery } from "@tanstack/react-query";
import type { BalancesData } from "@rakoi/api-contract";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { groupBalancesQueryOptions } from "@/hooks/use-group-balances";
import { recurringQueryOptions } from "@/hooks/use-recurring-configs";
import { GroupScreen } from "@/components/v2/group/group-screen";
import { ShareSummaryModal } from "@/components/share-summary-modal";
import { GroupSettingsDrawer } from "@/components/groups/group-settings-drawer";
import { GroupDeleteModal, type GroupDeleteStats } from "@/components/groups/group-delete-modal";
import { buildSettleUp } from "@/components/v2/group/settle-up/settle-model";

const GroupPeoplePanel = lazy(() =>
  import("@/components/group-people-panel").then((m) => ({
    default: m.GroupPeoplePanel,
  })),
);

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  // How the expenses are shown: "My share" unless the URL says otherwise.
  validateSearch: (search: Record<string, unknown>): { view?: "person" } =>
    search.view === "person" ? { view: "person" } : {},
  loader: ({ context, params }) => {
    // Never rejects: its section reports its own failure.
    const recurring = context.queryClient.prefetchQuery(recurringQueryOptions(params.groupId));
    return Promise.all([
      context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
      context.queryClient.ensureQueryData(groupBalancesQueryOptions(params.groupId)),
      // A navigation in the browser does not wait for it. The server render
      // does: otherwise it draws the skeleton while the data can reach the
      // browser before hydration, and React then reports a mismatch (seen in
      // about one production load in twenty).
      typeof window === "undefined" ? recurring : undefined,
    ]);
  },
  component: GroupDetailPage,
  pendingComponent: LoadingSkeleton,
  pendingMs: 0,
});

function GroupDetailPage() {
  const { groupId } = Route.useParams();
  const { data: response, isPending, error } = useGroupDetail(groupId);
  const { data: balancesResponse } = useQuery(groupBalancesQueryOptions(groupId));
  const [showMembers, setShowMembers] = useState(false);
  const [showShareSummary, setShowShareSummary] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  if (isPending) return <LoadingSkeleton />;
  if (error || !response?.data) {
    return <GroupLoadError code={response?.error?.code} />;
  }

  const { group, members, currentMemberId } = response.data;
  const isAdmin = members.find((m) => m.id === currentMemberId)?.role === "admin";

  const deleteStats: GroupDeleteStats = {
    memberCount: group.memberCount,
    expenseCount: group.expenseCount,
    totalExpenses: group.totalExpenses,
    currencyCode: group.currencyCode,
    pendingSettlementCount: pendingCount(balancesResponse?.data, currentMemberId, group),
  };

  return (
    <>
      {/* The key resets what the screen remembers when moving to another group. */}
      <GroupScreen key={groupId} detail={response.data} onOpenPeople={() => setShowMembers(true)} />

      {/* Members Drawer */}
      <Drawer open={showMembers} onOpenChange={setShowMembers} direction="right">
        <DrawerContent>
          <Suspense fallback={<MembersDrawerSkeleton />}>
            {showMembers && (
              <GroupPeoplePanel
                members={members}
                currencyCode={group.currencyCode}
                currentMemberId={currentMemberId}
                groupId={group.id}
                groupName={group.name}
                inviteCode={group.inviteCode ?? null}
                isAdmin={isAdmin}
                onClose={() => setShowMembers(false)}
                onShareSummary={() => {
                  setShowMembers(false);
                  setShowShareSummary(true);
                }}
                onSettings={() => {
                  setShowMembers(false);
                  setShowSettings(true);
                }}
              />
            )}
          </Suspense>
        </DrawerContent>
      </Drawer>

      <ShareSummaryModal
        groupId={groupId}
        groupName={group.name}
        isAdmin={isAdmin}
        open={showShareSummary}
        onOpenChange={setShowShareSummary}
      />

      {isAdmin && (
        <GroupSettingsDrawer
          open={showSettings}
          onOpenChange={setShowSettings}
          groupId={groupId}
          initialName={group.name}
          initialCategory={group.category}
          onDeleteRequest={() => {
            setShowSettings(false);
            setShowDeleteConfirm(true);
          }}
        />
      )}
      {isAdmin && (
        <GroupDeleteModal
          open={showDeleteConfirm}
          onOpenChange={setShowDeleteConfirm}
          groupId={groupId}
          groupName={group.name}
          stats={deleteStats}
        />
      )}
    </>
  );
}

/** One per debt and currency. */
function pendingCount(
  balances: BalancesData | null | undefined,
  currentMemberId: string,
  group: { currencyCode: string },
) {
  if (!balances) return 0;
  const { debts } = buildSettleUp(balances, {
    currentMemberId,
    groupCurrency: group.currencyCode,
  });
  // Unable to tell currencies apart, the legacy list still says something is owed.
  return (debts ?? balances.simplifiedDebts).length;
}

// --- Drawer Skeletons ---

function MembersDrawerSkeleton() {
  return (
    <div className="p-5">
      <Skeleton className="h-3 w-16 mb-4" />
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="flex-1 space-y-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-2.5 w-32" />
            </div>
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
      <hr className="border-border my-4" />
      <Skeleton className="h-3 w-20 mb-3" />
      <div className="flex gap-2">
        <Skeleton className="h-8 flex-1 rounded-lg" />
        <Skeleton className="h-8 w-16 rounded-lg" />
      </div>
      <hr className="border-border my-4" />
      <Skeleton className="h-3 w-12 mb-3" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <hr className="border-border my-4" />
      <Skeleton className="h-3 w-24 mb-3" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg mt-2" />
    </div>
  );
}

// --- Shared Small Components ---

function GroupLoadError({ code }: { code: string | undefined }) {
  const t = useTranslations("groups");
  const variant =
    code === "FORBIDDEN"
      ? {
          icon: <Lock className="h-6 w-6 text-fg-muted" />,
          title: t("private"),
          body: t("privateDesc"),
        }
      : code === "NOT_FOUND"
        ? {
            icon: <SearchX className="h-6 w-6 text-fg-muted" />,
            title: t("notFound"),
            body: t("notFoundDesc"),
          }
        : {
            icon: <SearchX className="h-6 w-6 text-fg-muted" />,
            title: t("loadError"),
            body: t("loadErrorDesc"),
          };

  return (
    <div className="container mx-auto px-4 py-16 max-w-md" data-testid="group-load-error">
      <Card>
        <CardContent className="p-8 flex flex-col items-center text-center gap-3">
          <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
            {variant.icon}
          </div>
          <h1 className="font-display font-bold text-lg text-fg">{variant.title}</h1>
          <p className="text-sm text-fg-muted">{variant.body}</p>
          <Link to="/groups" className="no-underline mt-2">
            <Button variant="outline" size="sm">
              <ArrowLeft />
              {t("backToGroups")}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl space-y-4">
      <Skeleton className="h-10 w-1/3" />
      <div className="grid grid-cols-2 gap-2.5">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
      <Skeleton className="h-16" />
      <div className="space-y-2.5">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-10 w-1/2" />
    </div>
  );
}
