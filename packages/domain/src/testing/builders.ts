import { faker } from "@faker-js/faker";
import type {
  Group,
  GroupMember,
  Expense,
  Settlement,
  MemberBalance,
  Payment,
  RecurringConfig,
  BillingPeriod,
} from "../types/entities";

export function makeGroup(overrides: Partial<Group> = {}): Group {
  const now = new Date();
  return {
    id: faker.string.uuid(),
    name: faker.word.words({ count: { min: 1, max: 3 } }),
    description: null,
    currencyCode: "PEN",
    createdById: faker.string.uuid(),
    createdAt: now,
    updatedAt: now,
    type: "standard",
    category: "general",
    pinnedAt: null,
    importantAt: null,
    archivedAt: null,
    ...overrides,
  };
}

export function makeMember(overrides: Partial<GroupMember> = {}): GroupMember {
  return {
    id: faker.string.uuid(),
    groupId: faker.string.uuid(),
    userId: faker.string.uuid(),
    displayName: faker.person.fullName(),
    role: "member",
    nickname: null,
    isOffline: false,
    invitedBy: null,
    claimedAt: null,
    joinedAt: new Date(),
    leftAt: null,
    pinnedAt: null,
    ...overrides,
  };
}

export function makeExpense(overrides: Partial<Expense> = {}): Expense {
  const now = new Date();
  return {
    id: faker.string.uuid(),
    groupId: faker.string.uuid(),
    description: faker.commerce.productName(),
    amount: faker.number.int({ min: 100, max: 100000 }),
    currencyCode: "PEN",
    splitType: "even",
    imageUrl: null,
    createdById: faker.string.uuid(),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function makeSettlement(overrides: Partial<Settlement> = {}): Settlement {
  const now = new Date();
  return {
    id: faker.string.uuid(),
    groupId: faker.string.uuid(),
    debtorId: faker.string.uuid(),
    creditorId: faker.string.uuid(),
    originalAmount: 1000,
    remainingAmount: 1000,
    overpaymentAmount: 0,
    status: "pending",
    billingPeriodId: null,
    fromCurrency: null,
    toCurrency: null,
    rate: null,
    rateSource: null,
    toAmount: null,
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
    deletedAt: null,
    ...overrides,
  };
}

export function makeMemberBalance(overrides: Partial<MemberBalance> = {}): MemberBalance {
  return {
    totalPaid: 0,
    totalOwed: 0,
    totalSent: 0,
    totalReceived: 0,
    balance: 0,
    ...overrides,
  };
}

export function makePayment(overrides: Partial<Payment> = {}): Payment {
  const now = new Date();
  return {
    id: faker.string.uuid(),
    settlementId: faker.string.uuid(),
    amount: 1000,
    method: "transfer",
    status: "payment_submitted",
    submittedBy: faker.string.uuid(),
    note: null,
    disputeReason: null,
    submittedAt: now,
    confirmedAt: null,
    disputedAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...overrides,
  };
}

export function makeRecurringConfig(overrides: Partial<RecurringConfig> = {}): RecurringConfig {
  const now = new Date();
  return {
    id: faker.string.uuid(),
    groupId: faker.string.uuid(),
    name: faker.word.words({ count: { min: 1, max: 3 } }),
    amount: faker.number.int({ min: 100, max: 100000 }),
    frequency: "monthly",
    billingDay: 1,
    splitMode: "even",
    customSplits: null,
    payerId: faker.string.uuid(),
    memberIds: null,
    startDate: now,
    isActive: true,
    nextDueDate: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function makeBillingPeriod(overrides: Partial<BillingPeriod> = {}): BillingPeriod {
  const now = new Date();
  return {
    id: faker.string.uuid(),
    groupId: faker.string.uuid(),
    recurringConfigId: null,
    periodStart: now,
    periodEnd: now,
    totalAmount: faker.number.int({ min: 100, max: 100000 }),
    expenseId: null,
    status: "active",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
