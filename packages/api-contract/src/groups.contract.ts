import { z } from "zod";
import { oc } from "@orpc/contract";
import type { JsonifiedValue } from "@orpc/openapi-client";
import { MAX_MINOR_AMOUNT, SUPPORTED_CURRENCIES } from "@rakoi/domain/money";

const errorSchema = z.object({ message: z.string(), code: z.string().optional() });

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({
    data: dataSchema.nullable(),
    error: errorSchema.nullable(),
  });

// --- Balances schemas ---

export const expenseRowSchema = z.object({
  id: z.string(),
  description: z.string(),
  amount: z.number(),
  splitType: z.string(),
  // The currency the expense was recorded in. Optional so a client keeps
  // working against an API that predates it; it then means the group's.
  currencyCode: z.string().optional(),
  createdAt: z.coerce.date(),
  paidBy: z.array(z.object({ memberId: z.string(), displayName: z.string(), amount: z.number() })),
  splits: z.array(
    z.object({
      memberId: z.string(),
      displayName: z.string(),
      amount: z.number(),
      extraAmount: z.number(),
    }),
  ),
});

const memberBreakdownSchema = z.object({
  memberId: z.string(),
  displayName: z.string(),
  isOffline: z.boolean(),
  totalPaid: z.number(),
  totalOwed: z.number(),
  totalSent: z.number(),
  totalReceived: z.number(),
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
  confirmedAt: z.coerce.date().nullable(),
  disputedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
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
  // Multi-currency (doc 05): the debt's currency. NULL/absent = group currency
  // (legacy same-currency). Amounts above are always in this currency.
  fromCurrency: z.string().nullable().optional(),
  // Cross-settlement audit metadata: what was paid in `toCurrency` and at
  // which frozen rate. NULL/absent on same-currency rows.
  toCurrency: z.string().nullable().optional(),
  rate: z.string().nullable().optional(),
  toAmount: z.number().nullable().optional(),
  createdAt: z.coerce.date(),
  payments: z.array(paymentRowSchema),
});

const balancesDataSchema = z.object({
  currentMemberId: z.string(),
  currencyCode: z.string(),
  totalExpenses: z.number(),
  expenses: z.array(expenseRowSchema),
  memberBreakdown: z.array(memberBreakdownSchema),
  simplifiedDebts: z.array(simplifiedDebtSchema),
  settlements: z.array(settlementRowSchema),
  // Multi-currency (doc 04). Additive: legacy fields above stay for
  // backward-compat; these expose the per-currency ledger.
  balancesByCurrency: z
    .array(
      z.object({
        memberId: z.string(),
        currency: z.string(),
        amountMinor: z.number(),
      }),
    )
    .optional(),
  simplifiedDebtsByCurrency: z
    .array(
      z.object({
        fromMemberId: z.string(),
        fromName: z.string(),
        toMemberId: z.string(),
        toName: z.string(),
        currency: z.string(),
        amountMinor: z.number(),
      }),
    )
    .optional(),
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
  confirmedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
});

const createPaymentInputSchema = z.object({
  groupId: z.string(),
  settlementId: z.string().min(1),
  amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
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
  fromCurrency: z.string().nullable().optional(),
  toCurrency: z.string().nullable().optional(),
  rate: z.string().nullable().optional(),
  rateSource: z.string().nullable().optional(),
  toAmount: z.number().nullable().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  resolvedAt: z.coerce.date().nullable(),
  deletedAt: z.coerce.date().nullable(),
});

const createSettlementInputSchema = z.object({
  groupId: z.string().min(1),
  debtorId: z.string().min(1),
  creditorId: z.string().min(1),
  amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
  // Multi-currency (doc 05, additive/optional). Same-currency: omit all →
  // implicit rate 1, existing flow unchanged. Cross-currency: send the three +
  // amountToMinor (server validates amountTo ≈ convert(amount, rate) ±1).
  fromCurrency: z.string().optional(),
  toCurrency: z.string().optional(),
  rate: z
    .string()
    .regex(/^\d+(\.\d{1,8})?$/)
    .optional(),
  amountToMinor: z.number().int().positive().max(MAX_MINOR_AMOUNT).optional(),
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
  createdAt: z.coerce.date(),
});

const createExpenseInputSchema = z.object({
  groupId: z.string().min(1),
  description: z.string().min(1).max(500),
  amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
  splitType: z.enum(["even", "amounts", "extras"]).optional(),
  payers: z
    .array(
      z.object({
        memberId: z.string(),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
      }),
    )
    .min(1),
  splits: z
    .array(
      z.object({
        memberId: z.string(),
        amount: z.number().int().min(0).max(MAX_MINOR_AMOUNT),
        extraAmount: z.number().int().min(0).max(MAX_MINOR_AMOUNT).optional(),
      }),
    )
    .optional(),
  imageUrl: z.string().url().optional(),
  // Optional so installed clients keep working: omitted means the group's
  // currency on create and the expense's current currency on update.
  currencyCode: z.enum(SUPPORTED_CURRENCIES).optional(),
});

// --- Group summary schema ---

const memberPreviewSchema = z.object({
  memberId: z.string(),
  displayName: z.string(),
  initials: z.string(),
});

const currencyAmountSchema = z.object({ currency: z.string(), amountMinor: z.number() });

const groupSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  currencyCode: z.string(),
  category: z.string(),
  memberCount: z.number(),
  totalExpenses: z.number(),
  expenseCount: z.number(),
  userBalance: z.number(),
  // `totalExpenses` and `userBalance` add currencies together; kept for the
  // mobile app. Balances that come to zero are left out.
  totalExpensesByCurrency: z.array(currencyAmountSchema),
  userBalancesByCurrency: z.array(currencyAmountSchema),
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
  totalExpensesByCurrency: z.array(currencyAmountSchema).optional(),
  expenseCount: z.number(),
  memberCount: z.number(),
  userBalance: z.number(),
  balancesByCurrency: z.array(currencyAmountSchema).optional(),
  type: z.string(),
  category: z.string(),
  userPinnedAt: z.coerce.date().nullable(),
});

const groupMemberDetailSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  displayName: z.string(),
  email: z.string().nullable(),
  role: z.string(),
  isOffline: z.boolean(),
  balance: z.number(),
});

const groupDetailResultSchema = z.object({
  group: groupDetailSchema,
  members: z.array(groupMemberDetailSchema),
  currentMemberId: z.string(),
});

// --- Group schemas ---

const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  currencyCode: z.string(),
  createdById: z.string(),
  createdAt: z.coerce.date(),
  type: z.string(),
});

const createGroupInputSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  currencyCode: z.enum(SUPPORTED_CURRENCIES).optional(),
});

// --- New schemas for expanded routes ---

const groupInvitePreviewSchema = z.object({
  group: z.object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    memberCount: z.number(),
    currencyCode: z.string(),
  }),
  userMembershipStatus: z.enum(["active", "left", "none"]),
  offlineMembers: z.array(z.object({ id: z.string(), displayName: z.string() })),
});

const joinGroupOutputSchema = z.object({ groupId: z.string(), groupName: z.string() });

const updateInviteSettingsInputSchema = z.object({
  groupId: z.string().min(1),
  maxUses: z.number().int().min(1).nullable(),
  expiresInDays: z.number().int().min(1).nullable(),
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

  getGroupByInviteCode: oc
    .route({ method: "GET", path: "/groups/invite/{code}" })
    .input(z.object({ code: z.string() }))
    .output(apiResponseSchema(groupInvitePreviewSchema)),

  joinGroup: oc
    .route({ method: "POST", path: "/groups/join", successStatus: 201 })
    .input(
      z.object({
        inviteCode: z
          .string()
          .min(1)
          .transform((v) => v.trim().toUpperCase()),
        claimMemberId: z.string().optional(),
      }),
    )
    .output(apiResponseSchema(joinGroupOutputSchema)),

  deleteGroup: oc
    .route({ method: "DELETE", path: "/groups/{groupId}" })
    .input(z.object({ groupId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ deleted: z.boolean() }))),

  updateGroup: oc
    .route({ method: "PATCH", path: "/groups/{groupId}" })
    .input(
      z.object({
        groupId: z.string().min(1),
        name: z.string().min(1).max(100),
        category: z.string(),
      }),
    )
    .output(apiResponseSchema(z.object({ updated: z.boolean() }))),

  addOfflineMember: oc
    .route({ method: "POST", path: "/groups/{groupId}/members/offline", successStatus: 201 })
    .input(z.object({ groupId: z.string().min(1), displayName: z.string().min(1).max(80) }))
    .output(apiResponseSchema(z.object({ memberId: z.string() }))),

  removeGroupMember: oc
    .route({ method: "DELETE", path: "/groups/{groupId}/members/{memberId}" })
    .input(z.object({ groupId: z.string().min(1), memberId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ removed: z.boolean() }))),

  toggleGroupPin: oc
    .route({ method: "POST", path: "/groups/{groupId}/pin" })
    .input(z.object({ groupId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ pinned: z.boolean() }))),

  regenerateInviteCode: oc
    .route({ method: "POST", path: "/groups/{groupId}/invite/regenerate" })
    .input(z.object({ groupId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ code: z.string() }))),

  updateInviteSettings: oc
    .route({ method: "PATCH", path: "/groups/{groupId}/invite/settings" })
    .input(updateInviteSettingsInputSchema)
    .output(apiResponseSchema(z.object({ success: z.boolean() }))),
};

// --- Inferred types (canonical for API consumers — Jsonified to match the wire: Date → string) ---

export type ExpenseRow = JsonifiedValue<z.infer<typeof expenseRowSchema>>;
export type PaymentRow = JsonifiedValue<z.infer<typeof paymentRowSchema>>;
export type SettlementRow = JsonifiedValue<z.infer<typeof settlementRowSchema>>;
export type MemberBreakdown = JsonifiedValue<z.infer<typeof memberBreakdownSchema>>;
export type SimplifiedDebt = JsonifiedValue<z.infer<typeof simplifiedDebtSchema>>;
export type BalancesData = JsonifiedValue<z.infer<typeof balancesDataSchema>>;
export type GroupSummary = JsonifiedValue<z.infer<typeof groupSummarySchema>>;
export type GroupDetail = JsonifiedValue<z.infer<typeof groupDetailSchema>>;
export type GroupMember = JsonifiedValue<z.infer<typeof groupMemberDetailSchema>>;
export type GroupDetailResult = JsonifiedValue<z.infer<typeof groupDetailResultSchema>>;
export type Group = JsonifiedValue<z.infer<typeof groupSchema>>;
export type Expense = JsonifiedValue<z.infer<typeof expenseSchema>>;
export type Settlement = JsonifiedValue<z.infer<typeof settlementSchema>>;
export type Payment = JsonifiedValue<z.infer<typeof paymentSchema>>;
