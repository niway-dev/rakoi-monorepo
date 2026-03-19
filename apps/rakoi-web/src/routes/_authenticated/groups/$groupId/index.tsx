import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton, Badge, Avatar, AvatarFallback } from "@rakoi/web-ui";
import { ArrowLeft, Plus, BarChart3, Repeat, Lock, Settings, Users } from "lucide-react";
import { useState, lazy, Suspense } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { SETTLEMENT_STATUSES, PAYMENT_STATUSES } from "@rakoi/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { getGroupBalances } from "@/server-functions/get-group-balances";
import { SettlementCard } from "@/components/settlement-card";
import { formatAmount } from "@/lib/format";

const MembersDrawer = lazy(() =>
  import("@/components/members-drawer").then((m) => ({ default: m.MembersDrawer })),
);
const DetailsDrawer = lazy(() =>
  import("@/components/details-drawer").then((m) => ({ default: m.DetailsDrawer })),
);
import { PendingPaymentCard } from "@/components/pending-payment-card";

import { AccumulatedDebtsSection } from "@/components/accumulated-debts";
import { getPendingJoinRequests } from "@/server-functions/join-request";

const balancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["group-balances", groupId],
    queryFn: () => getGroupBalances({ data: { groupId } }),
  });

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
      context.queryClient.ensureQueryData(balancesQueryOptions(params.groupId)),
    ]),
  component: GroupDetailPage,
  pendingComponent: LoadingSkeleton,
  pendingMs: 0,
});

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

function GroupDetailPage() {
  const { groupId } = Route.useParams();
  const { data: response, isPending, error } = useGroupDetail(groupId);
  const { data: balancesResponse } = useQuery(balancesQueryOptions(groupId));
  const [showMembers, setShowMembers] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  // Compute isAdmin before early returns so we can use it in the hook
  const isAdmin = response?.data
    ? response.data.members.find((m) => m.id === response.data!.currentMemberId)?.role === "admin"
    : false;

  const { data: pendingResponse } = useQuery({
    queryKey: ["pending-join-requests", groupId],
    queryFn: () => getPendingJoinRequests({ data: { groupId } }),
    enabled: isAdmin,
  });
  const pendingCount = pendingResponse?.data?.length ?? 0;

  if (isPending) return <LoadingSkeleton />;
  if (error || !response?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative">Failed to load group</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { group, members, recentExpenses, currentMemberId } = response.data;
  const simplifiedDebts = balancesResponse?.data?.simplifiedDebts ?? [];
  const settlements = balancesResponse?.data?.settlements ?? [];
  const expenses = balancesResponse?.data?.expenses ?? [];
  const memberBreakdown = balancesResponse?.data?.memberBreakdown ?? [];
  const totalExpenses = balancesResponse?.data?.totalExpenses ?? 0;
  const isOpenGroup = group.privacyMode === "open";

  // Build a map of settlement records by debtor→creditor for enriching simplified debts
  const settlementMap = new Map<string, typeof settlements>();
  for (const s of settlements) {
    const key = `${s.debtorId}→${s.creditorId}`;
    const existing = settlementMap.get(key) ?? [];
    existing.push(s);
    settlementMap.set(key, existing);
  }

  // Enrich simplified debts with matching settlement data (payments, status, progress)
  const enrichedDebts = simplifiedDebts.map((debt) => {
    const key = `${debt.fromMemberId}→${debt.toMemberId}`;
    const matchingSettlements = settlementMap.get(key) ?? [];
    const payments = matchingSettlements.flatMap((s) => s.payments);

    // Use settlement records as source of truth for paid amounts
    const totalSettlementOriginal = matchingSettlements.reduce(
      (sum, s) => sum + s.originalAmount,
      0,
    );
    const totalSettlementRemaining = matchingSettlements.reduce(
      (sum, s) => sum + s.remainingAmount,
      0,
    );
    const hasSettlements = matchingSettlements.length > 0;

    // Remaining = min of simplified debt and settlement remaining (both should agree, use the lower)
    const remainingAmount = hasSettlements
      ? Math.min(debt.amount, totalSettlementRemaining)
      : debt.amount;

    // Original = the raw expense-based debt (before any payments)
    // Use settlement originalAmount when available since it was set at creation time
    const originalAmount = hasSettlements ? totalSettlementOriginal : debt.amount;

    const paidAmount = originalAmount - remainingAmount;

    let status: string = SETTLEMENT_STATUSES.PENDING;
    if (remainingAmount === 0) {
      status = SETTLEMENT_STATUSES.SETTLED;
    } else if (paidAmount > 0) {
      status = SETTLEMENT_STATUSES.PARTIALLY_PAID;
    }

    return {
      id: matchingSettlements[0]?.id ?? `debt-${debt.fromMemberId}-${debt.toMemberId}`,
      debtorId: debt.fromMemberId,
      debtorName: debt.fromName,
      creditorId: debt.toMemberId,
      creditorName: debt.toName,
      originalAmount,
      remainingAmount,
      status,
      createdAt: matchingSettlements[0]?.createdAt ?? new Date(),
      payments,
    };
  });

  // Split into user's and others'
  const yourSettlements = enrichedDebts.filter(
    (s) =>
      (s.debtorId === currentMemberId || s.creditorId === currentMemberId) &&
      s.status !== SETTLEMENT_STATUSES.SETTLED,
  );
  const otherSettlements = isOpenGroup
    ? enrichedDebts.filter(
        (s) =>
          s.debtorId !== currentMemberId &&
          s.creditorId !== currentMemberId &&
          s.status !== SETTLEMENT_STATUSES.SETTLED,
      )
    : [];

  // Pending payments awaiting current user's confirmation
  const pendingPayments = settlements.flatMap((s) =>
    s.creditorId === currentMemberId
      ? s.payments
          .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
          .map((p) => ({ ...p, settlement: s }))
      : [],
  );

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
            <span className="text-fg-muted font-normal">Group:</span> {group.name}
          </h1>
          <Badge className="ml-1">
            <Users className="mr-1" />
            {group.memberCount}
          </Badge>
          {group.privacyMode === "private" && (
            <Badge className="ml-1">
              <Lock className="mr-1 size-3" />
              Private
            </Badge>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowMembers(!showMembers)}
          className="relative border-accent-border text-accent hover:bg-accent-muted"
        >
          <Settings />
          Settings
          {pendingCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-[16px] px-0.5 rounded-full bg-negative text-white text-[10px] font-bold leading-none">
              {pendingCount}
            </span>
          )}
        </Button>
      </div>

      {/* Compact Stat Strip */}
      <div className="grid grid-cols-2 gap-2.5 mb-4">
        <Card>
          <CardContent className="px-4 py-4">
            <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold mb-0.5">
              Total spent
            </p>
            <p className="font-display font-extrabold text-3xl text-gold-400 tracking-tight">
              {formatAmount(group.totalExpenses, group.currencyCode)}
            </p>
            <p className="text-[10px] text-fg-muted">
              {group.expenseCount} expense{group.expenseCount !== 1 ? "s" : ""}
            </p>
          </CardContent>
        </Card>
        <Card
          className="border-accent-border"
          style={{ boxShadow: "inset 0 0 40px oklch(0.80 0.13 212 / 4%)" }}
        >
          <CardContent className="px-4 py-4">
            <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold mb-0.5">
              Your part
            </p>
            <CompactBalanceDisplay balance={group.userBalance} currencyCode={group.currencyCode} />
          </CardContent>
        </Card>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2 mb-6">
        <Link to="/groups/$groupId/expenses/new" params={{ groupId }} className="no-underline">
          <Button variant="secondary" className="w-full">
            <Plus />
            Add something I paid for
          </Button>
        </Link>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="w-full" onClick={() => setShowDetails(true)}>
            <BarChart3 />
            Details
          </Button>
          <Link to="/groups/$groupId/recurring" params={{ groupId }} className="no-underline">
            <Button variant="outline" className="w-full">
              <Repeat />
              Recurring
            </Button>
          </Link>
        </div>
      </div>

      {/* Pending Confirmations */}
      {pendingPayments.length > 0 && (
        <section className="mb-6">
          <h2 className="font-display font-bold text-base text-fg mb-2">
            Pending Confirmations ({pendingPayments.length})
          </h2>
          <div className="space-y-2.5">
            {pendingPayments.map((p) => (
              <PendingPaymentCard
                key={p.id}
                payment={p}
                currencyCode={group.currencyCode}
                currentMemberId={currentMemberId}
                groupId={groupId}
              />
            ))}
          </div>
        </section>
      )}

      {/* Two-column layout on desktop: Settlements + Recent Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Settlements Column */}
        <div>
          {yourSettlements.length > 0 || otherSettlements.length > 0 ? (
            <section>
              {yourSettlements.length > 0 && (
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="font-display font-bold text-base text-fg">Who owes who?</h2>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowDetails(true)}
                      className="text-fg-muted"
                    >
                      <BarChart3 className="h-3.5 w-3.5 mr-1" />
                      Details
                    </Button>
                  </div>
                  <div className="space-y-2.5">
                    {yourSettlements.map((settlement) => (
                      <SettlementCard
                        key={settlement.id}
                        settlement={settlement}
                        currencyCode={group.currencyCode}
                        currentMemberId={currentMemberId}
                        groupId={groupId}
                      />
                    ))}
                  </div>
                </div>
              )}
              {otherSettlements.length > 0 && (
                <div>
                  <h2 className="font-display font-bold text-base text-fg mb-2">
                    Other Settlements
                  </h2>
                  <div className="space-y-2.5">
                    {otherSettlements.map((settlement) => (
                      <SettlementCard
                        key={settlement.id}
                        settlement={settlement}
                        currencyCode={group.currencyCode}
                        currentMemberId={currentMemberId}
                        groupId={groupId}
                      />
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <div>
              <h2 className="font-display font-bold text-base text-fg mb-2">Settlements</h2>
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-fg-secondary text-xs">
                    No settlements yet. Add expenses to generate balances.
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        {/* Recent Expenses Column */}
        <div>
          <h2 className="font-display font-bold text-base text-fg mb-2">
            Recent Expenses
            {recentExpenses.length > 0 && (
              <span className="text-fg-muted font-normal text-xs ml-1.5">
                ({recentExpenses.length})
              </span>
            )}
          </h2>
          {recentExpenses.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="divide-y divide-border-subtle">
                {recentExpenses.map((expense) => (
                  <Link
                    key={expense.id}
                    to="/groups/$groupId/expenses/$expenseId/edit"
                    params={{ groupId, expenseId: expense.id }}
                    className="flex items-center justify-between px-5 py-3.5 hover:bg-surface-hover transition-colors no-underline"
                  >
                    <div>
                      <p className="text-xs font-medium text-fg">{expense.description}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-xs text-fg-muted">
                          {formatDate(expense.createdAt)} · Paid by
                        </span>
                        <div className="flex items-center -space-x-1">
                          {expense.paidBy.map((p) => (
                            <PaidByAvatar
                              key={p.memberId}
                              name={p.displayName}
                              isCurrentUser={p.memberId === currentMemberId}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <p className="font-display font-bold text-sm text-accent shrink-0 ml-4">
                      {formatAmount(expense.amount, expense.currencyCode)}
                    </p>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Accumulated Debts */}
      <AccumulatedDebtsSection
        settlements={settlements}
        currencyCode={group.currencyCode}
        groupId={groupId}
        currentMemberId={currentMemberId}
      />

      {/* Details Drawer */}
      {showDetails && (
        <Suspense fallback={<DetailsDrawerSkeleton onClose={() => setShowDetails(false)} />}>
          <DetailsDrawer
            expenses={expenses}
            memberBreakdown={memberBreakdown}
            totalExpenses={totalExpenses}
            currencyCode={group.currencyCode}
            currentMemberId={currentMemberId}
            groupId={groupId}
            onClose={() => setShowDetails(false)}
          />
        </Suspense>
      )}

      {/* Members Drawer */}
      {showMembers && (
        <Suspense fallback={<MembersDrawerSkeleton onClose={() => setShowMembers(false)} />}>
          <MembersDrawer
            members={members}
            currencyCode={group.currencyCode}
            currentMemberId={currentMemberId}
            inviteCode={group.inviteCode}
            inviteMaxUses={group.inviteMaxUses}
            inviteUseCount={group.inviteUseCount}
            inviteExpiresAt={group.inviteExpiresAt}
            groupId={group.id}
            groupName={group.name}
            privacyMode={group.privacyMode as "open" | "private"}
            isAdmin={members.find((m) => m.id === currentMemberId)?.role === "admin"}
            onClose={() => setShowMembers(false)}
          />
        </Suspense>
      )}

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
    </div>
  );
}

// --- Drawer Skeletons ---

function DetailsDrawerSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div
        className="absolute inset-0 bg-black/60 animate-[drawer-fade-in_200ms_ease-out]"
        onClick={onClose}
      />
      <div className="relative w-full max-h-[85vh] bg-surface border-t border-border shadow-xl rounded-t-2xl p-5 animate-[drawer-slide-bottom_250ms_ease-out]">
        <div className="flex items-center justify-between mb-5">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-6 w-6 rounded" />
        </div>
        <Skeleton className="h-4 w-28 mb-3" />
        <div className="space-y-2 mb-6">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
        <Skeleton className="h-4 w-36 mb-3" />
        <div className="space-y-2">
          <Skeleton className="h-8 w-full rounded-lg" />
          <Skeleton className="h-8 w-full rounded-lg" />
          <Skeleton className="h-8 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

function MembersDrawerSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/60 animate-[drawer-fade-in_200ms_ease-out]"
        onClick={onClose}
      />
      <div className="relative w-full max-w-sm bg-surface border-l border-border shadow-xl p-5 animate-[drawer-slide-right_250ms_ease-out]">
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
    </div>
  );
}

// --- Shared Small Components ---

function PaidByAvatar({ name, isCurrentUser }: { name: string; isCurrentUser: boolean }) {
  const initial = name?.charAt(0)?.toUpperCase() ?? "?";
  const displayName = isCurrentUser ? `You (${name})` : name;
  return (
    <span className="relative group/paid-by-avatar">
      <Avatar size="sm" className="ring-2 ring-background">
        <AvatarFallback className="bg-accent-muted text-accent font-bold">{initial}</AvatarFallback>
      </Avatar>
      <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded-md bg-fg px-2 py-1 text-xs text-bg opacity-0 transition-opacity group-hover/paid-by-avatar:opacity-100">
        {displayName}
      </span>
    </span>
  );
}

function CompactBalanceDisplay({
  balance,
  currencyCode,
}: {
  balance: number;
  currencyCode: string;
}) {
  if (balance === 0) {
    return (
      <p className="font-display font-extrabold text-3xl text-fg-muted tracking-tight">Settled</p>
    );
  }
  if (balance > 0) {
    return (
      <div>
        <p className="font-display font-extrabold text-3xl text-positive tracking-tight">
          +{formatAmount(balance, currencyCode)}
        </p>
        <p className="text-[10px] text-positive">You're owed</p>
      </div>
    );
  }
  return (
    <div>
      <p className="font-display font-extrabold text-3xl text-negative tracking-tight">
        −{formatAmount(Math.abs(balance), currencyCode)}
      </p>
      <p className="text-[10px] text-negative">You owe</p>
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
