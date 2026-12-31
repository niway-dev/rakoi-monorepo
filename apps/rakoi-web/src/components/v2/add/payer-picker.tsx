import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { formStyles } from "./form-styles";
import { toMinor, type ExpenseContext, type ExpenseDraft, type Payer } from "./expense-model";
import { MoneyInput } from "./money-input";
import { formatShellMoney } from "../shell/money";

const styles = stylex.create({
  input: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    borderBlockEndColor: "currentColor",
    borderStyle: "solid",
    borderWidth: "0 0 1px",
    color: "inherit",
    fontFamily: "inherit",
    fontSize: 16,
    fontVariantNumeric: "tabular-nums",
  },
});

/** Says how far a set of amounts is from the total. */
export function Remaining({
  total,
  assigned,
  currency,
  done,
}: {
  total: number;
  assigned: number;
  currency: string;
  done: string;
}) {
  const t = useTranslations("addSheet");
  const left = total - assigned;
  return (
    <p {...stylex.props(formStyles.note)} aria-live="polite">
      {left === 0
        ? done
        : left > 0
          ? t("leftToAssign", { amount: formatShellMoney(left, currency) })
          : t("overTotal", { amount: formatShellMoney(-left, currency) })}
    </p>
  );
}

type PayerPickerProps = {
  id: string;
  draft: ExpenseDraft;
  context: ExpenseContext;
  people: ReadonlyArray<{ id: string; name: string }>;
  onChange: (payer: Payer) => void;
  /** Picking a single payer answers the question, so the list can fold. */
  onPicked: () => void;
};

export function PayerPicker({ id, draft, context, people, onChange, onPicked }: PayerPickerProps) {
  const t = useTranslations("addSheet");
  const { payer } = draft;
  const current = payer.several ? null : (payer.memberId ?? context.currentMemberId);

  const toggleSeveral = () =>
    onChange(
      payer.several
        ? { several: false, memberId: payer.order[0] ?? null }
        : { several: true, amounts: {}, order: [] },
    );

  return (
    <div id={id} role="group" aria-label={t("whoPaid")}>
      <p {...stylex.props(formStyles.label)}>{t("whoPaid")}</p>
      {payer.several ? (
        <>
          <ul {...stylex.props(formStyles.list)}>
            {people.map((person) => (
              <li key={person.id} {...stylex.props(formStyles.row)}>
                <span {...stylex.props(formStyles.name)}>{person.name}</span>
                <MoneyInput
                  aria-label={t("paidAmount", { name: person.name })}
                  currency={context.currency}
                  value={payer.amounts[person.id] ?? ""}
                  placeholder="0"
                  onValueChange={(value) =>
                    onChange({ ...payer, amounts: { ...payer.amounts, [person.id]: value } })
                  }
                  {...stylex.props(formStyles.input, styles.input)}
                />
              </li>
            ))}
          </ul>
          <Remaining
            total={toMinor(draft.amount, context.currency)}
            assigned={people.reduce(
              (sum, p) => sum + toMinor(payer.amounts[p.id] ?? "", context.currency),
              0,
            )}
            currency={context.currency}
            done={t("amountsMatch")}
          />
        </>
      ) : (
        <div {...stylex.props(formStyles.chips)}>
          {people.map((person) => (
            <button
              key={person.id}
              type="button"
              aria-pressed={person.id === current}
              {...stylex.props(formStyles.chip)}
              onClick={() => {
                onChange({ several: false, memberId: person.id });
                onPicked();
              }}
            >
              {person.name}
            </button>
          ))}
        </div>
      )}
      {(people.length > 1 || payer.several) && (
        <div {...stylex.props(formStyles.chips)}>
          <button
            type="button"
            aria-pressed={payer.several}
            {...stylex.props(formStyles.chip)}
            onClick={toggleSeveral}
          >
            {t("severalPaid")}
          </button>
        </div>
      )}
    </div>
  );
}
