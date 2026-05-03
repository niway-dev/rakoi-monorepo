import { oc } from "@orpc/contract";
export { groupsContract } from "./groups.contract";

// Stub contracts for future tasks (empty for now to keep CI green)
export const paymentsContract = {};
export const notificationsContract = {};
export const friendsContract = {};
export const sharingContract = {};
export const recurringContract = {};

import { groupsContract } from "./groups.contract";

export const contract = oc.router({
  groups: groupsContract,
});

export type Contract = typeof contract;
