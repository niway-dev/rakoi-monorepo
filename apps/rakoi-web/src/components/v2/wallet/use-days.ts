import { useHydrated } from "@tanstack/react-router";
import { localDay, today } from "../add/days";
import { storedDay } from "./month-model";

/**
 * Today, and the day an instant fell on, where the person is. The server does
 * not know their time zone: it renders the UTC day, hydration repeats it, and
 * the local day replaces it right after.
 */
export function useDays() {
  const hydrated = useHydrated();
  const instantDay = (iso: string) => (hydrated ? localDay(new Date(iso)) : storedDay(iso));
  return { today: instantDay(new Date().toISOString()), instantDay };
}

/**
 * The month the address stands for when it names none, read outside React, as a
 * route loader does: the server's own there, and the person's in the browser.
 */
export const monthNow = () =>
  (typeof document === "undefined" ? new Date().toISOString() : today()).slice(0, 7);
