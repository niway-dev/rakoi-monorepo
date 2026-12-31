const NAME_TAKEN = "Ese nombre ya no está disponible. Elige otro o únete sin elegir.";

/** API errors a person can act on. The API answers in English; the app speaks Spanish. */
const API_MESSAGES: Record<string, string> = {
  "Invite not found": "Ese código no existe o ya venció.",
  "Already a member": "Ya eres parte de este grupo.",
  "You are already a member of this group": "Ya eres parte de este grupo.",
  "Member already claimed": NAME_TAKEN,
  "Member already left the group": NAME_TAKEN,
  "Member not found": NAME_TAKEN,
  "Not found": "Esto ya no existe o ya no tienes acceso.",
  "Payment exceeds remaining amount":
    "Ese monto supera lo que falta pagar, contando los pagos por confirmar.",
  "Payment is not in submitted status": "Ese pago ya fue respondido.",
  "Request is no longer pending": "Esa solicitud ya fue respondida.",
  "Only admins can regenerate invite codes": "Solo un admin del grupo puede generar otro código.",
  "Not authorized": "No tienes permiso para hacer esto.",
  Forbidden: "No tienes permiso para hacer esto.",
  "Not a member": "Ya no eres parte de este grupo.",
  "Not a member of this group": "Ya no eres parte de este grupo.",
  "Not a member of the group": "Ya no eres parte de este grupo.",
  "Group not found": "Este grupo ya no existe.",
};

/**
 * Spanish text for a failed request, or the screen's own fallback. `own` says
 * what a generic API message, such as "Not found", means on that screen.
 */
export function errorMessage(
  error: unknown,
  fallback: string,
  own: Record<string, string> = {},
): string {
  if (!(error instanceof Error)) return fallback;
  return own[error.message] ?? API_MESSAGES[error.message] ?? fallback;
}

/** Better Auth error codes shown on the sign-in and sign-up screens. */
const AUTH_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "El correo o la contraseña no coinciden.",
  INVALID_EMAIL: "Revisa el correo: no parece válido.",
  USER_ALREADY_EXISTS: "Ya hay una cuenta con ese correo.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ya hay una cuenta con ese correo.",
  PASSWORD_TOO_SHORT: "La contraseña necesita al menos 8 caracteres.",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga.",
};

/** Spanish text for a refused sign-in or sign-up. Without an error, no answer came back. */
export function authErrorMessage(error?: { code?: string }): string {
  if (!error) return "No pudimos conectarnos. Inténtalo otra vez.";
  return (
    (error.code && AUTH_MESSAGES[error.code]) ||
    "Algo falló de nuestro lado. Inténtalo en un momento."
  );
}
