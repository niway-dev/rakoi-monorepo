import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { groupsContract } from "./groups.contract";
import { paymentsContract } from "./payments.contract";
import { notificationsContract } from "./notifications.contract";
import { friendsContract } from "./friends.contract";

export { groupsContract };
export { paymentsContract };
export { notificationsContract };
export { friendsContract };
export type { ContractRouterClient };

export const contract = oc.router({
  groups: groupsContract,
  payments: paymentsContract,
  notifications: notificationsContract,
  friends: friendsContract,
});

export type Contract = typeof contract;
