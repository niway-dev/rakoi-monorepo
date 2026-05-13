import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// Mock @rakoi/i18n so components using useTranslations work without a provider.
// The key map converts dot-notation i18n keys to readable English so existing
// regex queries in tests (e.g. /sign in/i, /Open group/i) still match.
// Values may contain {param} placeholders — the mock substitutes them from the
// params argument so interpolated strings render correctly in test assertions.
const I18N_KEY_MAP: Record<string, string> = {
  // nav
  wallet: "Wallet",
  splits: "Splits",
  myAccount: "My Account",
  friends: "Friends",
  lightMode: "Light mode",
  darkMode: "Dark mode",
  signOut: "Sign Out",
  signIn: "Sign In",
  // auth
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
  // common
  confirm: "Confirm",
  cancel: "Cancel",
  loadingEllipsis: "Loading…",
  // groups.createDialog
  "createDialog.title": "Create Group",
  "createDialog.description": "Create a new expense group to share costs with friends.",
  "createDialog.nameLabel": "Name",
  "createDialog.namePlaceholder": "e.g., Trip to Cusco",
  "createDialog.descLabel": "Description (optional)",
  "createDialog.descPlaceholder": "What's this group for?",
  "createDialog.creating": "Creating...",
  "createDialog.create": "Create",
  "createDialog.createTrigger": "Create group",
  "createDialog.failed": "Failed to create group",
  // groups.search
  "search.placeholder": "Search groups...",
  // groups.sidebarHeader
  "sidebarHeader.myGroups": "My groups",
  "sidebarHeader.active": "{count} active",
  "sidebarHeader.startNew": "Start a new group",
  "sidebarHeader.startSubtitle": "Split a trip, dinner, or rent",
  "sidebarHeader.join": "Join",
  "sidebarHeader.joinTitle": "Join with invite code",
  // groups.previewHeader
  "previewHeader.backToGroups": "Back to groups",
  "previewHeader.pinGroup": "Pin group",
  "previewHeader.unpinGroup": "Unpin group",
  "previewHeader.groupSettings": "Group settings",
  "previewHeader.openGroup": "Open group",
  "previewHeader.stats": "{members} members · {expenses} expenses · {total} total",
  // notifications
  unreadCount: "{count} unread",
  noUnread: "No unread notifications",
  markRead: "Mark as read",
  seeAll: "See all notifications",
};

function interpolate(template: string, params?: Record<string, string>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key) => params[key] ?? `{${key}}`);
}

vi.mock("@rakoi/i18n", () => ({
  useTranslations: (_ns: string) => (key: string, params?: Record<string, string>) =>
    interpolate(I18N_KEY_MAP[key] ?? key, params),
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
