import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { isEntryActionPending } from "./entry-actions";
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
  variables: unknown,
  mutationFn: () => Promise<unknown>,
) {
  const mutation = qc.getMutationCache().build(qc, { mutationKey: key, mutationFn });
  const settled = mutation.execute(variables);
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
});

describe("entry action variables", () => {
  it.each([
    ["a plain entry id", "unconfirm", walletKeys.unconfirmEntry, "e1"],
    ["confirm variables", "confirm", walletKeys.confirmEntry, { entryId: "e1", amount: 100 }],
    ["a skip", "skip", walletKeys.skipEntry, "e1"],
  ] as const)("matches %s by entry id", (_name, action, key, variables) => {
    const qc = new QueryClient();
    const request = deferred<unknown>();
    startEntryAction(qc, key, variables, () => request.promise);

    expect(isEntryActionPending(qc, action, "e1")).toBe(true);
    expect(isEntryActionPending(qc, action, "e2")).toBe(false);
    request.resolve({});
  });
});

describe("skip pending state", () => {
  it("does not read another action on the entry as a skip", () => {
    const qc = new QueryClient();
    const request = deferred<unknown>();
    startEntryAction(qc, walletKeys.unskipEntry, "e1", () => request.promise);

    expect(isEntryActionPending(qc, "skip", "e1")).toBe(false);
    request.resolve({});
  });
});
