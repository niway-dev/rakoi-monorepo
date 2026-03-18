import { z } from "zod";
import { PAYMENT_METHOD_VALUES } from "../../constants/payment-method";
import { PAYMENT_STATUS_VALUES } from "../../constants/payment-status";
import { SETTLEMENT_STATUS_VALUES } from "../../constants/settlement-status";
import { authErrorSchema, notFoundErrorSchema, successSchema } from "../errors";

export const expenseRowSchema = z.object({
  id: z.string(),
  description: z.string(),
  amount: z.number(),
  createdAt: z.date(),
  paidBy: z.array(z.object({ memberId: z.string(), displayName: z.string(), amount: z.number() })),
  splits: z.array(z.object({ memberId: z.string(), displayName: z.string(), amount: z.number() })),
});

export const memberBreakdownSchema = z.object({
  memberId: z.string(),
  displayName: z.string(),
  isOffline: z.boolean(),
  totalPaid: z.number(),
  totalOwed: z.number(),
  balance: z.number(),
});

export const simplifiedDebtSchema = z.object({
  fromMemberId: z.string(),
  fromName: z.string(),
  toMemberId: z.string(),
  toName: z.string(),
  amount: z.number(),
});

export const paymentRowSchema = z.object({
  id: z.string(),
  amount: z.number(),
  method: z.enum(PAYMENT_METHOD_VALUES),
  status: z.enum(PAYMENT_STATUS_VALUES),
  submittedBy: z.string(),
  submitterName: z.string(),
  note: z.string().nullable(),
  disputeReason: z.string().nullable(),
  confirmedAt: z.date().nullable(),
  disputedAt: z.date().nullable(),
  createdAt: z.date(),
});

export const settlementRowSchema = z.object({
  id: z.string(),
  debtorId: z.string(),
  debtorName: z.string(),
  creditorId: z.string(),
  creditorName: z.string(),
  originalAmount: z.number(),
  remainingAmount: z.number(),
  status: z.enum(SETTLEMENT_STATUS_VALUES),
  createdAt: z.date(),
  payments: z.array(paymentRowSchema),
});

export const groupBalancesDataSchema = z.object({
  currentMemberId: z.string(),
  currencyCode: z.string(),
  totalExpenses: z.number(),
  expenses: z.array(expenseRowSchema),
  memberBreakdown: z.array(memberBreakdownSchema),
  simplifiedDebts: z.array(simplifiedDebtSchema),
  settlements: z.array(settlementRowSchema),
});

export const getGroupBalancesInputSchema = z.object({
  groupId: z.string().min(1),
});
export type GetGroupBalancesInput = z.infer<typeof getGroupBalancesInputSchema>;

export const getGroupBalancesOutputSchema = z.discriminatedUnion("code", [
  successSchema(groupBalancesDataSchema),
  authErrorSchema,
  notFoundErrorSchema,
]);
export type GetGroupBalancesOutput = z.infer<typeof getGroupBalancesOutputSchema>;
