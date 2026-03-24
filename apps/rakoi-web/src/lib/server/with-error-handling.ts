import { logError } from "@/lib/log";
import { AppError } from "./errors";

type ServerFnResult<T> =
  | { data: T; error: null }
  | { data: null; error: { message: string; code: string } };

const CONTEXT_KEYS = ["groupId", "memberId", "expenseId", "settlementId", "requestId", "token"];

function extractInputContext(args: any[]): Record<string, unknown> {
  const data = args[0]?.data;
  if (!data || typeof data !== "object") return {};
  const ctx: Record<string, unknown> = {};
  for (const key of CONTEXT_KEYS) {
    if (key in data) ctx[key] = data[key];
  }
  return ctx;
}

export function withErrorHandling<T>(
  fnName: string,
  handler: (...args: any[]) => Promise<T>,
): (...args: any[]) => Promise<ServerFnResult<T>> {
  return async (...args) => {
    const start = performance.now();
    const inputCtx = extractInputContext(args);

    try {
      const result = await handler(...args);
      // Enable for debugging: logs every successful server function call with duration
      // const duration_ms = Math.round(performance.now() - start);
      // console.log(JSON.stringify({ fn: fnName, status: "ok", duration_ms, ...inputCtx }));
      return { data: result, error: null };
    } catch (error) {
      const duration_ms = Math.round(performance.now() - start);

      if (error instanceof AppError) {
        logError(fnName, error, {
          code: error.code,
          duration_ms,
          ...inputCtx,
          ...error.context,
        });
        return { data: null, error: { message: error.userMessage, code: error.code } };
      }

      logError(fnName, error, { duration_ms, ...inputCtx });
      return {
        data: null,
        error: { message: "Something went wrong. Please try again.", code: "INTERNAL" },
      };
    }
  };
}
