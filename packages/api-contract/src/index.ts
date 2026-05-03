import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { groupsContract } from "./groups.contract";
import { paymentsContract } from "./payments.contract";

export { groupsContract };
export { paymentsContract };
export type { ContractRouterClient };

export const contract = oc.router({
  groups: groupsContract,
  payments: paymentsContract,
});

export type Contract = typeof contract;
