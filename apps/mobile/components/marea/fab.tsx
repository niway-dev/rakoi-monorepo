import { BottomTabBarHeightContext } from "expo-router/js-tabs";
import { Plus } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { useContext, useId } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { Icon } from "./icon";
import { useMarea } from "./theme";
import { Txt } from "./text";

/** Height of the fade behind the button, so the last row does not sit under it. */
export const FAB_FADE_HEIGHT = 104;
const FAB_GAP_ABOVE_TABS = 17;
const FAB_BOTTOM_ALONE = 32;

export interface FabProps {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** The main action of a screen: cyan pill with an icon and a label, over a fade. */
export function Fab({ label, icon = Plus, onPress, disabled, accessibilityLabel }: FabProps) {
  const { colors } = useMarea();
  const insets = useSafeAreaInsets();
  // Inside the tabs the screen ends above the bar, so the gap is all that is left.
  const inTabs = useContext(BottomTabBarHeightContext) !== undefined;
  const bottom = inTabs ? FAB_GAP_ABOVE_TABS : insets.bottom + FAB_BOTTOM_ALONE;
  const gradientId = `fab-fade-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <>
      <View pointerEvents="none" style={[styles.fade, { height: FAB_FADE_HEIGHT, bottom: 0 }]}>
        <Svg width="100%" height={FAB_FADE_HEIGHT} viewBox="0 0 100 104" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.page} stopOpacity="0" />
              <Stop offset="0.72" stopColor={colors.page} stopOpacity="1" />
              <Stop offset="1" stopColor={colors.page} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="104" fill={`url(#${gradientId})`} />
        </Svg>
      </View>
      <View pointerEvents="box-none" style={[styles.position, { bottom }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={{ disabled: !!disabled }}
          disabled={disabled}
          onPress={onPress}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: pressed ? colors.cyanDeep : colors.cyan },
            disabled && styles.disabled,
          ]}
        >
          <Icon icon={icon} size={20} color={colors.ink} />
          <Txt size={16} weight={600} leading={1.2} color={colors.ink}>
            {label}
          </Txt>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fade: { position: "absolute", left: 0, right: 0, zIndex: 1 },
  position: { position: "absolute", right: 20, zIndex: 2 },
  button: {
    height: 56,
    borderRadius: 18,
    paddingLeft: 18,
    paddingRight: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#04141B",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 6,
  },
  disabled: { opacity: 0.5 },
});
