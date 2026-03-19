import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import {
  Button,
  Badge,
  Avatar,
  AvatarFallback,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@rakoi/web-ui";
import {
  Plus,
  Copy,
  Check,
  UserPlus,
  MessageCircle,
  Loader2,
  RefreshCw,
  UserCheck,
  X,
  Link2,
  Share2,
  Lock,
  Unlock,
  Repeat,
  ChevronRight,
} from "lucide-react";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import type { GroupMember } from "@/server-functions/get-group";
import { addOfflineMember } from "@/server-functions/add-offline-member";
import { addRegisteredMember } from "@/server-functions/add-registered-member";
import { regenerateInviteToken } from "@/server-functions/regenerate-invite-token";
import { updateInviteSettings, regenerateInviteCode } from "@/server-functions/manage-invite";
import { generateShareSummary, getGroupShareLink } from "@/server-functions/share-summary";
import { updatePrivacyMode } from "@/server-functions/update-privacy-mode";
import { listFriends } from "@/server-functions/friends";
import {
  getPendingJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
} from "@/server-functions/join-request";
import type { PendingJoinRequest } from "@/server-functions/join-request";
import { captureException } from "@/lib/analytics";

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

function formatTimeAgo(dateInput: Date | string): string {
  const now = Date.now();
  const date = new Date(dateInput).getTime();
  const diffMs = now - date;
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) return "just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateInput).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold text-fg-muted uppercase tracking-wider px-5 pt-4 pb-2">
      {children}
    </p>
  );
}

function SectionDivider() {
  return <hr className="border-border" />;
}

export type MembersDrawerProps = {
  members: GroupMember[];
  currencyCode: string;
  currentMemberId: string | undefined;
  inviteCode: string | null;
  inviteMaxUses: number | null;
  inviteUseCount: number;
  inviteExpiresAt: Date | null;
  groupId: string;
  groupName: string;
  privacyMode: "open" | "private";
  isAdmin?: boolean;
  onClose: () => void;
};

export function MembersDrawer({
  members,
  currencyCode,
  currentMemberId,
  inviteCode,
  inviteMaxUses,
  inviteUseCount,
  inviteExpiresAt,
  groupId,
  groupName,
  privacyMode,
  isAdmin,
  onClose,
}: MembersDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [offlineName, setOfflineName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isAddingFriend, setIsAddingFriend] = useState<string | null>(null);
  const [showInviteSettings, setShowInviteSettings] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const queryClient = useQueryClient();

  // Fetch existing share link from DB
  const { data: shareLinkResponse } = useQuery({
    queryKey: ["group-share-link", groupId],
    queryFn: () => getGroupShareLink({ data: { groupId } }),
  });
  const shareSlug = shareLinkResponse?.data?.slug ?? null;
  const shareUrl =
    shareSlug && typeof window !== "undefined" ? `${window.location.origin}/s/${shareSlug}` : null;

  const isPrivate = privacyMode === "private";

  const privacyMutation = useMutation({
    mutationFn: async () => {
      const newMode = isPrivate ? "open" : "private";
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

  const shareMutation = useMutation({
    mutationFn: async () => {
      const result = await generateShareSummary({ data: { groupId } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-share-link", groupId] });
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
    if (!shareUrl) return;
    const message = `*${groupName} — Rakoi*\nShare link: ${shareUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank");
  };

  const { data: friendsResponse } = useQuery({
    queryKey: ["friends-list"],
    queryFn: () => listFriends({}),
  });

  const { data: pendingResponse } = useQuery({
    queryKey: ["pending-join-requests", groupId],
    queryFn: () => getPendingJoinRequests({ data: { groupId } }),
    enabled: !!isAdmin,
  });
  const pendingRequests = (pendingResponse?.data ?? []) as PendingJoinRequest[];

  // Friends not already in the group
  const existingUserIds = new Set(members.map((m) => m.userId).filter(Boolean));
  const availableFriends = (friendsResponse?.data ?? []).filter(
    (f) => !existingUserIds.has(f.userId),
  );

  const offlineMembers = members.filter((m) => m.isOffline);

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
    const message = `Hey ${member.displayName}! Te agregue a *${groupName}* en Rakoi\n\nAbre tu link personal para ver el detalle:\n${claimUrl}`;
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
      <div className="relative w-full max-w-sm bg-surface border-l border-border shadow-xl overflow-y-auto">
        {/* ── SECTION: Members ── */}
        <SectionLabel>Members</SectionLabel>

        {/* Pending Join Requests (admin only) */}
        {isAdmin && pendingRequests.length > 0 && (
          <div className="px-5 pb-2">
            <p className="text-xs font-medium text-fg-secondary mb-2 flex items-center gap-1.5">
              Pending Requests
              <Badge className="text-[10px] bg-negative/15 text-negative border-negative/30">
                {pendingRequests.length}
              </Badge>
            </p>
            <div className="space-y-2">
              {pendingRequests.map((req) => (
                <PendingRequestCard
                  key={req.id}
                  request={req}
                  offlineMembers={offlineMembers}
                  groupId={groupId}
                />
              ))}
            </div>
          </div>
        )}

        <div className="px-5">
          {members.map((member) => (
            <div key={member.id} className="flex items-center gap-2.5 py-2.5">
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
              <div className="flex-1 min-w-0">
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
                {member.email && <p className="text-[11px] text-fg-muted mt-0.5">{member.email}</p>}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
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

        <SectionDivider />

        {/* ── SECTION: Add People ── */}
        <SectionLabel>Add people</SectionLabel>

        {/* Add friend to group */}
        {availableFriends.length > 0 && (
          <div className="px-5 pb-3">
            <p className="text-[11px] text-fg-muted mb-1.5">Add friend</p>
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
        )}

        {/* Add offline member */}
        <div className="px-5 pb-3">
          <p className="text-[11px] text-fg-muted mb-1.5">Add by name (no account needed)</p>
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
              size="sm"
              onClick={handleAddOffline}
              disabled={!offlineName.trim() || isAdding}
            >
              {isAdding ? (
                <Loader2 className="animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              Add
            </Button>
          </div>
        </div>

        {/* Invite link */}
        {inviteUrl && (
          <div className="px-5 pb-3">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[11px] text-fg-muted">Invite link (join with account)</p>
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
              <code className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
                {inviteUrl}
              </code>
              <Button variant="outline" size="sm" onClick={handleCopyLink}>
                {copied ? <Check className="text-positive" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[10px] text-fg-muted">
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
        )}

        <SectionDivider />

        {/* ── SECTION: Share ── */}
        <SectionLabel>Share</SectionLabel>

        {shareUrl ? (
          <div className="px-5 pb-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
                {shareUrl}
              </code>
              <Button variant="outline" size="icon-sm" onClick={handleCopyShareLink}>
                {shareCopied ? <Check className="text-positive" /> : <Copy />}
              </Button>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleCopyShareLink}>
                <Copy className="size-3.5" />
                Copy link
              </Button>
              <Button variant="outline" size="sm" onClick={handleWhatsAppShare}>
                <MessageCircle className="size-3.5" />
                WhatsApp
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => shareMutation.mutate()}
                disabled={shareMutation.isPending}
              >
                {shareMutation.isPending ? (
                  <Loader2 className="animate-spin size-3.5" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Update
              </Button>
            </div>
          </div>
        ) : (
          <div className="px-5 pb-3">
            <div
              className="flex items-center gap-3 py-2 cursor-pointer group"
              onClick={() => shareMutation.mutate()}
            >
              <div className="w-8 h-8 rounded-lg bg-surface-raised flex items-center justify-center shrink-0">
                {shareMutation.isPending ? (
                  <Loader2 className="animate-spin size-4 text-fg-muted" />
                ) : (
                  <Share2 className="size-4 text-fg-muted" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-fg">Share summary</p>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Public read-only link — no sign-in required
                </p>
              </div>
              <ChevronRight className="size-3.5 text-border shrink-0" />
            </div>
          </div>
        )}

        <SectionDivider />

        {/* ── SECTION: Group Settings ── */}
        <SectionLabel>Group settings</SectionLabel>

        {/* Privacy */}
        <div className="px-5 py-2 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-surface-raised flex items-center justify-center shrink-0">
            {isPrivate ? (
              <Lock className="size-4 text-fg-muted" />
            ) : (
              <Unlock className="size-4 text-fg-muted" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-fg">Privacy</p>
            <p className="text-[11px] text-fg-muted mt-0.5">
              {isPrivate
                ? "Private — members see only their own balances"
                : "Open — all members see everything"}
            </p>
          </div>
          {isAdmin && (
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
              className="shrink-0"
            >
              {isPrivate ? "Make Open" : "Make Private"}
            </Button>
          )}
        </div>

        {/* Recurring payments */}
        <Link
          to="/groups/$groupId/recurring"
          params={{ groupId }}
          onClick={onClose}
          className="block"
        >
          <div className="px-5 py-2 pb-5 flex items-center gap-3 cursor-pointer">
            <div className="w-8 h-8 rounded-lg bg-surface-raised flex items-center justify-center shrink-0">
              <Repeat className="size-4 text-fg-muted" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-fg">Recurring payments</p>
              <p className="text-[11px] text-fg-muted mt-0.5">
                Auto-generate expenses on a schedule
              </p>
            </div>
            <ChevronRight className="size-3.5 text-border shrink-0" />
          </div>
        </Link>
      </div>
    </div>
  );
}

function PendingRequestCard({
  request,
  offlineMembers,
  groupId,
}: {
  request: PendingJoinRequest;
  offlineMembers: GroupMember[];
  groupId: string;
}) {
  const [showApproveOptions, setShowApproveOptions] = useState(false);
  const [selectedRole, setSelectedRole] = useState<"member" | "admin">("member");
  const [linkToMemberId, setLinkToMemberId] = useState<string>("");
  const queryClient = useQueryClient();

  const approveMutation = useMutation({
    mutationFn: (input: { requestId: string; role: string; linkToMemberId?: string }) =>
      approveJoinRequest({ data: input }),
    onSuccess: (response) => {
      if (response.error) {
        toast.error(response.error.message);
        return;
      }
      toast.success(`${request.userName ?? "User"} approved`);
      queryClient.invalidateQueries({ queryKey: ["pending-join-requests", groupId] });
      queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
    },
    onError: (error) => {
      captureException(error, { source: "approve_join_request" });
      toast.error("Failed to approve request");
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (requestId: string) => rejectJoinRequest({ data: { requestId } }),
    onSuccess: (response) => {
      if (response.error) {
        toast.error(response.error.message);
        return;
      }
      toast.success("Request rejected");
      queryClient.invalidateQueries({ queryKey: ["pending-join-requests", groupId] });
    },
    onError: (error) => {
      captureException(error, { source: "reject_join_request" });
      toast.error("Failed to reject request");
    },
  });

  const handleApprove = () => {
    approveMutation.mutate({
      requestId: request.id,
      role: selectedRole,
      linkToMemberId: linkToMemberId || undefined,
    });
  };

  const handleReject = () => {
    rejectMutation.mutate(request.id);
  };

  return (
    <div className="p-3 bg-surface-raised border border-border rounded-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <Avatar size="sm">
            <AvatarFallback className="bg-accent-muted text-accent font-bold">
              {request.userName?.charAt(0)?.toUpperCase() ?? "?"}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-xs font-medium text-fg truncate">{request.userName ?? "Unknown"}</p>
            <p className="text-[10px] text-fg-muted">
              {request.userEmail ? `${request.userEmail} · ` : ""}
              {formatTimeAgo(request.createdAt)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setShowApproveOptions(!showApproveOptions)}
            title="Approve"
            className="text-positive hover:text-positive"
          >
            <UserCheck className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleReject}
            disabled={rejectMutation.isPending}
            title="Reject"
            className="text-negative hover:text-negative"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {request.message && (
        <p className="text-[11px] text-fg-secondary mt-1.5 italic line-clamp-2">
          "{request.message}"
        </p>
      )}

      {showApproveOptions && (
        <div className="mt-3 pt-3 border-t border-border space-y-3">
          {/* Role selection */}
          <div>
            <p className="text-[10px] uppercase tracking-wider text-fg-muted font-bold mb-1.5">
              Role
            </p>
            <div className="flex gap-1.5">
              <Button
                variant={selectedRole === "member" ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedRole("member")}
              >
                Member
              </Button>
              <Button
                variant={selectedRole === "admin" ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedRole("admin")}
              >
                Admin
              </Button>
            </div>
          </div>

          {/* Link to offline member */}
          {offlineMembers.length > 0 && (
            <div>
              <p className="text-[10px] uppercase tracking-wider text-fg-muted font-bold mb-1.5 flex items-center gap-1">
                <Link2 className="size-3" />
                Link to offline member
              </p>
              <Select value={linkToMemberId} onValueChange={(v) => setLinkToMemberId(v ?? "")}>
                <SelectTrigger size="sm" className="w-full">
                  <SelectValue placeholder="New member (no link)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">New member (no link)</SelectItem>
                  {offlineMembers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-fg-muted mt-1">
                Link to transfer their expense history to this account.
              </p>
            </div>
          )}

          <Button
            size="sm"
            onClick={handleApprove}
            disabled={approveMutation.isPending}
            className="w-full"
          >
            {approveMutation.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <UserCheck className="size-3.5" />
            )}
            Approve as {selectedRole}
          </Button>
        </div>
      )}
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
