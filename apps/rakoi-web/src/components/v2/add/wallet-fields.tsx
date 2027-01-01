import { useId, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { ChevronRight, NotebookPen } from "lucide-react";
import type { LedgerCategory, LedgerEntryType } from "@rakoi/domain/constants";
import { useTranslations } from "@rakoi/i18n";
import { Button } from "@rakoi/web-ui/v2";
import { formStyles } from "./form-styles";
import { CATEGORY_KEYS } from "./keys";
import { categoriesFor, categoryFor } from "./wallet-model";

type WalletFieldsProps = {
  type: LedgerEntryType;
  category: LedgerCategory | null;
  onCategory: (category: LedgerCategory) => void;
  note: string;
  /** Left out for a bill, which has no note. */
  onNote?: (note: string) => void;
};

/** What a My wallet entry or bill has that a group expense does not. */
export function WalletFields({ type, category, onCategory, note, onNote }: WalletFieldsProps) {
  const t = useTranslations("addSheet");
  const tWallet = useTranslations("wallet");
  const listId = useId();
  const [choosing, setChoosing] = useState(false);
  const [writing, setWriting] = useState(false);
  // A field that came with a note stays while the note is cleared and rewritten.
  const [hadNote] = useState(() => Boolean(note));
  const chosen = categoryFor(type, category);

  return (
    <>
      <button
        type="button"
        aria-expanded={choosing}
        aria-controls={listId}
        {...stylex.props(formStyles.choice)}
        onClick={() => setChoosing((open) => !open)}
      >
        <span {...stylex.props(formStyles.muted)}>{t("category")}</span>{" "}
        <span {...stylex.props(formStyles.value)}>
          {tWallet(CATEGORY_KEYS[chosen])}
          <ChevronRight size={16} aria-hidden="true" />
        </span>
      </button>
      {choosing && (
        <div
          id={listId}
          role="group"
          aria-label={t("category")}
          {...stylex.props(formStyles.chips, formStyles.chipsBelow)}
        >
          {categoriesFor(type).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === chosen}
              {...stylex.props(formStyles.chip)}
              onClick={() => {
                onCategory(option);
                setChoosing(false);
              }}
            >
              {tWallet(CATEGORY_KEYS[option])}
            </button>
          ))}
        </div>
      )}

      {onNote &&
        (writing || hadNote || note ? (
          <label {...stylex.props(formStyles.field)}>
            <span {...stylex.props(formStyles.label)}>{t("note")}</span>
            <textarea
              rows={2}
              autoFocus={writing}
              placeholder={t("notePlaceholder")}
              value={note}
              {...stylex.props(formStyles.textInput, formStyles.multiline)}
              onChange={(event) => onNote(event.target.value)}
            />
          </label>
        ) : (
          <Button variant="link" style={formStyles.textButton} onClick={() => setWriting(true)}>
            <NotebookPen size={18} aria-hidden="true" />
            {t("addNote")}
          </Button>
        ))}
    </>
  );
}
