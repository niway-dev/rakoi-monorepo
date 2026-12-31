import type { PaymentMethod } from "@rakoi/domain/constants";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AmountInput } from "@/components/marea/amount-input";
import { Cta } from "@/components/marea/buttons";
import { Field, FormError } from "@/components/marea/field";
import { Sheet, SheetCancel } from "@/components/marea/sheet";
import { useMarea } from "@/components/marea/theme";
import { Txt } from "@/components/marea/text";
import { errorMessage } from "@/lib/error-message";
import { centsToInput, formatAmount, parseAmountToCents } from "@/lib/format";
import { settleTitle } from "./expense-view";
import { useSettleDebt } from "./hooks";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHOD_OPTIONS } from "./payment-methods";
import type { SimplifiedDebt } from "./types";

/** Records a payment towards a debt between you and someone else. */
export function SettleSheet({
  groupId,
  debt,
  pending,
  names,
  currency,
  onClose,
}: {
  groupId: string;
  debt: SimplifiedDebt;
  /** Already sent and not confirmed yet, so it cannot be paid again. */
  pending: number;
  names: Record<string, string>;
  currency: string;
  onClose: () => void;
}) {
  const { colors } = useMarea();
  const remaining = debt.amount - pending;
  const [amount, setAmount] = useState(centsToInput(remaining));
  const [method, setMethod] = useState<PaymentMethod>(PAYMENT_METHOD_OPTIONS[0]!);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const settle = useSettleDebt(groupId);

  function handleConfirm() {
    const payAmount = parseAmountToCents(amount);
    if (payAmount === null || payAmount <= 0) {
      setError("Ingresa un monto válido.");
      return;
    }
    if (payAmount > remaining) {
      setError(`No puede superar la deuda (${formatAmount(remaining, currency)}).`);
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
        method,
        note: note.trim() || undefined,
      },
      {
        onSuccess: onClose,
        onError: (e) =>
          setError(errorMessage(e, "No pudimos registrar el pago. Inténtalo otra vez.")),
      },
    );
  }

  return (
    <Sheet label="Registrar pago" onClose={onClose}>
      <Txt weight={500} style={styles.title}>
        {settleTitle(debt, names)}
      </Txt>
      <AmountInput label="Monto a pagar" value={amount} onChange={setAmount} currency={currency} />
      <View accessibilityRole="radiogroup" accessibilityLabel="Método" style={styles.methods}>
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
                {PAYMENT_METHOD_LABELS[option]}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      <Field
        label="Nota (opcional)"
        placeholder="Primera parte, último saldo"
        value={note}
        onChangeText={setNote}
      />
      <View style={styles.space} />
      <FormError>{error}</FormError>
      <Cta label="Registrar pago" loading={settle.isPending} onPress={handleConfirm} />
      <SheetCancel onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingBottom: 8 },
  methods: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 20 },
  method: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, justifyContent: "center" },
  space: { height: 24 },
});
