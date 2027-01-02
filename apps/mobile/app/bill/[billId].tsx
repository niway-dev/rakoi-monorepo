import { LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import { useMutationState, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useRef, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AmountInput } from "@/components/marea/amount-input";
import { Cta, TextButton } from "@/components/marea/buttons";
import { Field, FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { Icon } from "@/components/marea/icon";
import { CardFact, CardLink, NumberCard } from "@/components/marea/number-card";
import { ValueRow } from "@/components/marea/row";
import { Screen, StackHeader, goBack } from "@/components/marea/screen";
import { Segmented } from "@/components/marea/segmented";
import { ConfirmSheet, OptionSheet, Sheet } from "@/components/marea/sheet";
import { PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Title, Txt } from "@/components/marea/text";
import { categoryLabel } from "@/features/add/add-input";
import { clearFailedBillToggles, isBillPending } from "@/features/wallet/bill-toggle";
import type { UpdateBillVariables } from "@/features/wallet/bill-toggle";
import {
  MonthNotSavedError,
  amountText,
  buildSavePlan,
  categoryOptions,
  lookupBill,
  monthControls,
  monthEntryFor,
  monthNotice,
  parseMonthParam,
} from "@/features/wallet/edit-bill";
import type { EditBillForm, MonthEntry } from "@/features/wallet/edit-bill";
import {
  useBills,
  useDeleteBill,
  useIncomeBills,
  useSaveBill,
  useSkipEntry,
  useUnskipEntry,
  useUpdateBill,
  useWalletDashboard,
} from "@/features/wallet/hooks";
import { walletKeys } from "@/features/wallet/query-keys";
import type { RecurringBill } from "@/features/wallet/types";
import { monthNameFor } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { isLongFigure } from "@/lib/format";

const subscribeHydrated = () => () => {};
const getHydrated = () => true;
const getServerHydrated = () => false;

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

interface OpenedBill {
  bill: RecurringBill;
  income: boolean;
}

export default function EditBillScreen() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ billId: string; month?: string }>();
  // The static web export renders without query params; read them after hydration.
  const hydrated = useSyncExternalStore(subscribeHydrated, getHydrated, getServerHydrated);
  const month = parseMonthParam(hydrated ? params.month : undefined, new Date());
  const bills = useBills();
  const incomeBills = useIncomeBills();
  const dashboard = useWalletDashboard(month);
  const lookup = lookupBill(params.billId, bills, incomeBills);
  // The item as the form first showed it. Keeping it means a refetch does not
  // overwrite what is typed, and deleting does not flash "no longer exists".
  const [opened, setOpened] = useState<OpenedBill | null>(null);
  const monthRead = !dashboard.isFetching && (dashboard.data?.month === month || dashboard.isError);
  if (!opened && hydrated && monthRead && lookup.status === "found" && !lookup.fetching) {
    setOpened({ bill: lookup.bill, income: lookup.income });
  }

  if (!opened) {
    const error = !hydrated
      ? null
      : lookup.status === "error"
        ? errorMessage(lookup.error, t.editBill.loadError, t)
        : lookup.status === "missing"
          ? t.editBill.missing
          : null;
    return (
      <PendingScreen
        header={<StackHeader close title={t.editBill.title} />}
        error={error}
        onRetry={
          hydrated && lookup.status === "error"
            ? () => {
                void bills.refetch();
                void incomeBills.refetch();
              }
            : undefined
        }
      />
    );
  }

  const entry =
    dashboard.data?.month === month
      ? monthEntryFor(dashboard.data, opened.bill.id, opened.income)
      : null;

  return (
    <EditForm
      opened={opened}
      month={month}
      entry={entry}
      notice={monthNotice(dashboard, month)}
      onRetryMonth={() => void dashboard.refetch()}
      active={lookup.status === "found" ? lookup.bill.active : opened.bill.active}
    />
  );
}

function EditForm({
  opened: { bill, income },
  month,
  entry,
  notice,
  onRetryMonth,
  active,
}: {
  opened: OpenedBill;
  month: string;
  entry: MonthEntry | null;
  notice: ReturnType<typeof monthNotice>;
  onRetryMonth: () => void;
  active: boolean;
}) {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const [name, setName] = useState(bill.name);
  const [category, setCategory] = useState(bill.category);
  const [day, setDay] = useState(bill.dueDayOfMonth);
  const [typedAmount, setTypedAmount] = useState<EditBillForm["amount"]>(null);
  const [scope, setScope] = useState<EditBillForm["scope"]>("month");
  // What a save that failed halfway already stored.
  const [saved, setSaved] = useState<Parameters<typeof buildSavePlan>[0]["saved"]>({});
  const [sheet, setSheet] = useState<"day" | "category" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const qc = useQueryClient();
  const save = useSaveBill();
  const remove = useDeleteBill();
  const skip = useSkipEntry();
  const include = useUnskipEntry();
  const updateBill = useUpdateBill();
  const pausePending = useMutationState({
    filters: { mutationKey: walletKeys.updateBill, status: "pending" },
    select: (mutation) => (mutation.state.variables as UpdateBillVariables | undefined)?.id,
  }).includes(bill.id);
  const pauseFailures = useMutationState({
    filters: {
      mutationKey: walletKeys.updateBill,
      status: "error",
      predicate: (mutation) =>
        (mutation.state.variables as UpdateBillVariables | undefined)?.id === bill.id,
    },
    select: (mutation) => mutation.state.error,
  });
  const pauseError = pauseFailures[pauseFailures.length - 1] ?? null;

  const controls = monthControls({ entry, bill: { ...bill, ...saved }, income });
  const amount = amountText({ amount: typedAmount, scope }, controls, bill.currency);
  const monthName = monthNameFor(month, locale);
  const type = income ? LEDGER_ENTRY_TYPE.INCOME : LEDGER_ENTRY_TYPE.EXPENSE;
  const dayChanged = day !== (saved.dueDayOfMonth ?? bill.dueDayOfMonth);
  const busy =
    save.isPending ||
    remove.isPending ||
    skip.isPending ||
    include.isPending ||
    updateBill.isPending ||
    pausePending;

  /** One action at a time: the ref covers the taps before the next render. */
  function start(): boolean {
    if (inFlight.current || busy) return false;
    inFlight.current = true;
    setError(null);
    return true;
  }

  const release = () => {
    inFlight.current = false;
  };

  function edit(change: () => void) {
    change();
    setError(null);
  }

  function handleSave() {
    if (inFlight.current || busy) return;
    setError(null);
    const plan = buildSavePlan(
      { form: { name, category, day, amount: typedAmount, scope }, opened: bill, saved, controls },
      t,
    );
    if (!plan.requests) return setError(plan.error);
    if (plan.requests.length === 0) return goBack();
    if (!start()) return;
    const monthOnly =
      Object.keys(saved).length > 0 && plan.requests.every((request) => request.kind !== "bill");
    save.mutate(plan.requests, {
      onSuccess: goBack,
      onError: (e) => {
        const itemSaved = e instanceof MonthNotSavedError;
        if (itemSaved) setSaved((previous) => ({ ...previous, ...e.saved }));
        setError(
          itemSaved || monthOnly
            ? t.editBill.monthNotSaved(monthName)
            : errorMessage(e, t.editBill.saveError, t),
        );
      },
      onSettled: release,
    });
  }

  function handleMonthAction() {
    const { action } = controls;
    if (!action || !start()) return;
    const [mutation, fallback] =
      action.kind === "skip" ? [skip, t.wallet.skipError] : [include, t.wallet.undoError];
    mutation.mutate(action.entryId, {
      onError: (e) => setError(errorMessage(e, fallback, t)),
      onSettled: release,
    });
  }

  function togglePause() {
    if (isBillPending(qc, bill.id) || !start()) return;
    clearFailedBillToggles(qc);
    updateBill.mutate({ id: bill.id, active: !active }, { onSettled: release });
  }

  function handleDelete() {
    if (!start()) return;
    remove.mutate(bill.id, {
      onSuccess: () => {
        setSheet(null);
        goBack();
      },
      onSettled: release,
    });
  }

  return (
    <>
      <Screen
        header={<StackHeader close title={t.editBill.title} />}
        footer={
          <>
            <FormError>{error}</FormError>
            <Cta
              quiet
              label={t.editBill.save}
              loading={save.isPending}
              disabled={busy}
              onPress={handleSave}
            />
          </>
        }
      >
        <NumberCard
          wide={isLongFigure(amount)}
          label={t.editBill.howMuch}
          footer={
            <>
              <CardFact>{income ? t.editBill.comesIn : t.editBill.goesOut}</CardFact>
              <CardLink
                label={t.editBill.onDay(day)}
                onPress={() => setSheet("day")}
                disabled={busy}
              />
            </>
          }
        >
          <AmountInput
            label={t.add.amountLabel}
            value={amount}
            onChange={(text) =>
              edit(() => setTypedAmount({ text, billEntryId: controls.entry?.billEntryId ?? null }))
            }
            currency={bill.currency}
            color={colors.ink}
            disabled={busy}
          />
        </NumberCard>
        {dayChanged ? <Caption style={styles.note}>{t.editBill.dayFromNext}</Caption> : null}
        {controls.recorded ? (
          <Caption style={styles.note}>{t.editBill.recorded(monthName)}</Caption>
        ) : null}
        {notice ? (
          <>
            <Caption style={styles.note}>{t.editBill.monthUnread(monthName)}</Caption>
            <TextButton
              label={t.common.retry}
              loading={notice === "retrying"}
              disabled={busy}
              onPress={onRetryMonth}
            />
          </>
        ) : null}

        <View style={styles.name}>
          <Field
            label={t.add.whatFor}
            size={20}
            value={name}
            editable={!busy}
            onChangeText={(value) => edit(() => setName(value))}
          />
        </View>

        {controls.entry ? (
          <>
            <Caption style={styles.sectionLabel}>{t.editBill.since}</Caption>
            <Segmented
              label={t.editBill.since}
              options={[
                { value: "month" as const, label: t.editBill.onlyMonth(monthName) },
                { value: "onwards" as const, label: t.editBill.onwards },
              ]}
              value={scope}
              disabled={busy}
              onChange={(value) => edit(() => setScope(value))}
            />
            <Caption style={styles.note}>
              {scope === "onwards"
                ? `${t.editBill.sinceNote} ${t.editBill.onwardsNote}`
                : t.editBill.sinceNote}
            </Caption>
          </>
        ) : null}

        <ValueRow
          label={t.add.category}
          value={categoryLabel(category, t)}
          strong="value"
          after={<Icon icon={ChevronRight} color={colors.text2} />}
          onPress={() => setSheet("category")}
          disabled={busy}
        />
        <ValueRow label={t.add.whereGoes} value={t.add.myWallet} strong="value" last />

        <View style={styles.actions}>
          {controls.action ? (
            <TextButton
              label={
                controls.action.kind === "skip"
                  ? t.wallet.skipMonth(monthName)
                  : t.editBill.include(monthName)
              }
              loading={skip.isPending || include.isPending}
              disabled={busy}
              onPress={handleMonthAction}
            />
          ) : null}
          <TextButton
            label={active ? t.editBill.pause : t.editBill.resume}
            loading={updateBill.isPending || pausePending}
            disabled={busy}
            onPress={togglePause}
          />
          {active && controls.unpaid ? <Caption>{t.editBill.pauseKeeps(monthName)}</Caption> : null}
          <FormError>
            {pauseError ? errorMessage(pauseError, t.wallet.fixedToggleError, t) : null}
          </FormError>
          <TextButton
            label={t.editBill.delete}
            color={colors.danger}
            disabled={busy}
            onPress={() => {
              remove.reset();
              setSheet("delete");
            }}
          />
        </View>
      </Screen>

      {sheet === "day" ? (
        <DaySheet
          selected={day}
          onSelect={(next) => edit(() => setDay(next))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "category" ? (
        <OptionSheet
          title={t.add.category}
          options={categoryOptions(type, bill.category).map((value) => ({
            value,
            label: categoryLabel(value, t),
          }))}
          selected={category}
          onSelect={(next) => edit(() => setCategory(next))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "delete" ? (
        <ConfirmSheet
          title={t.editBill.deleteTitle(bill.name)}
          body={income ? t.editBill.deleteBodyIncome : t.editBill.deleteBody}
          confirm={t.editBill.delete}
          error={remove.isError ? errorMessage(remove.error, t.editBill.deleteError, t) : null}
          loading={remove.isPending}
          onConfirm={handleDelete}
          onClose={() => {
            if (!remove.isPending) setSheet(null);
          }}
        />
      ) : null}
    </>
  );
}

function DaySheet({
  selected,
  onSelect,
  onClose,
}: {
  selected: number;
  onSelect: (day: number) => void;
  onClose: () => void;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  return (
    <Sheet label={t.editBill.dayTitle} onClose={onClose}>
      <Title size={20} style={styles.sheetTitle}>
        {t.editBill.dayTitle}
      </Title>
      <View style={styles.dayGrid}>
        {DAYS.map((day) => {
          const active = day === selected;
          return (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityLabel={t.editBill.onDay(day)}
              accessibilityState={{ selected: active }}
              onPress={() => {
                onClose();
                onSelect(day);
              }}
              style={[styles.day, { backgroundColor: active ? colors.text : colors.secondary }]}
            >
              <Txt
                size={15}
                weight={600}
                color={active ? colors.page : colors.text}
                style={styles.dayText}
              >
                {day}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { paddingTop: 8 },
  name: { paddingTop: 16 },
  sectionLabel: { paddingTop: 16, paddingBottom: 8 },
  actions: { paddingTop: 12 },
  sheetTitle: { paddingBottom: 12 },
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
