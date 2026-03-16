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
  paidBy: z.array(z.object({ userId: z.string(), name: z.string(), amount: z.number() })),
  splits: z.array(z.object({ userId: z.string(), name: z.string(), amount: z.number() })),
});

const memberBreakdownSchema = z.object({
  userId: z.string(),
  name: z.string(),
  totalPaid: z.number(),
  totalOwed: z.number(),
  balance: z.number(),
});

const simplifiedDebtSchema = z.object({
  fromUserId: z.string(),
  fromName: z.string(),
  toUserId: z.string(),
  toName: z.string(),
  amount: z.number(),
});

const settlementRowSchema = z.object({
  id: z.string(),
  fromUserId: z.string(),
  fromName: z.string(),
  toUserId: z.string(),
  toName: z.string(),
  amount: z.number(),
  createdAt: z.date(),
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
  fromUserId: z.string(),
  toUserId: z.string(),
  amount: z.number(),
  note: z.string().nullable(),
  createdAt: z.date(),
});

const createSettlementInputSchema = z.object({
  groupId: z.string().min(1),
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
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
