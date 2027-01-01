import { CURRENCIES } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Cta } from "@/components/marea/buttons";
import { Field, FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { Segmented } from "@/components/marea/segmented";
import { Caption } from "@/components/marea/text";
import { useCreateGroup } from "@/features/expenses/hooks";
import { errorMessage } from "@/lib/error-message";

const CURRENCY_OPTIONS: { value: Currency; label: string }[] = [
  { value: CURRENCIES.PEN, label: "Soles" },
  { value: CURRENCIES.USD, label: "Dólares" },
];

export default function NewGroupScreen() {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [currencyCode, setCurrencyCode] = useState<Currency>(CURRENCIES.PEN);
  const [error, setError] = useState<string | null>(null);
  const createGroup = useCreateGroup();

  function handleSubmit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Ponle un nombre al grupo.");
      return;
    }
    setError(null);
    createGroup.mutate(
      { name: trimmed, description: description.trim() || undefined, currencyCode },
      {
        onSuccess: (group) => router.replace(`/group/${group.id}`),
        onError: (e) =>
          setError(errorMessage(e, "No pudimos crear el grupo. Inténtalo otra vez.", t)),
      },
    );
  }

  return (
    <Screen
      header={<StackHeader close />}
      footer={
        <>
          <FormError>{error}</FormError>
          <Cta label="Crear grupo" loading={createGroup.isPending} onPress={handleSubmit} />
        </>
      }
    >
      <PageTitle gap={28}>Nuevo grupo</PageTitle>
      <View style={styles.fields}>
        <Field
          label="Nombre"
          placeholder="Viaje a Japón"
          size={20}
          value={name}
          onChangeText={setName}
        />
        <Field
          label="Para qué es (opcional)"
          placeholder="Una línea basta"
          value={description}
          onChangeText={setDescription}
        />
        <View>
          <Caption style={styles.currency}>Moneda</Caption>
          <Segmented
            label="Moneda"
            options={CURRENCY_OPTIONS}
            value={currencyCode}
            onChange={setCurrencyCode}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 24 },
  currency: { paddingBottom: 8 },
});
