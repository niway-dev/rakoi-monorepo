import { router } from "expo-router";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { IconButton, SmallButton } from "@/components/marea/buttons";
import { Fab } from "@/components/marea/fab";
import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Row } from "@/components/marea/row";
import { Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Segmented } from "@/components/marea/segmented";
import { Notice, PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Figure, Txt } from "@/components/marea/text";
import {
  useConfirmEntry,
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
import type { BillRowView, MonthError, WalletFilter } from "@/features/wallet/month-view";
import { monthKey, monthLabel } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";

export default function WalletScreen() {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const [month, setMonth] = useState(() => monthKey());
  const [filter, setFilter] = useState<WalletFilter>("all");
  const [error, setError] = useState<MonthError | null>(null);
  const inFlight = useRef(false);

  const dashboard = useWalletDashboard(month);
  const confirmEntry = useConfirmEntry();
  const unconfirmEntry = useUnconfirmEntry();
  const unskipEntry = useUnskipEntry();

  const state = walletMonthState(month, dashboard.data?.month);
  const nav = state.nav;
  const busy = confirmEntry.isPending || unconfirmEntry.isPending || unskipEntry.isPending;
  const billError = errorInMonth(error, month);

  function changeMonth(next: string) {
    if (next === month) return;
    setError(null);
    setMonth(next);
  }

  function refresh() {
    setError(null);
    return dashboard.refetch();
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
      <PendingScreen
        header={header}
        error={dashboard.isError ? errorMessage(dashboard.error, t.wallet.loadError, t) : null}
        onRetry={refresh}
      />
    );
  }

  const data = dashboard.data;
  const view = buildWalletMonth({
    month: data.month,
    pendingBills: data.pendingBills,
    paidBills: data.paidBills,
    totalsByCurrency: data.totalsByCurrency,
    recentEntries: data.recentEntries,
    filter,
    locale,
    t,
  });

  function rowPending(row: BillRowView): boolean {
    if (!row.entryId) return false;
    if (row.action === "confirm") {
      return confirmEntry.isPending && confirmEntry.variables === row.entryId;
    }
    if (row.action === "unconfirm") {
      return unconfirmEntry.isPending && unconfirmEntry.variables === row.entryId;
    }
    if (row.action === "unskip") {
      return unskipEntry.isPending && unskipEntry.variables === row.entryId;
    }
    return false;
  }

  function runBillAction(row: BillRowView) {
    if (!row.entryId || !row.action || inFlight.current || !state.ready) return;
    inFlight.current = true;
    setError(null);
    const entryId = row.entryId;
    const actionMonth = month;
    const fallback = row.action === "confirm" ? t.wallet.confirmError : t.wallet.undoError;
    const callbacks = {
      onError: (e: unknown) =>
        setError({ month: actionMonth, message: errorMessage(e, fallback, t) }),
      onSettled: () => {
        inFlight.current = false;
      },
    };
    if (row.action === "confirm") confirmEntry.mutate(entryId, callbacks);
    else if (row.action === "unconfirm") unconfirmEntry.mutate(entryId, callbacks);
    else unskipEntry.mutate(entryId, callbacks);
  }

  return (
    <Screen
      header={header}
      onRefresh={refresh}
      fab={<Fab label={t.common.addExpense} onPress={() => router.push("/add")} />}
    >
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
      {view.card.others.map((other) => (
        <Caption key={other.currency} style={styles.other}>
          {other.label}
        </Caption>
      ))}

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
            <Row
              key={row.key}
              title={row.title}
              caption={row.caption}
              captionColor={row.kind === "unpaid" ? undefined : colors.winkText}
              minHeight={68}
              last={i === view.bills.rows.length - 1}
              right={
                row.action && row.actionLabel ? (
                  <SmallButton
                    label={row.actionLabel}
                    accessibilityLabel={row.actionAccessibilityLabel ?? undefined}
                    loading={rowPending(row)}
                    disabled={busy || !state.ready}
                    onPress={() => runBillAction(row)}
                  />
                ) : null
              }
            />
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
  monthNav: { flexDirection: "row", alignItems: "center" },
  monthLabel: { minWidth: 76, textAlign: "center" },
  other: { paddingTop: 8 },
  progress: { height: 6, borderRadius: 3, overflow: "hidden", marginBottom: 4 },
  progressFill: { height: 6, borderRadius: 3 },
  filter: { width: 204 },
});
