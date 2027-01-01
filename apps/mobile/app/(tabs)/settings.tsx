import { router } from "expo-router";
import { LogOut } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { Icon } from "@/components/marea/icon";
import { ValueRow } from "@/components/marea/row";
import { PageTitle, Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Segmented } from "@/components/marea/segmented";
import { useMarea } from "@/components/marea/theme";
import { signOut, useSession } from "@/lib/auth-client";
import { LOCALES } from "@/lib/locale-preference";
import { queryClient } from "@/lib/query-client";
import { THEME_PREFERENCES } from "@/lib/theme-preference";

export default function SettingsScreen() {
  const { colors, preference, setPreference } = useMarea();
  const { locale, setLocale, t } = useI18n();
  const { data: session } = useSession();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    setLeaving(true);
    const result = await signOut().catch(() => null);
    setLeaving(false);
    if (!result || result.error) {
      setError(t.settings.signOutError);
      return;
    }
    // The next account on this phone must not see this one's data.
    queryClient.clear();
    router.replace("/(auth)/sign-in");
  }

  return (
    <Screen header={<TabHeader title={t.settings.title} />}>
      <PageTitle subtitle={session?.user.email} gap={12}>
        {session?.user.name ?? ""}
      </PageTitle>
      <SectionHeading top={8} bottom={8}>
        {t.settings.language}
      </SectionHeading>
      <Segmented
        label={t.settings.language}
        options={LOCALES.map((value) => ({ value, label: t.settings.languages[value] }))}
        value={locale}
        onChange={setLocale}
      />
      <SectionHeading top={20} bottom={8}>
        {t.settings.theme}
      </SectionHeading>
      <Segmented
        label={t.settings.theme}
        options={THEME_PREFERENCES.map((value) => ({ value, label: t.themes[value] }))}
        value={preference}
        onChange={setPreference}
      />
      <View style={styles.signOut}>
        <ValueRow
          strong="label"
          minHeight={64}
          left={<Icon icon={LogOut} size={22} color={colors.text2} />}
          label={leaving ? t.settings.signingOut : t.settings.signOut}
          onPress={leaving ? undefined : handleSignOut}
          last
        />
      </View>
      <FormError>{error}</FormError>
    </Screen>
  );
}

const styles = StyleSheet.create({
  signOut: { paddingTop: 20 },
});
