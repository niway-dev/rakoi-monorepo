import { useEffect, useRef, useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import type { GroupDetail } from "@rakoi/api-contract";
import { Button, Input, Label } from "@rakoi/web-ui/v2";
import { useUpdateGroup } from "@/hooks/use-update-group";
import { CATEGORY_ICONS } from "@/lib/groups/group-category";
import { sheetStyles } from "./styles";

const styles = stylex.create({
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
    borderWidth: 0,
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    margin: 0,
    padding: 0,
  },
  legend: {
    marginBottom: 6,
    padding: 0,
  },
  category: {
    fontSize: 14,
    height: 44,
  },
});

type Saved = { name: string; category: string };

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
  // What was last sent. The server takes both fields at once, so a change to
  // one must carry the latest of the other.
  const sent = useRef<Saved>({ name: group.name, category: group.category });

  useEffect(() => {
    sent.current = { name: group.name, category: group.category };
    setName(group.name);
  }, [group.name, group.category]);

  const save = (change: Partial<Saved>) => {
    const next = { ...sent.current, ...change };
    if (next.name === sent.current.name && next.category === sent.current.category) return;
    sent.current = next;
    update.mutate(next, {
      onError: () => {
        sent.current = { name: group.name, category: group.category };
      },
    });
  };

  const saveName = () => {
    const next = name.trim();
    if (!next) return setName(group.name);
    save({ name: next });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    saveName();
  };

  const category = update.isPending ? update.variables.category : group.category;

  return (
    <>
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
      <fieldset {...stylex.props(styles.categories)}>
        <legend {...stylex.props(sheetStyles.label, styles.legend)}>{t("category")}</legend>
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
            {t(`categories.${value as keyof typeof CATEGORY_ICONS}`)}
          </Button>
        ))}
      </fieldset>
    </>
  );
}
