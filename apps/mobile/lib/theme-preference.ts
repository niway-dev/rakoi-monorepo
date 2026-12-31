export const THEME_PREFERENCES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type Scheme = "light" | "dark";

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: "Automático",
  light: "Claro",
  dark: "Oscuro",
};

/** Read a stored preference; anything unknown means "follow the system". */
export function parseThemePreference(stored: string | null): ThemePreference {
  return THEME_PREFERENCES.find((p) => p === stored) ?? "system";
}

export function resolveScheme(
  preference: ThemePreference,
  system: string | null | undefined,
): Scheme {
  if (preference !== "system") return preference;
  return system === "dark" ? "dark" : "light";
}
