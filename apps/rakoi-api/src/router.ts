import { implement } from "@orpc/server";
import { contract } from "./contract";
import { groupsRouter } from "./modules/groups/groups.router";

const impl = implement(contract).$context<{ headers: Headers }>();

export const appRouter = impl.router({
  groups: groupsRouter,
});

export type AppRouter = typeof appRouter;
