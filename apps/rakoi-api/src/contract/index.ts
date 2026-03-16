import { oc } from "@orpc/contract";
import { groupsContract } from "./groups.contract";

export const contract = oc.router({ groups: groupsContract });

export { groupsContract };

export type Contract = typeof contract;
