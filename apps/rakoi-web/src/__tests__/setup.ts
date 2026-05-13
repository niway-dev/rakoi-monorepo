import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// Mock @rakoi/i18n so components using useTranslations work without a provider.
// The key map converts camelCase keys to readable English so existing regex
// queries in tests (e.g. /sign in/i, /sign up/i, /email/i) still match.
const I18N_KEY_MAP: Record<string, string> = {
  wallet: "Wallet",
  splits: "Splits",
  myAccount: "My Account",
  friends: "Friends",
  lightMode: "Light mode",
  darkMode: "Dark mode",
  signOut: "Sign Out",
  signIn: "Sign In",
  signUp: "Sign Up",
  welcomeBack: "Welcome Back",
  email: "Email",
  password: "Password",
  submitting: "Submitting...",
  needAccount: "Need an account?",
  signInSuccess: "Sign in successful",
  createAccount: "Create Account",
  name: "Name",
  alreadyHaveAccount: "Already have an account?",
  signUpSuccess: "Sign up successful",
  confirm: "Confirm",
  cancel: "Cancel",
  loadingEllipsis: "Loading…",
};

vi.mock("@rakoi/i18n", () => ({
  useTranslations: (_ns: string) => (key: string) => I18N_KEY_MAP[key] ?? key,
  useLocale: () => ({ locale: "en", setLocale: vi.fn() }),
  AVAILABLE_LOCALES: ["en", "es"],
  I18nProvider: ({ children }: { children: unknown }) => children,
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    createIsomorphicFn: () => {
      let clientImpl: (() => unknown) | undefined;
      let serverImpl: (() => unknown) | undefined;
      const fn = (() => {
        const impl = typeof window !== "undefined" ? clientImpl : serverImpl;
        return impl?.();
      }) as (() => unknown) & {
        client: (impl: () => unknown) => typeof fn;
        server: (impl: () => unknown) => typeof fn;
      };
      fn.client = (impl) => {
        clientImpl = impl;
        return fn;
      };
      fn.server = (impl) => {
        serverImpl = impl;
        return fn;
      };
      return fn;
    },
  };
});

vi.mock("@tanstack/react-start/server", () => ({
  getRequestHeaders: () => new Headers(),
  getRequestUrl: () => new URL("http://localhost:3001"),
}));

vi.mock("@/lib/api-fetch", () => ({
  apiFetch: (req: Request) => globalThis.fetch(req),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});
