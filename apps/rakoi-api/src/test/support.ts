import { authed, req, uniqueName, type AuthCookie } from "./helpers";

export type ApiResponse<T> = {
  data: T | null;
  error: { message: string; code?: string } | null;
};

export type Group = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
};

export type GroupSummary = { id: string; name: string; memberCount: number };

export type GroupMember = {
  id: string;
  userId: string | null;
  displayName: string;
  email: string | null;
  role: string;
  isOffline: boolean;
  balance: number;
};

export type GroupDetailResult = {
  group: Group & { inviteCode: string | null };
  members: GroupMember[];
  currentMemberId: string;
};

export type Expense = {
  id: string;
  groupId: string;
  description: string;
  amount: number;
  currencyCode: string;
  splitType: string;
  createdById: string;
};

export type Settlement = {
  id: string;
  groupId: string;
  debtorId: string;
  creditorId: string;
  originalAmount: number;
  remainingAmount: number;
  status: string;
  fromCurrency?: string | null;
  toCurrency?: string | null;
  rate?: string | null;
  rateSource?: string | null;
  toAmount?: number | null;
};

export type Payment = {
  id: string;
  settlementId: string;
  amount: number;
  method: string;
  status: string;
};

export type BalancesData = {
  currentMemberId: string;
  totalExpenses: number;
  expenses: Array<{
    id: string;
    description: string;
    amount: number;
    splitType: string;
    paidBy: Array<{ memberId: string; displayName: string; amount: number }>;
    splits: Array<{
      memberId: string;
      displayName: string;
      amount: number;
      extraAmount: number;
    }>;
  }>;
  memberBreakdown: Array<{
    memberId: string;
    displayName: string;
    totalPaid: number;
    totalOwed: number;
    balance: number;
  }>;
  simplifiedDebts: Array<{
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amount: number;
  }>;
  settlements: Array<Settlement & { payments: Array<Payment & { confirmedAt: string | null }> }>;
};

export async function api<T>(
  cookie: AuthCookie | null,
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: ApiResponse<T> }> {
  const fullPath = `/api/v1${path}`;
  const res = await req(fullPath, cookie ? authed(cookie, init) : init);
  const text = await res.text();
  // oRPC always returns JSON; an empty body would indicate an upstream crash
  const body = text
    ? (JSON.parse(text) as ApiResponse<T>)
    : ({ data: null, error: null } as ApiResponse<T>);
  return { status: res.status, body };
}

export async function createGroup(
  cookie: AuthCookie,
  name = uniqueName("Group"),
  description?: string,
  currencyCode?: string,
): Promise<Group> {
  const { status, body } = await api<Group>(cookie, "/groups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      description,
      ...(currencyCode !== undefined ? { currencyCode } : {}),
    }),
  });
  if (status !== 201 || !body.data) {
    throw new Error(`createGroup failed: ${status} ${JSON.stringify(body)}`);
  }
  return body.data;
}

export async function getDetail(cookie: AuthCookie, groupId: string): Promise<GroupDetailResult> {
  const { status, body } = await api<GroupDetailResult>(cookie, `/groups/${groupId}`);
  if (status !== 200 || !body.data) {
    throw new Error(`getDetail failed: ${status} ${JSON.stringify(body)}`);
  }
  return body.data;
}

export async function addOfflineMember(
  cookie: AuthCookie,
  groupId: string,
  displayName: string,
): Promise<string> {
  const { status, body } = await api<{ memberId: string }>(
    cookie,
    `/groups/${groupId}/members/offline`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId, displayName }),
    },
  );
  if (status !== 201 || !body.data?.memberId) {
    throw new Error(`addOfflineMember failed: ${status} ${JSON.stringify(body)}`);
  }
  return body.data.memberId;
}

export async function getBalances(cookie: AuthCookie, groupId: string): Promise<BalancesData> {
  const { status, body } = await api<BalancesData>(cookie, `/groups/${groupId}/balances`);
  if (status !== 200 || !body.data) {
    throw new Error(`getBalances failed: ${status} ${JSON.stringify(body)}`);
  }
  return body.data;
}
