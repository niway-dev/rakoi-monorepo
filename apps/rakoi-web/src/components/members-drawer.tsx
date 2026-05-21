import { useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "@rakoi/i18n";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { Avatar, AvatarFallback, Badge, Button } from "@rakoi/web-ui";
import { Loader2, MoreHorizontal, Trash2, UserPlus, X } from "lucide-react";
import { formatAmount } from "@/lib/format";
import type { GroupMember } from "@rakoi/api-contract";
import { api } from "@/lib/api-client";
import { captureException } from "@/lib/analytics";
import { ConfirmDialog } from "@/components/confirm-dialog";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold text-fg-muted uppercase tracking-wider px-5 pt-4 pb-2">
      {children}
    </p>
  );
}

export type MembersDrawerProps = {
  members: GroupMember[];
  currencyCode: string;
  currentMemberId: string | undefined;
  groupId: string;
  groupName: string;
  isAdmin?: boolean;
  onClose: () => void;
};

export function MembersDrawer({
  members,
  currencyCode,
  currentMemberId,
  groupId,
  isAdmin: _isAdmin,
  groupName: _groupName,
  onClose,
}: MembersDrawerProps) {
  const t = useTranslations("members");
  const tCommon = useTranslations("common");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [offlineName, setOfflineName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const queryClient = useQueryClient();

  const removeMutation = useMutation({
    mutationFn: (memberId: string) => api.groups.removeGroupMember({ groupId, memberId }),
    onSuccess: (result) => {
      if (result.error) {
        toast.error(result.error.message);
        return;
      }
      toast.success(t("memberRemoved"));
      queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
    },
    onError: (err: Error) => {
      captureException(err, { source: "remove_group_member", groupId });
      toast.error(t("memberRemoveFailed"));
    },
  });

  const handleAddOffline = async () => {
    if (!offlineName.trim()) return;
    setIsAdding(true);
    try {
      const result = await api.groups.addOfflineMember({
        groupId,
        displayName: offlineName.trim(),
      });
      if (result.error) {
        toast.error(result.error.message);
      } else {
        toast.success(t("memberAdded", { name: offlineName.trim() }));
        setOfflineName("");
        queryClient.invalidateQueries({ queryKey: ["group-detail", groupId] });
      }
    } catch (err) {
      captureException(err, { source: "add_offline_member" });
      toast.error(t("memberAddFailed"));
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <p className="text-[11px] font-semibold text-fg-muted uppercase tracking-wider">
          {t("title")}
        </p>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label={tCommon("close")}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="px-5">
        {members.map((member) => {
          const isMe = member.id === currentMemberId;
          const isMenuOpen = openMenuId === member.id;
          const canShowDelete = !isMe;

          return (
            <div key={member.id}>
              <div className="flex items-center gap-2.5 py-2.5">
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
                    {isMe ? t("you") : member.displayName}
                    {member.role === "admin" && (
                      <Badge variant="accent" className="text-[10px]">
                        {t("admin")}
                      </Badge>
                    )}
                    {member.isOffline && (
                      <Badge className="text-[10px] bg-gold-muted text-gold-400 border-gold-border">
                        {t("offline")}
                      </Badge>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canShowDelete && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setOpenMenuId(isMenuOpen ? null : member.id)}
                      aria-label="Acciones"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <MemberBalance balance={member.balance} currencyCode={currencyCode} />
                </div>
              </div>

              {isMenuOpen && canShowDelete && (
                <div className="mb-2 p-2 bg-surface-raised border border-border rounded-lg space-y-1">
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 text-xs text-negative px-2 py-1.5 rounded-md hover:bg-negative/10"
                    onClick={() => {
                      setOpenMenuId(null);
                      setRemovingMemberId(member.id);
                    }}
                    disabled={removeMutation.isPending}
                  >
                    {removeMutation.isPending ? (
                      <Loader2 className="animate-spin size-3.5" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                    {t("remove")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!removingMemberId}
        onClose={() => setRemovingMemberId(null)}
        onConfirm={() => {
          if (removingMemberId) removeMutation.mutate(removingMemberId);
          setRemovingMemberId(null);
        }}
        isLoading={removeMutation.isPending}
        title={t("removeConfirmTitle")}
        description={t("removeConfirmDesc", {
          name: members.find((m) => m.id === removingMemberId)?.displayName ?? "",
        })}
        confirmLabel={t("remove")}
      />

      <hr className="border-border my-3" />

      <SectionLabel>{t("addPeople")}</SectionLabel>
      <div className="px-5 pb-5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            data-testid="add-member-name"
            placeholder={t("namePlaceholder")}
            value={offlineName}
            maxLength={80}
            onChange={(e) => setOfflineName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddOffline()}
            className="flex-1 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg text-fg placeholder:text-fg-muted outline-none focus:border-accent"
          />
          <Button
            variant="outline"
            size="sm"
            data-testid="add-member-submit"
            onClick={handleAddOffline}
            disabled={!offlineName.trim() || isAdding}
          >
            {isAdding ? <Loader2 className="animate-spin" /> : <UserPlus className="size-3.5" />}
            {tCommon("add")}
          </Button>
        </div>
      </div>
    </>
  );
}

function MemberBalance({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  const t = useTranslations("members");
  if (balance === 0) return <span className="text-xs text-fg-muted">{t("settled")}</span>;
  const cls = balance > 0 ? "text-positive" : "text-negative";
  return (
    <span className={`text-xs font-display font-bold ${cls}`}>
      {balance > 0 ? "+" : ""}
      {formatAmount(balance, currencyCode)}
    </span>
  );
}
