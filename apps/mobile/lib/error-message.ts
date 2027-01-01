import type { Catalog } from "@/i18n";

type ApiKey = keyof Catalog["errors"]["api"];
type AuthKey = keyof Catalog["errors"]["auth"];

/** API errors a person can act on. The API answers in English; the catalog translates them. */
const API_KEYS: Record<string, ApiKey> = {
  "Invite not found": "inviteNotFound",
  "Already a member": "alreadyMember",
  "You are already a member of this group": "alreadyMember",
  "Member already claimed": "nameTaken",
  "Member already left the group": "nameTaken",
  "Member not found": "nameTaken",
  "Not found": "notFound",
  "Payment exceeds remaining amount": "paymentExceeds",
  "Payment is not in submitted status": "paymentAnswered",
  "Request is no longer pending": "requestAnswered",
  "Only admins can regenerate invite codes": "regenerateAdminsOnly",
  "Not authorized": "forbidden",
  Forbidden: "forbidden",
  "Not a member": "notMember",
  "Not a member of this group": "notMember",
  "Not a member of the group": "notMember",
  "Group not found": "groupNotFound",
};

/** The HTTP status an API error carries, or null for anything else. */
export function apiErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) return null;
  const status = (error as { status: unknown }).status;
  return typeof status === "number" ? status : null;
}

/**
 * Text for a failed request, or the screen's own fallback. `own` says what a
 * generic API message, such as "Not found", means on that screen.
 */
export function errorMessage(
  error: unknown,
  fallback: string,
  t: Catalog,
  own: Record<string, string> = {},
): string {
  if (!(error instanceof Error)) return fallback;
  if (own[error.message]) return own[error.message]!;
  const key = API_KEYS[error.message];
  return (key ? t.errors.api[key] : undefined) ?? fallback;
}

/** Better Auth error codes shown on the sign-in and sign-up screens. */
const AUTH_KEYS: Record<string, AuthKey> = {
  INVALID_EMAIL_OR_PASSWORD: "invalidCredentials",
  INVALID_EMAIL: "invalidEmail",
  USER_ALREADY_EXISTS: "userExists",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "userExists",
  PASSWORD_TOO_SHORT: "passwordShort",
  PASSWORD_TOO_LONG: "passwordLong",
};

/** Text for a refused sign-in or sign-up. Without an error, no answer came back. */
export function authErrorMessage(error: { code?: string } | undefined, t: Catalog): string {
  if (!error) return t.errors.auth.offline;
  const key = error.code ? AUTH_KEYS[error.code] : undefined;
  return (key ? t.errors.auth[key] : undefined) ?? t.errors.auth.generic;
}
