import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { billToggleHandlers, clearFailedBillToggles, isBillPending } from "./bill-toggle";
import { walletKeys } from "./query-keys";
import type { RecurringBill } from "./types";

const bill = (overrides: Partial<RecurringBill> = {}): RecurringBill => ({
  id: "a",
  name: "Alquiler",
  amount: 145000,
  currency: "PEN",
  category: "housing",
  dueDayOfMonth: 1,
  active: true,
  ...overrides,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function seededClient(bills: RecurringBill[]) {
  const qc = new QueryClient();
  qc.setQueryData(walletKeys.bills, bills);
  return qc;
}

function startToggle(
  qc: QueryClient,
  variables: { id: string; active: boolean },
  mutationFn: () => Promise<RecurringBill>,
) {
  const started = deferred<void>();
  const mutation = qc.getMutationCache().build(qc, {
    ...billToggleHandlers(qc),
    mutationFn: () => {
      started.resolve();
      return mutationFn();
    },
  });
  const settled = mutation.execute(variables);
  // The rejection belongs to the test that rejects the request.
  settled.catch(() => {});
  return { settled, started: started.promise };
}

describe("bill toggle mutation", () => {
  it("rolls back only the bill whose toggle failed while another toggle stays optimistic", async () => {
    const qc = seededClient([bill({ id: "a" }), bill({ id: "b" })]);
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const requestA = deferred<RecurringBill>();
    const requestB = deferred<RecurringBill>();

    const toggleA = startToggle(qc, { id: "a", active: false }, () => requestA.promise);
    await toggleA.started;
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.bills)).toMatchObject([
      { id: "a", active: false },
      { id: "b", active: true },
    ]);
    expect(isBillPending(qc, "a")).toBe(true);

    const toggleB = startToggle(qc, { id: "b", active: false }, () => requestB.promise);
    await toggleB.started;
    expect(isBillPending(qc, "b")).toBe(true);

    const failure = new Error("boom");
    requestA.reject(failure);
    await expect(toggleA.settled).rejects.toBe(failure);

    expect(qc.getQueryData<RecurringBill[]>(walletKeys.bills)).toMatchObject([
      { id: "a", active: true },
      { id: "b", active: false },
    ]);
    // B is still waiting, so nothing is read again yet.
    expect(invalidate).not.toHaveBeenCalled();
    expect(isBillPending(qc, "a")).toBe(false);
    expect(isBillPending(qc, "b")).toBe(true);

    requestB.resolve(bill({ id: "b", active: false }));
    await toggleB.settled;
    expect(invalidate).toHaveBeenLastCalledWith({ queryKey: walletKeys.all });
    expect(isBillPending(qc, "b")).toBe(false);
  });

  it("keeps pending state and the failure in the query client for a remounted view", async () => {
    const qc = seededClient([bill({ id: "a" })]);
    const request = deferred<RecurringBill>();

    const toggle = startToggle(qc, { id: "a", active: false }, () => request.promise);
    await toggle.started;
    // No component observer is attached, as after switching to "Este mes".
    expect(isBillPending(qc, "a")).toBe(true);
    expect(isBillPending(qc, "not-toggled")).toBe(false);

    const failure = new Error("network down");
    request.reject(failure);
    await expect(toggle.settled).rejects.toBe(failure);

    expect(isBillPending(qc, "a")).toBe(false);
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.bills)).toMatchObject([
      { id: "a", active: true },
    ]);
    const failed = qc
      .getMutationCache()
      .findAll({ mutationKey: walletKeys.updateBill, status: "error" });
    expect(failed).toHaveLength(1);
    expect(failed[0]?.state.error).toBe(failure);
    expect(failed[0]?.state.variables).toEqual({ id: "a", active: false });

    clearFailedBillToggles(qc);
    expect(
      qc.getMutationCache().findAll({ mutationKey: walletKeys.updateBill, status: "error" }),
    ).toEqual([]);
  });

  it("toggles an income bill in its own cache and rolls back only that bill", async () => {
    const qc = new QueryClient();
    qc.setQueryData(walletKeys.bills, [bill({ id: "expense" })]);
    qc.setQueryData(walletKeys.incomeBills, [
      bill({ id: "income", name: "Sueldo", type: "income" }),
    ]);
    const request = deferred<RecurringBill>();

    const toggle = startToggle(qc, { id: "income", active: false }, () => request.promise);
    await toggle.started;
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.bills)).toMatchObject([
      { id: "expense", active: true },
    ]);
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.incomeBills)).toMatchObject([
      { id: "income", active: false },
    ]);

    const failure = new Error("boom");
    request.reject(failure);
    await expect(toggle.settled).rejects.toBe(failure);
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.bills)).toMatchObject([
      { id: "expense", active: true },
    ]);
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.incomeBills)).toMatchObject([
      { id: "income", active: true },
    ]);
  });

  it("keeps an income toggle off in its cache when the server accepts it", async () => {
    const qc = new QueryClient();
    qc.setQueryData(walletKeys.incomeBills, [
      bill({ id: "income", name: "Sueldo", type: "income" }),
    ]);
    const request = deferred<RecurringBill>();

    const toggle = startToggle(qc, { id: "income", active: false }, () => request.promise);
    await toggle.started;
    request.resolve(bill({ id: "income", name: "Sueldo", type: "income", active: false }));
    await toggle.settled;
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.incomeBills)).toMatchObject([
      { id: "income", active: false },
    ]);
  });

  it("keeps a waiting switch where it was put when another one is answered first", async () => {
    const qc = seededClient([bill({ id: "a" }), bill({ id: "b" })]);
    const server = { a: true, b: true };
    const read = vi.fn(async () => [
      bill({ id: "a", active: server.a }),
      bill({ id: "b", active: server.b }),
    ]);
    // The list on screen, which an invalidation reads again.
    const observer = new QueryObserver(qc, {
      queryKey: walletKeys.bills,
      queryFn: read,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    const requestA = deferred<RecurringBill>();
    const requestB = deferred<RecurringBill>();
    const toggleA = startToggle(qc, { id: "a", active: false }, () => requestA.promise);
    await toggleA.started;
    const toggleB = startToggle(qc, { id: "b", active: false }, () => requestB.promise);
    await toggleB.started;

    server.a = false;
    requestA.resolve(bill({ id: "a", active: false }));
    await toggleA.settled;
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.bills)).toMatchObject([
      { id: "a", active: false },
      { id: "b", active: false },
    ]);
    expect(read).not.toHaveBeenCalled();

    server.b = false;
    requestB.resolve(bill({ id: "b", active: false }));
    await toggleB.settled;
    expect(read).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it("invalidates the wallet queries when the toggle succeeds", async () => {
    const qc = seededClient([bill({ id: "a" })]);
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const request = deferred<RecurringBill>();

    const toggle = startToggle(qc, { id: "a", active: false }, () => request.promise);
    await toggle.started;
    request.resolve(bill({ id: "a", active: false }));
    await toggle.settled;

    expect(invalidate).toHaveBeenCalledWith({ queryKey: walletKeys.all });
    expect(qc.getQueryData<RecurringBill[]>(walletKeys.bills)).toMatchObject([
      { id: "a", active: false },
    ]);
  });
});
