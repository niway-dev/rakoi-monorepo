export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "VALIDATION"
  | "CONFLICT"
  | "INTERNAL";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: ErrorCode,
    public readonly userMessage: string,
    public readonly context?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const Errors = {
  unauthorized: (msg = "Not authenticated") =>
    new AppError(msg, "UNAUTHORIZED", "Please sign in to continue."),

  forbidden: (msg: string) => new AppError(msg, "FORBIDDEN", msg),

  notFound: (resource: string) =>
    new AppError(`${resource} not found`, "NOT_FOUND", `${resource} not found.`),

  rateLimited: (msg = "Too many requests") =>
    new AppError(msg, "RATE_LIMITED", "Please wait before trying again."),

  validation: (msg: string) => new AppError(msg, "VALIDATION", msg),

  conflict: (msg: string) => new AppError(msg, "CONFLICT", msg),

  internal: (msg = "Unexpected error") =>
    new AppError(msg, "INTERNAL", "Something went wrong. Please try again."),
} as const;
