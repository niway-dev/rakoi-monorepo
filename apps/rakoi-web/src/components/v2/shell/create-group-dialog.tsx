import { useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useNavigate } from "@tanstack/react-router";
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
  Textarea,
  toast,
} from "@rakoi/web-ui/v2";
import { useCreateGroup } from "@/hooks/use-groups";
import { captureException } from "@/lib/analytics";
import { dialogStyles } from "./dialog-styles";

export type CreateGroupDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CreateGroupDialog({ open, onOpenChange }: CreateGroupDialogProps) {
  const t = useTranslations("groups");
  const tCommon = useTranslations("common");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const createGroup = useCreateGroup();
  const navigate = useNavigate();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) return;

    createGroup.mutate(
      { name: name.trim(), description: description.trim() || undefined },
      {
        onSuccess: (group) => {
          onOpenChange(false);
          setName("");
          setDescription("");
          navigate({ to: "/groups/$groupId", params: { groupId: group!.id } });
        },
        onError: (error) => {
          captureException(error, { source: "create_group_dialog" });
          toast.error(error.message || t("createDialog.failed"));
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={tCommon("close")} style={dialogStyles.content}>
        <form onSubmit={handleSubmit} {...stylex.props(dialogStyles.form)}>
          <DialogHeader>
            <DialogTitle>{t("createDialog.title")}</DialogTitle>
            <DialogDescription>{t("createDialog.description")}</DialogDescription>
          </DialogHeader>
          <div {...stylex.props(dialogStyles.field)}>
            <Label htmlFor="group-name">{t("createDialog.nameLabel")}</Label>
            <Input
              id="group-name"
              data-testid="group-name-input"
              placeholder={t("createDialog.namePlaceholder")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              style={dialogStyles.control}
            />
          </div>
          <div {...stylex.props(dialogStyles.field)}>
            <Label htmlFor="group-desc">{t("createDialog.descLabel")}</Label>
            <Textarea
              id="group-desc"
              placeholder={t("createDialog.descPlaceholder")}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
            />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              data-testid="create-group-submit"
              disabled={createGroup.isPending || !name.trim()}
              style={dialogStyles.button}
            >
              {createGroup.isPending ? t("createDialog.creating") : t("createDialog.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
