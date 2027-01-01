import { z } from "zod";
import { SETTLEMENT_STATUS_VALUES } from "../../constants/settlement-status";
import {
  authErrorSchema,
  forbiddenErrorSchema,
  validationErrorSchema,
  successSchema,
} from "../errors";

export const settlementSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  debtorId: z.string(),
  creditorId: z.string(),
  originalAmount: z.number().int(),
  remainingAmount: z.number().int(),
  overpaymentAmount: z.number().int(),
  status: z.enum(SETTLEMENT_STATUS_VALUES),
  fromCurrency: z.string().nullable().optional(),
  toCurrency: z.string().nullable().optional(),
  rate: z.string().nullable().optional(),
  rateSource: z.string().nullable().optional(),
  toAmount: z.number().int().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
  resolvedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
});
export type SettlementSchema = z.infer<typeof settlementSchema>;

export const createSettlementInputSchema = z
  .object({
    groupId: z.string().min(1),
    debtorId: z.string().min(1),
    creditorId: z.string().min(1),
    amount: z.number().int().positive("Amount must be greater than 0"),
  })
  .refine((d) => d.debtorId !== d.creditorId, {
    message: "Cannot settle with yourself",
  });
export type CreateSettlementInput = z.infer<typeof createSettlementInputSchema>;

export const createSettlementOutputSchema = z.discriminatedUnion("code", [
  successSchema(settlementSchema),
  authErrorSchema,
  forbiddenErrorSchema,
  validationErrorSchema,
]);
export type CreateSettlementOutput = z.infer<typeof createSettlementOutputSchema>;
