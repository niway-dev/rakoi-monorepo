import { dateLocale } from "@/lib/format";
import { formatDay } from "../add/days";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * How long ago something happened: by the clock within a day, by the calendar
 * after it, and as a date once it is more than a month old.
 */
export function relativeTime(
  iso: string,
  {
    today,
    instantDay,
    locale,
  }: { today: string; instantDay: (iso: string) => string; locale: string },
) {
  const format = new Intl.RelativeTimeFormat(dateLocale(locale), {
    numeric: "auto",
    style: "short",
  });
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (seconds < MINUTE) return format.format(0, "second");
  if (seconds < HOUR) return format.format(-Math.floor(seconds / MINUTE), "minute");
  if (seconds < DAY) return format.format(-Math.floor(seconds / HOUR), "hour");

  const day = instantDay(iso);
  const days = (Date.parse(today) - Date.parse(day)) / (DAY * 1000);
  return days <= 30 ? format.format(-days, "day") : formatDay(day, locale, today);
}
