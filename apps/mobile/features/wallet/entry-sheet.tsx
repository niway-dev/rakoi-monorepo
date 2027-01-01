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

export function EntrySheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const typeOptions: { value: LedgerEntryType; label: string }[] = [
    { value: LEDGER_ENTRY_TYPE.EXPENSE, label: t.wallet.sheet.expense },
    { value: LEDGER_ENTRY_TYPE.INCOME, label: t.wallet.sheet.income },
  ];
  const [type, setType] = useState<LedgerEntryType>(LEDGER_ENTRY_TYPE.EXPENSE);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const createEntry = useCreateEntry();

  function handleSave() {
    const result = buildEntryInput({ type, amount, description }, t);
    if (!result.input) return setError(result.error);
    setError(null);
    createEntry.mutate(result.input, {
      onSuccess: onClose,
      onError: (e) => setError(errorMessage(e, t.wallet.sheet.saveError, t)),
    });
  }

  return (
    <Sheet label={t.wallet.sheet.label} onClose={onClose}>
      <Title size={20} style={styles.title}>
        {t.wallet.sheet.title}
      </Title>
      <Segmented
        label={t.wallet.sheet.type}
        options={typeOptions}
        value={type}
        onChange={setType}
      />
      <View style={styles.amount}>
        <AmountInput
          label={t.wallet.sheet.amount}
          value={amount}
          onChange={setAmount}
          currency={CURRENCIES.PEN}
          autoFocus
        />
      </View>
      <Field
        label={t.wallet.sheet.whatFor}
        placeholder={
          type === LEDGER_ENTRY_TYPE.INCOME
            ? t.wallet.sheet.incomePlaceholder
            : t.wallet.sheet.expensePlaceholder
        }
        value={description}
        onChangeText={setDescription}
      />
      <View style={styles.space} />
      <FormError>{error}</FormError>
      <Cta label={t.wallet.sheet.save} loading={createEntry.isPending} onPress={handleSave} />
      <SheetCancel onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingBottom: 16 },
  amount: { paddingVertical: 20 },
  space: { height: 24 },
});
