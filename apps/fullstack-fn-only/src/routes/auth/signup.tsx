import { createFileRoute, Link, redirect } from "@tanstack/react-router";

import SignUpForm from "@/components/sign-up-form";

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
      throw redirect({ to: redirectTo ?? "/groups" });
    }
  },
});

function SignUpPage() {
  const { redirect: redirectTo } = Route.useSearch();

  return (
    <div className="mx-auto w-full mt-10 max-w-md p-6">
      <SignUpForm redirectTo={redirectTo} />
      <div className="mt-4 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          to="/auth/login"
          search={{ redirect: redirectTo }}
          className="text-primary hover:underline"
        >
          Sign In
        </Link>
      </div>
    </div>
  );
}
