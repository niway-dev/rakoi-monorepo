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

// --- Contract ---

export const groupsContract = {
  getBalances: oc
    .route({ method: "GET", path: "/groups/{groupId}/balances" })
    .input(z.object({ groupId: z.string() }))
    .output(apiResponseSchema(balancesDataSchema)),

  createSettlement: oc
    .route({ method: "POST", path: "/groups/{groupId}/settlements", successStatus: 201 })
    .input(createSettlementInputSchema)
    .output(apiResponseSchema(settlementSchema)),
};
