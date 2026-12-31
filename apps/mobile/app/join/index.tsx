import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { Cta } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { fonts } from "@/constants/marea";
import { extractInviteCode } from "@/features/invites/invite-code";

/** Enter (or paste) an invite code or link, then go to the invitation. */
export default function JoinByCodeScreen() {
  const { colors } = useMarea();
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleContinue() {
    const code = extractInviteCode(input);
    if (!code) {
      setError("Código inválido. Son 8 caracteres (o pega el enlace de invitación).");
      return;
    }
    setError(null);
    router.push(`/join/${code}`);
  }

  return (
    <Screen
      header={<StackHeader />}
      footer={
        <>
          <FormError>{error}</FormError>
          <Cta label="Continuar" onPress={handleContinue} />
        </>
      }
    >
      <PageTitle gap={8}>¿Tienes un código?</PageTitle>
      <Txt color={colors.text2} style={styles.intro}>
        Escríbelo o pega el enlace que te mandaron.
      </Txt>
      <View style={[styles.code, { borderBottomColor: colors.borderAccent }]}>
        <Caption>Código</Caption>
        <TextInput
          value={input}
          onChangeText={(text) => {
            // A pasted link becomes its code, so what you see is what you send.
            setInput(extractInviteCode(text) ?? text);
            setError(null);
          }}
          accessibilityLabel="Código"
          placeholder="ABCD2345"
          placeholderTextColor={colors.text2}
          selectionColor={colors.borderAccent}
          autoCapitalize="characters"
          autoCorrect={false}
          maxFontSizeMultiplier={1}
          returnKeyType="go"
          onSubmitEditing={handleContinue}
          style={[styles.input, { color: colors.text }]}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { paddingBottom: 40 },
  code: { borderBottomWidth: 2 },
  input: {
    minHeight: 72,
    padding: 0,
    fontFamily: fonts[700],
    fontSize: 46,
    letterSpacing: 46 * 0.02,
    outlineStyle: "solid",
    outlineWidth: 0,
  },
});
