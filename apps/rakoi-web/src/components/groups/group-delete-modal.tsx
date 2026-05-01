import { useState } from "react";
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
            ⚠ Delete &ldquo;{groupName}&rdquo;?
          </DialogTitle>
          <DialogDescription>
            This action is irreversible. All members will immediately lose access.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg bg-negative/5 border border-negative/20 p-3 text-xs space-y-1 text-fg-muted">
          <p className="font-semibold text-fg mb-1.5">This will permanently delete:</p>
          <p>
            · {stats.memberCount} member{stats.memberCount !== 1 ? "s" : ""}
          </p>
          <p>
            · {stats.expenseCount} expense{stats.expenseCount !== 1 ? "s" : ""} (
            {formatAmount(stats.totalExpenses, stats.currencyCode)} total)
          </p>
          {stats.pendingSettlementCount > 0 && (
            <p>
              · {stats.pendingSettlementCount} pending settlement
              {stats.pendingSettlementCount !== 1 ? "s" : ""}
            </p>
          )}
          <p>· All balance history</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirm-name">
            Type <span className="font-bold text-fg italic">{groupName}</span> to confirm:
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
            Cancel
          </Button>
          <Button
            onClick={handleDelete}
            disabled={!isMatch || deleteGroup.isPending}
            className="bg-negative text-white hover:bg-negative/90"
          >
            {deleteGroup.isPending ? "Deleting…" : "Delete group"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
