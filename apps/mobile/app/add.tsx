import { CURRENCIES, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import type { LedgerEntryType } from "@rakoi/domain/constants";
import { router, useLocalSearchParams } from "expo-router";
import { Check, ChevronRight } from "lucide-react-native";
import { useRef, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AmountInput } from "@/components/marea/amount-input";
import { Cta, TextButton } from "@/components/marea/buttons";
import { useCurrencyPreference } from "@/components/marea/currency";
import { Field, FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { Icon } from "@/components/marea/icon";
import { CardLink, NumberCard } from "@/components/marea/number-card";
import { ValueRow } from "@/components/marea/row";
import { Screen, StackHeader, goBack } from "@/components/marea/screen";
import { Segmented } from "@/components/marea/segmented";
import { OptionSheet, Sheet } from "@/components/marea/sheet";
import { useMarea } from "@/components/marea/theme";
import { Caption, Title, Txt } from "@/components/marea/text";
import {
  ADD_CURRENCIES,
  OTHER_ADD_CURRENCIES,
  buildGroupExpenseInput,
  buildMonthlyBillInput,
  categoriesFor,
  categoryLabel,
  defaultCategory,
  parseAddParams,
  pickerMonths,
} from "@/features/add/add-input";
import type { AddCurrency } from "@/features/add/add-input";
import { useCreateExpense, useGroupDetail, useGroups } from "@/features/expenses/hooks";
import { buildEntryInput } from "@/features/wallet/entry-input";
import { useCreateBill, useCreateEntry } from "@/features/wallet/hooks";
import { formatDay, isoDay, monthName, relativeDay } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { isLongFigure } from "@/lib/format";

const subscribeHydrated = () => () => {};
const getHydrated = () => true;
const getServerHydrated = () => false;

export default function AddScreen() {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const params = useLocalSearchParams<{ type?: string; groupId?: string; repeat?: string }>();
  // The static web export renders without query params; read them after hydration.
  const hydrated = useSyncExternalStore(subscribeHydrated, getHydrated, getServerHydrated);
  const routed = hydrated ? parseAddParams(params) : parseAddParams({});
  const { currency: preferredCurrency, ready: currencyReady } = useCurrencyPreference();
  const [typeChoice, setTypeChoice] = useState<LedgerEntryType | null>(null);
  const [destinationChoice, setDestinationChoice] = useState<string | null | undefined>(undefined);
  const [monthlyChoice, setMonthlyChoice] = useState<boolean | null>(null);
  const [categoryChoice, setCategoryChoice] = useState<string | null>(null);
  const [currencyChoice, setCurrencyChoice] = useState<AddCurrency | null>(null);
  const currency = currencyChoice ?? preferredCurrency;
  const [date, setDate] = useState(() => isoDay());
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [sheet, setSheet] = useState<"currency" | "date" | "category" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const type = typeChoice ?? routed.type;
  const destinationGroupId = destinationChoice !== undefined ? destinationChoice : routed.groupId;
  const monthly = monthlyChoice ?? routed.monthly;
  const category = categoryChoice ?? defaultCategory(type);

  const createEntry = useCreateEntry();
  const createBill = useCreateBill();
  const isExpense = type === LEDGER_ENTRY_TYPE.EXPENSE;
  const selectedGroupId = isExpense ? destinationGroupId : null;
  const groupSelected = selectedGroupId !== null;
  const groups = useGroups();
  const detail = useGroupDetail(selectedGroupId ?? "");
  const createExpense = useCreateExpense(selectedGroupId ?? "");

  const groupDetail = groupSelected ? detail.data : undefined;
  const groupSummary = groups.data?.find((group) => group.id === selectedGroupId);
  const activeCurrency = groupSelected
    ? (groupDetail?.group.currencyCode ?? groupSummary?.currencyCode ?? CURRENCIES.PEN)
    : currency;
  const memberCount = groupDetail ? groupDetail.members.length : null;
  const groupLoading = groupSelected && (!groupDetail || detail.isFetching);
  const showRepeat = !groupSelected;
  const showCategory = !groupSelected;
  // Before the stored preference loads, a wallet entry waits unless the person picked a currency.
  const waitingForCurrency = !groupSelected && !currencyReady && currencyChoice === null;

  const pending = createEntry.isPending || createBill.isPending || createExpense.isPending;

  const mutationError = createExpense.isError
    ? errorMessage(createExpense.error, t.add.saveError, t)
    : createBill.isError
      ? errorMessage(createBill.error, t.add.saveError, t)
      : createEntry.isError
        ? errorMessage(createEntry.error, t.add.saveError, t)
        : null;
  const detailError =
    groupSelected && detail.isError ? errorMessage(detail.error, t.group.openError, t) : null;
  const groupsError =
    isExpense && groups.isError ? errorMessage(groups.error, t.common.loadGroupsError, t) : null;
  const displayedError = error ?? mutationError ?? detailError;

  function resetErrors() {
    // Never reset a mutation in flight: it drops its per-call callbacks and
    // leaves the screen stuck even though the save already went through.
    if (!createEntry.isPending) createEntry.reset();
    if (!createBill.isPending) createBill.reset();
    if (!createExpense.isPending) createExpense.reset();
  }

  function clearErrors() {
    setError(null);
    resetErrors();
  }

  function changeType(next: LedgerEntryType) {
    setTypeChoice(next);
    setCategoryChoice(null);
    clearErrors();
  }

  function openNewExpense() {
    if (!selectedGroupId || pending) return;
    router.push({
      pathname: "/group/[groupId]/new-expense",
      params: {
        groupId: selectedGroupId,
        amount,
        description,
        fromAdd: "1",
      },
    });
  }

  function handleSubmit() {
    if (inFlight.current || pending || groupLoading || waitingForCurrency) return;
    setError(null);
    resetErrors();

    if (groupSelected) {
      if (!groupDetail) return;
      const result = buildGroupExpenseInput(
        {
          groupId: selectedGroupId,
          description,
          amount,
          currency: groupDetail.group.currencyCode,
          currentMemberId: groupDetail.currentMemberId,
        },
        t,
      );
      if (!result.input) return setError(result.error);
      inFlight.current = true;
      createExpense.mutate(result.input, {
        onSuccess: goBack,
        onSettled: () => {
          inFlight.current = false;
        },
      });
      return;
    }

    if (monthly) {
      const result = buildMonthlyBillInput(
        { type, description, amount, currency, category, date },
        t,
      );
      if (!result.input) return setError(result.error);
      inFlight.current = true;
      createBill.mutate(result.input, {
        onSuccess: goBack,
        onSettled: () => {
          inFlight.current = false;
        },
      });
      return;
    }

    const result = buildEntryInput({ type, amount, currency, category, description, date }, t);
    if (!result.input) return setError(result.error);
    inFlight.current = true;
    createEntry.mutate(result.input, {
      onSuccess: goBack,
      onSettled: () => {
        inFlight.current = false;
      },
    });
  }

  const typeOptions: { value: LedgerEntryType; label: string }[] = [
    { value: LEDGER_ENTRY_TYPE.EXPENSE, label: t.add.typeExpense },
    { value: LEDGER_ENTRY_TYPE.INCOME, label: t.add.typeIncome },
  ];
  const repeatOptions: { value: "none" | "month"; label: string }[] = [
    { value: "none", label: t.add.noRepeat },
    { value: "month", label: t.add.everyMonth },
  ];
  const groupChoices = groups.data ?? [];

  return (
    <>
      <Screen
        header={<StackHeader close title={t.add.title} />}
        footer={
          <>
            <FormError>{displayedError}</FormError>
            {detailError ? (
              <TextButton
                label={t.common.retry}
                disabled={detail.isFetching}
                onPress={() => {
                  setError(null);
                  void detail.refetch();
                }}
              />
            ) : null}
            <Cta
              quiet
              label={t.add.submit}
              loading={pending}
              disabled={pending || groupLoading || waitingForCurrency}
              onPress={handleSubmit}
            />
          </>
        }
      >
        <Segmented
          label={t.add.type}
          options={typeOptions}
          value={type}
          onChange={changeType}
          disabled={pending}
        />
        <View style={styles.gap} />
        <NumberCard
          wide={isLongFigure(amount)}
          label={isExpense ? t.add.howMuchExpense : t.add.howMuchIncome}
          footer={
            groupSelected ? (
              <CardLink label={t.expenses.paidByYou} onPress={openNewExpense} disabled={pending} />
            ) : (
              <>
                <CardLink
                  label={t.add.payIn(t.add.currencies[currency])}
                  onPress={() => setSheet("currency")}
                  disabled={pending}
                />
                <CardLink
                  label={relativeDay(date, locale)}
                  onPress={() => setSheet("date")}
                  disabled={pending}
                />
              </>
            )
          }
        >
          <AmountInput
            label={t.add.amountLabel}
            value={amount}
            onChange={(value) => {
              setAmount(value);
              clearErrors();
            }}
            currency={activeCurrency}
            color={colors.ink}
            autoFocus
            disabled={pending}
          />
        </NumberCard>

        <View style={styles.description}>
          <Field
            label={t.add.whatFor}
            placeholder={t.add.whatForPlaceholder}
            size={20}
            value={description}
            editable={!pending}
            onChangeText={(value) => {
              setDescription(value);
              clearErrors();
            }}
          />
        </View>

        {isExpense ? (
          <>
            <Caption style={styles.sectionLabel}>{t.add.whereGoes}</Caption>
            <View style={styles.chips}>
              <DestinationChip
                label={t.add.myWallet}
                selected={selectedGroupId === null}
                disabled={pending}
                onPress={() => {
                  setDestinationChoice(null);
                  clearErrors();
                }}
              />
              {groupChoices.map((group) => (
                <DestinationChip
                  key={group.id}
                  label={group.name}
                  selected={selectedGroupId === group.id}
                  disabled={pending}
                  onPress={() => {
                    setDestinationChoice(group.id);
                    clearErrors();
                  }}
                />
              ))}
              {selectedGroupId && !groupSummary && groupDetail ? (
                <DestinationChip
                  label={groupDetail.group.name}
                  selected
                  disabled={pending}
                  onPress={() => setDestinationChoice(selectedGroupId)}
                />
              ) : null}
            </View>
            {groupsError ? <FormError>{groupsError}</FormError> : null}
          </>
        ) : null}

        {showRepeat ? (
          <>
            <Caption style={styles.sectionLabel}>{t.add.repeats}</Caption>
            <Segmented
              label={t.add.repeats}
              options={repeatOptions}
              value={monthly ? "month" : "none"}
              disabled={pending}
              onChange={(value) => {
                setMonthlyChoice(value === "month");
                clearErrors();
              }}
            />
          </>
        ) : null}

        {showCategory ? (
          <ValueRow
            label={t.add.category}
            value={categoryLabel(category, t)}
            strong="value"
            after={<Icon icon={ChevronRight} color={colors.text2} />}
            onPress={() => setSheet("category")}
            disabled={pending}
            last
          />
        ) : (
          <ValueRow
            label={t.add.split}
            value={memberCount === null ? t.common.loading : t.add.splitEven(memberCount)}
            strong="value"
            after={<Icon icon={ChevronRight} color={colors.text2} />}
            onPress={openNewExpense}
            disabled={pending}
            last
          />
        )}
      </Screen>

      {sheet === "currency" ? (
        <CurrencySheet
          selected={currency}
          onSelect={(next) => {
            setCurrencyChoice(next);
            clearErrors();
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "date" ? (
        <DateSheet
          selected={date}
          onSelect={(next) => {
            setDate(next);
            clearErrors();
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "category" ? (
        <OptionSheet
          title={t.add.category}
          options={categoriesFor(type).map((value) => ({
            value,
            label: categoryLabel(value, t),
          }))}
          selected={category}
          onSelect={(next) => {
            setCategoryChoice(next);
            clearErrors();
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}

function DestinationChip({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useMarea();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.text : colors.secondary,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Txt size={15} weight={600} color={selected ? colors.page : colors.text} numberOfLines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

function CurrencySheet({
  selected,
  onSelect,
  onClose,
}: {
  selected: AddCurrency;
  onSelect: (currency: AddCurrency) => void;
  onClose: () => void;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const choose = (currency: AddCurrency) => {
    onClose();
    onSelect(currency);
  };
  return (
    <Sheet label={t.add.currency} onClose={onClose}>
      <Title size={20} style={styles.sheetTitle}>
        {t.add.currency}
      </Title>
      {ADD_CURRENCIES.map((code) => (
        <ValueRow
          key={code}
          label={t.add.currencies[code]}
          strong="label"
          minHeight={60}
          last={false}
          after={code === selected ? <Icon icon={Check} color={colors.accentText} /> : null}
          onPress={() => choose(code)}
        />
      ))}
      <Caption style={styles.sheetSection}>{t.add.otherCurrency}</Caption>
      {OTHER_ADD_CURRENCIES.map((code, i) => (
        <ValueRow
          key={code}
          label={t.add.currencies[code]}
          strong="label"
          minHeight={60}
          last={i === OTHER_ADD_CURRENCIES.length - 1}
          after={code === selected ? <Icon icon={Check} color={colors.accentText} /> : null}
          onPress={() => choose(code)}
        />
      ))}
    </Sheet>
  );
}

function DateSheet({
  selected,
  onSelect,
  onClose,
}: {
  selected: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const now = new Date();
  const today = isoDay(now);
  const yesterday = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const months = pickerMonths(now);
  const choose = (day: string) => {
    onClose();
    onSelect(day);
  };
  return (
    <Sheet label={t.add.date} onClose={onClose}>
      <Title size={20} style={styles.sheetTitle}>
        {t.add.date}
      </Title>
      <ValueRow
        label={t.dates.today}
        strong="label"
        minHeight={56}
        after={selected === today ? <Icon icon={Check} color={colors.accentText} /> : null}
        onPress={() => choose(today)}
      />
      <ValueRow
        label={t.dates.yesterday}
        strong="label"
        minHeight={56}
        last={false}
        after={selected === yesterday ? <Icon icon={Check} color={colors.accentText} /> : null}
        onPress={() => choose(yesterday)}
      />
      {months.map((month) => (
        <View key={`${month.year}-${month.month}`}>
          <Caption style={styles.monthTitle}>
            {`${monthName(locale, new Date(month.year, month.month, 1))} ${month.year}`}
          </Caption>
          <View style={styles.dayGrid}>
            {month.days.map((day) => {
              const active = day === selected;
              const dayNumber = Number(day.slice(8, 10));
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={formatDay(day, locale)}
                  accessibilityState={{ selected: active }}
                  onPress={() => choose(day)}
                  style={[styles.day, { backgroundColor: active ? colors.text : colors.secondary }]}
                >
                  <Txt
                    size={15}
                    weight={600}
                    color={active ? colors.page : colors.text}
                    style={styles.dayText}
                  >
                    {dayNumber}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { height: 16 },
  description: { paddingTop: 16 },
  sectionLabel: { paddingTop: 16, paddingBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44,
    maxWidth: "100%",
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: { paddingBottom: 8 },
  sheetSection: { paddingTop: 16, paddingBottom: 4 },
  monthTitle: { paddingTop: 16, paddingBottom: 8 },
  dayGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  day: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dayText: { fontVariant: ["tabular-nums"] },
});
