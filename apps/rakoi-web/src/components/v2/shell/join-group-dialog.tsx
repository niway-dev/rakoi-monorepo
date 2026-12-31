import { useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  toast,
} from "@rakoi/web-ui/v2";
import { useJoinGroup } from "@/hooks/use-groups";
import { captureException } from "@/lib/analytics";
import { dialogStyles } from "./dialog-styles";

export type JoinGroupDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function JoinGroupDialog({ open, onOpenChange }: JoinGroupDialogProps) {
  const t = useTranslations();
  const tCommon = useTranslations("common");
  const [inviteCode, setInviteCode] = useState("");
  const joinGroup = useJoinGroup();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!inviteCode.trim()) return;

    joinGroup.mutate(
      { inviteCode: inviteCode.trim() },
      {
        onSuccess: (result) => {
          onOpenChange(false);
          setInviteCode("");
          toast.success(t("shell.joined", { name: result!.groupName }));
        },
        onError: (error) => {
          captureException(error, { source: "join_group_dialog" });
          toast.error(error.message || t("shell.joinFailed"));
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={tCommon("close")} style={dialogStyles.content}>
        <form onSubmit={handleSubmit} {...stylex.props(dialogStyles.form)}>
          <DialogHeader>
            <DialogTitle>{t("shell.joinTitle")}</DialogTitle>
            <DialogDescription>{t("shell.joinDescription")}</DialogDescription>
          </DialogHeader>
          <div {...stylex.props(dialogStyles.field)}>
            <Label htmlFor="invite-code">{t("shell.joinCode")}</Label>
            <Input
              id="invite-code"
              placeholder={t("shell.joinPlaceholder")}
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
              maxLength={8}
              autoComplete="off"
              style={dialogStyles.control}
            />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              disabled={joinGroup.isPending || !inviteCode.trim()}
              style={dialogStyles.button}
            >
              {joinGroup.isPending ? t("shell.joining") : t("shell.joinSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
