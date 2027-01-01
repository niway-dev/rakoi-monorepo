import { useTranslations } from "@rakoi/i18n";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from "@rakoi/web-ui/v2";
import { dialogStyles } from "../shell/dialog-styles";

/** Asks before an entry is gone. */
export function DeleteEntryDialog({
  what,
  isDeleting,
  onDelete,
  onClose,
}: {
  what: string;
  isDeleting: boolean;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("walletMonth");

  return (
    // No backing out, by Escape either, once the request is on its way.
    <AlertDialog open onOpenChange={(next) => !next && !isDeleting && onClose()}>
      <AlertDialogContent style={dialogStyles.content}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("deleteTitle", { what })}</AlertDialogTitle>
          <AlertDialogDescription>{t("deleteBody")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel style={dialogStyles.button} disabled={isDeleting}>
            {t("cancel")}
          </AlertDialogCancel>
          <Button
            variant="destructive"
            style={dialogStyles.button}
            data-testid="confirm-dialog-confirm"
            disabled={isDeleting}
            onClick={onDelete}
          >
            {isDeleting ? t("deleting") : t("delete")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
