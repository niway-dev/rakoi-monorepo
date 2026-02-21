import type { ObjectProperties } from "../types";

export const GROUP_ROLES = {
  ADMIN: "admin",
  MEMBER: "member",
} as const;

export type GroupRole = ObjectProperties<typeof GROUP_ROLES>;

export const GROUP_ROLE_VALUES = [GROUP_ROLES.ADMIN, GROUP_ROLES.MEMBER] as const;

export function isValidGroupRole(value: string): value is GroupRole {
  return Object.values(GROUP_ROLES).includes(value as GroupRole);
}
