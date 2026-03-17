import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton, Badge, Avatar, AvatarFallback } from "@rakoi/web-ui";
import {
  ArrowLeft,
  Plus,
  BarChart3,
  Users,
  Copy,
  Check,
  UserPlus,
  MessageCircle,
  Share2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import type { GroupMember } from "@/server-functions/get-group";
import { addOfflineMember } from "@/server-functions/add-offline-member";
import { addRegisteredMember } from "@/server-functions/add-registered-member";
import { regenerateInviteToken } from "@/server-functions/regenerate-invite-token";
import { updateInviteSettings, regenerateInviteCode } from "@/server-functions/manage-invite";
import { listFriends } from "@/server-functions/friends";
import { generateShareSummary } from "@/server-functions/share-summary";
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
        <Button
          variant="outline"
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

function MembersDrawer({
  members,
  currencyCode,
  currentMemberId,
  inviteCode,
  inviteMaxUses,
  inviteUseCount,
  inviteExpiresAt,
  groupId,
  groupName,
  isAdmin,
  onClose,
}: {
  members: GroupMember[];
  currencyCode: string;
  currentMemberId: string | undefined;
  inviteCode: string | null;
  inviteMaxUses: number | null;
  inviteUseCount: number;
  inviteExpiresAt: Date | null;
  groupId: string;
  groupName: string;
  isAdmin?: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [offlineName, setOfflineName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isAddingFriend, setIsAddingFriend] = useState<string | null>(null);
  const [showInviteSettings, setShowInviteSettings] = useState(false);
  const queryClient = useQueryClient();

  const { data: friendsResponse } = useQuery({
    queryKey: ["friends-list"],
    queryFn: () => listFriends({}),
  });

  // Friends not already in the group
  const existingUserIds = new Set(members.map((m) => m.userId).filter(Boolean));
  const availableFriends = (friendsResponse?.data ?? []).filter(
    (f) => !existingUserIds.has(f.userId),
  );

  const inviteUrl =
    typeof window !== "undefined" && inviteCode
      ? `${window.location.origin}/join/${inviteCode}`
      : "";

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

  const handleAddOffline = async () => {
    if (!offlineName.trim()) return;
    setIsAdding(true);
    try {
      const result = await addOfflineMember({ data: { groupId, displayName: offlineName.trim() } });
      if (result.error) {
        toast.error(result.error.message);
      } else {
        toast.success(`Added ${offlineName.trim()}`);
        setOfflineName("");
        queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
      }
    } catch (err) {
      captureException(err, { source: "add_offline_member" });
      toast.error("Failed to add member");
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddFriend = async (friend: { userId: string; name: string }) => {
    setIsAddingFriend(friend.userId);
    try {
      const result = await addRegisteredMember({
        data: { groupId, userId: friend.userId, displayName: friend.name },
      });
      if (result.error) {
        toast.error(result.error.message);
      } else {
        toast.success(`Added ${friend.name}`);
        queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
      }
    } catch (err) {
      captureException(err, { source: "add_registered_member" });
      toast.error("Failed to add member");
    } finally {
      setIsAddingFriend(null);
    }
  };

  const handleWhatsAppInvite = (member: GroupMember) => {
    if (!member.isOffline || !member.inviteToken) return;
    const claimUrl =
      typeof window !== "undefined" ? `${window.location.origin}/claim/${member.inviteToken}` : "";
    const message = `Hey ${member.displayName}! 👋\nTe agregué a *${groupName}* en Rakoi 🦙\n\nAbre tu link personal para ver el detalle:\n${claimUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank");
  };

  const handleRegenerateToken = async (member: GroupMember) => {
    try {
      const result = await regenerateInviteToken({
        data: { memberId: member.id, groupId },
      });
      if (result.error) {
        toast.error(result.error.message);
      } else {
        toast.success(`New invite link generated for ${member.displayName}`);
        queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
      }
    } catch (err) {
      captureException(err, { source: "regenerate_invite_token" });
      toast.error("Failed to regenerate invite link");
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
                  <AvatarFallback
                    className={
                      member.isOffline
                        ? "bg-gold-muted text-gold-400 font-bold"
                        : "bg-accent-muted text-accent font-bold"
                    }
                  >
                    {member.displayName?.charAt(0)?.toUpperCase() ?? "?"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-xs font-medium text-fg flex items-center gap-1.5">
                    {member.id === currentMemberId ? "You" : member.displayName}
                    {member.role === "admin" && (
                      <Badge variant="accent" className="text-[10px]">
                        admin
                      </Badge>
                    )}
                    {member.isOffline && (
                      <Badge className="text-[10px] bg-gold-muted text-gold-400 border-gold-border">
                        offline
                      </Badge>
                    )}
                  </p>
                  {member.email && <p className="text-xs text-fg-muted">{member.email}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {member.isOffline && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleRegenerateToken(member)}
                      title="Regenerate invite link"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleWhatsAppInvite(member)}
                      title="Invite via WhatsApp"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
                <MemberBalance balance={member.balance} currencyCode={currencyCode} />
              </div>
            </div>
          ))}
        </div>

        {/* Add friend to group */}
        {availableFriends.length > 0 && (
          <>
            <hr className="my-4 border-border" />
            <div>
              <p className="text-xs font-medium text-fg-secondary mb-2">Add friend</p>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {availableFriends.map((friend) => (
                  <div key={friend.userId} className="flex items-center justify-between py-1.5">
                    <div className="flex items-center gap-2">
                      <Avatar size="sm">
                        <AvatarFallback className="bg-accent-muted text-accent font-bold">
                          {friend.name?.charAt(0)?.toUpperCase() ?? "?"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs text-fg">{friend.name}</span>
                    </div>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => handleAddFriend(friend)}
                      disabled={isAddingFriend === friend.userId}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Add offline member */}
        <hr className="my-4 border-border" />
        <div>
          <p className="text-xs font-medium text-fg-secondary mb-2">Add offline member</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Name"
              value={offlineName}
              onChange={(e) => setOfflineName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddOffline()}
              className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg text-fg placeholder:text-fg-muted outline-none focus:border-accent"
            />
            <Button
              variant="outline"
              size="icon-sm"
              onClick={handleAddOffline}
              disabled={!offlineName.trim() || isAdding}
            >
              <UserPlus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {inviteUrl && (
          <>
            <hr className="my-4 border-border" />

            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-fg-secondary">Invite Link</p>
                {isAdmin && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowInviteSettings(!showInviteSettings)}
                    title="Invite settings"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary">
                  {inviteUrl}
                </code>
                <Button variant="outline" size="icon-sm" onClick={handleCopyLink}>
                  {copied ? <Check className="text-positive" /> : <Copy />}
                </Button>
              </div>

              {/* Invite metadata */}
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[10px] text-fg-muted">
                <span>
                  Used: {inviteUseCount}
                  {inviteMaxUses ? `/${inviteMaxUses}` : ""}
                </span>
                {inviteExpiresAt && (
                  <span>
                    Expires:{" "}
                    {new Date(inviteExpiresAt).toLocaleDateString("es-PE", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                )}
              </div>

              {/* Invite Settings */}
              {showInviteSettings && isAdmin && (
                <InviteSettings
                  groupId={groupId}
                  currentMaxUses={inviteMaxUses}
                  currentExpiresAt={inviteExpiresAt}
                  onDone={() => {
                    setShowInviteSettings(false);
                    queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
                  }}
                />
              )}
            </div>
          </>
        )}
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

function InviteSettings({
  groupId,
  currentMaxUses,
  currentExpiresAt,
  onDone,
}: {
  groupId: string;
  currentMaxUses: number | null;
  currentExpiresAt: Date | null;
  onDone: () => void;
}) {
  const [maxUses, setMaxUses] = useState(currentMaxUses?.toString() ?? "");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await updateInviteSettings({
        data: {
          groupId,
          maxUses: maxUses ? Number.parseInt(maxUses, 10) : null,
          expiresInDays: expiresInDays ? Number.parseInt(expiresInDays, 10) : null,
        },
      });
      if (result.error) {
        toast.error(result.error.message);
      } else {
        toast.success("Invite settings updated");
        onDone();
      }
    } catch (err) {
      captureException(err, { source: "update_invite_settings" });
      toast.error("Failed to update settings");
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const result = await regenerateInviteCode({ data: { groupId } });
      if (result.error) {
        toast.error(result.error.message);
      } else {
        toast.success("New invite code generated");
        onDone();
      }
    } catch (err) {
      captureException(err, { source: "regenerate_invite_code" });
      toast.error("Failed to regenerate code");
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="mt-3 p-3 bg-surface-raised border border-border rounded-lg space-y-3">
      <div>
        <label className="text-[10px] uppercase tracking-wider text-fg-muted font-bold">
          Max uses (empty = unlimited)
        </label>
        <input
          type="number"
          min="1"
          value={maxUses}
          onChange={(e) => setMaxUses(e.target.value)}
          placeholder="Unlimited"
          className="w-full mt-1 text-xs bg-surface border border-border px-3 py-1.5 rounded-md text-fg placeholder:text-fg-muted outline-none focus:border-accent"
        />
      </div>
      <div>
        <label className="text-[10px] uppercase tracking-wider text-fg-muted font-bold">
          Expires in days (empty = never)
        </label>
        <input
          type="number"
          min="1"
          value={expiresInDays}
          onChange={(e) => setExpiresInDays(e.target.value)}
          placeholder={currentExpiresAt ? "Update expiration" : "Never"}
          className="w-full mt-1 text-xs bg-surface border border-border px-3 py-1.5 rounded-md text-fg placeholder:text-fg-muted outline-none focus:border-accent"
        />
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : null}
          Save
        </Button>
        <Button variant="outline" size="sm" onClick={handleRegenerate} disabled={regenerating}>
          {regenerating ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          New code
        </Button>
      </div>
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
