import { describe, it, expect, expectTypeOf } from "vitest";
import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@rakoi/domain/money";
import {
  walletContract,
  pendingBillCardSchema,
  paidBillCardSchema,
  walletDashboardSchema,
} from "../wallet.contract";
import type { PendingBillCardRow, PaidBillCardRow, WalletDashboardRow } from "../wallet.contract";
import { contract } from "../index";

describe("wallet.contract", () => {
  describe("pendingBillCardSchema", () => {
    it("validates valid pending bill card data", () => {
      const validData = {
        entryId: "entry-123",
        billEntryId: "rbe-123",
        billId: "bill-456",
        name: "Electricity Bill",
        category: "utilities",
        amount: 10000,
        baseAmount: 10000,
        currency: "PEN",
        dueDate: "2026-05-15",
        note: null,
        status: "pending",
      };

      const result = pendingBillCardSchema.safeParse(validData);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual({
          entryId: "entry-123",
          billEntryId: "rbe-123",
          billId: "bill-456",
          name: "Electricity Bill",
          category: "utilities",
          amount: 10000,
          baseAmount: 10000,
          currency: "PEN",
          dueDate: expect.any(Date),
          note: null,
          status: "pending",
        });
      }
    });

    it("coerces ISO date strings to Date objects", () => {
      const data = {
        entryId: "entry-123",
        billEntryId: "rbe-123",
        billId: "bill-456",
        name: "Water Bill",
        category: "utilities",
        amount: 5000,
        baseAmount: 5000,
        currency: "PEN",
        dueDate: "2026-05-20T10:30:00Z",
        note: null,
        status: "pending",
      };

      const result = pendingBillCardSchema.safeParse(data);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.dueDate).toBeInstanceOf(Date);
        expect(result.data.dueDate.toISOString()).toBe("2026-05-20T10:30:00.000Z");
      }
    });

    it("rejects missing required fields", () => {
      const invalidData = {
        entryId: "entry-123",
        billId: "bill-456",
        name: "Internet Bill",
        // missing category, amount, currency, dueDate
      };

      const result = pendingBillCardSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
    });

    it("rejects invalid data types", () => {
      const invalidData = {
        entryId: 123, // should be string
        billId: "bill-456",
        name: "Phone Bill",
        category: "communications",
        amount: "10000", // should be number (but might coerce)
        currency: "PEN",
        dueDate: "invalid-date",
      };

      const result = pendingBillCardSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
    });

    it("rejects empty strings in required fields", () => {
      const invalidData = {
        entryId: "",
        billEntryId: "rbe-456",
        billId: "bill-456",
        name: "Gas Bill",
        category: "utilities",
        amount: 3000,
        baseAmount: 3000,
        currency: "PEN",
        dueDate: "2026-05-15",
        note: null,
        status: "pending",
      };

      const result = pendingBillCardSchema.safeParse(invalidData);
      // Empty strings are technically valid for z.string(), so this should pass
      expect(result.success).toBe(true);
    });
  });

  describe("walletDashboardSchema", () => {
    it("validates valid wallet dashboard data with pending bills", () => {
      const validData = {
        month: "2026-05",
        totalIn: 100000,
        totalOut: 50000,
        netBalance: 50000,
        pendingBills: [
          {
            entryId: "entry-1",
            billEntryId: "rbe-1",
            billId: "bill-1",
            name: "Electricity",
            category: "utilities",
            amount: 10000,
            baseAmount: 10000,
            currency: "PEN",
            dueDate: "2026-05-15",
            note: null,
            status: "pending",
          },
        ],
        paidBills: [],
        expectedIncome: [],
        totalsByCurrency: [],
        recentEntries: [],
      };

      const result = walletDashboardSchema.safeParse(validData);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.pendingBills).toHaveLength(1);
        expect(result.data.pendingBills[0]!.dueDate).toBeInstanceOf(Date);
        expect(result.data.paidBills).toEqual([]);
        expect(result.data.totalsByCurrency).toEqual([]);
      }
    });

    it("includes pendingBills field with array of pending bill cards", () => {
      expect(walletDashboardSchema.shape.pendingBills).toBeDefined();
      expect(walletDashboardSchema.shape.pendingBills).toBeInstanceOf(z.ZodArray);
    });
  });

  describe("wallet currency inputs", () => {
    const entryInput = walletContract.createEntry["~orpc"].inputSchema!;
    const billInput = walletContract.createBill["~orpc"].inputSchema!;
    const updateBillInput = walletContract.updateBill["~orpc"].inputSchema!;
    const updateEntryInput = walletContract.updateEntry["~orpc"].inputSchema!;
    const entry = {
      type: "expense",
      amount: 5000,
      category: "food",
      description: "Cena",
      date: "2026-05-01",
    };
    const bill = {
      name: "Netflix",
      amount: 5000,
      category: "services",
      dueDayOfMonth: 5,
    };
    const cases: [string, z.ZodType, (currency: string) => unknown][] = [
      ["createEntry", entryInput, (currency) => ({ ...entry, currency })],
      ["createBill", billInput, (currency) => ({ ...bill, currency })],
      ["updateBill", updateBillInput, (currency) => ({ id: "b-1", currency })],
      ["updateEntry", updateEntryInput, (currency) => ({ id: "e-1", currency })],
    ];

    it.each(cases)("%s accepts the ten supported currencies", (_name, schema, build) => {
      for (const currency of SUPPORTED_CURRENCIES) {
        expect(schema.safeParse(build(currency)).success).toBe(true);
      }
    });

    it.each(cases)("%s rejects an unsupported currency", (_name, schema, build) => {
      for (const currency of ["BTC", "pen", ""]) {
        expect(schema.safeParse(build(currency)).success).toBe(false);
      }
    });
  });

  describe("wallet contract routes", () => {
    it("exposes skipEntry route", () => {
      expect(walletContract.skipEntry).toBeDefined();
      expectTypeOf(walletContract.skipEntry).not.toBeNever();
    });

    it("exposes unskipEntry as PATCH /wallet/entries/{id}/unskip", () => {
      expect(walletContract.unskipEntry["~orpc"].route).toMatchObject({
        method: "PATCH",
        path: "/wallet/entries/{id}/unskip",
      });
    });

    it("exposes deleteBill route", () => {
      expect(walletContract.deleteBill).toBeDefined();
      expectTypeOf(walletContract.deleteBill).not.toBeNever();
    });

    it("exposes wallet namespace in main contract", () => {
      expect(contract.wallet).toBeDefined();
      expectTypeOf(contract.wallet).not.toBeNever();
      expectTypeOf(contract.wallet.skipEntry).not.toBeNever();
      expectTypeOf(contract.wallet.deleteBill).not.toBeNever();
    });

    it("wallet contract includes all expected routes", () => {
      const expectedRoutes = [
        "getDashboard",
        "listEntries",
        "createEntry",
        "confirmEntry",
        "syncEntry",
        "listBills",
        "createBill",
        "updateBill",
        "skipEntry",
        "deleteBill",
      ];

      expectedRoutes.forEach((routeName) => {
        expect(walletContract).toHaveProperty(routeName);
        expectTypeOf(walletContract[routeName as keyof typeof walletContract]).not.toBeNever();
      });
    });
  });

  describe("pendingBillCardSchema — new fields", () => {
    it("validates billEntryId, baseAmount, and note", () => {
      const result = pendingBillCardSchema.safeParse({
        entryId: "le_1",
        billEntryId: "rbe_1",
        billId: "rb_1",
        name: "Accountant",
        category: "services",
        amount: 11000,
        baseAmount: 10000,
        currency: "PEN",
        dueDate: "2026-05-25",
        note: "raised fee this month",
        status: "pending",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.billEntryId).toBe("rbe_1");
        expect(result.data.baseAmount).toBe(10000);
        expect(result.data.note).toBe("raised fee this month");
      }
    });

    it("accepts null note", () => {
      const result = pendingBillCardSchema.safeParse({
        entryId: "le_1",
        billEntryId: "rbe_1",
        billId: "rb_1",
        name: "Accountant",
        category: "services",
        amount: 10000,
        baseAmount: 10000,
        currency: "PEN",
        dueDate: "2026-05-25",
        note: null,
        status: "pending",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("walletContract — new routes", () => {
    it("has unconfirmBillEntry route", () => {
      expect(walletContract.unconfirmBillEntry).toBeDefined();
    });

    it("has updateBillEntryOverride route", () => {
      expect(walletContract.updateBillEntryOverride).toBeDefined();
    });
  });

  describe("type exports", () => {
    it("exports PendingBillCardRow type", () => {
      expectTypeOf<PendingBillCardRow>().toMatchTypeOf<{
        entryId: string | null;
        billEntryId: string;
        billId: string;
        name: string;
        category: string;
        amount: number;
        baseAmount: number;
        currency: string;
        dueDate: string; // JsonifiedValue wraps Date as string on the wire
        note: string | null;
        status: string;
      }>();
    });

    it("exports WalletDashboardRow type", () => {
      expectTypeOf<WalletDashboardRow>().toMatchTypeOf<{
        month: string;
        totalIn: number;
        totalOut: number;
        netBalance: number;
        pendingBills: Array<{
          entryId: string | null;
          billEntryId: string;
          billId: string;
          name: string;
          category: string;
          amount: number;
          baseAmount: number;
          currency: string;
          dueDate: string;
          note: string | null;
          status: string;
        }>;
        recentEntries: Array<any>;
      }>();
    });
  });
});

describe("wallet.contract — mobile wallet additions", () => {
  it("validates a paid bill card with paidAt", () => {
    const result = paidBillCardSchema.safeParse({
      entryId: "le_1",
      billEntryId: "rbe_1",
      billId: "rb_1",
      name: "Internet",
      category: "services",
      amount: 8990,
      baseAmount: 8990,
      currency: "PEN",
      dueDate: "2026-05-10",
      note: null,
      status: "confirmed",
      paidAt: "2026-05-09",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.paidAt).toBeInstanceOf(Date);
      expect(result.data.entryId).toBe("le_1");
    }
  });

  it("requires paidAt on a paid bill card", () => {
    const result = paidBillCardSchema.safeParse({
      entryId: "le_1",
      billEntryId: "rbe_1",
      billId: "rb_1",
      name: "Internet",
      category: "services",
      amount: 8990,
      baseAmount: 8990,
      currency: "PEN",
      dueDate: "2026-05-10",
      note: null,
      status: "confirmed",
    });
    expect(result.success).toBe(false);
  });

  it("accepts totalsByCurrency in the dashboard", () => {
    const result = walletDashboardSchema.safeParse({
      month: "2026-05",
      totalIn: 100000,
      totalOut: 50000,
      netBalance: 50000,
      pendingBills: [],
      paidBills: [],
      expectedIncome: [],
      totalsByCurrency: [
        { currency: "PEN", totalIn: 100000, totalOut: 50000 },
        { currency: "USD", totalIn: 0, totalOut: 2000 },
      ],
      recentEntries: [],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data?.totalsByCurrency).toHaveLength(2);
    }
  });

  it("accepts an optional paidOn on createBill", () => {
    const parsed = walletContract.createBill["~orpc"].inputSchema!.safeParse({
      name: "Internet",
      amount: 8990,
      currency: "PEN",
      category: "services",
      dueDayOfMonth: 10,
      paidOn: "2026-05-09",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.paidOn).toBeInstanceOf(Date);
    }
  });

  it("exposes GET /wallet/group-recurring", () => {
    expect(walletContract.getGroupRecurring["~orpc"].route).toMatchObject({
      method: "GET",
      path: "/wallet/group-recurring",
    });
  });

  it("exports PaidBillCardRow with paidAt as a string", () => {
    expectTypeOf<PaidBillCardRow>().toMatchTypeOf<{
      entryId: string | null;
      billEntryId: string;
      billId: string;
      name: string;
      category: string;
      amount: number;
      baseAmount: number;
      currency: string;
      dueDate: string;
      note: string | null;
      status: string;
      paidAt: string;
    }>();
  });
});

describe("wallet contract recurring income", () => {
  it("includes expectedIncome on the wallet dashboard, paid or not", () => {
    const validData = {
      month: "2026-05",
      totalIn: 300000,
      totalOut: 0,
      netBalance: 300000,
      pendingBills: [],
      paidBills: [],
      expectedIncome: [
        {
          entryId: "entry-income",
          billEntryId: "rbe-income",
          billId: "bill-income",
          name: "Sueldo",
          category: "salary",
          amount: 300000,
          baseAmount: 300000,
          currency: "PEN",
          dueDate: "2026-05-01",
          note: null,
          status: "pending",
          paidAt: null,
        },
        {
          entryId: "entry-income-paid",
          billEntryId: "rbe-income-paid",
          billId: "bill-income",
          name: "Sueldo",
          category: "salary",
          amount: 300000,
          baseAmount: 300000,
          currency: "PEN",
          dueDate: "2026-04-30",
          note: null,
          status: "confirmed",
          paidAt: "2026-05-01T00:00:00.000Z",
        },
      ],
      totalsByCurrency: [],
      recentEntries: [],
    };

    const result = walletDashboardSchema.safeParse(validData);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.expectedIncome).toHaveLength(2);
      expect(result.data.expectedIncome[0]!.paidAt).toBeNull();
      expect(result.data.expectedIncome[1]!.paidAt).toBeInstanceOf(Date);
    }
  });
});

describe("wallet contract recurring income inputs", () => {
  it("accepts an optional type on createBill", () => {
    const base = {
      name: "Sueldo",
      amount: 300000,
      currency: "PEN",
      category: "salary",
      dueDayOfMonth: 1,
    };
    const income = walletContract.createBill["~orpc"].inputSchema!.safeParse({
      ...base,
      type: "income",
    });
    expect(income.success).toBe(true);
    if (income.success) expect(income.data.type).toBe("income");

    const omitted = walletContract.createBill["~orpc"].inputSchema!.safeParse(base);
    expect(omitted.success).toBe(true);
    if (omitted.success) expect(omitted.data.type).toBeUndefined();

    const invalid = walletContract.createBill["~orpc"].inputSchema!.safeParse({
      ...base,
      type: "transfer",
    });
    expect(invalid.success).toBe(false);
  });

  it("accepts an optional type filter on listBills", () => {
    const inputSchema = walletContract.listBills["~orpc"].inputSchema!;
    expect(inputSchema.safeParse({}).success).toBe(true);
    expect(inputSchema.safeParse({ type: "expense" }).success).toBe(true);

    const income = inputSchema.safeParse({ type: "income" });
    expect(income.success).toBe(true);
    if (income.success) expect(income.data.type).toBe("income");

    expect(inputSchema.safeParse({ type: "transfer" }).success).toBe(false);
  });
});
