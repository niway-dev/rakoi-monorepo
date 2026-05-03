import { z } from "zod";
import { PAYMENT_METHOD_VALUES } from "../../constants/payment-method";
import { PAYMENT_STATUS_VALUES } from "../../constants/payment-status";
import {
  authErrorSchema,
  notFoundErrorSchema,
  forbiddenErrorSchema,
  validationErrorSchema,
  successSchema,
} from "../errors";

export const paymentSchema = z.object({
  id: z.string(),
  settlementId: z.string(),
  amount: z.number().int(),
  method: z.enum(PAYMENT_METHOD_VALUES),
  status: z.enum(PAYMENT_STATUS_VALUES),
  submittedBy: z.string(),
  note: z.string().nullable(),
  disputeReason: z.string().nullable(),
  submittedAt: z.date(),
  confirmedAt: z.date().nullable(),
  disputedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  deletedAt: z.date().nullable(),
});
export type PaymentSchema = z.infer<typeof paymentSchema>;

export const createPaymentInputSchema = z.object({
  settlementId: z.string().min(1),
  amount: z.number().int().positive("Amount must be greater than 0"),
  method: z.string().min(1, "Payment method is required"),
  note: z.string().optional(),
});
export type CreatePaymentInput = z.infer<typeof createPaymentInputSchema>;

const settlementAlreadyPaidErrorSchema = z.object({
  code: z.literal("SETTLEMENT_ALREADY_PAID"),
  message: z.string(),
});

const amountExceedsRemainingErrorSchema = z.object({
  code: z.literal("AMOUNT_EXCEEDS_REMAINING"),
  message: z.string(),
});

export const createPaymentOutputSchema = z.discriminatedUnion("code", [
  successSchema(paymentSchema),
  authErrorSchema,
  notFoundErrorSchema,
  forbiddenErrorSchema,
  validationErrorSchema,
  settlementAlreadyPaidErrorSchema,
  amountExceedsRemainingErrorSchema,
]);
export type CreatePaymentOutput = z.infer<typeof createPaymentOutputSchema>;
