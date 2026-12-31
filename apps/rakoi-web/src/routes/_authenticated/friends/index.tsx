import { createFileRoute, redirect } from "@tanstack/react-router";

// Friends is a sheet now; old links and notifications still point here.
export const Route = createFileRoute("/_authenticated/friends/")({
  beforeLoad: () => {
    throw redirect({ to: "/groups", search: { friends: "list" }, replace: true });
  },
});
