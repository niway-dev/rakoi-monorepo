import { useState } from "react";
import { useTranslations } from "@rakoi/i18n";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
  Input,
  Label,
} from "@rakoi/web-ui";
import { useDeleteGroup } from "@/hooks/use-delete-group";
import { formatAmount } from "@/lib/format";

export type GroupDeleteStats = {
  memberCount: number;
  expenseCount: number;
  totalExpenses: number;
  currencyCode: string;
  pendingSettlementCount: number;
};

export type GroupDeleteModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  groupName: string;
  stats: GroupDeleteStats;
};

export function GroupDeleteModal({
  open,
  onOpenChange,
  groupId,
  groupName,
  stats,
}: GroupDeleteModalProps) {
  const t = useTranslations("groups");
  const tCommon = useTranslations("common");
  const [confirmText, setConfirmText] = useState("");
  const deleteGroup = useDeleteGroup();
  const isMatch = confirmText === groupName;

  const handleDelete = async () => {
    if (!isMatch) return;
    await deleteGroup.mutateAsync(groupId);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-negative flex items-center gap-2">
            {t("deleteModal.title", { name: groupName })}
          </DialogTitle>
          <DialogDescription>{t("deleteModal.irreversible")}</DialogDescription>
        </DialogHeader>

        <div className="rounded-lg bg-negative/5 border border-negative/20 p-3 text-xs space-y-1 text-fg-muted">
          <p className="font-semibold text-fg mb-1.5">{t("deleteModal.willDelete")}</p>
          <p>
            · {stats.memberCount}{" "}
            {stats.memberCount !== 1 ? t("deleteModal.members") : t("deleteModal.member")}
          </p>
          <p>
            · {stats.expenseCount}{" "}
            {stats.expenseCount !== 1 ? t("deleteModal.expenses") : t("deleteModal.expense")} (
            {formatAmount(stats.totalExpenses, stats.currencyCode)} total)
          </p>
          {stats.pendingSettlementCount > 0 && (
            <p>
              · {stats.pendingSettlementCount}{" "}
              {stats.pendingSettlementCount !== 1
                ? t("deleteModal.settlements")
                : t("deleteModal.settlement")}
            </p>
          )}
          <p>{t("deleteModal.balanceHistory")}</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirm-name">
            {t("deleteModal.typeToConfirm", { name: groupName })}
          </Label>
          <Input
            id="confirm-name"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={groupName}
            className={confirmText && !isMatch ? "border-negative" : ""}
            autoComplete="off"
          />
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteGroup.isPending}
          >
            {tCommon("cancel")}
          </Button>
          <Button
            onClick={handleDelete}
            disabled={!isMatch || deleteGroup.isPending}
            className="bg-negative text-white hover:bg-negative/90"
          >
            {deleteGroup.isPending ? t("deleteModal.deleting") : t("deleteModal.deleteButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
