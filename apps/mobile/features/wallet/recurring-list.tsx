import { router } from "expo-router";
import { useMutationState, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { useCurrencyPreference } from "@/components/marea/currency";
import { Fab } from "@/components/marea/fab";
import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { Icon } from "@/components/marea/icon";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Row } from "@/components/marea/row";
import { Screen, TabHeader } from "@/components/marea/screen";
import { Loading, Notice } from "@/components/marea/states";
import { Switch } from "@/components/marea/switch";
import { useMarea } from "@/components/marea/theme";
import { Caption, Figure } from "@/components/marea/text";
import { useRatesLatest } from "@/features/rates/hooks";
import { refreshWithRates } from "@/features/rates/refresh";
import { errorMessage } from "@/lib/error-message";

import { clearFailedBillToggles, isBillPending } from "./bill-toggle";
import type { UpdateBillVariables } from "./bill-toggle";
import { useBills, useGroupRecurring, useUpdateBill } from "./hooks";
import { walletKeys } from "./query-keys";
import { buildRecurringView } from "./recurring-view";

/** The Fijos view of Billetera: recurring bills with their switches and group shares. */
export function FixedCostsScreen({ switcher }: { switcher: ReactNode }) {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const { currency: preferredCurrency } = useCurrencyPreference();
  const rates = useRatesLatest();
  const qc = useQueryClient();
  const bills = useBills();
  const groupRecurring = useGroupRecurring();
  const updateBill = useUpdateBill();
  const pendingIds = new Set(
    useMutationState({
      filters: { mutationKey: walletKeys.updateBill, status: "pending" },
      select: (mutation) => (mutation.state.variables as UpdateBillVariables | undefined)?.id,
    }).filter((id): id is string => typeof id === "string"),
  );
  const toggleErrors = useMutationState({
    filters: { mutationKey: walletKeys.updateBill, status: "error" },
    select: (mutation) => mutation.state.error,
  });
  const toggleError = toggleErrors[toggleErrors.length - 1] ?? null;
  const toggleErrorMessage = toggleError
    ? errorMessage(toggleError, t.wallet.fixedToggleError, t)
    : null;

  const hasData = bills.data !== undefined && groupRecurring.data !== undefined;
  const loadError = bills.error ?? groupRecurring.error;
  const loadErrorMessage = loadError ? errorMessage(loadError, t.wallet.fixedLoadError, t) : null;
  const ready = hasData && !bills.isError && !groupRecurring.isError;
  const header = <TabHeader title={t.tabs.wallet} />;
  const fab = (
    <Fab
      label={t.common.addExpense}
      onPress={() => router.push({ pathname: "/add", params: { repeat: "month" } })}
    />
  );

  function retry() {
    clearFailedBillToggles(qc);
    return refreshWithRates(
      () => Promise.all([bills.refetch(), groupRecurring.refetch()]),
      () => rates.refetch(),
    );
  }

  if (!hasData) {
    return (
      <Screen header={header} onRefresh={retry} fab={fab}>
        {switcher}
        {loadErrorMessage ? (
          <Notice action={t.common.retry} onAction={retry}>
            {loadErrorMessage}
          </Notice>
        ) : (
          <Loading />
        )}
      </Screen>
    );
  }

  const view = buildRecurringView({
    bills: bills.data,
    groupRecurring: groupRecurring.data,
    t,
    preferredCurrency,
    rates: rates.data,
    locale,
  });
  function toggle(id: string, active: boolean) {
    if (!ready || pendingIds.has(id) || isBillPending(qc, id)) return;
    clearFailedBillToggles(qc);
    updateBill.mutate({ id, active: !active });
  }

  return (
    <Screen header={header} onRefresh={retry} fab={fab}>
      {switcher}
      {loadErrorMessage ? (
        <Notice action={t.common.retry} onAction={retry}>
          {loadErrorMessage}
        </Notice>
      ) : null}
      <MoneyCard
        amount={view.card.monthly}
        currency={view.card.currency}
        label={view.card.title}
        footer={
          <>
            <CardFact>{view.card.yearlyLabel}</CardFact>
            <CardFact>{view.card.activeLabel}</CardFact>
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
      {toggleErrorMessage ? <FormError>{toggleErrorMessage}</FormError> : null}
      {view.empty ? (
        <Notice>{t.wallet.fixedEmpty}</Notice>
      ) : (
        <>
          {view.bills.length > 0 ? (
            <Caption style={styles.note}>{t.wallet.fixedInactiveNote}</Caption>
          ) : null}
          {view.bills.map((row, i) => (
            <Row
              key={row.id}
              title={row.title}
              caption={row.caption}
              minHeight={64}
              last={i === view.bills.length - 1 && view.groups.length === 0}
              right={
                <View style={styles.billRight}>
                  <Figure color={row.active ? undefined : colors.text2}>{row.amount}</Figure>
                  <Switch
                    checked={row.active}
                    label={row.toggleLabel}
                    disabled={!ready || pendingIds.has(row.id)}
                    onValueChange={() => toggle(row.id, row.active)}
                  />
                </View>
              }
            />
          ))}
          {view.groups.map((row, i) => (
            <Row
              key={row.key}
              title={row.title}
              caption={row.caption}
              minHeight={64}
              last={i === view.groups.length - 1}
              onPress={() => router.push(`/group/${row.groupId}`)}
              right={
                <View style={styles.groupRight}>
                  <Figure>{row.amount}</Figure>
                  <Icon icon={ChevronRight} size={18} color={colors.text2} />
                </View>
              }
            />
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  other: { paddingTop: 8 },
  billRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  groupRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  note: { paddingTop: 12, paddingBottom: 4 },
});
