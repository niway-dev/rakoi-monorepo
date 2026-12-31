import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Cta, TextButton } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { HeroScreen } from "@/components/marea/hero-screen";
import { Logo } from "@/components/marea/logo";
import { useMarea } from "@/components/marea/theme";
import { Title, Txt } from "@/components/marea/text";

/** Frame shared by "Entrar" and "Crear cuenta". */
export function AuthScreen({
  title,
  gap,
  wavesHeight,
  submit,
  loading,
  error,
  onSubmit,
  question,
  other,
  onOther,
  children,
}: {
  title: string;
  /** Space between fields. */
  gap: number;
  wavesHeight?: number;
  submit: string;
  loading: boolean;
  error: string | null;
  onSubmit: () => void;
  question: string;
  other: string;
  onOther: () => void;
  /** The fields. */
  children: ReactNode;
}) {
  const { colors } = useMarea();
  return (
    <HeroScreen
      wavesHeight={wavesHeight}
      header={
        <View style={styles.logo}>
          <Logo height={56} />
        </View>
      }
      hero={
        <Title size={38} style={styles.title}>
          {title}
        </Title>
      }
    >
      <View style={[styles.fields, { gap }]}>{children}</View>
      <FormError>{error}</FormError>
      <Cta label={submit} loading={loading} onPress={onSubmit} />
      <View style={styles.other}>
        <Txt color={colors.text2}>{question}</Txt>
        <TextButton label={other} onPress={onOther} />
      </View>
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  logo: { paddingHorizontal: 20, paddingTop: 24 },
  title: { paddingBottom: 8 },
  fields: { paddingBottom: 28 },
  other: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingTop: 12,
  },
});
