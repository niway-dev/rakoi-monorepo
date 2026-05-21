import { cloneElement, useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  Textarea,
} from "@rakoi/web-ui";
import { Plus } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { useCreateGroup } from "@/hooks/use-groups";
import { captureException } from "@/lib/analytics";

export function CreateGroupDialog({ trigger }: { trigger?: React.ReactElement }) {
  const t = useTranslations("groups");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const createGroup = useCreateGroup();
  const navigate = useNavigate();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) return;

    createGroup.mutate(
      { name: name.trim(), description: description.trim() || undefined },
      {
        onSuccess: (group) => {
          setOpen(false);
          setName("");
          setDescription("");
          navigate({ to: "/groups/$groupId", params: { groupId: group!.id } });
        },
        onError: (err) => {
          captureException(err, { source: "create_group_dialog" });
          toast.error(err.message || t("createDialog.failed"));
        },
      },
    );
  };

  const resolvedTrigger = trigger
    ? cloneElement(trigger as React.ReactElement<{ onClick?: () => void }>, {
        onClick: () => setOpen(true),
      })
    : undefined;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {resolvedTrigger ? (
        resolvedTrigger
      ) : (
        <DialogTrigger render={<Button variant="secondary" size="lg" className="flex-1" />}>
          <Plus />
          {t("createDialog.createTrigger")}
        </DialogTrigger>
      )}
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t("createDialog.title")}</DialogTitle>
            <DialogDescription>{t("createDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="group-name">{t("createDialog.nameLabel")}</Label>
              <Input
                id="group-name"
                data-testid="group-name-input"
                placeholder={t("createDialog.namePlaceholder")}
                value={name}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-desc">{t("createDialog.descLabel")}</Label>
              <Textarea
                id="group-desc"
                placeholder={t("createDialog.descPlaceholder")}
                value={description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setDescription(e.target.value)
                }
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="submit"
              data-testid="create-group-submit"
              disabled={createGroup.isPending || !name.trim()}
            >
              {createGroup.isPending ? t("createDialog.creating") : t("createDialog.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
