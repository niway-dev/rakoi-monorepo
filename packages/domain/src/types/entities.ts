export type Group = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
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
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  status: string;
  method: string | null;
  note: string | null;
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
