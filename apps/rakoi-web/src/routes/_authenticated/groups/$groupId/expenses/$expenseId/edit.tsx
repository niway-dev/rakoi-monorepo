import { createFileRoute, redirect } from "@tanstack/react-router";

// Editing an expense is a sheet over the group; this address still opens it.
export const Route = createFileRoute("/_authenticated/groups/$groupId/expenses/$expenseId/edit")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/groups/$groupId",
      params: { groupId: params.groupId },
      search: { edit: params.expenseId },
      replace: true,
    });
  },
});
