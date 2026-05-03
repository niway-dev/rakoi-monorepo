import { oc } from "@orpc/contract";
import { groupsContract } from "./groups.contract";

export { groupsContract };

export const contract = oc.router({
  groups: groupsContract,
});

export type Contract = typeof contract;
