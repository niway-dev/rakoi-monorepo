import * as stylex from "@stylexjs/stylex";
import { useForm } from "@tanstack/react-form";
import { useNavigate, useRouter } from "@tanstack/react-router";
import z from "zod";
import { useTranslations } from "@rakoi/i18n";
import { Button, FieldGroup, toast } from "@rakoi/web-ui/v2";
import { AuthField } from "@/components/auth/auth-field";
import { AuthScreen } from "@/components/auth/auth-screen";
import { authClient } from "@/lib/auth/auth-client";
import { track, identify, captureException } from "@/lib/analytics";
import { safeRedirect } from "@/lib/auth/safe-redirect";

export default function SignInForm({ redirectTo }: { redirectTo?: string }) {
  const t = useTranslations("auth");
  const navigate = useNavigate();
  const router = useRouter();

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
    },
    onSubmit: async ({ value }) => {
      await authClient.signIn.email(
        {
          email: value.email,
          password: value.password,
        },
        {
          onSuccess: async (ctx) => {
            track("sign_in_success");
            if (ctx.data?.user?.id) {
              identify(ctx.data.user.id, { email: ctx.data.user.email, name: ctx.data.user.name });
            }
            await router.invalidate();
            navigate({ href: safeRedirect(redirectTo) });
            toast.success(t("signInSuccess"));
          },
          onError: (error) => {
            track("sign_in_failed", { error: error.error.message || error.error.statusText });
            captureException(new Error(error.error.message || error.error.statusText), {
              source: "sign_in",
              statusCode: error.error.status,
            });
            toast.error(error.error.message || error.error.statusText);
          },
        },
      );
    },
    validators: {
      onSubmit: z.object({
        email: z.email(t("validation.invalidEmail")),
        password: z.string().min(8, t("validation.passwordMin")),
      }),
    },
  });

  return (
    <AuthScreen
      title={t("welcomeBack")}
      switchPrompt={t("needAccount")}
      switchLabel={t("signUp")}
      switchTo="/auth/signup"
      redirectTo={redirectTo}
    >
      <form
        method="POST"
        action="#"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
      >
        <FieldGroup>
          <form.Field name="email">
            {(field) => <AuthField field={field} label={t("email")} type="email" />}
          </form.Field>
          <form.Field name="password">
            {(field) => <AuthField field={field} label={t("password")} type="password" />}
          </form.Field>

          <form.Subscribe>
            {(state) => (
              <Button
                type="submit"
                style={styles.submit}
                disabled={!state.canSubmit || state.isSubmitting}
              >
                {state.isSubmitting ? t("submitting") : t("signIn")}
              </Button>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
    </AuthScreen>
  );
}

const styles = stylex.create({
  submit: {
    width: "100%",
  },
});
