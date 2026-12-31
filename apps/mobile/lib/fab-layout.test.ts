import { describe, expect, it } from "vitest";

import { FAB_FADE_HEIGHT, FAB_HEIGHT, fabLayout, screenContentBottom } from "./fab-layout";

describe("fabLayout", () => {
  for (const inTabs of [true, false]) {
    for (const insetBottom of [0, 24, 34]) {
      it(`covers the button with the fade (inTabs=${inTabs}, inset=${insetBottom})`, () => {
        const { bottom, fadeBottom } = fabLayout(inTabs, insetBottom);
        expect(fadeBottom + FAB_FADE_HEIGHT).toBeGreaterThanOrEqual(bottom + FAB_HEIGHT);
      });
    }
  }

  it("keeps the button clear of the gesture bar outside the tabs", () => {
    expect(fabLayout(false, 34).bottom).toBe(66);
    expect(fabLayout(false, 34).fadeBottom).toBe(34);
    expect(fabLayout(true, 34)).toEqual({ bottom: 17, fadeBottom: 0 });
  });
});

describe("screenContentBottom", () => {
  for (const inTabs of [true, false]) {
    for (const insetBottom of [0, 24, 34]) {
      it(`ends the content above the fade (inTabs=${inTabs}, inset=${insetBottom})`, () => {
        const { fadeBottom } = fabLayout(inTabs, insetBottom);
        const bottom = screenContentBottom({
          inTabs,
          insetBottom,
          hasFooter: false,
          hasFab: true,
        });
        expect(bottom).toBeGreaterThanOrEqual(fadeBottom + FAB_FADE_HEIGHT);
      });
    }
  }

  it("adds no fab space when there is no fab", () => {
    expect(
      screenContentBottom({ inTabs: true, insetBottom: 34, hasFooter: false, hasFab: false }),
    ).toBe(24);
    expect(
      screenContentBottom({ inTabs: false, insetBottom: 34, hasFooter: false, hasFab: false }),
    ).toBe(42);
    expect(
      screenContentBottom({ inTabs: false, insetBottom: 0, hasFooter: true, hasFab: false }),
    ).toBe(24);
  });
});
