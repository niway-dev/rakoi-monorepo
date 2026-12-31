const ATTEMPTS = 3;

type Send = (...request: Parameters<typeof fetch>) => Promise<Response>;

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
        const { cause } = error as { cause?: { code?: string } };
        if (cause?.code !== "UND_ERR_CONNECT_TIMEOUT" || attempt === ATTEMPTS) throw error;
        console.warn(`Connection attempt ${attempt} of ${ATTEMPTS} timed out, trying again`);
      }
    }
  };
}
