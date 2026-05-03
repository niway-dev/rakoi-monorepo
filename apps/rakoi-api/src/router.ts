import { implement } from "@orpc/server";
import { contract } from "@rakoi/api-contract";
import { groupsRouter } from "./modules/groups/groups.router";
import { paymentsRouter } from "./modules/payments/payments.router";
import { notificationsRouter } from "./modules/notifications/notifications.router";
import { friendsRouter } from "./modules/friends/friends.router";

const impl = implement(contract).$context<{ headers: Headers }>();

export const appRouter = impl.router({
  groups: groupsRouter,
  payments: paymentsRouter,
  notifications: notificationsRouter,
  friends: friendsRouter,
});

export type AppRouter = typeof appRouter;
