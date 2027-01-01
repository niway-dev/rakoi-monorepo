import { z } from "zod";
import { oc } from "@orpc/contract";
import { MAX_MINOR_AMOUNT } from "@rakoi/domain/money";

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ data: dataSchema.nullable(), error: z.object({ message: z.string() }).nullable() });

const recurringConfigSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  name: z.string(),
  amount: z.number(),
  frequency: z.string(),
  billingDay: z.number(),
  splitMode: z.string(),
  customSplits: z.string().nullable(),
  payerId: z.string(),
  memberIds: z.string().nullable(),
  startDate: z.coerce.date(),
  isActive: z.boolean(),
  /** Day the next cycle is added by itself. Null while paused or not scheduled yet. */
  nextDueDate: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

const billingPeriodSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  periodStart: z.coerce.date(),
  periodEnd: z.coerce.date(),
  totalAmount: z.number(),
  expenseId: z.string().nullable(),
  status: z.string(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

const expenseSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  description: z.string(),
  amount: z.number(),
  currencyCode: z.string(),
  splitType: z.string(),
  imageUrl: z.string().nullable(),
  createdById: z.string(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const recurringContract = {
  getRecurringConfigs: oc
    .route({ method: "GET", path: "/groups/{groupId}/recurring-configs" })
    .input(z.object({ groupId: z.string().min(1) }))
    .output(apiResponseSchema(z.array(recurringConfigSchema))),

  createRecurringConfig: oc
    .route({ method: "POST", path: "/groups/{groupId}/recurring-configs", successStatus: 201 })
    .input(
      z.object({
        groupId: z.string().min(1),
        name: z.string().min(1),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
        frequency: z.string().min(1),
        billingDay: z.number().int().min(1).max(28),
        splitMode: z.string().min(1),
        customSplits: z.string().optional(),
        payerId: z.string().min(1),
        memberIds: z.array(z.string()).optional(),
        startDate: z.string().min(1),
      }),
    )
    .output(apiResponseSchema(recurringConfigSchema)),

  toggleRecurringConfig: oc
    .route({
      method: "POST",
      path: "/groups/{groupId}/recurring-configs/{configId}/toggle",
    })
    .input(
      z.object({
        groupId: z.string().min(1),
        configId: z.string().min(1),
        active: z.boolean(),
      }),
    )
    .output(apiResponseSchema(z.object({ active: z.boolean() }))),

  generateBillingPeriod: oc
    .route({
      method: "POST",
      path: "/groups/{groupId}/recurring-configs/{configId}/generate",
    })
    .input(
      z.object({
        groupId: z.string().min(1),
        configId: z.string().min(1),
      }),
    )
    .output(
      apiResponseSchema(
        z.object({
          billingPeriod: billingPeriodSchema,
          expense: expenseSchema,
        }),
      ),
    ),

  updateRecurringConfig: oc
    .route({
      method: "POST",
      path: "/groups/{groupId}/recurring-configs/{configId}",
    })
    .input(
      z.object({
        groupId: z.string().min(1),
        configId: z.string().min(1),
        name: z.string().min(1).optional(),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT).optional(),
        frequency: z.string().min(1).optional(),
        billingDay: z.number().int().min(1).max(28).optional(),
        splitMode: z.string().min(1).optional(),
        customSplits: z.string().optional(),
        payerId: z.string().min(1).optional(),
        memberIds: z.array(z.string()).optional(),
        startDate: z.string().min(1).optional(),
      }),
    )
    .output(apiResponseSchema(z.object({ updated: z.literal(true) }))),
};
