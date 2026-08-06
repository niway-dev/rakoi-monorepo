import { PlatformPressable } from "@react-navigation/elements";
import * as Haptics from "expo-haptics";
import type { ComponentProps } from "react";

// Typed against PlatformPressable (what it renders) rather than
// @react-navigation's BottomTabBarButtonProps: expo-router 57 vendors its own
// bottom-tabs types, so the standalone package's type no longer matches the
// `tabBarButton` slot. PlatformPressable's props are the common denominator.
export function HapticTab(props: ComponentProps<typeof PlatformPressable>) {
  return (
    <PlatformPressable
      {...props}
      onPressIn={(ev) => {
        if (process.env.EXPO_OS === "ios") {
          // Add a soft haptic feedback when pressing down on the tabs.
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        props.onPressIn?.(ev);
      }}
    />
  );
}
