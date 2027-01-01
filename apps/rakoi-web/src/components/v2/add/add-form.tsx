import { useId, useState, type FormEvent, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import {
  CURRENCIES,
  LEDGER_ENTRY_TYPE,
  type Currency,
  type LedgerCategory,
  type LedgerEntryType,
} from "@rakoi/domain/constants";
import type { LedgerEntryRow } from "@rakoi/api-contract";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { SegmentedControl } from "../primitives/segmented-control";
import {
  effectiveRepeat,
  repeatBlock,
  repeatOptions,
  type Creation,
  type Repeat,
} from "./add-model";
import { AddPerson } from "./add-person";
import { AmountCard, CardButton } from "./amount-card";
import { CurrencyPicker } from "./currency-picker";
import { DayPicker } from "./day-picker";
import { dayBefore, dayOfMonth, formatDay, today } from "./days";
import { DeleteExpense } from "./delete-expense";
import { DestinationChips } from "./destination-chips";
import {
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
import { PayerPicker } from "./payer-picker";
import { buildRecurring, monthDayFor } from "./recurring-model";
import { RepeatField } from "./repeat-field";
import { SplitSection } from "./split-section";
import { useReportDirty } from "./use-report-dirty";
import { WalletFields } from "./wallet-fields";
import {
  buildBill,
  buildEntry,
  type EntryPayload,
  type WalletFields as WalletValues,
} from "./wallet-model";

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
  type: {
    paddingBlockEnd: 16,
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

/** What the sheet asks for beyond a group expense. */
type AddDraft = ExpenseDraft & {
  type: LedgerEntryType;
  repeat: Repeat;
  walletCurrency: Currency;
  category: LedgerCategory | null;
  /** The day of a wallet entry, or the start of a recurring item. */
  day: string;
  note: string;
  /** The day of the month it repeats on; `null` follows `day`. */
  monthDay: number | null;
};

const newAddDraft = (expense: ExpenseDraft, repeat: Repeat): AddDraft => ({
  ...expense,
  type: LEDGER_ENTRY_TYPE.EXPENSE,
  repeat,
  walletCurrency: CURRENCIES.PEN,
  category: null,
  day: today(),
  note: "",
  monthDay: null,
});

const draftFromEntry = (entry: LedgerEntryRow): AddDraft => ({
  ...newAddDraft(newDraft(), "none"),
  type: entry.type,
  amount: formatAmountInput(entry.amount, entry.currency),
  walletCurrency: entry.currency as Currency,
  category: entry.category as LedgerCategory,
  description: entry.description,
  // A wallet day is stored as its own midnight UTC.
  day: entry.date.slice(0, 10),
  note: entry.note ?? "",
});

export type AddFormProps = {
  /** In the order to show them; `undefined` until the group has loaded. */
  members: ReadonlyArray<{ id: string; name: string }> | undefined;
  currentMemberId: string;
  /** The group's. */
  currency: string;
  /** The groups an expense can go to. */
  groups: ReadonlyArray<{ id: string; name: string }>;
  /** The group it goes to, or would if it were not for the wallet. */
  groupId: string | null;
  /** Left out when the group cannot change, as in editing. */
  onPickGroup?: (groupId: string) => void;
  /** Whether it goes to My wallet. Income does in any case. */
  toWallet?: boolean;
  onPickWallet?: () => void;
  /** `undefined` while the group is loading. */
  isAdmin?: boolean;
  /** The groups' own state, while they load or if they cannot. */
  groupsState?: ReactNode;
  initialRepeat?: Repeat;
  /** The expense being edited. The members must be there on first render. */
  expense?: StoredExpense;
  /** The wallet entry being edited. It stays in the wallet and does not repeat. */
  entry?: LedgerEntryRow;
  onSaveEntry?: (entry: EntryPayload) => void;
  isPending: boolean;
  /** The member list is being fetched again: saving could leave someone out. */
  isRefreshing: boolean;
  /** Shown in place of the split when the group could not be loaded. */
  failure?: ReactNode;
  /** A one-off group expense. */
  onSubmit: (expense: ExpensePayload) => void;
  /** Anything else. Left out in editing, which offers no income and no repeat. */
  onCreate?: (creation: Creation) => void;
  onAddPerson: (name: string) => Promise<void>;
  onDelete?: () => void;
  isDeleting?: boolean;
  /** Whether something typed or chosen would be lost by closing. */
  onDirtyChange?: (dirty: boolean) => void;
};

/**
 * The fields of the add sheet: a group expense, a wallet entry or bill, or a
 * recurring group item. It owns what is typed and hands the finished thing to
 * `onSubmit` or `onCreate`; saving is the caller's.
 */
export function AddForm({
  members,
  currentMemberId,
  currency: groupCurrency,
  groups,
  groupId,
  onPickGroup,
  toWallet: walletPicked = false,
  onPickWallet,
  isAdmin,
  groupsState,
  initialRepeat = "none",
  expense,
  entry: storedEntry,
  onSaveEntry,
  isPending,
  isRefreshing,
  failure,
  onSubmit,
  onCreate,
  onAddPerson,
  onDelete,
  isDeleting = false,
  onDirtyChange,
}: AddFormProps) {
  const t = useTranslations("addSheet");
  const { locale } = useLocale();
  const panelId = useId();
  const people = (members ?? []).map((member) =>
    member.id === currentMemberId ? { id: member.id, name: t("you") } : member,
  );
  const memberIds = people.map((person) => person.id);
  const groupContext: ExpenseContext = { memberIds, currentMemberId, currency: groupCurrency };

  const [draft, setDraft] = useState<AddDraft>(() =>
    storedEntry
      ? draftFromEntry(storedEntry)
      : newAddDraft(expense ? draftFromExpense(expense, groupContext) : newDraft(), initialRepeat),
  );
  const [asOpened] = useState(() => JSON.stringify(draft));
  const [namingPerson, setNamingPerson] = useState(false);
  useReportDirty(namingPerson || JSON.stringify(draft) !== asOpened, onDirtyChange);
  const [error, setError] = useState<ShownError | null>(null);
  /** Which of the card's choices is open. */
  const [panel, setPanel] = useState<"payer" | "currency" | "day" | null>(
    draft.payer.several ? "payer" : null,
  );
  const toggle = (next: NonNullable<typeof panel>) =>
    setPanel((open) => (open === next ? null : next));
  const change = (next: Partial<AddDraft>) => {
    setError(null);
    setDraft((previous) => ({ ...previous, ...next }));
  };

  const income = draft.type === LEDGER_ENTRY_TYPE.INCOME;
  const toWallet = income || walletPicked || !!storedEntry;
  const currency = toWallet ? draft.walletCurrency : groupCurrency;
  const context: ExpenseContext = { ...groupContext, currency };

  const options = repeatOptions(toWallet);
  const block = repeatBlock({
    type: draft.type,
    toWallet,
    isAdmin,
    severalPayers: draft.payer.several,
  });
  const repeat = effectiveRepeat(draft.repeat, options, block);
  const repeatsInGroup = !toWallet && repeat !== "none";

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
      ...previous,
      ...newDraft(),
      amount: previous.amount,
      description: previous.description,
    }));
    setError(null);
    setPanel(null);
    onPickGroup?.(id);
  };

  const pickGroupChip = (id: string) => {
    if (walletPicked) {
      // The wallet's choices are folded; the group's split is still there.
      setPanel(null);
      if (id === groupId) return onPickGroup?.(id);
    }
    pickGroup(id);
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

  const filled = !!draft.description.trim() && toMinor(draft.amount, currency) > 0;
  const ready = filled && (toWallet || (!!members && !isRefreshing));
  const wallet: WalletValues = {
    type: draft.type,
    amount: draft.amount,
    currency: draft.walletCurrency,
    category: draft.category,
    description: draft.description,
    day: draft.day,
    note: draft.note,
    monthDay: draft.monthDay,
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || isPending) return;
    if (toWallet) {
      if (repeat === "monthly") {
        const bill = buildBill(wallet);
        if (bill) onCreate?.({ kind: "bill", bill });
      } else {
        const entry = buildEntry(wallet);
        if (!entry) return;
        if (storedEntry) onSaveEntry?.(entry);
        else onCreate?.({ kind: "entry", entry });
      }
      return;
    }
    const result = buildExpense(draft, context);
    if (!result.ok) {
      if (result.error !== "incomplete") setError(result.error);
    } else if (repeat === "none") {
      onSubmit(result.expense);
    } else {
      onCreate?.({
        kind: "recurring",
        config: buildRecurring(result.expense, {
          frequency: repeat,
          startDate: draft.day,
          monthDay: draft.monthDay,
          memberIds,
        }),
      });
    }
  };

  const testIds = toWallet ? (repeat === "monthly" ? "bill" : "entry") : "expense";
  const dayLabel = () => {
    if (draft.day === today()) return t("today");
    if (draft.day === dayBefore(today())) return t("yesterday");
    return formatDay(draft.day, locale);
  };
  const startLabel = () =>
    draft.day === today() ? t("startsToday") : t("startsOn", { day: formatDay(draft.day, locale) });
  const billDay = draft.monthDay ?? dayOfMonth(draft.day);
  const monthDay = () => {
    if (repeat !== "monthly") return null;
    return {
      value: toWallet ? billDay : monthDayFor(draft.day, draft.monthDay),
      last: toWallet ? 31 : 28,
      onChange: (day: number) => change({ monthDay: day }),
    };
  };

  return (
    <form {...stylex.props(styles.form)} onSubmit={submit} noValidate>
      <div {...stylex.props(styles.body)}>
        {(onCreate || storedEntry) && (
          <div {...stylex.props(styles.type)}>
            <SegmentedControl
              wide
              label={t("typeLabel")}
              value={draft.type}
              onValueChange={(type) => {
                setPanel(null);
                change({ type });
              }}
              options={[
                { value: "expense", label: t("typeExpense"), testId: "entry-type-expense" },
                { value: "income", label: t("typeIncome"), testId: "entry-type-income" },
              ]}
            />
          </div>
        )}
        {someoneLeft && <p {...stylex.props(formStyles.note)}>{t("gone")}</p>}
        <AmountCard
          question={t(income ? "amountQuestionIncome" : "amountQuestion")}
          amount={draft.amount}
          currency={currency}
          onAmountChange={(amount) => change({ amount })}
          testId={`${testIds}-amount`}
        >
          {toWallet ? (
            <CardButton
              label={t(`in${draft.walletCurrency}`)}
              expanded={panel === "currency"}
              controls={panelId}
              onClick={() => toggle("currency")}
            />
          ) : (
            <CardButton
              label={payerLabel()}
              disabled={!members}
              expanded={panel === "payer"}
              controls={panelId}
              onClick={() => toggle("payer")}
            />
          )}
          {toWallet && repeat === "none" && (
            <CardButton
              end
              label={dayLabel()}
              name={t("dateButton", { day: dayLabel() })}
              expanded={panel === "day"}
              controls={panelId}
              onClick={() => toggle("day")}
            />
          )}
          {repeatsInGroup && (
            <CardButton
              end
              label={startLabel()}
              expanded={panel === "day"}
              controls={panelId}
              onClick={() => toggle("day")}
            />
          )}
        </AmountCard>

        {panel === "payer" && !toWallet && members && (
          <PayerPicker
            id={panelId}
            draft={draft}
            context={context}
            people={people}
            onChange={(payer) => change({ payer })}
            onPicked={() => setPanel(null)}
            onlyOne={repeatsInGroup}
          />
        )}
        {panel === "currency" && toWallet && (
          <CurrencyPicker
            id={panelId}
            currency={draft.walletCurrency}
            onPick={(walletCurrency) => {
              change({ walletCurrency });
              setPanel(null);
            }}
          />
        )}
        {panel === "day" && (repeatsInGroup || (toWallet && repeat === "none")) && (
          <DayPicker
            id={panelId}
            label={t(toWallet ? "date" : "startDate")}
            day={draft.day}
            onChange={(day) => change({ day })}
          />
        )}

        <label {...stylex.props(styles.description)}>
          <span {...stylex.props(styles.descriptionLabel)}>{t("what")}</span>
          <input
            type="text"
            data-testid={testIds === "bill" ? "bill-name" : `${testIds}-description`}
            placeholder={t(income ? "whatPlaceholderIncome" : "whatPlaceholder")}
            maxLength={500}
            autoComplete="off"
            value={draft.description}
            {...stylex.props(styles.descriptionInput)}
            onChange={(event) => change({ description: event.target.value })}
          />
        </label>

        {!income && !storedEntry && (
          <DestinationChips
            groups={groups}
            groupId={groupId}
            toWallet={walletPicked}
            onPickGroup={onPickGroup && pickGroupChip}
            onPickWallet={
              onPickWallet &&
              (() => {
                setPanel(null);
                setError(null);
                onPickWallet();
              })
            }
          >
            {groupsState}
          </DestinationChips>
        )}

        {onCreate && (
          <RepeatField
            value={repeat}
            options={options}
            block={block}
            onChange={(next) => change({ repeat: next })}
            monthDay={monthDay()}
          />
        )}

        {toWallet ? (
          <>
            <WalletFields
              key={draft.type}
              type={draft.type}
              category={draft.category}
              onCategory={(category) => change({ category })}
              note={draft.note}
              onNote={repeat === "none" ? (note) => change({ note }) : undefined}
            />
            <p {...stylex.props(formStyles.note)}>
              {t(repeat === "monthly" ? "billNote" : "walletNote")}
            </p>
            {repeat === "monthly" && billDay > 28 && (
              <p {...stylex.props(formStyles.note)}>{t("billShortMonth")}</p>
            )}
            {!income && !storedEntry && groups.length === 0 && !groupsState && <NoGroups />}
          </>
        ) : !groupId ? (
          groups.length > 0 ? (
            <p {...stylex.props(formStyles.note)}>{t("pickGroup")}</p>
          ) : (
            !groupsState && <NoGroups />
          )
        ) : failure ? (
          failure
        ) : !members ? (
          <p role="status" {...stylex.props(formStyles.note)}>
            {t("loading")}
          </p>
        ) : (
          <>
            {repeatsInGroup && <p {...stylex.props(formStyles.note)}>{t("recurringNote")}</p>}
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
          data-testid={`${testIds}-submit`}
          disabled={!ready || isPending}
        >
          {isPending ? t("saving") : t(expense || storedEntry ? "save" : "add")}
        </Button>
      </div>
    </form>
  );
}

/** For someone with no group yet, under what goes to the wallet. */
function NoGroups() {
  const t = useTranslations("addSheet");
  return (
    <>
      <p {...stylex.props(formStyles.note)}>{t("noGroups")}</p>
      <Link to="/groups" {...stylex.props(styles.link)}>
        {t("goGroups")}
      </Link>
    </>
  );
}
