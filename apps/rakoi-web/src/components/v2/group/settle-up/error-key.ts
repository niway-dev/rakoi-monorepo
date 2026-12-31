/**
 * The message key for a failed action. The server only words its refusals in
 * English, so the ones a person can act on are recognised here.
 */
export function errorKey(error: unknown, fallback: string): string {
  const { message = "", code } = error as { message?: string; code?: string };
  if (message.includes("already sent in the last 24 hours")) return "errorReminderSent";
  if (message.includes("not in submitted status")) return "errorAnswered";
  const overWhatIsLeft =
    message.includes("amount_exceeds_open_balance") ||
    message === "Payment exceeds remaining amount" ||
    // Also worded so when the record cannot take it; a crash is not a bad request.
    (code === "BAD_REQUEST" && message === "Failed to create payment");
  return overWhatIsLeft ? "errorOverAmount" : fallback;
}
