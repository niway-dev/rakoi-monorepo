import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { groupsContract } from "./groups.contract";

export { groupsContract };
export type { ContractRouterClient };

export const contract = oc.router({
  groups: groupsContract,
});

export type Contract = typeof contract;
