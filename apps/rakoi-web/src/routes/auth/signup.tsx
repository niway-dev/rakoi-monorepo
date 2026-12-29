import { createFileRoute, redirect } from "@tanstack/react-router";

import SignUpForm from "@/components/sign-up-form";
import { safeRedirect } from "@/lib/auth/safe-redirect";

type AuthSearchParams = {
  redirect?: string;
};

export const Route = createFileRoute("/auth/signup")({
  component: SignUpPage,
  validateSearch: (search: Record<string, unknown>): AuthSearchParams => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  beforeLoad: async (ctx) => {
    const { isAuthenticated } = ctx.context;
    if (isAuthenticated) {
      const redirectTo = (ctx.search as AuthSearchParams).redirect;
      throw redirect({ href: safeRedirect(redirectTo) });
    }
  },
});

function SignUpPage() {
  const { redirect: redirectTo } = Route.useSearch();

  return (
    <div className="mx-auto w-full mt-10 max-w-md p-6">
      <SignUpForm redirectTo={redirectTo} />
    </div>
  );
}
