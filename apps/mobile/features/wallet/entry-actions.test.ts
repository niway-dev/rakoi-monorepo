import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { clearFailedEntryActions, isEntryActionPending } from "./entry-actions";
import { walletKeys } from "./query-keys";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function startEntryAction(
  qc: QueryClient,
  key: readonly unknown[],
  entryId: string,
  mutationFn: () => Promise<unknown>,
) {
  const mutation = qc.getMutationCache().build(qc, { mutationKey: key, mutationFn });
  const settled = mutation.execute(entryId);
  settled.catch(() => {});
  return { mutation, settled };
}

describe("entry action pending and errors", () => {
  it("reads pending state from the query client per action and entry", async () => {
    const qc = new QueryClient();
    const request = deferred<unknown>();
    const confirm = startEntryAction(qc, walletKeys.confirmEntry, "e1", () => request.promise);

    expect(isEntryActionPending(qc, "confirm", "e1")).toBe(true);
    expect(isEntryActionPending(qc, "confirm", "e2")).toBe(false);
    expect(isEntryActionPending(qc, "unconfirm", "e1")).toBe(false);

    request.resolve({});
    await confirm.settled;
    expect(isEntryActionPending(qc, "confirm", "e1")).toBe(false);
  });

  it("clears only failed entry actions, keeping other requests in flight", async () => {
    const qc = new QueryClient();
    const failure = new Error("boom");
    const pending = deferred<unknown>();
    const failed = startEntryAction(qc, walletKeys.confirmEntry, "e1", () =>
      Promise.reject(failure),
    );
    await expect(failed.settled).rejects.toBe(failure);
    const running = startEntryAction(qc, walletKeys.unconfirmEntry, "e2", () => pending.promise);

    clearFailedEntryActions(qc);
    expect(
      qc.getMutationCache().findAll({ mutationKey: walletKeys.confirmEntry, status: "error" }),
    ).toEqual([]);
    expect(isEntryActionPending(qc, "unconfirm", "e2")).toBe(true);

    pending.resolve({});
    await running.settled;
  });
});
