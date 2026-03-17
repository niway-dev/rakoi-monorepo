import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";

import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouterState,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { PostHogProvider, PostHogErrorBoundary } from "posthog-js/react";

import { Button, Toaster } from "@rakoi/web-ui";

import Header from "../components/header";
import appCss from "../index.css?url";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import type { AuthSession } from "@/lib/auth/types";
import { clientEnv } from "@/env/client";
import { identify } from "@/lib/analytics";

export interface RouterAppContext {
  queryClient: QueryClient;
  isAuthenticated: boolean;
  session: AuthSession | null;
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
    ],
  }),
  component: RootDocument,
  staleTime: 10 * 60 * 1000, // 10 minutes
  beforeLoad: async () => {
    const session = await getAuthSession();
    return {
      session: session ?? null,
      isAuthenticated: !!session,
    };
  },
});

// Critical inline styles to prevent flash of unstyled content
const criticalStyles = `
  html, body {
    background-color: oklch(0.18 0 0);
    color: oklch(0.94 0 0);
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
  const message = error instanceof Error ? error.message : "An unexpected error occurred";
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-8">
      <div className="text-center max-w-md">
        <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
        <p className="text-fg-secondary mb-4">{message}</p>
        <Button onClick={() => window.location.reload()}>Reload page</Button>
      </div>
    </div>
  );
}

function RootDocument() {
  const context = Route.useRouteContext();
  const { isAuthenticated, session } = context;

  useEffect(() => {
    if (session?.user?.id) {
      identify(session.user.id, {
        email: session.user.email,
        name: session.user.name,
      });
    }
  }, [session?.user?.id]);

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: criticalStyles }} />
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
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
        <Scripts />
      </body>
    </html>
  );
}
