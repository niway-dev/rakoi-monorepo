import type { ObjectProperties } from "../types";

export const GROUP_TYPES = {
  STANDARD: "standard",
  RECURRING: "recurring",
} as const;

export type GroupType = ObjectProperties<typeof GROUP_TYPES>;

export const GROUP_TYPE_VALUES = [GROUP_TYPES.STANDARD, GROUP_TYPES.RECURRING] as const;

export function isValidGroupType(value: string): value is GroupType {
  return Object.values(GROUP_TYPES).includes(value as GroupType);
}
