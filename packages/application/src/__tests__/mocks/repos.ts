import { vi } from "vitest";
import type {
  IGroupRepository,
  IGroupMemberRepository,
  IExpenseRepository,
  ISettlementRepository,
  IBalanceRepository,
  IGroupInviteRepository,
  IPaymentRepository,
  INotificationRepository,
  IBillingPeriodRepository,
  IRecurringConfigRepository,
  IRecurringCycleRepository,
  ILedgerEntryRepository,
  IRecurringBillRepository,
  IFriendshipRepository,
  IExchangeRateRepository,
} from "@rakoi/domain/repositories";

export function mockGroupRepo(): IGroupRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findByIds: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  } as unknown as IGroupRepository;
}

export function mockMemberRepo(): IGroupMemberRepository {
  return {
    addMember: vi.fn(),
    verifyActiveMembership: vi.fn(),
    getActiveMembers: vi.fn(),
    getActiveMembersWithUserInfo: vi.fn(),
    getActiveMemberCount: vi.fn(),
    getActiveMemberCountsByGroupIds: vi.fn(),
    getActiveMembersByGroupIds: vi.fn(),
    getGroupIdsForUser: vi.fn(),
    findById: vi.fn(),
    findByGroupAndUser: vi.fn(),
    addOfflineMember: vi.fn(),
    updateRole: vi.fn(),
    rejoin: vi.fn(),
    removeMember: vi.fn(),
    hasExpenseHistory: vi.fn(),
    listUnclaimedOfflineMembers: vi.fn(),
    claimOfflineMember: vi.fn(),
    setPinnedAt: vi.fn(),
  } as unknown as IGroupMemberRepository;
}

export function mockExpenseRepo(): IExpenseRepository {
  return {
    create: vi.fn(),
    update: vi.fn(),
    findByIdAndGroup: vi.fn(),
    findByGroupId: vi.fn(),
    getPayersForExpense: vi.fn(),
    getSplitsForExpense: vi.fn(),
    getPayersForExpenses: vi.fn(),
    getSplitsForExpenses: vi.fn(),
    getPayerNamesForExpense: vi.fn(),
    getStats: vi.fn(),
    getStatsByGroupIds: vi.fn(),
    hasBlockingPaymentForCurrencyChange: vi.fn(),
    delete: vi.fn(),
  } as unknown as IExpenseRepository;
}

export function mockSettlementRepo(): ISettlementRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findByGroupId: vi.fn(),
    findOpenByPair: vi.fn(),
    updateStatus: vi.fn(),
    updateRemainingAmount: vi.fn(),
    softDelete: vi.fn(),
  } as unknown as ISettlementRepository;
}

export function mockBalanceRepo(): IBalanceRepository {
  return {
    getMemberBalance: vi.fn(),
    getAllMemberBalances: vi.fn(),
    getBalancesForMembers: vi.fn(),
    getBalancesByCurrencyForMembers: vi.fn(),
  } as unknown as IBalanceRepository;
}

export function mockPaymentRepo(): IPaymentRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findBySettlementId: vi.fn(),
    updateStatus: vi.fn(),
    findPendingForCreditor: vi.fn(),
    countAwaitingConfirmation: vi.fn(),
  } as unknown as IPaymentRepository;
}

export function mockInviteRepo(): IGroupInviteRepository {
  return {
    create: vi.fn(),
    findActiveByGroupId: vi.fn(),
    findActiveByCode: vi.fn(),
    incrementUseCount: vi.fn(),
    deactivate: vi.fn(),
    updateSettings: vi.fn(),
  } as unknown as IGroupInviteRepository;
}

export function mockNotificationRepo(): INotificationRepository {
  return {
    create: vi.fn(),
    createMany: vi.fn(),
    findByUser: vi.fn(),
    findUnreadByUser: vi.fn(),
    getUnreadCount: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    findRecentUnreadByType: vi.fn(),
    findRecentByType: vi.fn(),
    update: vi.fn(),
  } as unknown as INotificationRepository;
}

export function mockBillingPeriodRepo(): IBillingPeriodRepository {
  return {
    findById: vi.fn(),
    findByGroupId: vi.fn(),
    findActiveByGroupId: vi.fn(),
    findLatestByConfigId: vi.fn(),
    updateStatus: vi.fn(),
  } as unknown as IBillingPeriodRepository;
}

export function mockRecurringConfigRepo(): IRecurringConfigRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findByGroupId: vi.fn(),
    findActiveByGroupId: vi.fn(),
    update: vi.fn(),
    setActive: vi.fn(),
    findDue: vi.fn(),
    advance: vi.fn(),
    pause: vi.fn(),
  } as unknown as IRecurringConfigRepository;
}

export function mockRecurringCycleRepo(): IRecurringCycleRepository {
  return {
    createCycle: vi.fn(),
  } as unknown as IRecurringCycleRepository;
}

export function mockLedgerEntryRepo(): ILedgerEntryRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findByUserId: vi.fn(),
    findBySourceId: vi.fn(),
    update: vi.fn(),
    markOutOfSyncBySourceId: vi.fn(),
    getMonthlySummary: vi.fn(),
    getMonthlySummaryByCurrency: vi.fn(),
    deleteLedgerEntry: vi.fn(),
    resetLedgerEntryToPending: vi.fn(),
    softDeletePendingEntriesForBillEntries: vi.fn(),
  } as unknown as ILedgerEntryRepository;
}

export function mockExchangeRateRepo(): IExchangeRateRepository {
  return {
    getLatest: vi.fn(),
    getLatestAll: vi.fn(),
    getForDate: vi.fn(),
    upsertMany: vi.fn(),
  } as unknown as IExchangeRateRepository;
}

export function mockRecurringBillRepo(): IRecurringBillRepository {
  return {
    createBill: vi.fn(),
    findBillById: vi.fn(),
    findActiveBillsByUserId: vi.fn(),
    findAllBillsByUserId: vi.fn(),
    findPendingBillCardsForMonth: vi.fn(),
    findPaidBillCardsForMonth: vi.fn(),
    findBillCardsForMonth: vi.fn(),
    deleteBill: vi.fn(),
    updateBill: vi.fn(),
    createEntry: vi.fn(),
    findEntryById: vi.fn(),
    findEntriesByUserIdAndMonth: vi.fn(),
    findPendingEntriesByUserId: vi.fn(),
    markEntryPaid: vi.fn(),
    updateBillEntryOverride: vi.fn(),
    unconfirmBillEntry: vi.fn(),
    softDeleteBill: vi.fn(),
    softDeleteBillEntries: vi.fn(),
    findAllActiveUserIds: vi.fn(),
  } as unknown as IRecurringBillRepository;
}

export function mockFriendshipRepo(): IFriendshipRepository {
  return {
    create: vi.fn(),
    findBetweenUsers: vi.fn(),
    findById: vi.fn(),
    updateStatus: vi.fn(),
    delete: vi.fn(),
    getAcceptedFriends: vi.fn(),
    getPendingReceived: vi.fn(),
    getPendingSent: vi.fn(),
    searchUsers: vi.fn(),
  } as unknown as IFriendshipRepository;
}
