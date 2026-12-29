import { createFileRoute, redirect } from "@tanstack/react-router";

import SignInForm from "@/components/sign-in-form";
import { safeRedirect } from "@/lib/auth/safe-redirect";

type AuthSearchParams = {
  redirect?: string;
};

function LoginPage() {
  const { redirect: redirectTo } = Route.useSearch();

  return (
    <div className="mx-auto w-full mt-10 max-w-md p-6">
      <SignInForm redirectTo={redirectTo} />
    </div>
  );
}

export const Route = createFileRoute("/auth/login")({
  component: LoginPage,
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
