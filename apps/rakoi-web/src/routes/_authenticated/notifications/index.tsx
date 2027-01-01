import { createFileRoute, redirect } from "@tanstack/react-router";

// Notifications are the Inbox's news now; old links still point here.
export const Route = createFileRoute("/_authenticated/notifications/")({
  beforeLoad: () => {
    throw redirect({ to: "/inbox", replace: true });
  },
});
