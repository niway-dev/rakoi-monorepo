import { z } from "zod";
import { oc } from "@orpc/contract";

const errorSchema = z.object({ message: z.string() });

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({
    data: dataSchema.nullable(),
    error: errorSchema.nullable(),
  });

// --- Balances schemas ---

const expenseRowSchema = z.object({
  id: z.string(),
  description: z.string(),
  amount: z.number(),
  createdAt: z.date(),
  paidBy: z.array(z.object({ memberId: z.string(), displayName: z.string(), amount: z.number() })),
  splits: z.array(z.object({ memberId: z.string(), displayName: z.string(), amount: z.number() })),
});

const memberBreakdownSchema = z.object({
  memberId: z.string(),
  displayName: z.string(),
  isOffline: z.boolean(),
  totalPaid: z.number(),
  totalOwed: z.number(),
  balance: z.number(),
});

const simplifiedDebtSchema = z.object({
  fromMemberId: z.string(),
  fromName: z.string(),
  toMemberId: z.string(),
  toName: z.string(),
  amount: z.number(),
});

const paymentRowSchema = z.object({
  id: z.string(),
  amount: z.number(),
  method: z.string(),
  status: z.string(),
  submittedBy: z.string(),
  submitterName: z.string(),
  note: z.string().nullable(),
  disputeReason: z.string().nullable(),
  confirmedAt: z.date().nullable(),
  disputedAt: z.date().nullable(),
  createdAt: z.date(),
});

const settlementRowSchema = z.object({
  id: z.string(),
  debtorId: z.string(),
  debtorName: z.string(),
  creditorId: z.string(),
  creditorName: z.string(),
  originalAmount: z.number(),
  remainingAmount: z.number(),
  status: z.string(),
  createdAt: z.date(),
  payments: z.array(paymentRowSchema),
});

const balancesDataSchema = z.object({
  currencyCode: z.string(),
  totalExpenses: z.number(),
  expenses: z.array(expenseRowSchema),
  memberBreakdown: z.array(memberBreakdownSchema),
  simplifiedDebts: z.array(simplifiedDebtSchema),
  settlements: z.array(settlementRowSchema),
});

// --- Payment schemas ---

const paymentSchema = z.object({
  id: z.string(),
  settlementId: z.string(),
  amount: z.number(),
  method: z.string(),
  status: z.string(),
  submittedBy: z.string(),
  note: z.string().nullable(),
  confirmedAt: z.date().nullable(),
  createdAt: z.date(),
});

const createPaymentInputSchema = z.object({
  groupId: z.string(),
  settlementId: z.string().min(1),
  amount: z.number().int().positive(),
  method: z.string().min(1),
  note: z.string().optional(),
});

// --- Settlement schemas ---

const settlementSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  debtorId: z.string(),
  creditorId: z.string(),
  originalAmount: z.number(),
  remainingAmount: z.number(),
  overpaymentAmount: z.number(),
  status: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
  resolvedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
});

const createSettlementInputSchema = z.object({
  groupId: z.string().min(1),
  debtorId: z.string().min(1),
  creditorId: z.string().min(1),
  amount: z.number().int().positive(),
});

// --- Expense schemas ---

const expenseSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  description: z.string(),
  amount: z.number(),
  currencyCode: z.string(),
  splitType: z.string(),
  createdById: z.string(),
  createdAt: z.date(),
});

const createExpenseInputSchema = z.object({
  groupId: z.string().min(1),
  description: z.string().min(1).max(500),
  amount: z.number().int().positive(),
  splitType: z.enum(["even", "amounts", "extras"]).optional(),
  payers: z.array(z.object({ memberId: z.string(), amount: z.number().int().positive() })).min(1),
  splits: z
    .array(
      z.object({
        memberId: z.string(),
        amount: z.number().int(),
        extraAmount: z.number().int().optional(),
      }),
    )
    .optional(),
  imageUrl: z.string().url().optional(),
});

// --- Group summary schema ---

const memberPreviewSchema = z.object({
  memberId: z.string(),
  displayName: z.string(),
  initials: z.string(),
});

const groupSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  currencyCode: z.string(),
  category: z.string(),
  memberCount: z.number(),
  totalExpenses: z.number(),
  userBalance: z.number(),
  pinnedAt: z.coerce.date().nullable(),
  importantAt: z.coerce.date().nullable(),
  archivedAt: z.coerce.date().nullable(),
  memberPreviews: z.array(memberPreviewSchema),
});

// --- Group detail schemas ---

const groupDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  currencyCode: z.string(),
  inviteCode: z.string().nullable(),
  inviteMaxUses: z.number().nullable(),
  inviteUseCount: z.number(),
  inviteExpiresAt: z.coerce.date().nullable(),
  totalExpenses: z.number(),
  expenseCount: z.number(),
  memberCount: z.number(),
  userBalance: z.number(),
  type: z.string(),
  privacyMode: z.string(),
});

const groupMemberDetailSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  displayName: z.string(),
  email: z.string().nullable(),
  role: z.string(),
  isOffline: z.boolean(),
  inviteToken: z.string().nullable(),
  balance: z.number(),
});

const recentExpenseSchema = z.object({
  id: z.string(),
  description: z.string(),
  amount: z.number(),
  currencyCode: z.string(),
  createdAt: z.coerce.date(),
  paidBy: z.array(z.object({ memberId: z.string(), displayName: z.string() })),
});

const groupDetailResultSchema = z.object({
  group: groupDetailSchema,
  members: z.array(groupMemberDetailSchema),
  recentExpenses: z.array(recentExpenseSchema),
  currentMemberId: z.string(),
});

// --- Group schemas ---

const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  currencyCode: z.string(),
  createdById: z.string(),
  createdAt: z.date(),
  type: z.string(),
  privacyMode: z.string(),
});

const createGroupInputSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  currencyCode: z.string().optional(),
});

// --- Contract ---

export const groupsContract = {
  createGroup: oc
    .route({ method: "POST", path: "/groups", successStatus: 201 })
    .input(createGroupInputSchema)
    .output(apiResponseSchema(groupSchema)),

  listGroups: oc
    .route({ method: "GET", path: "/groups" })
    .input(z.object({}))
    .output(apiResponseSchema(z.array(groupSummarySchema))),

  getGroupDetail: oc
    .route({ method: "GET", path: "/groups/{groupId}" })
    .input(z.object({ groupId: z.string() }))
    .output(apiResponseSchema(groupDetailResultSchema)),

  getBalances: oc
    .route({ method: "GET", path: "/groups/{groupId}/balances" })
    .input(z.object({ groupId: z.string() }))
    .output(apiResponseSchema(balancesDataSchema)),

  createSettlement: oc
    .route({ method: "POST", path: "/groups/{groupId}/settlements", successStatus: 201 })
    .input(createSettlementInputSchema)
    .output(apiResponseSchema(settlementSchema)),

  createExpense: oc
    .route({ method: "POST", path: "/groups/{groupId}/expenses", successStatus: 201 })
    .input(createExpenseInputSchema)
    .output(apiResponseSchema(expenseSchema)),

  updateExpense: oc
    .route({ method: "PUT", path: "/groups/{groupId}/expenses/{expenseId}" })
    .input(
      createExpenseInputSchema.extend({
        expenseId: z.string().min(1),
      }),
    )
    .output(apiResponseSchema(expenseSchema)),

  deleteExpense: oc
    .route({ method: "DELETE", path: "/groups/{groupId}/expenses/{expenseId}" })
    .input(z.object({ groupId: z.string().min(1), expenseId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ deleted: z.boolean() }))),

  createPayment: oc
    .route({
      method: "POST",
      path: "/groups/{groupId}/settlements/{settlementId}/payments",
      successStatus: 201,
    })
    .input(createPaymentInputSchema)
    .output(apiResponseSchema(paymentSchema)),
};
