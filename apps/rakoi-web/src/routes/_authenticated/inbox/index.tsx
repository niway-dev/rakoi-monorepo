import { createFileRoute } from "@tanstack/react-router";
import { InboxScreen } from "@/components/v2/inbox/inbox-screen";

export const Route = createFileRoute("/_authenticated/inbox/")({
  component: InboxScreen,
});
