import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { resetSettled, startOnce } from "./mutations";

describe("resetSettled", () => {
  function mutation() {
    let finish = () => {};
    const observer = new MutationObserver(new QueryClient(), {
      mutationFn: () => new Promise<void>((resolve) => (finish = resolve)),
    });
    observer.subscribe(() => {});
    const state = () => ({ ...observer.getCurrentResult(), reset: () => observer.reset() });
    return { observer, state, finish: () => finish() };
  }

  it("leaves a request in flight alone, so its screen still hears that it ended", async () => {
    const { observer, state, finish } = mutation();
    const onSuccess = vi.fn();
    const done = observer.mutate(undefined, { onSuccess });
    await Promise.resolve();
    resetSettled(state());
    expect(state().isPending).toBe(true);
    finish();
    await done;
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it("clears the outcome of a request that ended", async () => {
    const { observer, state, finish } = mutation();
    const done = observer.mutate();
    await Promise.resolve();
    finish();
    await done;
    resetSettled(state());
    expect(state().isIdle).toBe(true);
  });
});

describe("startOnce", () => {
  it("ignores a second press until the first request ends", () => {
    const flight = { current: false };
    const start = vi.fn<(done: () => void) => void>();
    startOnce(flight, start);
    startOnce(flight, start);
    expect(start).toHaveBeenCalledOnce();
    start.mock.calls[0]![0]();
    startOnce(flight, start);
    expect(start).toHaveBeenCalledTimes(2);
  });
});
