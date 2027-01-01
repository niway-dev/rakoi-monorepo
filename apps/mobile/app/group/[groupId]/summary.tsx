import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams } from "expo-router";
import { Check, Copy, MessageCircle } from "lucide-react-native";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { Cta, TextButton } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Screen, StackHeader } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Figure, Title, Txt } from "@/components/marea/text";
import {
  debtsByCurrency,
  expenseTotalsByCurrency,
  paymentsSentence,
} from "@/features/expenses/expense-view";
import { useGroupBalances, useGroupDetail } from "@/features/expenses/hooks";
import { useShareSummary } from "@/features/sharing/hooks";
import { buildSummaryMessage, whatsappUrl } from "@/features/sharing/share-message";
import { dateRange } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { formatAmount } from "@/lib/format";
import { shortNames } from "@/lib/names";
import { plural } from "@/lib/plural";

/** What the group will see behind the shared link. */
export default function SummaryScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const detail = useGroupDetail(groupId);
  const balances = useGroupBalances(groupId);
  const share = useShareSummary(groupId);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const header = <StackHeader close title={t.summary.title} />;

  if (!detail.data || !balances.data) {
    const failure = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={header}
        error={failure ? errorMessage(failure, t.summary.loadError, t) : null}
        onRetry={() => Promise.all([detail.refetch(), balances.refetch()])}
      />
    );
  }

  const { group, members } = detail.data;
  const { expenses, totalExpenses } = balances.data;
  const currency = group.currencyCode;
  // Other people read this one, so nobody is "Tú".
  const names = shortNames(members, "", t);
  const nameOf = (id: string, fallback: string) => names[id] ?? fallback;
  const totals = expenseTotalsByCurrency(group.totalExpensesByCurrency, currency, totalExpenses);
  const primaryTotal = totals[0]!;
  const otherTotals = totals.slice(1);
  const debts = debtsByCurrency(balances.data, currency);

  async function withLink(send: (url: string) => Promise<unknown>) {
    setError(null);
    try {
      await send(await share.mutateAsync());
    } catch (e) {
      setError(errorMessage(e, t.summary.shareError, t));
    }
  }

  return (
    <Screen
      header={header}
      footer={
        <>
          <FormError>{error}</FormError>
          <Cta
            quiet
            icon={MessageCircle}
            label={t.summary.sendWhatsapp}
            loading={share.isPending}
            onPress={() =>
              withLink((url) =>
                Linking.openURL(whatsappUrl(buildSummaryMessage(group.name, url, t))),
              )
            }
          />
          <TextButton
            icon={copied ? Check : Copy}
            label={copied ? t.summary.linkCopied : t.summary.copyLink}
            disabled={share.isPending}
            style={styles.copy}
            onPress={() =>
              withLink(async (url) => {
                await Clipboard.setStringAsync(url);
                setCopied(true);
              })
            }
          />
        </>
      }
    >
      <View
        style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}
      >
        <View style={[styles.inner, styles.heading]}>
          <Title size={18} color={colors.accentText} accessibilityRole="text">
            Rakoi
          </Title>
          <Title size={34} style={styles.name}>
            {group.name}
          </Title>
          {expenses.length > 0 ? (
            <Caption>
              {dateRange(
                expenses.map((e) => e.createdAt),
                locale,
              )}
            </Caption>
          ) : null}
        </View>
        <MoneyCard
          amount={primaryTotal.amountMinor}
          currency={primaryTotal.currency}
          // The card is narrower here than on the other screens.
          maxSize={52}
          label={t.summary.spent}
          more={otherTotals.map((total) => ({
            label: "",
            amount: total.amountMinor,
            currency: total.currency,
          }))}
          footer={
            <>
              <CardFact>{plural(members.length, t.nouns.people)}</CardFact>
              <CardFact>{plural(expenses.length, t.nouns.expenses)}</CardFact>
            </>
          }
        />
        <View style={[styles.inner, styles.debts]}>
          {debts.map((debt, i) => (
            <View
              key={`${debt.fromMemberId}-${debt.toMemberId}-${debt.currency}`}
              style={[
                styles.debt,
                i < debts.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.borderSubtle,
                },
              ]}
            >
              <Txt weight={500} style={styles.debtText}>
                {t.summary.pays(
                  nameOf(debt.fromMemberId, debt.fromName),
                  nameOf(debt.toMemberId, debt.toName),
                )}
              </Txt>
              <Figure>{formatAmount(debt.amount, debt.currency)}</Figure>
            </View>
          ))}
          <Txt weight={600} color={colors.winkText} style={styles.outcome}>
            {paymentsSentence(debts.length, t)}
          </Txt>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 20,
  },
  inner: { paddingHorizontal: 4 },
  name: { paddingTop: 20, paddingBottom: 4 },
  heading: { paddingBottom: 20 },
  debts: { paddingTop: 16 },
  debt: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 52,
  },
  debtText: { flexShrink: 1 },
  outcome: { paddingTop: 12 },
  copy: { alignSelf: "center", marginBottom: -12 },
});
