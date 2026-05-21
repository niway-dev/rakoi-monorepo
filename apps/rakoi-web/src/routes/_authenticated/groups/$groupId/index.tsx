import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton, Badge, Drawer, DrawerContent } from "@rakoi/web-ui";
import { ArrowLeft, Lock, Pin, PinOff, Plus, SearchX, Settings, Users } from "lucide-react";
import { useState, lazy, Suspense } from "react";
import { useTranslations } from "@rakoi/i18n";
import { useQuery } from "@tanstack/react-query";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { formatAmount } from "@/lib/format";
import { InviteCard } from "@/components/invite-card";
import { ActionsTiles } from "@/components/actions-tiles";
import { ShareSummaryModal } from "@/components/share-summary-modal";
import { GroupSettingsDrawer } from "@/components/groups/group-settings-drawer";
import { GroupDeleteModal, type GroupDeleteStats } from "@/components/groups/group-delete-modal";
import { usePinGroup } from "@/hooks/use-pin-group";

const MembersDrawer = lazy(() =>
  import("@/components/members-drawer").then((m) => ({
    default: m.MembersDrawer,
  })),
);

import {
  SettlementsSection,
  settlementsBalancesQueryOptions,
} from "@/components/settlements/settlements-section";
import { ExpensesMatrix } from "@/components/expenses-matrix";

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
      context.queryClient.ensureQueryData(settlementsBalancesQueryOptions(params.groupId)),
    ]),
  component: GroupDetailPage,
  pendingComponent: LoadingSkeleton,
  pendingMs: 0,
});

function GroupDetailPage() {
  const t = useTranslations("groups");
  const { groupId } = Route.useParams();
  const { data: response, isPending, error } = useGroupDetail(groupId);
  const { data: balancesResponse } = useQuery(settlementsBalancesQueryOptions(groupId));
  const [showMembers, setShowMembers] = useState(false);
  const [showShareSummary, setShowShareSummary] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Compute isAdmin before early returns so we can use it in the hook
  const isAdmin = response?.data
    ? response.data.members.find((m) => m.id === response.data!.currentMemberId)?.role === "admin"
    : false;

  if (isPending) return <LoadingSkeleton />;
  if (error || !response?.data) {
    return <GroupLoadError code={response?.error?.code} />;
  }

  const { group, members, currentMemberId } = response.data;
  const expenses = balancesResponse?.data?.expenses ?? [];

  const deleteStats: GroupDeleteStats = {
    memberCount: group.memberCount,
    expenseCount: group.expenseCount,
    totalExpenses: group.totalExpenses,
    currencyCode: group.currencyCode,
    pendingSettlementCount:
      balancesResponse?.data?.simplifiedDebts?.filter((d) => d.amount > 0).length ?? 0,
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Link to="/groups">
            <Button variant="ghost" size="icon-sm">
              <ArrowLeft />
            </Button>
          </Link>
          <h1 className="font-display font-bold text-xl text-fg tracking-tight">
            <span className="text-fg-muted font-normal">{t("groupLabel")}:</span> {group.name}
          </h1>
          <Badge className="ml-1">
            <Users className="mr-1" />
            {group.memberCount}
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <PinButtonInline groupId={groupId} pinnedAt={group.userPinnedAt} />
          {isAdmin && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowSettings(true)}
              aria-label={t("settings")}
            >
              <Settings className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Summary Card */}
      <div
        className="rounded-xl border border-accent/30 bg-surface px-5 py-4 mb-4"
        style={{ boxShadow: "0 0 28px oklch(0.80 0.13 212 / 6%)" }}
      >
        <div className="flex items-stretch gap-5">
          <div className="flex-1">
            <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold mb-1">
              {t("totalSpent")}
            </p>
            <p className="font-display font-extrabold text-3xl text-gold-400 tracking-tight">
              {formatAmount(group.totalExpenses, group.currencyCode)}
            </p>
            <p className="text-[10px] text-fg-muted mt-0.5">
              {group.expenseCount} {group.expenseCount !== 1 ? t("expenses") : t("expense")}
            </p>
          </div>
          <div className="w-px bg-border self-stretch" />
          <div className="flex-1">
            <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold mb-1">
              {t("yourPart")}
            </p>
            <CompactBalanceDisplay balance={group.userBalance} currencyCode={group.currencyCode} />
          </div>
        </div>
      </div>

      {/* Primary CTA */}
      <div className="mb-4">
        <Link to="/groups/$groupId/expenses/new" params={{ groupId }} className="no-underline">
          <Button variant="secondary" className="w-full" data-testid="add-expense">
            <Plus />
            {t("addExpense")}
          </Button>
        </Link>
      </div>

      {/* Quick actions + Invite */}
      <section className="space-y-3 mb-6">
        <ActionsTiles
          groupId={groupId}
          onShareSummary={() => setShowShareSummary(true)}
          onMembers={() => setShowMembers(true)}
        />
        <InviteCard inviteCode={group.inviteCode ?? null} groupName={group.name} />
      </section>

      <div className="flex flex-col gap-6 mb-6">
        <ExpensesMatrix
          groupId={groupId}
          expenses={expenses}
          members={members}
          currentMemberId={currentMemberId}
          currencyCode={group.currencyCode}
        />
        <SettlementsSection
          groupId={groupId}
          currentMemberId={currentMemberId}
          currencyCode={group.currencyCode}
        />
      </div>

      {/* Members Drawer */}
      <Drawer open={showMembers} onOpenChange={setShowMembers} direction="right">
        <DrawerContent>
          <Suspense fallback={<MembersDrawerSkeleton />}>
            {showMembers && (
              <MembersDrawer
                members={members}
                currencyCode={group.currencyCode}
                currentMemberId={currentMemberId}
                groupId={group.id}
                groupName={group.name}
                isAdmin={isAdmin}
                onClose={() => setShowMembers(false)}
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

      {/* FAB — Add Expense */}
      <Link
        to="/groups/$groupId/expenses/new"
        params={{ groupId }}
        className="fixed bottom-6 right-6 z-40 no-underline"
      >
        <Button
          size="icon"
          className="h-14 w-14 rounded-full shadow-lg bg-accent text-bg hover:bg-accent/90"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </Link>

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
    </div>
  );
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

function CompactBalanceDisplay({
  balance,
  currencyCode,
}: {
  balance: number;
  currencyCode: string;
}) {
  const t = useTranslations("groups");
  if (balance === 0) {
    return (
      <p className="font-display font-extrabold text-3xl text-fg-muted tracking-tight">
        {t("settled")}
      </p>
    );
  }
  if (balance > 0) {
    return (
      <div>
        <p className="font-display font-extrabold text-3xl text-positive tracking-tight">
          +{formatAmount(balance, currencyCode)}
        </p>
        <p className="text-[10px] text-positive">{t("youAreOwed")}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="font-display font-extrabold text-3xl text-negative tracking-tight">
        −{formatAmount(Math.abs(balance), currencyCode)}
      </p>
      <p className="text-[10px] text-negative">{t("youOwe")}</p>
    </div>
  );
}

function PinButtonInline({ groupId, pinnedAt }: { groupId: string; pinnedAt: string | null }) {
  const t = useTranslations("groups");
  const pinGroup = usePinGroup();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={() => pinGroup.mutate(groupId)}
      aria-label={pinnedAt ? t("unpin") : t("pin")}
      title={pinnedAt ? t("unpin") : t("pin")}
    >
      {pinnedAt ? <PinOff className="size-4 text-yellow-400" /> : <Pin className="size-4" />}
    </Button>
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
