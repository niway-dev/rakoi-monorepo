import { CURRENCIES, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import type { LedgerEntryType } from "@rakoi/domain/constants";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { AmountInput } from "@/components/marea/amount-input";
import { Cta } from "@/components/marea/buttons";
import { Field, FormError } from "@/components/marea/field";
import { Segmented } from "@/components/marea/segmented";
import { Sheet, SheetCancel } from "@/components/marea/sheet";
import { Title } from "@/components/marea/text";
import { useI18n } from "@/components/marea/i18n";
import { errorMessage } from "@/lib/error-message";
import { buildEntryInput } from "./entry-input";
import { useCreateEntry } from "./hooks";

const TYPE_OPTIONS: { value: LedgerEntryType; label: string }[] = [
  { value: LEDGER_ENTRY_TYPE.EXPENSE, label: "Salió" },
  { value: LEDGER_ENTRY_TYPE.INCOME, label: "Entró" },
];

export function EntrySheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [type, setType] = useState<LedgerEntryType>(LEDGER_ENTRY_TYPE.EXPENSE);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const createEntry = useCreateEntry();

  function handleSave() {
    const result = buildEntryInput({ type, amount, description });
    if (!result.input) return setError(result.error);
    setError(null);
    createEntry.mutate(result.input, {
      onSuccess: onClose,
      onError: (e) =>
        setError(errorMessage(e, "No pudimos guardar el movimiento. Inténtalo otra vez.", t)),
    });
  }

  return (
    <Sheet label="Nuevo movimiento" onClose={onClose}>
      <Title size={20} style={styles.title}>
        Nuevo movimiento
      </Title>
      <Segmented label="Tipo" options={TYPE_OPTIONS} value={type} onChange={setType} />
      <View style={styles.amount}>
        <AmountInput
          label="Monto"
          value={amount}
          onChange={setAmount}
          currency={CURRENCIES.PEN}
          autoFocus
        />
      </View>
      <Field
        label="¿En qué?"
        placeholder={type === LEDGER_ENTRY_TYPE.INCOME ? "Sueldo, venta" : "Mercado, pasajes"}
        value={description}
        onChangeText={setDescription}
      />
      <View style={styles.space} />
      <FormError>{error}</FormError>
      <Cta label="Guardar movimiento" loading={createEntry.isPending} onPress={handleSave} />
      <SheetCancel onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingBottom: 16 },
  amount: { paddingVertical: 20 },
  space: { height: 24 },
});
