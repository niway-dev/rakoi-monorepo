export type Group = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  inviteCode: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
};

export type GroupMember = {
  id: string;
  groupId: string;
  userId: string;
  role: string;
  nickname: string | null;
  joinedAt: Date;
  leftAt: Date | null;
};

export type Expense = {
  id: string;
  groupId: string;
  description: string;
  amount: number;
  currencyCode: string;
  imageUrl: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
};

export type Settlement = {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  note: string | null;
  createdAt: Date;
};

export type MemberBalance = {
  totalPaid: number;
  totalOwed: number;
  totalSent: number;
  totalReceived: number;
  balance: number;
};
