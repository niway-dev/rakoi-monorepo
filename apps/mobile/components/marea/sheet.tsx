import { Check } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Cta, TextButton } from "./buttons";
import { FormError } from "./field";
import { Icon } from "./icon";
import { ValueRow } from "./row";
import { useI18n } from "./i18n";
import { useTightBottomSpace } from "./screen";
import { useMarea } from "./theme";
import { Title, Txt } from "./text";

/** Panel over the current screen, for one short step. */
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const bottom = useTightBottomSpace();
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.common.close}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.veil }]}
        />
        <View
          accessibilityViewIsModal
          accessibilityLabel={label}
          style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** "Cancelar" under the main action of a sheet. */
export function SheetCancel({
  label,
  disabled,
  onPress,
}: {
  label?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { t } = useI18n();
  return (
    <TextButton
      label={label ?? t.common.cancel}
      disabled={disabled}
      onPress={onPress}
      style={styles.cancel}
    />
  );
}

interface SheetOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

/** List to pick one thing from. With `selected`, the current one is ticked. */
export function OptionSheet<T extends string>({
  title,
  options,
  selected,
  onSelect,
  onClose,
}: {
  title: string;
  options: SheetOption<T>[];
  selected?: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  const { colors } = useMarea();
  return (
    <Sheet label={title} onClose={onClose}>
      <Title size={20} style={styles.optionsTitle}>
        {title}
      </Title>
      {options.map((option, i) => (
        <ValueRow
          key={option.value}
          label={option.label}
          strong="label"
          minHeight={60}
          last={i === options.length - 1}
          left={option.icon ? <Icon icon={option.icon} size={22} color={colors.text2} /> : null}
          after={option.value === selected ? <Icon icon={Check} color={colors.accentText} /> : null}
          onPress={() => {
            onClose();
            onSelect(option.value);
          }}
        />
      ))}
    </Sheet>
  );
}

/** Asks before something that cannot be undone. */
export function ConfirmSheet({
  title,
  body,
  confirm,
  cancel,
  error,
  loading,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirm: string;
  /** Instead of "Cancelar". */
  cancel?: string;
  error?: string | null;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { colors } = useMarea();
  return (
    <Sheet label={title} onClose={onClose}>
      <Title size={20}>{title}</Title>
      <Txt color={colors.text2} style={styles.body}>
        {body}
      </Txt>
      <FormError>{error}</FormError>
      <Cta quiet label={confirm} loading={loading} onPress={onConfirm} />
      <SheetCancel label={cancel} disabled={loading} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "88%",
    borderTopWidth: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  content: { paddingHorizontal: 20, paddingTop: 28 },
  cancel: { alignSelf: "center", marginTop: 4, paddingHorizontal: 12 },
  optionsTitle: { paddingBottom: 8 },
  body: { paddingTop: 8, paddingBottom: 24 },
});
