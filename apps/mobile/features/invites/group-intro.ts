import { CURRENCIES } from "@rakoi/domain/constants";

import type { Catalog } from "@/i18n";
import type { InvitePreview } from "./types";

/** What an invited person reads about the group before joining. */
export function groupIntro(
  {
    description,
    memberCount,
    currencyCode,
  }: Pick<InvitePreview["group"], "description" | "memberCount" | "currencyCode">,
  t: Catalog,
): string {
  const currency =
    currencyCode === CURRENCIES.USD ? t.invite.currencies.USD : t.invite.currencies.PEN;
  const size =
    memberCount === 1 ? t.invite.introOne(currency) : t.invite.introMany(memberCount, currency);
  const about = description?.trim();
  if (!about) return size;
  return `${/[.!?…]$/.test(about) ? about : `${about}.`} ${size}`;
}
