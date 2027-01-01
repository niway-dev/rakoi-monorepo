import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { groupsContract } from "./groups.contract";
import { paymentsContract } from "./payments.contract";
import { notificationsContract } from "./notifications.contract";
import { friendsContract, searchUsersInputSchema } from "./friends.contract";
import { sharingContract, shareSnapshotSchema } from "./sharing.contract";
import { recurringContract } from "./recurring.contract";
import { walletContract } from "./wallet.contract";
import { ratesContract } from "./rates.contract";
import { inboxContract } from "./inbox.contract";

export { groupsContract };
export { ratesContract };
export { paymentsContract };
export { notificationsContract };
export { friendsContract, searchUsersInputSchema };
export { sharingContract, shareSnapshotSchema };
export type { ShareSnapshot } from "./sharing.contract";
export { recurringContract };
export { walletContract };
export { inboxContract };
export type { ContractRouterClient };

export type {
  ExpenseRow,
  PaymentRow,
  SettlementRow,
  MemberBreakdown,
  SimplifiedDebt,
  BalancesData,
  GroupSummary,
  GroupDetail,
  GroupMember,
  GroupDetailResult,
  Group,
  Expense,
  Settlement,
  Payment,
} from "./groups.contract";

export type { FriendRequestRow } from "./friends.contract";
export type { NotificationRow } from "./notifications.contract";

export type {
  LedgerEntryRow,
  RecurringBillRow,
  RecurringBillEntryRow,
  PendingBillCardRow,
  PaidBillCardRow,
  IncomeCardRow,
  GroupRecurringRow,
  WalletDashboardRow,
} from "./wallet.contract";

export const contract = oc.router({
  groups: groupsContract,
  payments: paymentsContract,
  notifications: notificationsContract,
  friends: friendsContract,
  sharing: sharingContract,
  recurring: recurringContract,
  wallet: walletContract,
  rates: ratesContract,
  inbox: inboxContract,
});

export type Contract = typeof contract;
