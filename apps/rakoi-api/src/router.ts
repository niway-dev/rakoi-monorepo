import { implement } from "@orpc/server";
import { contract } from "@rakoi/api-contract";
import { groupsRouter } from "./modules/groups/groups.router";
import { paymentsRouter } from "./modules/payments/payments.router";
import { notificationsRouter } from "./modules/notifications/notifications.router";
import { friendsRouter } from "./modules/friends/friends.router";
import { sharingRouter } from "./modules/sharing/sharing.router";
import { recurringRouter } from "./modules/recurring/recurring.router";
import { walletRouter } from "./modules/wallet/wallet.router";
import { ratesRouter } from "./modules/rates/rates.router";
import { inboxRouter } from "./modules/inbox/inbox.router";

const impl = implement(contract).$context<{ headers: Headers }>();

export const appRouter = impl.router({
  groups: groupsRouter,
  payments: paymentsRouter,
  notifications: notificationsRouter,
  friends: friendsRouter,
  sharing: sharingRouter,
  recurring: recurringRouter,
  wallet: walletRouter,
  rates: ratesRouter,
  inbox: inboxRouter,
});

export type AppRouter = typeof appRouter;
