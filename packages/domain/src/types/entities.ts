export type Group = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  // Phase 2 — recurring groups
  type: string;
  recurringAmount: number | null;
  recurringFrequency: string | null;
  recurringBillingDay: number | null;
  recurringSplitMode: string | null;
  recurringCustomSplits: string | null;
  recurringPayerId: string | null;
  recurringStartDate: Date | null;
  recurringIsActive: boolean | null;
  // Phase 3 — privacy
  privacyMode: string;
};

export type GroupMember = {
  id: string;
  groupId: string;
  userId: string | null;
  displayName: string;
  role: string;
  nickname: string | null;
  isOffline: boolean;
  inviteToken: string | null;
  invitedBy: string | null;
  claimedAt: Date | null;
  joinedAt: Date;
  leftAt: Date | null;
};

export type Expense = {
  id: string;
  groupId: string;
  description: string;
  amount: number;
  currencyCode: string;
  splitType: string;
  imageUrl: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
};

export type Settlement = {
  id: string;
  groupId: string;
  // @deprecated — remove after data migration
  fromMemberId: string | null;
  // @deprecated — remove after data migration
  toMemberId: string | null;
  // @deprecated — remove after data migration
  amount: number | null;
  // @deprecated — remove after data migration, moved to payment table
  method: string | null;
  // @deprecated — remove after data migration, moved to payment table
  note: string | null;
  debtorId: string;
  creditorId: string;
  originalAmount: number;
  remainingAmount: number;
  overpaymentAmount: number;
  status: string;
  billingPeriodId: string | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
  deletedAt: Date | null;
};

export type Payment = {
  id: string;
  settlementId: string;
  amount: number;
  method: string;
  status: string;
  submittedBy: string;
  note: string | null;
  disputeReason: string | null;
  submittedAt: Date;
  confirmedAt: Date | null;
  disputedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type RecurringConfig = {
  id: string;
  groupId: string;
  name: string;
  amount: number;
  frequency: string;
  billingDay: number;
  splitMode: string;
  customSplits: string | null;
  payerId: string;
  memberIds: string | null;
  startDate: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type BillingPeriod = {
  id: string;
  groupId: string;
  periodStart: Date;
  periodEnd: Date;
  totalAmount: number;
  expenseId: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type MemberBalance = {
  totalPaid: number;
  totalOwed: number;
  totalSent: number;
  totalReceived: number;
  balance: number;
};

export type GroupInvite = {
  id: string;
  groupId: string;
  code: string;
  createdBy: string;
  maxUses: number | null;
  useCount: number;
  expiresAt: Date | null;
  deactivatedAt: Date | null;
  createdAt: Date;
};

export type Friendship = {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type Notification = {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  data: string | null;
  isRead: boolean;
  createdAt: Date;
};

export type ShareSummary = {
  id: string;
  groupId: string;
  createdBy: string;
  slug: string;
  snapshot: string;
  viewCount: number;
  expiresAt: Date | null;
  deactivatedAt: Date | null;
  createdAt: Date;
};
