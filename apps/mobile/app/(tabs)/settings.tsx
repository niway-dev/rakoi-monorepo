import { router } from "expo-router";
import { Check, ChevronRight, LogOut } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useCurrencyPreference } from "@/components/marea/currency";
import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { Icon } from "@/components/marea/icon";
import { ValueRow } from "@/components/marea/row";
import { PageTitle, Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Segmented } from "@/components/marea/segmented";
import { Sheet } from "@/components/marea/sheet";
import { Figure, Title, Txt } from "@/components/marea/text";
import { useMarea } from "@/components/marea/theme";
import { signOut, useSession } from "@/lib/auth-client";
import { MAIN_CURRENCIES, OTHER_CURRENCIES } from "@/lib/currency-preference";
import type { CurrencyPreference } from "@/lib/currency-preference";
import { formatAmount, currencySymbol } from "@/lib/format";
import { LOCALES } from "@/lib/locale-preference";
import { queryClient } from "@/lib/query-client";
import { THEME_PREFERENCES } from "@/lib/theme-preference";

function CurrencyRow({
  code,
  label,
  selected,
  last,
  onPress,
}: {
  code: CurrencyPreference;
  label: string;
  selected: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { colors } = useMarea();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.currencyRow,
        !last && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
        pressed && styles.pressed,
      ]}
    >
      <Txt weight={600} color={colors.accentText} numberOfLines={1} style={styles.currencySymbol}>
        {currencySymbol(code)}
      </Txt>
      <Txt weight={selected ? 600 : 500} style={styles.currencyName}>
        {label}
      </Txt>
      {selected ? <Icon icon={Check} size={20} color={colors.accentText} /> : null}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { colors, preference, setPreference } = useMarea();
  const { currency, setCurrency } = useCurrencyPreference();
  const { locale, setLocale, t } = useI18n();
  const { data: session } = useSession();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickingOther, setPickingOther] = useState(false);
  const extra = (OTHER_CURRENCIES as readonly string[]).includes(currency) ? currency : null;
  const currencyChoices: CurrencyPreference[] = extra
    ? [...MAIN_CURRENCIES, extra]
    : [...MAIN_CURRENCIES];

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
      <SectionHeading top={20} bottom={0}>
        {t.settings.currency}
      </SectionHeading>
      <View>
        {currencyChoices.map((code) => (
          <CurrencyRow
            key={code}
            code={code}
            label={t.settings.currencies[code]}
            selected={currency === code}
            last={false}
            onPress={() => setCurrency(code)}
          />
        ))}
        <ValueRow
          label={t.settings.otherCurrency}
          strong="label"
          minHeight={52}
          last
          after={<Icon icon={ChevronRight} size={18} color={colors.text2} />}
          onPress={() => setPickingOther(true)}
        />
      </View>
      <View style={styles.sample}>
        <Txt color={colors.text2}>{t.settings.currencySample}</Txt>
        <Figure>{formatAmount(123450, currency)}</Figure>
      </View>
      <Txt color={colors.text2} size={14} leading={1.4} style={styles.note}>
        {t.settings.currencyNote}
      </Txt>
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
      {pickingOther ? (
        <Sheet label={t.settings.otherCurrency} onClose={() => setPickingOther(false)}>
          <Title size={20} style={styles.sheetTitle}>
            {t.settings.otherCurrency}
          </Title>
          {OTHER_CURRENCIES.map((code, i) => (
            <ValueRow
              key={code}
              label={t.settings.currencies[code]}
              strong="label"
              minHeight={60}
              last={i === OTHER_CURRENCIES.length - 1}
              after={currency === code ? <Icon icon={Check} color={colors.accentText} /> : null}
              onPress={() => {
                setCurrency(code);
                setPickingOther(false);
              }}
            />
          ))}
        </Sheet>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  signOut: { paddingTop: 20 },
  currencyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 52,
    paddingHorizontal: 2,
  },
  currencySymbol: { minWidth: 40, flexShrink: 0 },
  currencyName: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  sample: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 48,
  },
  note: { paddingBottom: 12 },
  sheetTitle: { paddingBottom: 8 },
});
