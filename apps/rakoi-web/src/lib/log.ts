export function logError(fn: string, error: unknown, context?: Record<string, unknown>) {
  console.error(
    JSON.stringify({
      fn,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      ...context,
    }),
  );
}
