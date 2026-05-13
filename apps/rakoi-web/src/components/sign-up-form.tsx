import { useForm } from "@tanstack/react-form";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import z from "zod";
import { useTranslations } from "@rakoi/i18n";

import { authClient } from "@/lib/auth/auth-client";
import { track, identify, captureException } from "@/lib/analytics";

import { Button, Input, Label } from "@rakoi/web-ui";

export default function SignUpForm({ redirectTo }: { redirectTo?: string }) {
  const t = useTranslations("auth");
  const navigate = useNavigate();
  const router = useRouter();

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
      name: "",
    },
    onSubmit: async ({ value }) => {
      await authClient.signUp.email(
        {
          email: value.email,
          password: value.password,
          name: value.name,
        },
        {
          onSuccess: async (ctx) => {
            track("sign_up_success");
            if (ctx.data?.user?.id) {
              identify(ctx.data.user.id, { email: ctx.data.user.email, name: ctx.data.user.name });
            }
            await router.invalidate();
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            navigate({ to: (redirectTo ?? "/groups") as any });
            toast.success(t("signUpSuccess"));
          },
          onError: (error) => {
            track("sign_up_failed", { error: error.error.message || error.error.statusText });
            captureException(new Error(error.error.message || error.error.statusText), {
              source: "sign_up",
              statusCode: error.error.status,
            });
            toast.error(error.error.message || error.error.statusText);
          },
        },
      );
    },
    validators: {
      onSubmit: z.object({
        name: z.string().min(2, "Name must be at least 2 characters"),
        email: z.email("Invalid email address"),
        password: z.string().min(8, "Password must be at least 8 characters"),
      }),
    },
  });

  return (
    <>
      <h1 className="mb-6 text-center font-display font-bold text-2xl text-fg tracking-tight">
        {t("createAccount")}
      </h1>

      <form
        method="POST"
        action="#"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="space-y-4"
      >
        <div>
          <form.Field name="name">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>{t("name")}</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {field.state.meta.errors.map((error) => (
                  <p key={error?.message} className="text-negative text-xs">
                    {error?.message}
                  </p>
                ))}
              </div>
            )}
          </form.Field>
        </div>

        <div>
          <form.Field name="email">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>{t("email")}</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  type="email"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {field.state.meta.errors.map((error) => (
                  <p key={error?.message} className="text-negative text-xs">
                    {error?.message}
                  </p>
                ))}
              </div>
            )}
          </form.Field>
        </div>

        <div>
          <form.Field name="password">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>{t("password")}</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  type="password"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {field.state.meta.errors.map((error) => (
                  <p key={error?.message} className="text-negative text-xs">
                    {error?.message}
                  </p>
                ))}
              </div>
            )}
          </form.Field>
        </div>

        <form.Subscribe>
          {(state) => (
            <Button
              type="submit"
              className="w-full"
              disabled={!state.canSubmit || state.isSubmitting}
            >
              {state.isSubmitting ? t("submitting") : t("signUp")}
            </Button>
          )}
        </form.Subscribe>
      </form>

      <div className="mt-4 text-center text-xs text-fg-secondary">
        {t("alreadyHaveAccount")}{" "}
        <Link to="/auth/login" className="text-accent hover:underline">
          {t("signIn")}
        </Link>
      </div>
    </>
  );
}
