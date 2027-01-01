import { z } from "zod";
import { oc } from "@orpc/contract";
import type { JsonifiedValue } from "@orpc/openapi-client";
import { LEDGER_ENTRY_TYPE_VALUES } from "@rakoi/domain/constants";
import { MAX_MINOR_AMOUNT, SUPPORTED_CURRENCIES } from "@rakoi/domain/money";

const errorSchema = z.object({ message: z.string(), code: z.string().optional() });

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({
    data: dataSchema.nullable(),
    error: errorSchema.nullable(),
  });

// ── Shared schemas ──────────────────────────────────────────

const ledgerEntrySchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: z.enum(LEDGER_ENTRY_TYPE_VALUES),
  amount: z.number(),
  currency: z.string(),
  category: z.string(),
  description: z.string(),
  date: z.coerce.date(),
  receiptUrl: z.string().nullable(),
  note: z.string().nullable(),
  source: z.string(),
  sourceId: z.string().nullable(),
  syncStatus: z.string(),
  status: z.string(),
  confirmedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

const recurringBillSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  amount: z.number(),
  currency: z.string(),
  category: z.string(),
  type: z.enum(LEDGER_ENTRY_TYPE_VALUES).optional(),
  dueDayOfMonth: z.number(),
  active: z.boolean(),
  createdAt: z.coerce.date(),
});

const recurringBillEntrySchema = z.object({
  id: z.string(),
  recurringBillId: z.string(),
  userId: z.string(),
  month: z.string(),
  dueDate: z.coerce.date(),
  paidAt: z.coerce.date().nullable(),
  ledgerEntryId: z.string().nullable(),
  amountOverride: z.number().nullable(),
  note: z.string().nullable(),
  createdAt: z.coerce.date(),
});

const pendingBillCardSchema = z.object({
  entryId: z.string().nullable(),
  billEntryId: z.string(),
  billId: z.string(),
  name: z.string(),
  category: z.string(),
  amount: z.number(),
  baseAmount: z.number(),
  currency: z.string(),
  dueDate: z.coerce.date(),
  note: z.string().nullable(),
  status: z.string(),
});

const paidBillCardSchema = pendingBillCardSchema.extend({
  paidAt: z.coerce.date(),
});

const incomeCardSchema = pendingBillCardSchema.extend({
  paidAt: z.coerce.date().nullable(),
});

const totalsByCurrencySchema = z.object({
  currency: z.string(),
  totalIn: z.number(),
  totalOut: z.number(),
});

const groupRecurringSchema = z.object({
  configId: z.string(),
  groupId: z.string(),
  groupName: z.string(),
  name: z.string(),
  amount: z.number(),
  currency: z.string(),
  frequency: z.string(),
  userShare: z.number(),
});

const walletDashboardSchema = z.object({
  month: z.string(),
  totalIn: z.number(),
  totalOut: z.number(),
  netBalance: z.number(),
  pendingBills: z.array(pendingBillCardSchema),
  paidBills: z.array(paidBillCardSchema),
  expectedIncome: z.array(incomeCardSchema),
  totalsByCurrency: z.array(totalsByCurrencySchema),
  recentEntries: z.array(ledgerEntrySchema),
});

// ── Contract ─────────────────────────────────────────────────

export const walletContract = {
  getDashboard: oc
    .route({ method: "GET", path: "/wallet/dashboard" })
    .input(
      z.object({
        month: z.string().optional(),
        // The month the caller is in, sent when `month` is an earlier one: a
        // bill created since then must not get an entry in it.
        currentMonth: z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
          .optional(),
      }),
    )
    .output(apiResponseSchema(walletDashboardSchema)),

  getGroupRecurring: oc
    .route({ method: "GET", path: "/wallet/group-recurring" })
    .input(z.object({}))
    .output(apiResponseSchema(z.array(groupRecurringSchema))),

  listEntries: oc
    .route({ method: "GET", path: "/wallet/entries" })
    .input(
      z.object({
        month: z.string().optional(),
        limit: z.coerce.number().optional(),
        offset: z.coerce.number().optional(),
      }),
    )
    .output(apiResponseSchema(z.array(ledgerEntrySchema))),

  createEntry: oc
    .route({ method: "POST", path: "/wallet/entries", successStatus: 201 })
    .input(
      z.object({
        type: z.enum(LEDGER_ENTRY_TYPE_VALUES),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
        currency: z.enum(SUPPORTED_CURRENCIES),
        category: z.string(),
        description: z.string().min(1),
        date: z.coerce.date(),
        note: z.string().optional(),
        receiptUrl: z.string().url().optional(),
      }),
    )
    .output(apiResponseSchema(ledgerEntrySchema)),

  confirmEntry: oc
    .route({ method: "PATCH", path: "/wallet/entries/{id}/confirm" })
    .input(
      z.object({
        id: z.string(),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT).optional(),
        note: z.string().optional(),
        receiptUrl: z.string().url().optional(),
      }),
    )
    .output(apiResponseSchema(ledgerEntrySchema)),

  syncEntry: oc
    .route({ method: "PATCH", path: "/wallet/entries/{id}/sync" })
    .input(z.object({ id: z.string() }))
    .output(apiResponseSchema(ledgerEntrySchema)),

  listBills: oc
    .route({ method: "GET", path: "/wallet/bills" })
    .input(
      z.object({
        type: z.enum(LEDGER_ENTRY_TYPE_VALUES).optional(),
      }),
    )
    .output(apiResponseSchema(z.array(recurringBillSchema))),

  createBill: oc
    .route({ method: "POST", path: "/wallet/bills", successStatus: 201 })
    .input(
      z.object({
        name: z.string().min(1),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
        currency: z.enum(SUPPORTED_CURRENCIES),
        category: z.string(),
        type: z.enum(LEDGER_ENTRY_TYPE_VALUES).optional(),
        dueDayOfMonth: z.number().int().min(1).max(31),
        active: z.boolean().optional(),
        paidOn: z.coerce.date().optional(),
      }),
    )
    .output(apiResponseSchema(recurringBillSchema)),

  updateBill: oc
    .route({ method: "PATCH", path: "/wallet/bills/{id}" })
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT).optional(),
        currency: z.enum(SUPPORTED_CURRENCIES).optional(),
        category: z.string().optional(),
        dueDayOfMonth: z.number().int().min(1).max(31).optional(),
        active: z.boolean().optional(),
      }),
    )
    .output(apiResponseSchema(recurringBillSchema)),

  skipEntry: oc
    .route({ method: "PATCH", path: "/wallet/entries/{id}/skip" })
    .input(z.object({ id: z.string() }))
    .output(apiResponseSchema(ledgerEntrySchema)),

  unskipEntry: oc
    .route({ method: "PATCH", path: "/wallet/entries/{id}/unskip" })
    .input(z.object({ id: z.string() }))
    .output(apiResponseSchema(ledgerEntrySchema)),

  deleteBill: oc
    .route({ method: "DELETE", path: "/wallet/bills/{id}" })
    .input(z.object({ id: z.string() }))
    .output(apiResponseSchema(z.object({ ok: z.boolean() }))),

  deleteEntry: oc
    .route({ method: "DELETE", path: "/wallet/entries/{id}" })
    .input(z.object({ id: z.string() }))
    .output(apiResponseSchema(z.object({ ok: z.boolean() }))),

  updateEntry: oc
    .route({ method: "PATCH", path: "/wallet/entries/{id}" })
    .input(
      z.object({
        id: z.string(),
        type: z.enum(LEDGER_ENTRY_TYPE_VALUES).optional(),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT).optional(),
        currency: z.enum(SUPPORTED_CURRENCIES).optional(),
        category: z.string().optional(),
        description: z.string().min(1).optional(),
        date: z.coerce.date().optional(),
        note: z.string().nullable().optional(),
      }),
    )
    .output(apiResponseSchema(ledgerEntrySchema)),

  unconfirmBillEntry: oc
    .route({ method: "POST", path: "/wallet/bill-entries/{id}/unconfirm" })
    .input(z.object({ id: z.string() }))
    .output(apiResponseSchema(z.object({ ok: z.boolean() }))),

  updateBillEntryOverride: oc
    .route({ method: "PATCH", path: "/wallet/bill-entries/{id}/override" })
    .input(
      z.object({
        id: z.string(),
        amountOverride: z.number().int().positive().max(MAX_MINOR_AMOUNT).nullable(),
        note: z.string().nullable(),
      }),
    )
    .output(apiResponseSchema(recurringBillEntrySchema)),
};

// ── Inferred types (canonical for API consumers — Jsonified to match the wire: Date → string) ──

export type LedgerEntryRow = JsonifiedValue<z.infer<typeof ledgerEntrySchema>>;
export type RecurringBillRow = JsonifiedValue<z.infer<typeof recurringBillSchema>>;
export type RecurringBillEntryRow = JsonifiedValue<z.infer<typeof recurringBillEntrySchema>>;
export type PendingBillCardRow = JsonifiedValue<z.infer<typeof pendingBillCardSchema>>;
export type PaidBillCardRow = JsonifiedValue<z.infer<typeof paidBillCardSchema>>;
export type IncomeCardRow = JsonifiedValue<z.infer<typeof incomeCardSchema>>;
export type GroupRecurringRow = JsonifiedValue<z.infer<typeof groupRecurringSchema>>;
export type WalletDashboardRow = JsonifiedValue<z.infer<typeof walletDashboardSchema>>;

// ── Exported schemas (for testing and validation) ──

export {
  pendingBillCardSchema,
  paidBillCardSchema,
  incomeCardSchema,
  totalsByCurrencySchema,
  groupRecurringSchema,
  walletDashboardSchema,
};
