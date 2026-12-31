import { useHydrated } from "@tanstack/react-router";

/** The day of an instant where the person is, as "Dec 30". */
export function LocalDay({ iso, locale }: { iso: string; locale: string }) {
  // The server does not know the person's time zone. It renders the UTC day,
  // hydration repeats it, and the local day replaces it right after.
  const hydrated = useHydrated();
  return new Intl.DateTimeFormat(locale === "es" ? "es-PE" : locale, {
    day: "numeric",
    month: "short",
    timeZone: hydrated ? undefined : "UTC",
  }).format(new Date(iso));
}
