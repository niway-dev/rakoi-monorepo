import { onlineManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import type { GroupMember, RecurringConfig } from "@/features/expenses/types";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { expensesShown, fixedListFailed, fixedListRetrying, fixedRows } from "./recurring";

const member = (id: string, displayName: string, role = "member"): GroupMember => ({
  id,
  userId: `u-${id}`,
  displayName,
  email: null,
  role,
  isOffline: false,
  balance: 0,
});

const MEMBERS = [member("me", "Andrea Salas", "admin"), member("m2", "Renzo Díaz")];

const config = (overrides: Partial<RecurringConfig> = {}): RecurringConfig => ({
  id: "c1",
  name: "Internet",
  amount: 8990,
  frequency: "monthly",
  payerId: "m2",
  isActive: true,
  ...overrides,
});

const rows = (
  configs: RecurringConfig[],
  overrides: Partial<Parameters<typeof fixedRows>[0]> = {},
) =>
  fixedRows({
    configs,
    members: MEMBERS,
    currentMemberId: "me",
    currency: "PEN",
    t: es,
    ...overrides,
  });

describe("fixedRows", () => {
  it("names the item with its amount in the group currency", () => {
    expect(rows([config()])[0]!.title).toBe("Internet, S/ 89.90");
    expect(rows([config()], { currency: "USD" })[0]!.title).toBe("Internet, US$ 89.90");
  });

  it.each([
    ["weekly", "Cada semana, paga Renzo"],
    ["biweekly", "Cada 2 semanas, paga Renzo"],
    ["monthly", "Cada mes, paga Renzo"],
    ["yearly", "Cada año, paga Renzo"],
  ])("says how often a %s item repeats and who pays it", (frequency, caption) => {
    expect(rows([config({ frequency })])[0]!.caption).toBe(caption);
  });

  it("shows a frequency it does not know as it came, as the web does", () => {
    expect(rows([config({ frequency: "daily" })])[0]!.caption).toBe("daily, paga Renzo");
  });

  it("says you pay when the payer is your own member", () => {
    expect(rows([config({ payerId: "me" })])[0]!.caption).toBe("Cada mes, pagas tú");
    expect(rows([config({ payerId: "me" })], { t: en })[0]!.caption).toBe("Every month, you pay");
    expect(rows([config()], { t: en })[0]!.caption).toBe("Every month, Renzo pays");
  });

  it("leaves the payer out when that member is no longer in the group", () => {
    expect(rows([config({ payerId: "gone" })])[0]!.caption).toBe("Cada mes");
  });

  it("says only that a paused item is paused", () => {
    const [row] = rows([config({ isActive: false })]);
    expect(row).toMatchObject({ caption: "En pausa", active: false });
  });

  it("gives an admin a switch named after the item", () => {
    expect(rows([config()])[0]!.toggleLabel).toBe("Internet, S/ 89.90 activo");
  });

  it("gives other members no switch, and still says an item is paused", () => {
    const [row] = rows([config({ isActive: false })], { currentMemberId: "m2" });
    expect(row).toMatchObject({ toggleLabel: null, caption: "En pausa" });
  });

  it("keeps the order of the list", () => {
    expect(rows([config({ id: "b" }), config({ id: "a" })]).map((row) => row.id)).toEqual([
      "b",
      "a",
    ]);
  });
});

describe("expensesShown", () => {
  const expenses = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
  const shown = (count: number, fixed: number | undefined, expanded = false) =>
    expensesShown({ expenses: expenses(count), fixed, expanded });

  it("shows the three most recent when the group has fixed expenses and more than three", () => {
    expect(shown(4, 1)).toEqual({ rows: [1, 2, 3], action: "seeAll" });
    expect(shown(18, 2)).toEqual({ rows: [1, 2, 3], action: "seeAll" });
  });

  it("shows all of them once expanded", () => {
    expect(shown(4, 1, true)).toEqual({ rows: [1, 2, 3, 4], action: "whereItWent" });
  });

  it("does not shorten a list of three", () => {
    expect(shown(3, 1)).toEqual({ rows: [1, 2, 3], action: "whereItWent" });
  });

  it("keeps the whole list in a group without fixed expenses", () => {
    expect(shown(4, 0)).toEqual({ rows: [1, 2, 3, 4], action: "whereItWent" });
  });

  it("keeps the whole list while the fixed expenses load or after they failed", () => {
    expect(shown(4, undefined)).toEqual({ rows: [1, 2, 3, 4], action: "whereItWent" });
  });

  it("offers nothing on an empty list", () => {
    expect(shown(0, 1)).toEqual({ rows: [], action: null });
  });
});

describe("fixedListFailed", () => {
  it("is false while the list loads and once it arrived", () => {
    expect(fixedListFailed({ data: undefined, isError: false, fetchStatus: "fetching" })).toBe(
      false,
    );
    expect(fixedListFailed({ data: [], isError: false, fetchStatus: "idle" })).toBe(false);
  });

  it("is true after a failed request, with or without an older answer", () => {
    expect(fixedListFailed({ data: undefined, isError: true, fetchStatus: "idle" })).toBe(true);
    expect(fixedListFailed({ data: [], isError: true, fetchStatus: "idle" })).toBe(true);
  });

  it("is true for a list that never arrived because the phone is offline", () => {
    expect(fixedListFailed({ data: undefined, isError: false, fetchStatus: "paused" })).toBe(true);
    expect(fixedListFailed({ data: [], isError: false, fetchStatus: "paused" })).toBe(false);
  });
});

describe("fixedListRetrying", () => {
  const state = { data: undefined, errorUpdateCount: 0, fetchStatus: "fetching" } as const;

  it("is false on a first load that has not failed", () => {
    expect(fixedListRetrying(state, false)).toBe(false);
  });

  it("is true while a list that never arrived is asked for again", () => {
    expect(fixedListRetrying({ ...state, errorUpdateCount: 1 }, false)).toBe(true);
  });

  it("is false once the list arrived, or while nothing is running", () => {
    expect(fixedListRetrying({ ...state, data: [] }, true)).toBe(false);
    expect(fixedListRetrying({ ...state, fetchStatus: "idle" }, true)).toBe(false);
    expect(fixedListRetrying({ ...state, fetchStatus: "paused" }, true)).toBe(false);
  });

  // Offline, the first load waits without failing, so there is no error to count.
  it("is true when a first load that waited for the connection goes out", async () => {
    const qc = new QueryClient();
    qc.mount();
    onlineManager.setOnline(false);
    const observer = new QueryObserver(qc, {
      queryKey: ["fixed"],
      queryFn: () => new Promise<never[]>(() => {}),
    });
    const unsubscribe = observer.subscribe(() => {});
    try {
      const offline = observer.getCurrentResult();
      expect(fixedListFailed(offline)).toBe(true);
      onlineManager.setOnline(true);
      void observer.refetch();
      await new Promise((resolve) => setTimeout(resolve, 10));
      const retried = observer.getCurrentResult();
      expect(retried.fetchStatus).toBe("fetching");
      expect(retried.errorUpdateCount).toBe(0);
      expect(fixedListRetrying(retried, true)).toBe(true);
    } finally {
      unsubscribe();
      onlineManager.setOnline(true);
      qc.unmount();
      qc.clear();
    }
  });
});
