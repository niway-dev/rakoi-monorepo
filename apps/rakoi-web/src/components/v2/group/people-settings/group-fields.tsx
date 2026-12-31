import { useEffect, useRef, useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import type { GroupDetail } from "@rakoi/api-contract";
import { Button, Input, Label } from "@rakoi/web-ui/v2";
import { useUpdateGroup } from "@/hooks/use-update-group";
import { CATEGORY_ICONS } from "@/lib/groups/group-category";
import { sheetStyles } from "./styles";

const styles = stylex.create({
  fields: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  name: {
    fontSize: 20,
    height: 48,
  },
  readOnly: {
    fontSize: 20,
    margin: 0,
    overflowWrap: "anywhere",
  },
  categories: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  category: {
    fontSize: 14,
    height: 44,
  },
});

type Saved = { name: string; category: string };
type Category = keyof typeof CATEGORY_ICONS;

/** The group's name and category. Only an admin can change them. */
export function GroupFields({ group, isAdmin }: { group: GroupDetail; isAdmin: boolean }) {
  const t = useTranslations("peopleSettings");

  if (!isAdmin) {
    return (
      <div {...stylex.props(styles.field)}>
        <span {...stylex.props(sheetStyles.label)}>{t("groupName")}</span>
        <p {...stylex.props(styles.readOnly)}>{group.name}</p>
      </div>
    );
  }
  return <EditableGroupFields group={group} />;
}

function EditableGroupFields({ group }: { group: GroupDetail }) {
  const t = useTranslations("peopleSettings");
  const update = useUpdateGroup(group.id);
  const [name, setName] = useState(group.name);
  const [choosing, setChoosing] = useState(false);
  // What was last sent. The server takes both fields at once, so a change to
  // one must carry the latest of the other.
  const sent = useRef<Saved>({ name: group.name, category: group.category });
  // The server's values as last taken in, and as they are right now.
  const taken = useRef<Saved>({ name: group.name, category: group.category });
  const latest = useRef(group);
  latest.current = group;

  // A refetch during a save may not have it yet, so it waits for the save.
  useEffect(() => {
    if (update.isPending) return;
    if (group.category !== taken.current.category) {
      taken.current.category = sent.current.category = group.category;
    }
    const previous = taken.current.name;
    if (group.name !== previous) {
      taken.current.name = sent.current.name = group.name;
      // A name typed and not saved yet stays.
      setName((typed) => ([previous, group.name].includes(typed.trim()) ? group.name : typed));
    }
  }, [group.name, group.category, update.isPending]);

  const save = (change: Partial<Saved>) => {
    const next = { ...sent.current, ...change };
    if (next.name === sent.current.name && next.category === sent.current.category) return;
    sent.current = next;
    // The hook reports a failure. `mutate` would drop this callback for every
    // save but the latest one.
    update.mutateAsync(next).catch(() => {
      if (sent.current !== next) return;
      sent.current = { name: latest.current.name, category: latest.current.category };
    });
  };

  const saveName = () => {
    if (name === sent.current.name) return;
    const next = name.trim();
    if (!next) return setName(group.name);
    save({ name: next });
  };

  // Escape and the Back button close the sheet without leaving the field first.
  const saveOnClose = useRef(saveName);
  saveOnClose.current = saveName;
  useEffect(() => () => saveOnClose.current(), []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    saveName();
  };

  const chosen = update.isPending ? update.variables.category : group.category;
  // A category the app does not know reads as "other".
  const category = (chosen in CATEGORY_ICONS ? chosen : "other") as Category;

  return (
    <div {...stylex.props(styles.fields)}>
      <form {...stylex.props(styles.field)} onSubmit={submit}>
        <Label htmlFor="group-name" style={sheetStyles.label}>
          {t("groupName")}
        </Label>
        <Input
          id="group-name"
          value={name}
          maxLength={100}
          autoComplete="off"
          style={styles.name}
          onChange={(event) => setName(event.target.value)}
          onBlur={saveName}
        />
      </form>
      <div {...stylex.props(styles.field)}>
        <Button
          type="button"
          variant="link"
          style={sheetStyles.textButton}
          aria-expanded={choosing}
          onClick={() => setChoosing(!choosing)}
        >
          {t("categoryIs", { category: t(`categories.${category}`) })}
          <ChevronDown size={18} aria-hidden="true" />
        </Button>
        {choosing && (
          <div role="group" aria-label={t("category")} {...stylex.props(styles.categories)}>
            {Object.entries(CATEGORY_ICONS).map(([value, icon]) => (
              <Button
                key={value}
                type="button"
                variant={category === value ? "default" : "outline"}
                aria-pressed={category === value}
                style={styles.category}
                onClick={() => save({ category: value })}
              >
                <span aria-hidden="true">{icon.emoji}</span>
                {t(`categories.${value as Category}`)}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
