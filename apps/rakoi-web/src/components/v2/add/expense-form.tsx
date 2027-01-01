import { useId, useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { splitShellMoney } from "../shell/money";
import { AddPerson } from "./add-person";
import { DeleteExpense } from "./delete-expense";
import {
  amountEms,
  buildExpense,
  draftFromExpense,
  formatAmountInput,
  newDraft,
  payersFor,
  sanitizeAmount,
  toMinor,
  type ExpenseContext,
  type ExpenseDraft,
  type ExpenseError,
  type ExpensePayload,
  type StoredExpense,
} from "./expense-model";
import { formStyles } from "./form-styles";
import type { AddSheetKey } from "./keys";
import { MoneyInput } from "./money-input";
import { PayerPicker } from "./payer-picker";
import { SplitSection } from "./split-section";
import { useReportDirty } from "./use-report-dirty";

const styles = stylex.create({
  form: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
  },
  body: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
    paddingBlock: "4px 24px",
    paddingInline: "clamp(16px, 7vw, 28px)",
  },
  card: {
    backgroundColor: brand.cyan,
    borderRadius: 24,
    color: brand.ink,
    flexShrink: 0,
    overflow: "hidden",
    position: "relative",
  },
  wave: {
    insetInlineEnd: 0,
    pointerEvents: "none",
    position: "absolute",
    top: 0,
  },
  figure: {
    containerType: "inline-size",
    paddingBlockStart: 18,
    paddingInline: 20,
    position: "relative",
  },
  question: {
    display: "block",
    fontSize: 16,
    fontWeight: 500,
    lineHeight: 1.3,
    paddingBlockEnd: 6,
  },
  amountRow: {
    alignItems: "baseline",
    display: "flex",
    minHeight: 68,
  },
  // Large while it fits; a long amount shrinks instead of scrolling away.
  amountSize: (ems: number) => ({ fontSize: `min(58px, calc(100cqi / ${ems}))` }),
  amount: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    flexGrow: 1,
    fontFamily: "inherit",
    fontSize: "inherit",
    minWidth: 0,
    outlineColor: brand.ink,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    padding: 0,
    width: "100%",
    "::placeholder": {
      color: brand.ink,
      opacity: 0.45,
    },
  },
  cardFooter: {
    borderTopColor: brand.cyanDeep,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    display: "flex",
    marginInline: 20,
    position: "relative",
  },
  cardButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    cursor: "pointer",
    display: "inline-flex",
    fontFamily: "inherit",
    fontSize: 15,
    fontWeight: 700,
    gap: 4,
    minHeight: 44,
    outlineColor: brand.ink,
    padding: 0,
  },
  description: {
    borderBlockEndColor: brand.borderStrong,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: 1,
    display: "flex",
    flexDirection: "column",
    paddingBlockStart: 16,
  },
  descriptionLabel: {
    color: colors.mutedForeground,
    fontSize: 14,
  },
  descriptionInput: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    fontFamily: "inherit",
    fontSize: 20,
    fontWeight: 500,
    minHeight: 44,
    padding: 0,
  },
  link: {
    color: brand.textAccent,
    display: "inline-block",
    fontWeight: 600,
    paddingBlock: 10,
  },
  footer: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    paddingBlock: "12px 28px",
    paddingInline: "clamp(16px, 7vw, 28px)",
  },
  // The same soft button as the sidebar's Add.
  submit: {
    backgroundColor: { default: colors.primary, ":hover": brand.surfaceHover },
    borderColor: colors.border,
    borderRadius: 16,
    color: brand.textAccent,
    fontFamily: typography.fontSans,
    fontSize: 17,
    fontWeight: 600,
    height: 56,
    width: "100%",
  },
});

/** The button is off while something is missing, so that one is never shown. */
type ShownError = Exclude<ExpenseError, "incomplete">;

const ERRORS = {
  noPayer: "errors.noPayer",
  payerTotal: "errors.payerTotal",
  noSplit: "errors.noSplit",
  noAmounts: "errors.noAmounts",
  splitTotal: "errors.splitTotal",
  extrasExceed: "errors.extrasExceed",
} as const satisfies Record<ShownError, AddSheetKey>;

const WAVES = Array.from({ length: 7 }, (_, index) => index * 9);
/** The one wave the board draws in the accent color. */
const WINK_WAVE = 3;

export type ExpenseFormProps = {
  /** In the order to show them; `undefined` until the group has loaded. */
  members: ReadonlyArray<{ id: string; name: string }> | undefined;
  currentMemberId: string;
  currency: string;
  /** The groups an expense can go to. */
  groups: ReadonlyArray<{ id: string; name: string }>;
  groupId: string | null;
  /** Left out when the group cannot change, as in editing. */
  onPickGroup?: (groupId: string) => void;
  /** The expense being edited. The members must be there on first render. */
  expense?: StoredExpense;
  isPending: boolean;
  /** The member list is being fetched again: saving could leave someone out. */
  isRefreshing: boolean;
  /** Shown in place of the split when the group could not be loaded. */
  failure?: React.ReactNode;
  onSubmit: (expense: ExpensePayload) => void;
  onAddPerson: (name: string) => Promise<void>;
  onDelete?: () => void;
  isDeleting?: boolean;
  /** Whether something typed or chosen would be lost by closing. */
  onDirtyChange?: (dirty: boolean) => void;
};

/**
 * The fields of a group expense. It owns what is typed and hands the finished
 * expense to `onSubmit`; saving is the caller's.
 */
export function ExpenseForm({
  members,
  currentMemberId,
  currency,
  groups,
  groupId,
  onPickGroup,
  expense,
  isPending,
  isRefreshing,
  failure,
  onSubmit,
  onAddPerson,
  onDelete,
  isDeleting = false,
  onDirtyChange,
}: ExpenseFormProps) {
  const t = useTranslations("addSheet");
  const payerId = useId();
  const whereId = useId();
  const people = (members ?? []).map((member) =>
    member.id === currentMemberId ? { id: member.id, name: t("you") } : member,
  );
  const context: ExpenseContext = {
    memberIds: people.map((person) => person.id),
    currentMemberId,
    currency,
  };

  const [draft, setDraft] = useState<ExpenseDraft>(() =>
    expense ? draftFromExpense(expense, context) : newDraft(),
  );
  const [asOpened] = useState(() => JSON.stringify(draft));
  const [namingPerson, setNamingPerson] = useState(false);
  useReportDirty(namingPerson || JSON.stringify(draft) !== asOpened, onDirtyChange);
  const [error, setError] = useState<ShownError | null>(null);
  const [choosingPayer, setChoosingPayer] = useState(draft.payer.several);
  const change = (next: Partial<ExpenseDraft>) => {
    setError(null);
    setDraft((previous) => ({ ...previous, ...next }));
  };

  // Another group can bring a currency that cannot hold what was typed.
  const [typedIn, setTypedIn] = useState(currency);
  if (typedIn !== currency) {
    setTypedIn(currency);
    setDraft((previous) => ({
      ...previous,
      amount: sanitizeAmount(previous.amount, currency) ?? "",
    }));
  }

  const [someoneLeft] = useState(
    () =>
      !!expense &&
      [...expense.paidBy, ...expense.splits].some(
        (part) => !context.memberIds.includes(part.memberId),
      ),
  );

  const pickGroup = (id: string) => {
    if (id === groupId) return;
    // Who paid and how it splits belong to the group left behind.
    setDraft((previous) => ({
      ...newDraft(),
      amount: previous.amount,
      description: previous.description,
    }));
    setError(null);
    setChoosingPayer(false);
    onPickGroup?.(id);
  };

  const payerLabel = () => {
    const { payer } = draft;
    const nameOf = (id: string | undefined) => {
      if (!members) return t("paidByYou");
      if (id === currentMemberId) return t("paidByYou");
      const person = people.find((p) => p.id === id);
      return person ? t("paidBy", { name: person.name }) : t("paidByNobody");
    };
    if (!payer.several) return nameOf(payer.memberId ?? currentMemberId);
    const paid = payersFor(draft, context);
    return paid.length > 1
      ? t("paidBySeveral", { count: String(paid.length) })
      : nameOf(paid[0]?.memberId);
  };

  const ready =
    !!members && !!draft.description.trim() && toMinor(draft.amount, currency) > 0 && !isRefreshing;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || isPending) return;
    const result = buildExpense(draft, context);
    if (result.ok) onSubmit(result.expense);
    else if (result.error !== "incomplete") setError(result.error);
  };

  const symbol = splitShellMoney(0, currency).currency;
  const ems = amountEms(draft.amount, symbol);

  return (
    <form {...stylex.props(styles.form)} onSubmit={submit} noValidate>
      <div {...stylex.props(styles.body)}>
        {someoneLeft && <p {...stylex.props(formStyles.note)}>{t("gone")}</p>}
        <div {...stylex.props(styles.card)}>
          <svg
            aria-hidden="true"
            fill="none"
            width="132"
            height="121"
            viewBox="0 0 132 121"
            {...stylex.props(styles.wave)}
          >
            {WAVES.map((shift, index) => (
              <path
                key={shift}
                d={`M${86.5 + shift} -3.6C${85.2 + shift} 41.1 ${76 + shift} 52 ${48.2 + shift} 62.9S${10 + shift} 84.7 ${-0.6 + shift} 124.6`}
                stroke={index === WINK_WAVE ? brand.wink : brand.cyanDeep}
                strokeWidth={2}
              />
            ))}
          </svg>
          <div {...stylex.props(styles.figure)}>
            <label {...stylex.props(styles.question)} htmlFor="expense-amount">
              {t("amountQuestion")}
            </label>
            <div {...stylex.props(text.amount, styles.amountRow, styles.amountSize(ems))}>
              <span {...stylex.props(text.amountUnit)}>{symbol}</span>
              <MoneyInput
                id="expense-amount"
                data-testid="expense-amount"
                grouped
                currency={currency}
                value={draft.amount}
                placeholder={formatAmountInput(0, currency)}
                onValueChange={(amount) => change({ amount })}
                {...stylex.props(text.amount, styles.amount)}
              />
            </div>
          </div>
          <div {...stylex.props(styles.cardFooter)}>
            <button
              type="button"
              disabled={!members}
              aria-expanded={choosingPayer}
              aria-controls={payerId}
              {...stylex.props(styles.cardButton)}
              onClick={() => setChoosingPayer((open) => !open)}
            >
              {payerLabel()}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {choosingPayer && members && (
          <PayerPicker
            id={payerId}
            draft={draft}
            context={context}
            people={people}
            onChange={(payer) => change({ payer })}
            onPicked={() => setChoosingPayer(false)}
          />
        )}

        <label {...stylex.props(styles.description)}>
          <span {...stylex.props(styles.descriptionLabel)}>{t("what")}</span>
          <input
            type="text"
            data-testid="expense-description"
            placeholder={t("whatPlaceholder")}
            maxLength={500}
            autoComplete="off"
            value={draft.description}
            {...stylex.props(styles.descriptionInput)}
            onChange={(event) => change({ description: event.target.value })}
          />
        </label>

        <p id={whereId} {...stylex.props(formStyles.label)}>
          {t("where")}
        </p>
        <div role="group" aria-labelledby={whereId} {...stylex.props(formStyles.chips)}>
          {groups.map((group) => (
            <button
              key={group.id}
              type="button"
              aria-pressed={group.id === groupId}
              disabled={!onPickGroup}
              {...stylex.props(formStyles.chip)}
              onClick={() => pickGroup(group.id)}
            >
              {group.name}
            </button>
          ))}
        </div>

        {!groupId ? (
          groups.length > 0 ? (
            <p {...stylex.props(formStyles.note)}>{t("pickGroup")}</p>
          ) : (
            <>
              <p {...stylex.props(formStyles.note)}>{t("noGroups")}</p>
              <Link to="/groups" {...stylex.props(styles.link)}>
                {t("goGroups")}
              </Link>
            </>
          )
        ) : failure ? (
          failure
        ) : !members ? (
          <p role="status" {...stylex.props(formStyles.note)}>
            {t("loading")}
          </p>
        ) : (
          <>
            <SplitSection
              key={groupId}
              draft={draft}
              context={context}
              people={people}
              onChange={change}
              error={error === "noSplit" ? t(ERRORS.noSplit) : undefined}
            />
            {people.length < 2 && <p {...stylex.props(formStyles.note)}>{t("alone")}</p>}
            <AddPerson
              key={`person-${groupId}`}
              onAdd={onAddPerson}
              onDirtyChange={setNamingPerson}
            />
          </>
        )}

        {onDelete && expense && (
          <DeleteExpense
            description={expense.description}
            isDeleting={isDeleting}
            onDelete={onDelete}
          />
        )}
      </div>

      <div {...stylex.props(styles.footer)}>
        {error && error !== "noSplit" && (
          <p role="alert" {...stylex.props(formStyles.error)}>
            {t(ERRORS[error])}
          </p>
        )}
        <Button
          type="submit"
          variant="default"
          style={styles.submit}
          data-testid="expense-submit"
          disabled={!ready || isPending}
        >
          {isPending ? t("saving") : t(expense ? "save" : "add")}
        </Button>
      </div>
    </form>
  );
}
