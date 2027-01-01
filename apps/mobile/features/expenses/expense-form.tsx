import { SPLIT_TYPES } from "@rakoi/domain/constants";
import type { SplitType } from "@rakoi/domain/constants";
import { Check, ChevronRight, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AmountInput } from "@/components/marea/amount-input";
import { useI18n } from "@/components/marea/i18n";
import { Cta, IconButton, TextButton } from "@/components/marea/buttons";
import { Field, FormError, RowAmountInput } from "@/components/marea/field";
import { Icon } from "@/components/marea/icon";
import { CardFact, CardLink, NumberCard } from "@/components/marea/number-card";
import { ValueRow } from "@/components/marea/row";
import { Screen, SectionHeading, StackHeader } from "@/components/marea/screen";
import { OptionSheet } from "@/components/marea/sheet";
import { useMarea } from "@/components/marea/theme";
import { Caption, Figure, Txt } from "@/components/marea/text";
import { formatDay } from "@/lib/dates";
import {
  centsToInput,
  currencyExponent,
  formatAmount,
  isLongFigure,
  parseAmountToCents,
  typedAmount,
} from "@/lib/format";
import { shortNames } from "@/lib/names";
import {
  buildPayers,
  buildSplits,
  evenSplitMembers,
  expenseFormCurrency,
  parseMemberAmounts,
  resolveSplitMode,
  validateSplit,
} from "./build-expense-input";
import { assignedHint, extrasSentence, paidBySentence, payerLabel } from "./expense-view";
import type { CreateExpenseInput, ExpenseRow, GroupDetailResult } from "./types";

/**
 * The screen that creates or edits an expense. The split math is the shared
 * `@rakoi/domain` engine, the same the web uses.
 */
export function ExpenseForm({
  detail,
  initial,
  draft,
  refreshing = false,
  submitting,
  submitError,
  onSubmit,
  onDelete,
}: {
  detail: GroupDetailResult;
  /** When present, the form edits this expense. */
  initial?: ExpenseRow;
  /** Values prefilled from Agregar; the form still creates a new expense. */
  draft?: { amount: string; description: string };
  /** The group is being refetched: saving now could leave someone out of the split. */
  refreshing?: boolean;
  submitting: boolean;
  submitError: string | null;
  onSubmit: (input: CreateExpenseInput) => void;
  onDelete?: () => void;
}) {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const splitOptions: { value: SplitType; label: string }[] = [
    { value: SPLIT_TYPES.EVEN, label: t.expenseForm.splitOptions.even },
    { value: SPLIT_TYPES.AMOUNTS, label: t.expenseForm.splitOptions.amounts },
    { value: SPLIT_TYPES.EXTRAS, label: t.expenseForm.splitOptions.extras },
  ];
  const { group, members, currentMemberId } = detail;
  const currency = expenseFormCurrency(initial, group.currencyCode);
  const decimalPlaces = currencyExponent(currency);
  const memberIds = members.map((m) => m.id);
  const names = shortNames(members, currentMemberId, t);
  const initialMode = resolveSplitMode(initial?.splitType);

  const [description, setDescription] = useState(initial?.description ?? draft?.description ?? "");
  const [amount, setAmount] = useState(
    initial
      ? centsToInput(initial.amount, decimalPlaces)
      : typedAmount(draft?.amount ?? "", decimalPlaces),
  );
  // Null keeps the original payers of an expense that several people paid.
  const [payerId, setPayerId] = useState<string | null>(() => {
    if (!initial) return currentMemberId;
    return initial.paidBy.length === 1 ? initial.paidBy[0]!.memberId : null;
  });
  const [splitMode, setSplitMode] = useState<SplitType>(initialMode);
  const [toggledIds, setToggledIds] = useState<string[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    initial && initialMode === SPLIT_TYPES.AMOUNTS
      ? Object.fromEntries(
          initial.splits.map((s) => [s.memberId, centsToInput(s.amount, decimalPlaces)]),
        )
      : {},
  );
  const [extras, setExtras] = useState<Record<string, string>>(() =>
    initial && initialMode === SPLIT_TYPES.EXTRAS
      ? Object.fromEntries(
          initial.splits
            .filter((s) => s.extraAmount > 0)
            .map((s) => [s.memberId, centsToInput(s.extraAmount, decimalPlaces)]),
        )
      : {},
  );
  const [choosing, setChoosing] = useState<"payer" | "split" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cents = parseAmountToCents(amount, decimalPlaces) ?? 0;
  const selected = evenSplitMembers({
    memberIds,
    originalIds:
      initial && initialMode === SPLIT_TYPES.EVEN && initial.splits.length > 0
        ? initial.splits.map((s) => s.memberId)
        : undefined,
    toggledIds,
  });
  const amountsCents = parseMemberAmounts(amounts, memberIds, decimalPlaces);
  const extrasCents = parseMemberAmounts(extras, memberIds, decimalPlaces);
  const splitInputs = {
    splitMode,
    cents,
    memberIds,
    selectedIds: selected,
    amountsCents,
    extrasMap: new Map(Object.entries(extrasCents).filter(([, extra]) => extra > 0)),
    currency,
  };
  const check = validateSplit(splitInputs, t);
  const parts: Record<string, number> = check.valid
    ? Object.fromEntries(buildSplits(splitInputs).map((s) => [s.memberId, s.amount]))
    : {};

  const count = {
    [SPLIT_TYPES.EVEN]: selected.length,
    [SPLIT_TYPES.AMOUNTS]: Object.values(amountsCents).filter((part) => part > 0).length,
    [SPLIT_TYPES.EXTRAS]: memberIds.length,
  }[splitMode];

  const payer = payerId
    ? (names[payerId] ?? initial?.paidBy[0]?.displayName ?? "")
    : payerLabel(initial!, names, t);

  const payerSentence = paidBySentence(
    payerId ? [{ memberId: payerId, displayName: payer, amount: cents }] : initial!.paidBy,
    names,
    currentMemberId,
    t,
  );

  function handleSubmit() {
    const trimmed = description.trim();
    if (!check.valid) return setError(check.message ?? t.expenseForm.errors.reviewSplit);
    if (!trimmed) return setError(t.expenseForm.errors.description);
    const payers = buildPayers({ cents, payerId, initial: initial?.paidBy });
    if (!payers) {
      return setError(t.expenseForm.errors.multiplePayers);
    }
    setError(null);
    onSubmit({
      groupId: group.id,
      description: trimmed,
      amount: cents,
      currencyCode: currency,
      splitType: splitMode,
      payers,
      splits: buildSplits(splitInputs),
    });
  }

  function toggle(id: string) {
    // Someone has to pay for it.
    if (selected.length === 1 && selected[0] === id) return;
    setToggledIds((current) =>
      current.includes(id) ? current.filter((other) => other !== id) : [...current, id],
    );
  }

  return (
    <>
      <Screen
        header={
          <StackHeader close title={initial ? t.common.editExpense : t.common.newExpense}>
            {onDelete ? (
              <IconButton icon={Trash2} label={t.common.deleteExpense} onPress={onDelete} />
            ) : null}
          </StackHeader>
        }
        footer={
          <>
            <FormError>{error ?? submitError}</FormError>
            <Cta
              quiet
              label={initial ? t.expenseForm.saveChanges : t.common.addExpense}
              loading={submitting}
              disabled={refreshing}
              onPress={handleSubmit}
            />
          </>
        }
      >
        <NumberCard
          wide={isLongFigure(amount)}
          label={initial ? t.expenseForm.cost : t.expenseForm.howMuch}
          footer={
            initial ? (
              <>
                <CardLink label={payerSentence} onPress={() => setChoosing("payer")} />
                <CardFact>{formatDay(initial.createdAt, locale)}</CardFact>
              </>
            ) : (
              <>
                <CardFact>{group.name}</CardFact>
                <CardFact>{t.expenseForm.between(count)}</CardFact>
              </>
            )
          }
        >
          <AmountInput
            label={t.expenseForm.totalAmount}
            value={amount}
            onChange={setAmount}
            currency={currency}
            color={colors.ink}
            autoFocus={!initial}
          />
        </NumberCard>

        <View style={styles.description}>
          <Field
            label={t.expenseForm.whatFor}
            placeholder={t.expenseForm.whatForPlaceholder}
            size={20}
            value={description}
            onChangeText={setDescription}
          />
        </View>
        {initial ? null : (
          <ValueRow
            label={t.expenseForm.paidBy}
            value={payer}
            strong="value"
            after={<Icon icon={ChevronRight} color={colors.text2} />}
            onPress={() => setChoosing("payer")}
          />
        )}

        <SectionHeading
          top={16}
          action={
            <TextButton
              label={
                splitMode === SPLIT_TYPES.EVEN ? t.expenseForm.sameSplit : t.expenseForm.changeSplit
              }
              onPress={() => setChoosing("split")}
            />
          }
        >
          {t.expenseForm.splitHeadings[splitMode]}
        </SectionHeading>
        {splitMode === SPLIT_TYPES.EVEN
          ? members.map((member) => (
              <SelectableMember
                key={member.id}
                name={names[member.id]!}
                selected={selected.includes(member.id)}
                part={formatAmount(parts[member.id] ?? 0, currency)}
                onPress={() => toggle(member.id)}
              />
            ))
          : null}
        {splitMode === SPLIT_TYPES.AMOUNTS ? (
          <>
            <Caption style={styles.hint}>
              {assignedHint(
                cents - Object.values(amountsCents).reduce((sum, part) => sum + part, 0),
                cents,
                currency,
                t,
              )}
            </Caption>
            {members.map((member) => (
              <View key={member.id} style={styles.amountRow}>
                <Txt weight={500} style={styles.fill}>
                  {names[member.id]}
                </Txt>
                <RowAmountInput
                  label={t.expenseForm.amountLabel(names[member.id] ?? member.displayName)}
                  value={amounts[member.id] ?? ""}
                  currency={currency}
                  onChange={(value) => setAmounts((all) => ({ ...all, [member.id]: value }))}
                />
              </View>
            ))}
          </>
        ) : null}
        {splitMode === SPLIT_TYPES.EXTRAS ? (
          <>
            <Caption style={styles.hint}>
              {cents > 0 && !check.valid
                ? check.message
                : extrasSentence({
                    total: cents,
                    extras: extrasCents,
                    count: memberIds.length,
                    names,
                    currentMemberId,
                    currency,
                    t,
                  })}
            </Caption>
            {members.map((member) => (
              <View key={member.id} style={styles.amountRow}>
                <View style={styles.fill}>
                  <Txt weight={500}>{names[member.id]}</Txt>
                  {check.valid ? (
                    <Caption>
                      {t.expenseForm.pays(formatAmount(parts[member.id] ?? 0, currency))}
                    </Caption>
                  ) : null}
                </View>
                <RowAmountInput
                  prefix="+"
                  label={t.expenseForm.extraLabel(names[member.id] ?? member.displayName)}
                  value={extras[member.id] ?? ""}
                  currency={currency}
                  onChange={(value) => setExtras((all) => ({ ...all, [member.id]: value }))}
                />
              </View>
            ))}
          </>
        ) : null}
      </Screen>

      {choosing === "payer" ? (
        <OptionSheet
          title={t.expenseForm.whoPaid}
          options={members.map((m) => ({ value: m.id, label: names[m.id]! }))}
          selected={payerId ?? undefined}
          onSelect={setPayerId}
          onClose={() => setChoosing(null)}
        />
      ) : null}
      {choosing === "split" ? (
        <OptionSheet
          title={t.expenseForm.howSplit}
          options={splitOptions}
          selected={splitMode}
          onSelect={setSplitMode}
          onClose={() => setChoosing(null)}
        />
      ) : null}
    </>
  );
}

function SelectableMember({
  name,
  selected,
  part,
  onPress,
}: {
  name: string;
  selected: boolean;
  part: string;
  onPress: () => void;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={name}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={styles.member}
    >
      <View
        style={[
          styles.box,
          selected
            ? { backgroundColor: colors.cyan, borderColor: colors.cyan }
            : { borderColor: colors.borderStrong },
        ]}
      >
        {selected ? <Icon icon={Check} size={14} color={colors.ink} /> : null}
      </View>
      <Txt weight={500} color={selected ? colors.text : colors.text2} style={styles.fill}>
        {name}
      </Txt>
      <Figure color={selected ? colors.text : colors.text2}>
        {selected ? part : t.expenseForm.noShare}
      </Figure>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  description: { paddingTop: 20 },
  hint: { marginBottom: 8 },
  amountRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58 },
  member: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52 },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
});
