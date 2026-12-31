const ATTEMPTS = 3;
const PAUSE_MS = 1_000;

type Send = (...request: Parameters<typeof fetch>) => Promise<Response>;

type ConnectionError = {
  code?: string;
  syscall?: string;
  message?: string;
  /** One per address, when all of them failed. */
  errors?: ConnectionError[];
};

/** True only for failures that happen before a single byte of the request is sent. */
function neverOpened({ code, syscall, message, errors }: ConnectionError): boolean {
  if (errors?.length) return errors.every(neverOpened);
  return (
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    syscall === "getaddrinfo" ||
    syscall === "connect" ||
    message?.includes("before secure TLS connection was established") === true
  );
}

/**
 * Repeats a request only when its connection never opened. The server received
 * nothing, so an insert cannot run twice. Any other failure is thrown as is.
 */
export function retryConnect(send: Send): Send {
  return async (...request) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await send(...request);
      } catch (error) {
        const cause = ((error as Error).cause ?? {}) as ConnectionError;
        // The logs of the API print the cause without its code.
        console.warn(
          `Request attempt ${attempt} of ${ATTEMPTS} failed: ${cause.code} ${cause.message}`,
        );
        if (attempt === ATTEMPTS || !neverOpened(cause)) throw error;
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS * attempt));
      }
    }
  };
}
