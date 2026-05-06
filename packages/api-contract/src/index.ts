import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { groupsContract } from "./groups.contract";
import { paymentsContract } from "./payments.contract";
import { notificationsContract } from "./notifications.contract";
import { friendsContract } from "./friends.contract";
import { sharingContract } from "./sharing.contract";
import { recurringContract } from "./recurring.contract";

export { groupsContract };
export { paymentsContract };
export { notificationsContract };
export { friendsContract };
export { sharingContract };
export { recurringContract };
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

export const contract = oc.router({
  groups: groupsContract,
  payments: paymentsContract,
  notifications: notificationsContract,
  friends: friendsContract,
  sharing: sharingContract,
  recurring: recurringContract,
});

export type Contract = typeof contract;
