import { faker } from "@faker-js/faker";
import type { Group, GroupMember, Expense, Settlement, MemberBalance } from "../types/entities";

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
    privacyMode: "private",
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
    inviteToken: null,
    invitedBy: null,
    claimedAt: null,
    joinedAt: new Date(),
    leftAt: null,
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
