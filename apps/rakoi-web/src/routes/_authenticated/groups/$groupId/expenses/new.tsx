import { createFileRoute, redirect } from "@tanstack/react-router";

// Adding an expense is a sheet over the group; this address still opens it.
export const Route = createFileRoute("/_authenticated/groups/$groupId/expenses/new")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/groups/$groupId",
      params: { groupId: params.groupId },
      search: { add: 1 },
      replace: true,
    });
  },
});
