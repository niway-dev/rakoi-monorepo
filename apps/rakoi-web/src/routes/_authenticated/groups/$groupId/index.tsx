import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton, Badge, Avatar, AvatarFallback } from "@rakoi/web-ui";
import { ArrowLeft, Plus, BarChart3, Users, Copy, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import type { GroupMember } from "@/server-functions/get-group";
import { captureException } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
  component: GroupDetailPage,
  pendingComponent: LoadingSkeleton,
  pendingMs: 0,
});

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

function GroupDetailPage() {
  const { groupId } = Route.useParams();
  const context = Route.useRouteContext();
  const currentUserId = context.session?.user?.id;
  const { data: response, isPending, error } = useGroupDetail(groupId);
  const [showMembers, setShowMembers] = useState(false);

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

  const { group, members, recentExpenses } = response.data;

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
          <h1 className="font-display font-bold text-xl text-fg tracking-tight">{group.name}</h1>
          <Badge className="ml-1">
            <Users className="mr-1" />
            {group.memberCount}
          </Badge>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setShowMembers(!showMembers)}>
          <Users />
        </Button>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-3.5 md:grid-cols-[5fr_3fr] mb-6">
        {/* Total Expenses */}
        <Card>
          <CardContent className="p-5">
            <p className="text-[11px] uppercase tracking-widest text-fg-muted font-bold mb-2">
              Total Expenses
            </p>
            <p className="font-display font-extrabold text-3xl text-gold-400 tracking-tight">
              {formatAmount(group.totalExpenses, group.currencyCode)}
            </p>
            <p className="text-xs text-fg-muted mt-1">
              {group.expenseCount} expense{group.expenseCount !== 1 ? "s" : ""}
            </p>
          </CardContent>
        </Card>

        {/* User Balance */}
        <Card
          className="border-accent-border"
          style={{ boxShadow: "inset 0 0 40px oklch(0.80 0.13 212 / 4%)" }}
        >
          <CardContent className="p-5">
            <p className="text-[11px] uppercase tracking-widest text-fg-muted font-bold mb-2">
              Your Balance
            </p>
            <BalanceDisplay balance={group.userBalance} currencyCode={group.currencyCode} />
          </CardContent>
        </Card>
      </div>

      {/* Actions */}
      <div className="flex gap-2 mb-6">
        <Link to="/groups/$groupId/expenses/new" params={{ groupId }}>
          <Button variant="secondary">
            <Plus />
            Add Expense
          </Button>
        </Link>
        <Link to="/groups/$groupId/balances" params={{ groupId }}>
          <Button variant="outline">
            <BarChart3 />
            View Balances
          </Button>
        </Link>
      </div>

      {/* Recent Expenses */}
      <div className="mb-8">
        <h2 className="font-display font-bold text-base text-fg mb-3">Recent Expenses</h2>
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
                            key={p.userId}
                            name={p.name}
                            isCurrentUser={p.userId === currentUserId}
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

      {/* Members Drawer */}
      {showMembers && (
        <MembersDrawer
          members={members}
          currencyCode={group.currencyCode}
          currentUserId={currentUserId}
          inviteCode={group.inviteCode}
          onClose={() => setShowMembers(false)}
        />
      )}
    </div>
  );
}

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

function BalanceDisplay({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) {
    return (
      <p className="font-display font-extrabold text-2xl text-fg-muted tracking-tight">Settled</p>
    );
  }
  if (balance > 0) {
    return (
      <div>
        <p className="font-display font-extrabold text-2xl text-positive tracking-tight">
          +{formatAmount(balance, currencyCode)}
        </p>
        <p className="text-xs text-positive mt-1">You're owed</p>
      </div>
    );
  }
  return (
    <div>
      <p className="font-display font-extrabold text-2xl text-negative tracking-tight">
        −{formatAmount(Math.abs(balance), currencyCode)}
      </p>
      <p className="text-xs text-negative mt-1">You owe</p>
    </div>
  );
}

function MembersDrawer({
  members,
  currencyCode,
  currentUserId,
  inviteCode,
  onClose,
}: {
  members: GroupMember[];
  currencyCode: string;
  currentUserId: string | undefined;
  inviteCode: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const inviteUrl =
    typeof window !== "undefined" ? `${window.location.origin}/join/${inviteCode}` : "";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "clipboard_copy" });
      toast.error("Failed to copy link");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-surface border-l border-border shadow-xl p-5 overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-base text-fg">Members</h2>
          <Button variant="ghost" size="icon-sm" onClick={onClose}>
            &times;
          </Button>
        </div>
        <div className="divide-y divide-border-subtle">
          {members.map((member) => (
            <div key={member.id} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-2">
                <Avatar size="sm">
                  <AvatarFallback className="bg-accent-muted text-accent font-bold">
                    {member.name?.charAt(0)?.toUpperCase() ?? "?"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-xs font-medium text-fg flex items-center gap-1.5">
                    {member.userId === currentUserId ? "You" : member.name}
                    {member.role === "admin" && (
                      <Badge variant="accent" className="text-[10px]">
                        admin
                      </Badge>
                    )}
                  </p>
                  <p className="text-xs text-fg-muted">{member.email}</p>
                </div>
              </div>
              <MemberBalance balance={member.balance} currencyCode={currencyCode} />
            </div>
          ))}
        </div>

        <hr className="my-5 border-border" />

        <div>
          <p className="text-xs font-medium text-fg-secondary mb-2">Invite Link</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary">
              {inviteUrl}
            </code>
            <Button variant="outline" size="icon-sm" onClick={handleCopyLink}>
              {copied ? <Check className="text-positive" /> : <Copy />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MemberBalance({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) return <span className="text-xs text-fg-muted">Settled</span>;
  if (balance > 0) {
    return (
      <span className="text-xs text-positive font-display font-bold">
        +{formatAmount(balance, currencyCode)}
      </span>
    );
  }
  return (
    <span className="text-xs text-negative font-display font-bold">
      {formatAmount(balance, currencyCode)}
    </span>
  );
}

function LoadingSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl space-y-4">
      <Skeleton className="h-10 w-1/3" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-32 md:col-span-2" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-16" />
      <Skeleton className="h-10 w-1/2" />
      <div className="space-y-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    </div>
  );
}
