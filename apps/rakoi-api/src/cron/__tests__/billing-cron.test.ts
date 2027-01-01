import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../env", () => ({
  env: {
    DATABASE_URL: "postgresql://fake",
    RESEND_API_KEY: "test-key",
    RESEND_FROM_EMAIL: "notification@rakoi.app",
    APP_URL: "https://rakoi.app",
  },
}));

vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: vi.fn(() => ({})) }));
vi.mock("@rakoi/infra-db/repositories", () => ({ RecurringBillRepository: vi.fn(() => ({})) }));
vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  return {
    LedgerEntryRepoLive: vi.fn(() => Layer.empty),
    RecurringBillRepoLive: vi.fn(() => Layer.empty),
  };
});
vi.mock("@rakoi/infra-db/schemas", () => ({ userTable: {} }));
vi.mock("@rakoi/application/wallet", () => ({ ensureMonthlyBillEntries: vi.fn() }));
vi.mock("@rakoi/infra-email", async () => {
  const actual = await vi.importActual<typeof import("@rakoi/infra-email")>("@rakoi/infra-email");
  return {
    ...actual,
    ResendEmailProvider: vi.fn(() => ({ send: vi.fn() })),
    EmailService: vi.fn(() => ({ sendEmail: vi.fn() })),
  };
});

import { EMAIL_TEMPLATE_VALUES } from "@rakoi/infra-email";
import { runBillingCron } from "../billing-cron";
import type { CronDeps } from "../billing-cron";
import type { IRecurringBillRepository } from "@rakoi/domain/repositories";
import type { PendingBillCard, RecurringBill } from "@rakoi/domain/types";

// ── Fixture builders ──────────────────────────────────────────────────────────

function makeActiveBill(overrides: Partial<RecurringBill> = {}): RecurringBill {
  return {
    id: "b_1",
    userId: "u_1",
    name: "Netflix",
    amount: 3500,
    currency: "PEN",
    category: "services",
    dueDayOfMonth: 5,
    active: true,
    type: "expense",
    createdAt: new Date("2026-01-01"),
    ...overrides,
  };
}

function makePendingCard(overrides: Partial<PendingBillCard> = {}): PendingBillCard {
  return {
    entryId: "le_1",
    billEntryId: "rbe_1",
    billId: "b_1",
    name: "Netflix",
    category: "services",
    amount: 3500,
    baseAmount: 3500,
    currency: "PEN",
    dueDate: new Date("2026-05-05"),
    note: null,
    status: "pending",
    ...overrides,
  };
}

const user1 = { id: "u_1", name: "Ana", email: "ana@example.com" };
const user2 = { id: "u_2", name: "Bob", email: "bob@example.com" };

function makeDeps(overrides: Partial<CronDeps> = {}): CronDeps {
  const billRepo: Partial<IRecurringBillRepository> = {
    findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1", "u_2"]),
    findActiveBillsByUserId: vi.fn().mockResolvedValue([makeActiveBill()]),
    findPendingBillCardsForMonth: vi.fn().mockResolvedValue([makePendingCard()]),
  };

  return {
    now: new Date("2026-05-01"),
    billRepo: billRepo as IRecurringBillRepository,
    fetchUsers: vi.fn().mockResolvedValue([user1, user2]),
    sendEmail: vi.fn().mockResolvedValue(undefined),
    ensureEntries: vi.fn().mockResolvedValue(undefined),
    appUrl: "https://rakoi.app",
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("runBillingCron", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("day 1", () => {
    it("calls ensureEntries and sends BILLING_BEGINNING for each user", async () => {
      const deps = makeDeps({ now: new Date("2026-05-01") });
      await runBillingCron(deps);

      expect(deps.ensureEntries).toHaveBeenCalledTimes(2);
      expect(deps.ensureEntries).toHaveBeenCalledWith("u_1", "2026-05");
      expect(deps.ensureEntries).toHaveBeenCalledWith("u_2", "2026-05");
      expect(deps.sendEmail).toHaveBeenCalledTimes(2);
      expect(deps.sendEmail).toHaveBeenCalledWith(
        EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING,
        "ana@example.com",
        expect.objectContaining({ userName: "Ana", month: "May 2026" }),
      );
    });

    it("skips sending email for a user with no active bills", async () => {
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue([]),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-01"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).not.toHaveBeenCalled();
    });

    it("continues processing other users when ensureEntries throws for one", async () => {
      const deps = makeDeps({ now: new Date("2026-05-01") });
      (deps.ensureEntries as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(new Error("DB error"))
        .mockResolvedValue(undefined);

      await runBillingCron(deps);

      // u_1 fails (ensureEntries throws), u_2 succeeds
      expect(deps.sendEmail).toHaveBeenCalledTimes(1);
      expect(deps.sendEmail).toHaveBeenCalledWith(
        EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING,
        "bob@example.com",
        expect.anything(),
      );
    });

    it("only emails users returned by fetchUsers (emailVerified filter)", async () => {
      const deps = makeDeps({
        now: new Date("2026-05-01"),
        fetchUsers: vi.fn().mockResolvedValue([user1]), // u_2 excluded
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).toHaveBeenCalledTimes(1);
      expect(deps.sendEmail).toHaveBeenCalledWith(
        EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING,
        "ana@example.com",
        expect.anything(),
      );
    });

    it("creates income entries but lists and totals expenses only in the beginning email", async () => {
      const expense = makeActiveBill({
        id: "b_expense",
        name: "Netflix",
        amount: 3500,
        type: "expense",
      });
      const income = makeActiveBill({
        id: "b_income",
        name: "Sueldo",
        amount: 300000,
        category: "salary",
        dueDayOfMonth: 1,
        type: "income",
      });
      const findActiveBillsByUserId = vi.fn(async (_userId: string, opts?: { type?: string }) =>
        opts?.type === "expense" ? [expense] : [expense, income],
      );
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId,
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-01"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.ensureEntries).toHaveBeenCalledWith("u_1", "2026-05");
      expect(findActiveBillsByUserId).toHaveBeenCalledWith("u_1", { type: "expense" });
      const emailData = vi.mocked(deps.sendEmail).mock.calls[0]![2] as {
        bills: { name: string }[];
        totals: { currency: string; amount: number }[];
      };
      expect(emailData.bills.map((b) => b.name)).toEqual(["Netflix"]);
      expect(emailData.totals).toEqual([{ currency: "PEN", amount: 3500 }]);
    });

    it("totals each currency apart instead of adding them under the first bill's currency", async () => {
      const bills = [
        makeActiveBill({ id: "b_pen", name: "Netflix", amount: 3500, currency: "PEN" }),
        makeActiveBill({ id: "b_usd", name: "Spotify", amount: 1200, currency: "USD" }),
      ];
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue(bills),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-01"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      const emailData = vi.mocked(deps.sendEmail).mock.calls[0]![2] as {
        totals: { currency: string; amount: number }[];
      };
      expect(emailData.totals).toEqual([
        { currency: "PEN", amount: 3500 },
        { currency: "USD", amount: 1200 },
      ]);
    });

    it("creates entries but sends no beginning email when the user has only income bills", async () => {
      const income = makeActiveBill({
        id: "b_income",
        name: "Sueldo",
        amount: 300000,
        category: "salary",
        dueDayOfMonth: 1,
        type: "income",
      });
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn(async (_userId: string, opts?: { type?: string }) =>
          opts?.type === "expense" ? [] : [income],
        ),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-01"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.ensureEntries).toHaveBeenCalledWith("u_1", "2026-05");
      expect(deps.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe("day 15", () => {
    it("sends BILLING_MID_MONTH to users with pending bills", async () => {
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).toHaveBeenCalledTimes(1);
      expect(deps.sendEmail).toHaveBeenCalledWith(
        EMAIL_TEMPLATE_VALUES.BILLING_MID_MONTH,
        "ana@example.com",
        expect.objectContaining({ month: "May 2026" }),
      );
    });

    it("skips users with no pending bills on day 15", async () => {
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue([makeActiveBill()]),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).not.toHaveBeenCalled();
    });

    it("does not call ensureEntries on day 15", async () => {
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.ensureEntries).not.toHaveBeenCalled();
    });

    it("filters pending bills and paid count to expenses on day 15", async () => {
      const pendingExpense = makePendingCard();
      const pendingIncome = makePendingCard({
        billId: "b_income",
        name: "Sueldo",
        category: "salary",
        amount: 300000,
      });
      const expenseBills = [
        makeActiveBill({ id: "b_1" }),
        makeActiveBill({ id: "b_2", name: "Luz" }),
      ];
      const incomeBill = makeActiveBill({
        id: "b_income",
        name: "Sueldo",
        category: "salary",
        type: "income",
      });
      const findPendingBillCardsForMonth = vi.fn(
        async (_userId: string, _month: string, opts?: { type?: string }) =>
          opts?.type === "expense" ? [pendingExpense] : [pendingExpense, pendingIncome],
      );
      const findActiveBillsByUserId = vi.fn(async (_userId: string, opts?: { type?: string }) =>
        opts?.type === "expense" ? expenseBills : [...expenseBills, incomeBill],
      );
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId,
        findPendingBillCardsForMonth,
      };
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(findPendingBillCardsForMonth).toHaveBeenCalledWith("u_1", "2026-05", {
        type: "expense",
      });
      expect(findActiveBillsByUserId).toHaveBeenCalledWith("u_1", { type: "expense" });
      const emailData = vi.mocked(deps.sendEmail).mock.calls[0]![2] as {
        pendingBills: { name: string }[];
        paidCount: number;
      };
      expect(emailData.pendingBills.map((b) => b.name)).toEqual(["Netflix"]);
      expect(emailData.paidCount).toBe(1);
    });

    it("skips the day 15 email when only income is pending", async () => {
      const pendingIncome = makePendingCard({
        billId: "b_income",
        name: "Sueldo",
        category: "salary",
        amount: 300000,
      });
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue([makeActiveBill()]),
        findPendingBillCardsForMonth: vi.fn(
          async (_userId: string, _month: string, opts?: { type?: string }) =>
            opts?.type === "expense" ? [] : [pendingIncome],
        ),
      };
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe("day lastDay - 3", () => {
    it("sends BILLING_END_MONTH with daysLeft=3 for May (day 28)", async () => {
      const deps = makeDeps({
        now: new Date("2026-05-28"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).toHaveBeenCalledTimes(1);
      expect(deps.sendEmail).toHaveBeenCalledWith(
        EMAIL_TEMPLATE_VALUES.BILLING_END_MONTH,
        "ana@example.com",
        expect.objectContaining({ daysLeft: 3 }),
      );
    });

    it("skips users with no pending bills at end of month", async () => {
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue([makeActiveBill()]),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-28"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).not.toHaveBeenCalled();
    });

    it("uses correct lastDay-3 for February non-leap year (day 25)", async () => {
      const deps = makeDeps({
        now: new Date("2026-02-25"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.sendEmail).toHaveBeenCalledWith(
        EMAIL_TEMPLATE_VALUES.BILLING_END_MONTH,
        "ana@example.com",
        expect.objectContaining({ daysLeft: 3 }),
      );
    });
  });

  it("asks for expense pending bills only at end of month", async () => {
    const deps = makeDeps({
      now: new Date("2026-05-28"),
      fetchUsers: vi.fn().mockResolvedValue([user1]),
    });

    await runBillingCron(deps);

    expect(deps.billRepo.findPendingBillCardsForMonth).toHaveBeenCalledWith("u_1", "2026-05", {
      type: "expense",
    });
  });

  it("does nothing on a day that is not 1, 15, or lastDay-3", async () => {
    const deps = makeDeps({ now: new Date("2026-05-10") });
    await runBillingCron(deps);

    expect(deps.billRepo.findAllActiveUserIds).not.toHaveBeenCalled();
    expect(deps.sendEmail).not.toHaveBeenCalled();
  });

  it("logs error and returns early when findAllActiveUserIds fails", async () => {
    const billRepo: Partial<IRecurringBillRepository> = {
      findAllActiveUserIds: vi.fn().mockRejectedValue(new Error("DB down")),
    };
    const deps = makeDeps({
      now: new Date("2026-05-01"),
      billRepo: billRepo as IRecurringBillRepository,
    });

    await expect(runBillingCron(deps)).resolves.not.toThrow();
    expect(deps.sendEmail).not.toHaveBeenCalled();
  });

  it("returns early when no active users exist", async () => {
    const billRepo: Partial<IRecurringBillRepository> = {
      findAllActiveUserIds: vi.fn().mockResolvedValue([]),
    };
    const deps = makeDeps({
      now: new Date("2026-05-01"),
      billRepo: billRepo as IRecurringBillRepository,
      fetchUsers: vi.fn().mockResolvedValue([]),
    });

    await runBillingCron(deps);

    expect(deps.fetchUsers).not.toHaveBeenCalled();
    expect(deps.sendEmail).not.toHaveBeenCalled();
  });
});
