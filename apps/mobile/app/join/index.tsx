import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { Cta } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { useI18n } from "@/components/marea/i18n";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { fonts } from "@/constants/marea";
import { extractInviteCode } from "@/features/invites/invite-code";

/** Enter (or paste) an invite code or link, then go to the invitation. */
export default function JoinByCodeScreen() {
  const { colors } = useMarea();
  const { t } = useI18n();
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleContinue() {
    const code = extractInviteCode(input);
    if (!code) {
      setError(t.join.invalid);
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
          <Cta label={t.join.continue} onPress={handleContinue} />
        </>
      }
    >
      <PageTitle gap={8}>{t.join.title}</PageTitle>
      <Txt color={colors.text2} style={styles.intro}>
        {t.join.intro}
      </Txt>
      <View style={[styles.code, { borderBottomColor: colors.borderAccent }]}>
        <Caption>{t.join.code}</Caption>
        <TextInput
          value={input}
          onChangeText={(text) => {
            // A pasted link becomes its code, so what you see is what you send.
            setInput(extractInviteCode(text) ?? text);
            setError(null);
          }}
          accessibilityLabel={t.join.code}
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
