import type { ObjectProperties } from "../types";

export const PRIVACY_MODES = {
  OPEN: "open",
  PRIVATE: "private",
} as const;

export type PrivacyMode = ObjectProperties<typeof PRIVACY_MODES>;

export const PRIVACY_MODE_VALUES = [PRIVACY_MODES.OPEN, PRIVACY_MODES.PRIVATE] as const;

export function isValidPrivacyMode(value: string): value is PrivacyMode {
  return Object.values(PRIVACY_MODES).includes(value as PrivacyMode);
}
