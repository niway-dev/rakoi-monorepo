import { createFileRoute, redirect } from "@tanstack/react-router";

/** The bills are the wallet's recurring tab; this address stays for old links. */
export const Route = createFileRoute("/_authenticated/wallet/bills")({
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/wallet",
      search: { ...(search as object), tab: "recurring" } as never,
      replace: true,
    });
  },
});
