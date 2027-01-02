import { router } from "expo-router";
import { useMutationState, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { IconButton, SmallButton, TextButton } from "@/components/marea/buttons";
import { useCurrencyPreference } from "@/components/marea/currency";
import { Fab } from "@/components/marea/fab";
import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Row } from "@/components/marea/row";
import { Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Segmented } from "@/components/marea/segmented";
import { Loading, Notice } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Figure, Txt } from "@/components/marea/text";
import { useRatesLatest } from "@/features/rates/hooks";
import { refreshWithRates } from "@/features/rates/refresh";
import { FixedCostsScreen } from "@/features/wallet/recurring-list";
import { entryIdOf, isEntryActionPending } from "@/features/wallet/entry-actions";
import type { EntryAction } from "@/features/wallet/entry-actions";
import {
  useConfirmEntry,
  useSkipEntry,
  useUnconfirmEntry,
  useUnskipEntry,
  useWalletDashboard,
} from "@/features/wallet/hooks";
import {
  WALLET_FILTERS,
  buildWalletMonth,
  errorInMonth,
  walletMonthState,
} from "@/features/wallet/month-view";
import { walletKeys } from "@/features/wallet/query-keys";
import type { BillRowView, MonthError, WalletFilter } from "@/features/wallet/month-view";
import { monthKey, monthLabel } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";

type WalletView = "month" | "fixed";

function WalletSwitcher({
  view,
  onChange,
}: {
  view: WalletView;
  onChange: (view: WalletView) => void;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.switcher}>
      <Segmented
        label={t.wallet.viewLabel}
        options={[
          { value: "month", label: t.wallet.viewMonth },
          { value: "fixed", label: t.wallet.viewFixed },
        ]}
        value={view}
        onChange={onChange}
      />
    </View>
  );
}

export default function WalletScreen() {
  const [view, setView] = useState<WalletView>("month");
  const [month, setMonth] = useState(() => monthKey());

  if (view === "fixed") {
    return <FixedCostsScreen switcher={<WalletSwitcher view={view} onChange={setView} />} />;
  }
  return (
    <MonthScreen
      month={month}
      onMonth={setMonth}
      switcher={<WalletSwitcher view={view} onChange={setView} />}
    />
  );
}

function MonthScreen({
  month,
  onMonth,
  switcher,
}: {
  month: string;
  onMonth: (month: string) => void;
  switcher: ReactNode;
}) {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const { currency: preferredCurrency } = useCurrencyPreference();
  const rates = useRatesLatest();
  const [filter, setFilter] = useState<WalletFilter>("all");
  const [error, setError] = useState<MonthError | null>(null);
  const inFlight = useRef(false);

  const qc = useQueryClient();
  const dashboard = useWalletDashboard(month);
  const confirmEntry = useConfirmEntry();
  const unconfirmEntry = useUnconfirmEntry();
  const unskipEntry = useUnskipEntry();
  const skipEntry = useSkipEntry();
  const pendingConfirm = useMutationState({
    filters: { mutationKey: walletKeys.confirmEntry, status: "pending" },
    select: (mutation) => entryIdOf(mutation.state.variables),
  }).filter((id): id is string => typeof id === "string");
  const pendingUnconfirm = useMutationState({
    filters: { mutationKey: walletKeys.unconfirmEntry, status: "pending" },
    select: (mutation) => mutation.state.variables as string | undefined,
  }).filter((id): id is string => typeof id === "string");
  const pendingUnskip = useMutationState({
    filters: { mutationKey: walletKeys.unskipEntry, status: "pending" },
    select: (mutation) => mutation.state.variables as string | undefined,
  }).filter((id): id is string => typeof id === "string");
  const pendingSkip = useMutationState({
    filters: { mutationKey: walletKeys.skipEntry, status: "pending" },
    select: (mutation) => mutation.state.variables as string | undefined,
  }).filter((id): id is string => typeof id === "string");

  const state = walletMonthState(month, dashboard.data?.month);
  const nav = state.nav;
  const busy =
    pendingConfirm.length > 0 ||
    pendingUnconfirm.length > 0 ||
    pendingUnskip.length > 0 ||
    pendingSkip.length > 0 ||
    confirmEntry.isPending ||
    unconfirmEntry.isPending ||
    unskipEntry.isPending ||
    skipEntry.isPending;
  const billError = errorInMonth(error, month);

  function changeMonth(next: string) {
    if (next === month) return;
    setError(null);
    onMonth(next);
  }

  function refresh() {
    setError(null);
    return refreshWithRates(
      () => dashboard.refetch(),
      () => rates.refetch(),
    );
  }

  const header = (
    <TabHeader
      title={t.tabs.wallet}
      action={
        <View style={styles.monthNav}>
          <IconButton
            icon={ChevronLeft}
            label={t.wallet.previousMonth}
            onPress={() => changeMonth(nav.previous)}
          />
          <Txt weight={600} style={styles.monthLabel}>
            {monthLabel(state.month, locale)}
          </Txt>
          <IconButton
            icon={ChevronRight}
            label={t.wallet.nextMonth}
            color={nav.next ? undefined : colors.borderStrong}
            disabled={!nav.next}
            onPress={() => {
              if (nav.next) changeMonth(nav.next);
            }}
          />
        </View>
      }
    />
  );

  if (!dashboard.data) {
    return (
      <Screen header={header} onRefresh={refresh}>
        {switcher}
        {dashboard.isError ? (
          <Notice action={t.common.retry} onAction={refresh}>
            {errorMessage(dashboard.error, t.wallet.loadError, t)}
          </Notice>
        ) : (
          <Loading />
        )}
      </Screen>
    );
  }

  const data = dashboard.data;
  const view = buildWalletMonth({
    month: data.month,
    pendingBills: data.pendingBills,
    paidBills: data.paidBills,
    expectedIncome: data.expectedIncome ?? [],
    totalsByCurrency: data.totalsByCurrency,
    recentEntries: data.recentEntries,
    filter,
    locale,
    t,
    preferredCurrency,
    rates: rates.data,
  });

  function rowPending(row: BillRowView): boolean {
    if (!row.entryId) return false;
    if (row.action === "confirm") {
      return (
        pendingConfirm.includes(row.entryId) ||
        (confirmEntry.isPending && entryIdOf(confirmEntry.variables) === row.entryId)
      );
    }
    if (row.action === "unconfirm") {
      return (
        pendingUnconfirm.includes(row.entryId) ||
        (unconfirmEntry.isPending && unconfirmEntry.variables === row.entryId)
      );
    }
    if (row.action === "unskip") {
      return (
        pendingUnskip.includes(row.entryId) ||
        (unskipEntry.isPending && unskipEntry.variables === row.entryId)
      );
    }
    return false;
  }

  function skipPending(row: BillRowView): boolean {
    if (!row.entryId) return false;
    return (
      pendingSkip.includes(row.entryId) ||
      (skipEntry.isPending && skipEntry.variables === row.entryId)
    );
  }

  function runBillAction(row: BillRowView, action: EntryAction) {
    if (!row.entryId || inFlight.current || !state.ready) return;
    if (isEntryActionPending(qc, action, row.entryId)) return;
    inFlight.current = true;
    setError(null);
    const entryId = row.entryId;
    const actionMonth = month;
    const isIncome = row.kind === "income" || row.kind === "incomeToday";
    const fallback =
      action === "confirm"
        ? isIncome
          ? t.wallet.incomeConfirmError
          : t.wallet.confirmError
        : action === "skip"
          ? t.wallet.skipError
          : t.wallet.undoError;
    const callbacks = {
      onError: (e: unknown) =>
        setError({ month: actionMonth, message: errorMessage(e, fallback, t) }),
      onSettled: () => {
        inFlight.current = false;
      },
    };
    if (action === "confirm") confirmEntry.mutate(row.confirm!, callbacks);
    else if (action === "unconfirm") unconfirmEntry.mutate(entryId, callbacks);
    else if (action === "unskip") unskipEntry.mutate(entryId, callbacks);
    else skipEntry.mutate(entryId, callbacks);
  }

  function editAmount(billId: string) {
    router.push({ pathname: "/bill/[billId]", params: { billId, month: data.month } });
  }

  return (
    <Screen
      header={header}
      onRefresh={refresh}
      fab={<Fab label={t.common.addExpense} onPress={() => router.push("/add")} />}
    >
      {switcher}
      {dashboard.isError ? (
        <FormError>{errorMessage(dashboard.error, t.wallet.loadError, t)}</FormError>
      ) : null}

      <MoneyCard
        amount={Math.abs(view.card.net)}
        currency={view.card.currency}
        label={view.card.label}
        footer={
          <>
            <CardFact>{view.card.inLabel}</CardFact>
            <CardFact>{view.card.outLabel}</CardFact>
          </>
        }
      />
      {view.card.rateNote ? (
        <Caption style={styles.other}>{view.card.rateNote}</Caption>
      ) : (
        view.card.others.map((other) => (
          <Caption key={other.currency} style={styles.other}>
            {other.label}
          </Caption>
        ))
      )}

      {view.bills.visible ? (
        <>
          <SectionHeading
            action={
              view.bills.progressLabel ? <Caption>{view.bills.progressLabel}</Caption> : undefined
            }
          >
            {t.wallet.bills}
          </SectionHeading>
          {billError ? <FormError>{billError}</FormError> : null}
          {view.bills.total > 0 ? (
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{
                min: 0,
                max: view.bills.total,
                now: view.bills.paid,
              }}
              style={[styles.progress, { backgroundColor: colors.secondary }]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: colors.cyan,
                    width: `${view.bills.percent}%` as `${number}%`,
                  },
                ]}
              />
            </View>
          ) : null}
          {view.bills.rows.map((row, i) => (
            <View
              key={row.key}
              style={
                i < view.bills.rows.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.borderSubtle,
                }
              }
            >
              <Row
                title={row.title}
                caption={row.caption}
                captionColor={
                  row.kind === "unpaid"
                    ? undefined
                    : row.kind === "income" || row.kind === "incomeToday"
                      ? colors.accentText
                      : colors.winkText
                }
                minHeight={68}
                last
                right={
                  row.action && row.actionLabel ? (
                    <SmallButton
                      label={row.actionLabel}
                      accessibilityLabel={row.actionAccessibilityLabel ?? undefined}
                      loading={rowPending(row)}
                      disabled={busy || !state.ready}
                      onPress={() => runBillAction(row, row.action!)}
                    />
                  ) : null
                }
              />
              {row.change ? (
                <TextButton
                  label={row.change.label}
                  accessibilityLabel={row.change.accessibilityLabel}
                  disabled={busy || !state.ready}
                  onPress={() => editAmount(row.change!.billId)}
                  style={styles.underRow}
                />
              ) : null}
              {row.skip ? (
                <TextButton
                  label={row.skip.label}
                  accessibilityLabel={row.skip.accessibilityLabel}
                  loading={skipPending(row)}
                  disabled={busy || !state.ready}
                  onPress={() => runBillAction(row, "skip")}
                  style={row.change ? styles.secondUnderRow : styles.underRow}
                />
              ) : null}
            </View>
          ))}
        </>
      ) : null}

      <SectionHeading
        action={
          <View style={styles.filter}>
            <Segmented
              label={t.wallet.filterLabel}
              options={WALLET_FILTERS.map((value) => ({
                value,
                label: t.wallet.filters[value],
              }))}
              value={filter}
              onChange={setFilter}
            />
          </View>
        }
      >
        {t.wallet.movements}
      </SectionHeading>
      {view.movements.map((movement, i) => (
        <Row
          key={movement.id}
          title={movement.title}
          caption={movement.caption}
          minHeight={60}
          last={i === view.movements.length - 1}
          right={
            <Figure color={movement.income ? colors.accentText : undefined}>
              {movement.amount}
            </Figure>
          }
        />
      ))}
      {view.movementsEmpty ? <Notice>{view.movementsEmpty}</Notice> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  switcher: { paddingBottom: 16 },
  monthNav: { flexDirection: "row", alignItems: "center" },
  monthLabel: { minWidth: 76, textAlign: "center" },
  other: { paddingTop: 8 },
  progress: { height: 6, borderRadius: 3, overflow: "hidden", marginBottom: 4 },
  progressFill: { height: 6, borderRadius: 3 },
  filter: { width: 204 },
  // Pulled up under the row's text, as the canvas draws it.
  underRow: { marginTop: -8 },
  secondUnderRow: { marginTop: -10 },
});
