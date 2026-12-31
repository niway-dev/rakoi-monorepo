import { CURRENCIES } from "@rakoi/domain/constants";

import type { InvitePreview } from "./types";

/** What an invited person reads about the group before joining. */
export function groupIntro({
  description,
  memberCount,
  currencyCode,
}: Pick<InvitePreview["group"], "description" | "memberCount" | "currencyCode">): string {
  const currency = currencyCode === CURRENCIES.USD ? "dólares" : "soles";
  const size =
    memberCount === 1
      ? `Hay 1 persona y usa ${currency}.`
      : `Son ${memberCount} y usan ${currency}.`;
  const about = description?.trim();
  if (!about) return size;
  return `${/[.!?…]$/.test(about) ? about : `${about}.`} ${size}`;
}
