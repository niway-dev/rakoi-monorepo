import { createFileRoute, redirect } from "@tanstack/react-router";

// Repeating expenses live on the group screen; this address still opens it.
export const Route = createFileRoute("/_authenticated/groups/$groupId/recurring")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/groups/$groupId",
      params: { groupId: params.groupId },
      replace: true,
    });
  },
});
