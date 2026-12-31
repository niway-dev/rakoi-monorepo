import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";

import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { PostHogProvider, PostHogErrorBoundary } from "posthog-js/react";

import { Button, Toaster } from "@rakoi/web-ui";

import { authClient } from "@/lib/auth/auth-client";
import Header from "../components/header";
import appCss from "../index.css?url";
import stylexCss from "../stylex.css?url";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import type { AuthSession } from "@/lib/auth/types";
import { getTheme, type Theme } from "@/server-functions/get-theme";
import { clientEnv } from "@/env/client";
import { identify } from "@/lib/analytics";
import { I18nProvider, type Locale } from "@rakoi/i18n";
import { getLocale } from "@/server-functions/get-locale";
import { setLocale as setLocaleFn } from "@/server-functions/set-locale";

export interface RouterAppContext {
  queryClient: QueryClient;
  isAuthenticated: boolean;
  session: AuthSession | null;
  theme: Theme;
  locale: Locale;
  messages: Record<string, unknown>;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Rakoi - Split Expenses with friends",
      },
    ],
    links: [
      {
        rel: "icon",
        href: "/favicon.svg",
        type: "image/svg+xml",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "stylesheet",
        href: stylexCss,
      },
    ],
  }),
  component: RootDocument,
  staleTime: 10 * 60 * 1000, // 10 minutes
  beforeLoad: async () => {
    const [session, theme, i18n] = await Promise.all([getAuthSession(), getTheme(), getLocale()]);
    return {
      session: session ?? null,
      isAuthenticated: !!session,
      theme,
      locale: i18n.locale,
      messages: i18n.messages,
    };
  },
});

// Critical inline styles to prevent flash of unstyled content
const criticalStyles = `
  html.dark, html.dark body {
    background-color: oklch(0.18 0 0);
    color: oklch(0.94 0 0);
    margin: 0;
    padding: 0;
  }
  html.light, html.light body {
    background-color: oklch(0.984 0.003 247);
    color: oklch(0.30 0.015 260);
    margin: 0;
    padding: 0;
  }
`;

const posthogOptions = {
  api_host: clientEnv.VITE_PUBLIC_POSTHOG_HOST,
  capture_exceptions: {
    capture_unhandled_errors: true,
    capture_unhandled_rejections: true,
    capture_console_errors: false,
  },
};

function GlobalPendingIndicator() {
  const isLoading = useRouterState({ select: (s) => s.isLoading });
  if (!isLoading) return null;
  return (
    <div className="fixed top-0 left-0 right-0 h-0.5 z-[60] overflow-hidden bg-border/30">
      <div
        className="h-full w-1/2 bg-accent"
        style={{ animation: "loading-bar 0.9s ease-in-out infinite" }}
      />
    </div>
  );
}

function ErrorFallback({ error }: { error: unknown }) {
  // Log the real error for Cloudflare observability — never show it to users
  console.error("[ErrorFallback]", error);

  const handleSignOut = async () => {
    try {
      await authClient.signOut();
    } catch {
      // Ignore sign-out errors — we're redirecting anyway
    }
    window.location.href = "/auth/login";
  };

  return (
    <div className="min-h-svh">
      {/* Minimal header matching the app's style */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-bg/95 backdrop-blur-sm">
        <div className="flex flex-row items-center justify-between px-4 py-3.5">
          <a href="/groups" className="flex items-center gap-2 no-underline">
            <img src="/logo.svg" alt="Rakoi" className="h-[30px] w-auto shrink-0" />
            <span className="font-display font-bold text-[17px] text-fg leading-none">Rakoi</span>
          </a>
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            Sign out
          </Button>
        </div>
      </header>

      {/* Error content */}
      <div
        className="flex min-h-svh items-center justify-center p-8 pt-14"
        data-testid="error-fallback"
      >
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4" aria-hidden="true">
            !!
          </div>
          <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
          <p className="text-fg-secondary mb-6">Please try again or contact support.</p>
          <div className="flex flex-col items-center gap-3">
            <Button onClick={() => window.location.reload()}>Reload page</Button>
            <a href="/groups" className="text-sm text-fg-secondary hover:text-fg underline">
              Go to home
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function RootDocument() {
  const context = Route.useRouteContext();
  const router = useRouter();
  const { isAuthenticated, session, theme, locale, messages } = context;

  useEffect(() => {
    if (session?.user?.id) {
      identify(session.user.id, {
        email: session.user.email,
        name: session.user.name,
      });
    }
  }, [session?.user?.id]);

  // Marks the document as hydrated so E2E tests can wait for React to be
  // interactive before submitting forms (avoids a native submit during the
  // hydration gap). No effect on production behavior.
  useEffect(() => {
    document.body.dataset.hydrated = "true";
  }, []);

  const handleSetLocale = async (next: Locale) => {
    await setLocaleFn({ data: next });
    await router.invalidate();
  };

  return (
    <html lang={locale} className={theme} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: criticalStyles }} />
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        <I18nProvider locale={locale} messages={messages} setLocale={handleSetLocale}>
          <PostHogProvider apiKey={clientEnv.VITE_PUBLIC_POSTHOG_KEY} options={posthogOptions}>
            <PostHogErrorBoundary
              fallback={ErrorFallback}
              additionalProperties={{ source: "react_error_boundary" }}
            >
              <GlobalPendingIndicator />
              <div className="min-h-svh">
                <Header
                  isAuthenticated={isAuthenticated}
                  userName={session?.user?.name ?? ""}
                  userEmail={session?.user?.email ?? ""}
                  theme={theme}
                />
                <main className="pt-14">
                  <Outlet />
                </main>
              </div>
              <Toaster richColors />
              <TanStackRouterDevtools position="bottom-left" />
              <ReactQueryDevtools position="bottom" buttonPosition="bottom-right" />
            </PostHogErrorBoundary>
          </PostHogProvider>
        </I18nProvider>
        <Scripts />
      </body>
    </html>
  );
}
