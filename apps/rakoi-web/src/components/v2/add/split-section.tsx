import { useId, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { SPLIT_TYPES, SPLIT_TYPE_VALUES, type SplitType } from "@rakoi/domain/constants";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { Button, Checkbox } from "@rakoi/web-ui/v2";
import { formStyles } from "./form-styles";
import type { AddSheetKey } from "./keys";
import {
  amountsTotal,
  shares,
  switchSplit,
  toMinor,
  toggleMember,
  type ExpenseContext,
  type ExpenseDraft,
} from "./expense-model";
import { MoneyInput } from "./money-input";
import { Remaining } from "./payer-picker";
import { formatShellMoney } from "../shell/money";

const styles = stylex.create({
  header: {
    alignItems: "center",
    display: "flex",
    gap: 12,
    justifyContent: "space-between",
    minHeight: 48,
    paddingBlockStart: 8,
  },
  title: {
    fontSize: 20,
  },
  pick: {
    cursor: "pointer",
    width: "100%",
  },
  checkbox: {
    backgroundColor: { default: "transparent", "[data-checked]": brand.cyan },
    borderColor: { default: brand.borderStrong, "[data-checked]": brand.cyan },
    borderRadius: 6,
    color: { default: "transparent", "[data-checked]": brand.ink },
    height: 22,
    width: 22,
  },
  share: {
    textAlign: "end",
  },
});

const LABELS = {
  [SPLIT_TYPES.EVEN]: "splitEven",
  [SPLIT_TYPES.AMOUNTS]: "splitAmounts",
  [SPLIT_TYPES.EXTRAS]: "splitExtras",
} as const satisfies Record<SplitType, AddSheetKey>;

type SplitSectionProps = {
  draft: ExpenseDraft;
  context: ExpenseContext;
  people: ReadonlyArray<{ id: string; name: string }>;
  onChange: (draft: ExpenseDraft) => void;
  /** Why this split cannot be saved, said next to it. */
  error?: string;
};

// The submit button is pinned below the fold the split can be under.
const reveal = (node: HTMLElement | null) => node?.scrollIntoView?.({ block: "nearest" });

export function SplitSection({ draft, context, people, onChange, error }: SplitSectionProps) {
  const t = useTranslations("addSheet");
  const titleId = useId();
  const modesId = useId();
  const [choosing, setChoosing] = useState(false);
  const { currency } = context;
  const owed = shares(draft, context);
  const money = (id: string) => formatShellMoney(owed.get(id) ?? 0, currency);

  const choose = (splitType: SplitType) => {
    onChange(switchSplit(draft, splitType, context));
    setChoosing(false);
  };

  return (
    <section>
      <div {...stylex.props(styles.header)}>
        <h3 id={titleId} {...stylex.props(text.title, styles.title)}>
          {t("split")}
        </h3>
        <Button
          variant="link"
          style={formStyles.textButton}
          aria-expanded={choosing}
          aria-controls={modesId}
          data-testid="split-mode"
          onClick={() => setChoosing((open) => !open)}
        >
          {t(LABELS[draft.splitType])}
        </Button>
      </div>
      <div id={modesId} {...stylex.props(formStyles.chips)}>
        {choosing &&
          SPLIT_TYPE_VALUES.map((splitType) => (
            <button
              key={splitType}
              type="button"
              data-testid={`split-mode-${splitType}`}
              aria-pressed={splitType === draft.splitType}
              {...stylex.props(formStyles.chip)}
              onClick={() => choose(splitType)}
            >
              {t(LABELS[splitType])}
            </button>
          ))}
      </div>
      {draft.splitType !== SPLIT_TYPES.EVEN && (
        <p {...stylex.props(formStyles.note)}>
          {t(draft.splitType === SPLIT_TYPES.AMOUNTS ? "amountsHint" : "extrasHint")}
        </p>
      )}

      <ul aria-labelledby={titleId} {...stylex.props(formStyles.list)}>
        {people.map((person) => {
          const included = !draft.excluded.includes(person.id);
          const share = (
            <span {...stylex.props(text.figure, styles.share)}>{money(person.id)}</span>
          );
          return (
            <li key={person.id} aria-label={person.name} {...stylex.props(formStyles.row)}>
              {draft.splitType === SPLIT_TYPES.EVEN && (
                <label
                  {...stylex.props(formStyles.row, styles.pick, !included && formStyles.muted)}
                >
                  <Checkbox
                    checked={included}
                    // StyleX types a property with attribute conditions as unknown, hence the cast.
                    style={styles.checkbox as StyleXStyles}
                    onCheckedChange={() => onChange(toggleMember(draft, person.id, context))}
                  />
                  <span {...stylex.props(formStyles.name)}>{person.name}</span>
                  {included ? share : <span>{t("notIn")}</span>}
                </label>
              )}
              {draft.splitType === SPLIT_TYPES.AMOUNTS && (
                <>
                  <span {...stylex.props(formStyles.name)}>{person.name}</span>
                  <MoneyInput
                    data-testid="split-amount"
                    aria-label={t("amountOf", { name: person.name })}
                    currency={currency}
                    value={draft.amounts[person.id] ?? ""}
                    placeholder="0"
                    onValueChange={(value) =>
                      onChange({ ...draft, amounts: { ...draft.amounts, [person.id]: value } })
                    }
                    {...stylex.props(formStyles.input)}
                  />
                </>
              )}
              {draft.splitType === SPLIT_TYPES.EXTRAS && (
                <>
                  <span {...stylex.props(formStyles.name)}>{person.name}</span>
                  <MoneyInput
                    aria-label={t("extraOf", { name: person.name })}
                    currency={currency}
                    value={draft.extras[person.id] ?? ""}
                    placeholder="+0"
                    onValueChange={(value) =>
                      onChange({ ...draft, extras: { ...draft.extras, [person.id]: value } })
                    }
                    {...stylex.props(formStyles.input)}
                  />
                  {share}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" ref={reveal} {...stylex.props(formStyles.error)}>
          {error}
        </p>
      )}
      {draft.splitType === SPLIT_TYPES.AMOUNTS && (
        <Remaining
          total={toMinor(draft.amount, currency)}
          assigned={amountsTotal(draft, context)}
          currency={currency}
          done={t("amountsMatch")}
        />
      )}
    </section>
  );
}
