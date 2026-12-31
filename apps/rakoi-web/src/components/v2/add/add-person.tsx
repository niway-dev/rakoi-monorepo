import { useState, type KeyboardEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { UserPlus } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { Button, Input } from "@rakoi/web-ui/v2";
import { dialogStyles } from "../shell/dialog-styles";
import { formStyles } from "./form-styles";
import { useReportDirty } from "./use-report-dirty";

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  row: {
    display: "flex",
    gap: 8,
  },
  input: {
    flexGrow: 1,
  },
});

/**
 * Adds someone without an account from inside the expense form, so what is
 * typed stays. It is not a `<form>`: it sits inside the expense's own.
 */
export function AddPerson({
  onAdd,
  onDirtyChange,
}: {
  onAdd: (name: string) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = useTranslations("addSheet");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useReportDirty(name.trim() !== "", onDirtyChange);

  if (!open) {
    return (
      <Button variant="link" style={formStyles.textButton} onClick={() => setOpen(true)}>
        <UserPlus size={18} aria-hidden="true" />
        {t("addPerson")}
      </Button>
    );
  }

  const add = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await onAdd(trimmed);
      setName("");
    } catch {
      // The caller has reported it; the name stays to try again.
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    // Otherwise Enter would send the expense.
    event.preventDefault();
    void add();
  };

  return (
    <div role="group" aria-label={t("addPerson")} {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.row)}>
        <Input
          data-testid="add-sheet-person-name"
          aria-label={t("personName")}
          placeholder={t("personName")}
          value={name}
          maxLength={80}
          autoComplete="off"
          autoFocus
          style={[dialogStyles.control, styles.input]}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button
          variant="default"
          style={dialogStyles.button}
          data-testid="add-sheet-person-submit"
          disabled={!name.trim() || busy}
          onClick={() => void add()}
        >
          {t("personAdd")}
        </Button>
      </div>
    </div>
  );
}
