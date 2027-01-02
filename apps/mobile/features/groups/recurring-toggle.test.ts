import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import type { RecurringConfig } from "@/features/expenses/types";
import { walletKeys } from "@/features/wallet/query-keys";

import {
  clearFailedConfigToggles,
  configToggleHandlers,
  isConfigPending,
} from "./recurring-toggle";
import type { ToggleConfigVariables } from "./recurring-toggle";

const LIST = ["groups", "g1", "recurring"] as const;

const config = (id: string, isActive = true): RecurringConfig => ({
  id,
  name: id,
  amount: 8990,
  frequency: "monthly",
  payerId: "me",
  isActive,
});

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function seededClient() {
  const qc = new QueryClient();
  qc.setQueryData(LIST, [config("a"), config("b")]);
  return qc;
}

function startToggle(qc: QueryClient, variables: ToggleConfigVariables) {
  const started = deferred();
  const request = deferred();
  const mutation = qc.getMutationCache().build(qc, {
    ...configToggleHandlers(qc, LIST),
    mutationFn: () => {
      started.resolve();
      return request.promise;
    },
  });
  const settled = mutation.execute(variables);
  // The rejection belongs to the test that rejects the request.
  settled.catch(() => {});
  return { settled, started: started.promise, request };
}

const active = (qc: QueryClient) =>
  qc.getQueryData<RecurringConfig[]>(LIST)?.map((item) => item.isActive);

describe("group recurring toggle", () => {
  it("counts as pending as soon as it is sent, so a second press is ignored", () => {
    const qc = seededClient();
    void startToggle(qc, { id: "a", active: false });
    expect(isConfigPending(qc, LIST, "a")).toBe(true);
    expect(isConfigPending(qc, LIST, "b")).toBe(false);
  });

  it("moves the switch before the answer and rolls back only its own row", async () => {
    const qc = seededClient();
    const first = startToggle(qc, { id: "a", active: false });
    await first.started;
    const second = startToggle(qc, { id: "b", active: false });
    await second.started;
    expect(active(qc)).toEqual([false, false]);

    const failure = new Error("boom");
    first.request.reject(failure);
    await expect(first.settled).rejects.toBe(failure);
    expect(active(qc)).toEqual([true, false]);
    expect(isConfigPending(qc, LIST, "a")).toBe(false);
    expect(isConfigPending(qc, LIST, "b")).toBe(true);

    second.request.resolve();
    await second.settled;
    expect(active(qc)).toEqual([true, false]);
  });

  // The list on screen, which an invalidation reads again from `server`.
  function watchList(qc: QueryClient) {
    const server = { a: true, b: true };
    const read = vi.fn(async () => [config("a", server.a), config("b", server.b)]);
    const observer = new QueryObserver(qc, {
      queryKey: LIST,
      queryFn: read,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    return { server, read, unsubscribe };
  }

  it("keeps a waiting switch where it was put when another one is answered first", async () => {
    const qc = seededClient();
    const list = watchList(qc);
    const first = startToggle(qc, { id: "a", active: false });
    await first.started;
    const second = startToggle(qc, { id: "b", active: false });
    await second.started;

    list.server.a = false;
    first.request.resolve();
    await first.settled;
    expect(active(qc)).toEqual([false, false]);
    expect(list.read).not.toHaveBeenCalled();

    list.server.b = false;
    second.request.resolve();
    await second.settled;
    expect(list.read).toHaveBeenCalledOnce();
    expect(active(qc)).toEqual([false, false]);
    list.unsubscribe();
  });

  it("reads the list once when both answers arrive together", async () => {
    const qc = seededClient();
    const list = watchList(qc);
    const first = startToggle(qc, { id: "a", active: false });
    await first.started;
    const second = startToggle(qc, { id: "b", active: false });
    await second.started;

    list.server.a = false;
    list.server.b = false;
    first.request.resolve();
    second.request.resolve();
    await Promise.all([first.settled, second.settled]);
    expect(list.read).toHaveBeenCalledOnce();
    list.unsubscribe();
  });

  it("reads the list again for a switch pressed while the previous read is running", async () => {
    const qc = seededClient();
    const list = watchList(qc);
    // Billetera's query, still being read, so the first toggle has not finished.
    const slow = deferred();
    qc.setQueryData(walletKeys.groupRecurring, []);
    const readWallet = vi.fn(async (): Promise<never[]> => []);
    readWallet.mockImplementationOnce(async () => {
      await slow.promise;
      return [];
    });
    const wallet = new QueryObserver(qc, {
      queryKey: walletKeys.groupRecurring,
      queryFn: readWallet,
      staleTime: Infinity,
    });
    const leaveWallet = wallet.subscribe(() => {});
    const first = startToggle(qc, { id: "a", active: false });
    await first.started;
    first.request.resolve();
    await vi.waitFor(() => expect(list.read).toHaveBeenCalledTimes(1));

    const second = startToggle(qc, { id: "b", active: false });
    await second.started;
    list.server.a = false;
    list.server.b = false;
    second.request.resolve();
    await second.settled;
    expect(list.read).toHaveBeenCalledTimes(2);
    expect(active(qc)).toEqual([false, false]);
    slow.resolve();
    await first.settled;
    leaveWallet();
    list.unsubscribe();
  });

  it.each(["accepted", "refused"])(
    "refreshes the group's list and the wallet when the toggle is %s",
    async (outcome) => {
      const qc = seededClient();
      qc.setQueryData(walletKeys.groupRecurring, []);
      const invalidate = vi.spyOn(qc, "invalidateQueries");
      const toggle = startToggle(qc, { id: "a", active: false });
      await toggle.started;

      if (outcome === "accepted") toggle.request.resolve();
      else toggle.request.reject(new Error("boom"));
      await toggle.settled.catch(() => {});

      expect(invalidate).toHaveBeenCalledWith({ queryKey: LIST });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: walletKeys.all });
      expect(qc.getQueryState(walletKeys.groupRecurring)?.isInvalidated).toBe(true);
    },
  );

  it("forgets earlier failures when asked", async () => {
    const qc = seededClient();
    const toggle = startToggle(qc, { id: "a", active: false });
    await toggle.started;
    toggle.request.reject(new Error("boom"));
    await toggle.settled.catch(() => {});
    const failed = () =>
      qc.getMutationCache().findAll({ mutationKey: [...LIST, "toggle"], status: "error" });
    expect(failed()).toHaveLength(1);

    clearFailedConfigToggles(qc, LIST);
    expect(failed()).toEqual([]);
  });
});
