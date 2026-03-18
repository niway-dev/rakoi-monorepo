import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton, Badge, Avatar, AvatarFallback } from "@rakoi/web-ui";
import {
  ArrowLeft,
  Plus,
  BarChart3,
  Users,
  Copy,
  Check,
  MessageCircle,
  Share2,
  Loader2,
  Repeat,
  Lock,
  Unlock,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { generateShareSummary } from "@/server-functions/share-summary";
import { MembersDrawer } from "@/components/members-drawer";
import { updatePrivacyMode } from "@/server-functions/update-privacy-mode";
import { getPendingJoinRequests } from "@/server-functions/join-request";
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
  const { data: response, isPending, error } = useGroupDetail(groupId);
  const [showMembers, setShowMembers] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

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

  const shareMutation = useMutation({
    mutationFn: async () => {
      const result = await generateShareSummary({ data: { groupId } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: (data) => {
      if (data?.slug) {
        const url = `${window.location.origin}/s/${data.slug}`;
        setShareUrl(url);
      }
    },
    onError: (err: Error) => {
      captureException(err, { source: "generate_share_summary", groupId });
      toast.error(err.message || "Failed to generate share link");
    },
  });

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      toast.success("Link copied!");
      setTimeout(() => setShareCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "share_copy_link" });
      toast.error("Failed to copy link");
    }
  };

  const handleWhatsAppShare = () => {
    if (!shareUrl || !response?.data) return;
    const message = `*${response.data.group.name} — Rakoi*\nShare link: ${shareUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank");
  };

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
          {group.privacyMode === "private" && (
            <Badge className="ml-1">
              <Lock className="mr-1 size-3" />
              Private
            </Badge>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setShowMembers(!showMembers)}
          className="relative"
        >
          <Users />
          {pendingCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-[16px] px-0.5 rounded-full bg-negative text-white text-[10px] font-bold leading-none">
              {pendingCount}
            </span>
          )}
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
      <div className="grid grid-cols-2 gap-2 mb-6">
        <Link to="/groups/$groupId/expenses/new" params={{ groupId }} className="no-underline">
          <Button variant="secondary" className="w-full">
            <Plus />
            Add Expense
          </Button>
        </Link>
        <Link to="/groups/$groupId/balances" params={{ groupId }} className="no-underline">
          <Button variant="outline" className="w-full">
            <BarChart3 />
            View Balances
          </Button>
        </Link>
        <Link to="/groups/$groupId/recurring" params={{ groupId }} className="no-underline">
          <Button variant="outline" className="w-full">
            <Repeat />
            Recurring
          </Button>
        </Link>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            setShareUrl(null);
            setShareCopied(false);
            shareMutation.mutate();
          }}
          disabled={shareMutation.isPending}
        >
          {shareMutation.isPending ? <Loader2 className="animate-spin" /> : <Share2 />}
          Share
        </Button>
      </div>

      {/* Privacy Toggle (admin only) */}
      <PrivacyToggle
        group={group}
        members={members}
        currentMemberId={currentMemberId}
        groupId={groupId}
      />

      {/* Share Options */}
      {shareUrl && (
        <Card className="mb-6">
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-widest text-fg-muted font-bold mb-3">
              Share Summary
            </p>
            <div className="flex items-center gap-2 mb-3">
              <code className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary">
                {shareUrl}
              </code>
              <Button variant="outline" size="icon-sm" onClick={handleCopyShareLink}>
                {shareCopied ? <Check className="text-positive" /> : <Copy />}
              </Button>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleCopyShareLink}>
                <Copy />
                Copy link
              </Button>
              <Button variant="outline" size="sm" onClick={handleWhatsAppShare}>
                <MessageCircle />
                WhatsApp
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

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

      {/* Members Drawer */}
      {showMembers && (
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
          isAdmin={members.find((m) => m.id === currentMemberId)?.role === "admin"}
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

function PrivacyToggle({
  group,
  members,
  currentMemberId,
  groupId,
}: {
  group: any;
  members: any[];
  currentMemberId: string | undefined;
  groupId: string;
}) {
  const queryClient = useQueryClient();
  const currentMember = members.find((m: any) => m.id === currentMemberId);
  const isAdmin = currentMember?.role === "admin";

  const privacyMutation = useMutation({
    mutationFn: async () => {
      const newMode = group.privacyMode === "private" ? "open" : "private";
      const result = await updatePrivacyMode({
        data: { groupId, privacyMode: newMode },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["group-detail"] });
      toast.success(
        data?.privacyMode === "private"
          ? "Group set to private — members see only their own data"
          : "Group set to open — all data visible to members",
      );
    },
    onError: (err: Error) => {
      captureException(err, { source: "update_privacy_mode", groupId });
      toast.error(err.message || "Failed to update privacy");
    },
  });

  if (!isAdmin) return null;

  const isPrivate = group.privacyMode === "private";

  return (
    <Card className="mb-6">
      <CardContent className="p-4 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-fg">
            {isPrivate ? (
              <>
                <Lock className="inline size-3.5 mr-1 text-fg-muted" />
                Private Group
              </>
            ) : (
              <>
                <Unlock className="inline size-3.5 mr-1 text-fg-muted" />
                Open Group
              </>
            )}
          </p>
          <p className="text-xs text-fg-muted mt-0.5">
            {isPrivate
              ? "Members see only their own balances and settlements"
              : "All balances and settlements visible to everyone"}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (isPrivate) {
              if (
                window.confirm(
                  "This will make all balances and payment history visible to all members. Continue?",
                )
              ) {
                privacyMutation.mutate();
              }
            } else {
              privacyMutation.mutate();
            }
          }}
          disabled={privacyMutation.isPending}
        >
          {isPrivate ? "Make Open" : "Make Private"}
        </Button>
      </CardContent>
    </Card>
  );
}
