import type { PaymentMethod } from "@rakoi/domain/constants";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AmountInput } from "@/components/marea/amount-input";
import { Cta } from "@/components/marea/buttons";
import { Field, FormError } from "@/components/marea/field";
import { Sheet, SheetCancel } from "@/components/marea/sheet";
import { useI18n } from "@/components/marea/i18n";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { errorMessage } from "@/lib/error-message";
import { centsToInput, currencyExponent, formatAmount, parseAmountToCents } from "@/lib/format";
import { settleHint, settleTitle } from "./expense-view";
import { useSettleDebt } from "./hooks";
import { PAYMENT_METHOD_OPTIONS, paymentMethodLabel } from "./payment-methods";
import type { SimplifiedDebt } from "./types";

/** Records a payment towards a debt between you and someone else. */
export function SettleSheet({
  groupId,
  debt,
  pending,
  payable,
  creditorIsOffline,
  names,
  currentMemberId,
  currency,
  onClose,
}: {
  groupId: string;
  debt: SimplifiedDebt;
  /** Already sent and not confirmed yet, so it cannot be paid again. */
  pending: number;
  /** The most that can be registered now. */
  payable: number;
  /** Nobody can confirm the payment until that person has an account. */
  creditorIsOffline: boolean;
  names: Record<string, string>;
  currentMemberId: string;
  currency: string;
  onClose: () => void;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const decimalPlaces = currencyExponent(currency);
  const [amount, setAmount] = useState(centsToInput(payable, decimalPlaces));
  const [method, setMethod] = useState<PaymentMethod>(PAYMENT_METHOD_OPTIONS[0]!);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const settle = useSettleDebt(groupId);
  const hint = settleHint({
    debt,
    pending,
    payable,
    creditorIsOffline,
    names,
    currency,
    t,
  });

  function handleConfirm() {
    const payAmount = parseAmountToCents(amount, decimalPlaces);
    if (payAmount === null || payAmount <= 0) {
      setError(t.settle.invalidAmount);
      return;
    }
    if (payAmount > payable) {
      setError(t.settle.limit(formatAmount(payable, currency)));
      return;
    }
    setError(null);
    settle.mutate(
      {
        groupId,
        debtorId: debt.fromMemberId,
        creditorId: debt.toMemberId,
        debtAmount: debt.amount,
        payAmount,
        fromCurrency: currency,
        method,
        note: note.trim() || undefined,
      },
      {
        onSuccess: onClose,
        onError: (e) => setError(errorMessage(e, t.settle.error, t)),
      },
    );
  }

  return (
    <Sheet label={t.settle.sheetLabel} onClose={onClose}>
      <Txt weight={500} style={styles.title}>
        {settleTitle(debt, names, currentMemberId, t)}
      </Txt>
      <AmountInput
        label={t.settle.amount}
        value={amount}
        onChange={setAmount}
        currency={currency}
      />
      {hint ? <Caption style={styles.hint}>{hint}</Caption> : null}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t.settle.method}
        style={styles.methods}
      >
        {PAYMENT_METHOD_OPTIONS.map((option) => {
          const selected = option === method;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setMethod(option)}
              style={[
                styles.method,
                { backgroundColor: selected ? colors.text : colors.secondary },
              ]}
            >
              <Txt weight={600} color={selected ? colors.page : colors.text}>
                {paymentMethodLabel(option, t)}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      <Field
        label={t.settle.note}
        placeholder={t.settle.notePlaceholder}
        value={note}
        onChangeText={setNote}
      />
      <View style={styles.space} />
      <FormError>{error}</FormError>
      <Cta label={t.settle.submit} loading={settle.isPending} onPress={handleConfirm} />
      <SheetCancel onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingBottom: 8 },
  hint: { paddingTop: 12 },
  methods: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 20 },
  method: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, justifyContent: "center" },
  space: { height: 24 },
});
