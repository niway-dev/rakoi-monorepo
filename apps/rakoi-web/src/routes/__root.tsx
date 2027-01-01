import { useEffect } from "react";
import * as stylex from "@stylexjs/stylex";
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

import { PublicHeader } from "@/components/public/public-header";
import appCss from "../index.css?url";
import stylexCss from "../stylex.css?url";
import { AppToasters } from "@/components/app-toasters";
import { ErrorFallback } from "@/components/error-fallback";
import { PendingIndicator } from "@/components/pending-indicator";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import type { AuthSession } from "@/lib/auth/types";
import { getTheme, type Theme } from "@/server-functions/get-theme";
import { clientEnv } from "@/env/client";
import { identify } from "@/lib/analytics";
import { usesShell } from "@/components/v2/shell/uses-shell";
import { criticalStyles } from "@/lib/critical-styles";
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

const styles = stylex.create({
  page: {
    minHeight: "100svh",
  },
  // Clear of the public header, which is fixed to the top.
  belowHeader: {
    paddingBlockStart: 56,
  },
});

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

const posthogOptions = {
  api_host: clientEnv.VITE_PUBLIC_POSTHOG_HOST,
  capture_exceptions: {
    capture_unhandled_errors: true,
    capture_unhandled_rejections: true,
    capture_console_errors: false,
  },
};

function RootDocument() {
  const context = Route.useRouteContext();
  const router = useRouter();
  // Signed-in screens bring their own navigation and `<main>`.
  const inShell = useRouterState({ select: (s) => usesShell(s.matches) });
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
              <PendingIndicator />
              <div {...stylex.props(styles.page)}>
                {inShell ? (
                  <Outlet />
                ) : (
                  <>
                    <PublicHeader
                      isAuthenticated={isAuthenticated}
                      userName={session?.user?.name ?? ""}
                      userEmail={session?.user?.email ?? ""}
                      theme={theme}
                    />
                    <main {...stylex.props(styles.belowHeader)}>
                      <Outlet />
                    </main>
                  </>
                )}
              </div>
              <AppToasters />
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
