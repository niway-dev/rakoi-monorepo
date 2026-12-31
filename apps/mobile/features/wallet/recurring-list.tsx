import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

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
import { errorMessage } from "@/lib/error-message";

import { useBills, useGroupRecurring, useUpdateBill } from "./hooks";
import { buildRecurringView } from "./recurring-view";

/** The Fijos view of Billetera: recurring bills with their switches and group shares. */
export function FixedCostsScreen({ switcher }: { switcher: ReactNode }) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const bills = useBills();
  const groupRecurring = useGroupRecurring();
  const updateBill = useUpdateBill();
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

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
    setError(null);
    return Promise.all([bills.refetch(), groupRecurring.refetch()]);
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
  });
  const actionsDisabled = updateBill.isPending || !ready;

  function toggle(id: string, active: boolean) {
    if (inFlight.current || updateBill.isPending || !ready) return;
    setError(null);
    inFlight.current = true;
    updateBill.mutate(
      { id, active: !active },
      {
        onError: (e) => setError(errorMessage(e, t.wallet.fixedToggleError, t)),
        onSettled: () => {
          inFlight.current = false;
        },
      },
    );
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
      {view.card.others.map((other) => (
        <Caption key={other.currency} style={styles.other}>
          {other.label}
        </Caption>
      ))}
      {error ? <FormError>{error}</FormError> : null}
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
                    disabled={actionsDisabled}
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
