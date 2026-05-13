import { useState } from "react";
import { useTranslations } from "@rakoi/i18n";
import { Drawer, DrawerContent, Button, Input, Label } from "@rakoi/web-ui";
import { CATEGORY_ICONS, type CategoryIcon } from "@/lib/groups/group-category";
import { useUpdateGroup } from "@/hooks/use-update-group";

export type GroupSettingsDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  initialName: string;
  initialCategory: string;
  onDeleteRequest: () => void;
};

const CATEGORIES = Object.entries(CATEGORY_ICONS) as [string, CategoryIcon][];

export function GroupSettingsDrawer({
  open,
  onOpenChange,
  groupId,
  initialName,
  initialCategory,
  onDeleteRequest,
}: GroupSettingsDrawerProps) {
  const t = useTranslations("groups");
  const [name, setName] = useState(initialName);
  const [category, setCategory] = useState(initialCategory);
  const updateGroup = useUpdateGroup(groupId);

  const handleSave = async () => {
    await updateGroup.mutateAsync({ name, category });
    onOpenChange(false);
  };

  const isDirty = name !== initialName || category !== initialCategory;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction="right">
      <DrawerContent>
        <div className="flex flex-col h-full p-5 gap-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base">{t("settingsDrawer.title")}</h2>
          </div>

          <div className="flex flex-col gap-4 flex-1">
            <div className="space-y-1.5">
              <Label htmlFor="group-name">{t("settingsDrawer.groupName")}</Label>
              <Input
                id="group-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder={t("settingsDrawer.namePlaceholder")}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("settingsDrawer.category")}</Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(([value, icon]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setCategory(value)}
                    className={[
                      "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                      category === value
                        ? "bg-fg text-bg border-fg"
                        : "bg-transparent text-fg-muted border-border hover:border-fg/30",
                    ].join(" ")}
                  >
                    {icon.emoji} {value}
                  </button>
                ))}
              </div>
            </div>

            <Button
              onClick={handleSave}
              disabled={!isDirty || updateGroup.isPending || !name.trim()}
              className="w-full"
            >
              {updateGroup.isPending ? t("settingsDrawer.saving") : t("settingsDrawer.saveChanges")}
            </Button>
          </div>

          <div className="border-t border-border pt-4">
            <p className="text-[10px] font-bold text-negative uppercase tracking-wider mb-3">
              {t("settingsDrawer.dangerZone")}
            </p>
            <Button
              variant="outline"
              className="w-full border-negative/40 text-negative hover:bg-negative/10"
              onClick={onDeleteRequest}
            >
              {t("settingsDrawer.deleteGroup")}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
