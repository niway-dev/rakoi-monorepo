import { createFileRoute, Link, redirect } from "@tanstack/react-router";

import SignInForm from "@/components/sign-in-form";

type AuthSearchParams = {
  redirect?: string;
};

function LoginPage() {
  const { redirect: redirectTo } = Route.useSearch();

  return (
    <div className="mx-auto w-full mt-10 max-w-md p-6">
      <SignInForm redirectTo={redirectTo} />
      <div className="mt-4 text-center text-sm text-muted-foreground">
        Need an account?{" "}
        <Link
          to="/auth/signup"
          search={{ redirect: redirectTo }}
          className="text-primary hover:underline"
        >
          Sign Up
        </Link>
      </div>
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
      throw redirect({ to: redirectTo ?? "/groups" });
    }
  },
});
