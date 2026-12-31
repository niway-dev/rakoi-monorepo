import { useState } from "react";
import { Trash2 } from "lucide-react";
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
import { formStyles } from "./form-styles";

export function DeleteExpense({
  description,
  isDeleting,
  onDelete,
}: {
  description: string;
  isDeleting: boolean;
  onDelete: () => void;
}) {
  const t = useTranslations("addSheet");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="link"
        style={formStyles.textButton}
        data-testid="expense-delete-trigger"
        onClick={() => setOpen(true)}
      >
        <Trash2 size={18} aria-hidden="true" />
        {t("delete")}
      </Button>
      {/* No backing out, by Escape either, once the request is on its way. */}
      <AlertDialog open={open} onOpenChange={(next) => !isDeleting && setOpen(next)}>
        <AlertDialogContent style={dialogStyles.content}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("deleteDesc", { description })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel style={dialogStyles.button} disabled={isDeleting}>
              {tCommon("cancel")}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              style={dialogStyles.button}
              data-testid="expense-delete-confirm"
              disabled={isDeleting}
              onClick={onDelete}
            >
              {isDeleting ? t("deleting") : t("delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
