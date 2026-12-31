import { router } from "expo-router";
import { useState } from "react";

import { Field } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { AuthScreen } from "@/features/auth/auth-screen";
import { signIn } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/error-message";

export default function SignInScreen() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn() {
    // The keyboard can submit again while the first try is on its way.
    if (loading) return;
    if (!email.trim() || !password) {
      setError(t.auth.missingCredentials);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await signIn.email({ email: email.trim(), password });
      if (result.error) setError(authErrorMessage(result.error, t));
      else router.replace("/(tabs)");
    } catch {
      setError(authErrorMessage(undefined, t));
    }
    setLoading(false);
  }

  return (
    <AuthScreen
      title={t.auth.tagline}
      gap={18}
      submit={t.auth.signIn}
      loading={loading}
      error={error}
      onSubmit={handleSignIn}
      question={t.auth.signInQuestion}
      other={t.auth.signUp}
      onOther={() => router.replace("/(auth)/sign-up")}
    >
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
        placeholder={t.auth.passwordPlaceholder}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        returnKeyType="go"
        onSubmitEditing={handleSignIn}
      />
    </AuthScreen>
  );
}
