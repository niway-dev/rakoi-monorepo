import { router } from "expo-router";
import { Languages, LogOut, Moon } from "lucide-react-native";
import { useState } from "react";

import { FormError } from "@/components/marea/field";
import { Icon } from "@/components/marea/icon";
import { ValueRow } from "@/components/marea/row";
import { PageTitle, Screen, TabHeader } from "@/components/marea/screen";
import { OptionSheet } from "@/components/marea/sheet";
import { useMarea } from "@/components/marea/theme";
import { signOut, useSession } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";
import { THEME_LABELS, THEME_PREFERENCES } from "@/lib/theme-preference";

export default function SettingsScreen() {
  const { colors, preference, setPreference } = useMarea();
  const { data: session } = useSession();
  const [choosingTheme, setChoosingTheme] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    setLeaving(true);
    const result = await signOut().catch(() => null);
    setLeaving(false);
    if (!result || result.error) {
      setError("No pudimos cerrar tu sesión. Inténtalo otra vez.");
      return;
    }
    // The next account on this phone must not see this one's data.
    queryClient.clear();
    router.replace("/(auth)/sign-in");
  }

  return (
    <>
      <Screen header={<TabHeader title="Ajustes" />}>
        <PageTitle subtitle={session?.user.email} gap={20}>
          {session?.user.name ?? ""}
        </PageTitle>
        <ValueRow
          strong="label"
          minHeight={64}
          left={<Icon icon={Moon} size={22} color={colors.text2} />}
          label="Tema"
          value={THEME_LABELS[preference]}
          onPress={() => setChoosingTheme(true)}
        />
        <ValueRow
          strong="label"
          minHeight={64}
          left={<Icon icon={Languages} size={22} color={colors.text2} />}
          label="Idioma"
          value="Español"
        />
        <ValueRow
          strong="label"
          minHeight={64}
          left={<Icon icon={LogOut} size={22} color={colors.text2} />}
          label={leaving ? "Cerrando sesión…" : "Cerrar sesión"}
          onPress={leaving ? undefined : handleSignOut}
          last
        />
        <FormError>{error}</FormError>
      </Screen>
      {choosingTheme ? (
        <OptionSheet
          title="Tema"
          options={THEME_PREFERENCES.map((value) => ({ value, label: THEME_LABELS[value] }))}
          selected={preference}
          onSelect={setPreference}
          onClose={() => setChoosingTheme(false)}
        />
      ) : null}
    </>
  );
}
