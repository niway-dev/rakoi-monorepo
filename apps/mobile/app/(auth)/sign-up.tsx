import { router } from "expo-router";
import { useState } from "react";

import { Field } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { AuthScreen } from "@/features/auth/auth-screen";
import { signUp } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/error-message";

const MIN_PASSWORD_LENGTH = 8;

export default function SignUpScreen() {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function validate(): string | null {
    if (!name.trim() || !email.trim() || !password || !confirmation) {
      return t.auth.incompleteForm;
    }
    if (password.length < MIN_PASSWORD_LENGTH)
      return authErrorMessage({ code: "PASSWORD_TOO_SHORT" }, t);
    if (password !== confirmation) return t.auth.passwordMismatch;
    return null;
  }

  async function handleSignUp() {
    // The keyboard can submit again while the first try is on its way.
    if (loading) return;
    const problem = validate();
    setError(problem);
    if (problem) return;

    setLoading(true);
    try {
      const result = await signUp.email({ name: name.trim(), email: email.trim(), password });
      if (result.error) setError(authErrorMessage(result.error, t));
      else router.replace("/(tabs)");
    } catch {
      setError(authErrorMessage(undefined, t));
    }
    setLoading(false);
  }

  return (
    <AuthScreen
      title={t.auth.signUpTitle}
      gap={16}
      wavesHeight={300}
      submit={t.auth.signUp}
      loading={loading}
      error={error}
      onSubmit={handleSignUp}
      question={t.auth.signUpQuestion}
      other={t.auth.signIn}
      onOther={() => router.replace("/(auth)/sign-in")}
    >
      <Field
        label={t.auth.name}
        placeholder={t.auth.namePlaceholder}
        value={name}
        onChangeText={setName}
        autoComplete="name"
      />
      <Field
        label={t.auth.email}
        placeholder={t.auth.emailPlaceholder}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
      />
      <Field
        label={t.auth.password}
        placeholder={t.auth.passwordMinPlaceholder}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      <Field
        label={t.auth.repeatPassword}
        placeholder={t.auth.repeatPlaceholder}
        value={confirmation}
        onChangeText={setConfirmation}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="go"
        onSubmitEditing={handleSignUp}
      />
    </AuthScreen>
  );
}
