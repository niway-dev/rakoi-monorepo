import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { groupsContract } from "./groups.contract";
import { paymentsContract } from "./payments.contract";
import { notificationsContract } from "./notifications.contract";

export { groupsContract };
export { paymentsContract };
export { notificationsContract };
export type { ContractRouterClient };

export const contract = oc.router({
  groups: groupsContract,
  payments: paymentsContract,
  notifications: notificationsContract,
});

export type Contract = typeof contract;
