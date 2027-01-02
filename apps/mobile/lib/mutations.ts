/**
 * Clears what the last request said. Never one in flight: that drops its
 * per-call callbacks and re-enables the button that sent it.
 */
export function resetSettled(mutation: { isPending: boolean; reset: () => void }): void {
  if (!mutation.isPending) mutation.reset();
}

/**
 * Starts a request unless the last one is still out. `isPending` only shows up
 * on the next render, too late for a second press; `start` calls `done` when
 * its request ends.
 */
export function startOnce(flight: { current: boolean }, start: (done: () => void) => void): void {
  if (flight.current) return;
  flight.current = true;
  start(() => {
    flight.current = false;
  });
}
