/** Height of the fade behind the floating button, so the last row does not sit under it. */
export const FAB_FADE_HEIGHT = 104;
export const FAB_HEIGHT = 56;
const FAB_GAP_ABOVE_TABS = 17;
const FAB_BOTTOM_ALONE = 32;

export interface FabLayout {
  /** Distance from the bottom of the screen area to the button. */
  bottom: number;
  /** Distance from the bottom of the screen area to the bottom of the fade. */
  fadeBottom: number;
}

/** The button moves up for the gesture bar outside the tabs; the fade has to follow it. */
export function fabLayout(inTabs: boolean, insetBottom: number): FabLayout {
  return {
    bottom: inTabs ? FAB_GAP_ABOVE_TABS : insetBottom + FAB_BOTTOM_ALONE,
    fadeBottom: inTabs ? 0 : insetBottom,
  };
}

/** Space under the last element of a Screen, clear of the gesture bar and the fade. */
export function screenContentBottom({
  inTabs,
  insetBottom,
  hasFooter,
  hasFab,
}: {
  inTabs: boolean;
  insetBottom: number;
  hasFooter: boolean;
  hasFab: boolean;
}): number {
  const bottomSpace = Math.max(insetBottom + 8, 20);
  const baseBottom = hasFooter || inTabs ? 24 : Math.max(bottomSpace, 24);
  return baseBottom + (hasFab ? FAB_FADE_HEIGHT : 0);
}
