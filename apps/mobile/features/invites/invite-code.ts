import { INVITE_CODE_CHARS, INVITE_CODE_LENGTH } from "@rakoi/domain/constants";

/** App deep-link scheme (see app.json `expo.scheme`). */
export const APP_SCHEME = "mobile";

const CODE_RE = new RegExp(`^[${INVITE_CODE_CHARS}]{${INVITE_CODE_LENGTH}}$`);
const LINK_RE = /\/join\/([^/?#]+)/i;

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
export function buildInviteMessage(groupName: string, code: string): string {
  return [
    `Únete a "${groupName}" en Rakoi para dividir gastos.`,
    `Código: ${code}`,
    `Abrir en la app: ${APP_SCHEME}://join/${code}`,
  ].join("\n");
}
