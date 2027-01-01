import { INVITE_CODE_CHARS, INVITE_CODE_LENGTH } from "@rakoi/domain/constants";

import type { Catalog } from "@/i18n";
import { formatDay } from "@/lib/dates";
import type { Locale } from "@/lib/locale-preference";

/** App deep-link scheme (see app.json `expo.scheme`). */
export const APP_SCHEME = "mobile";

const CODE_RE = new RegExp(`^[${INVITE_CODE_CHARS}]{${INVITE_CODE_LENGTH}}$`);
const LINK_RE = /\/join\/([^/?#\s]+)/i;

/**
 * Normalize whatever the user pasted — a bare code, a web link
 * (`https://…/join/CODE`) or an app deep link (`mobile://join/CODE`) — into an
 * uppercase invite code. Returns null when it can't be a valid invite code, so
 * the UI can show a validation error before hitting the API.
 */
export function extractInviteCode(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const fromLink = trimmed.includes("/") ? LINK_RE.exec(trimmed)?.[1] : trimmed;
  if (!fromLink) return null;
  const code = fromLink.toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

/** Text shared via the native share sheet (WhatsApp, etc.). */
export function buildInviteMessage(groupName: string, code: string, t: Catalog): string {
  return [
    t.invite.shareJoin(groupName),
    t.invite.shareCode(code),
    t.invite.shareOpen(`${APP_SCHEME}://join/${code}`),
  ].join("\n");
}

/** Limits the group set on its code, when it has any. */
export function inviteLimits(
  i: {
    inviteMaxUses: number | null;
    inviteUseCount: number;
    inviteExpiresAt: string | null;
  },
  locale: Locale,
  t: Catalog,
): string {
  return [
    i.inviteMaxUses === null ? null : t.invite.limitUsed(i.inviteUseCount, i.inviteMaxUses),
    i.inviteExpiresAt ? t.invite.limitExpires(formatDay(i.inviteExpiresAt, locale)) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
