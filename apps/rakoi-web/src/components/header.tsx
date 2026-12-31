import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";

import UserMenu from "./user-menu";
import { NotificationBell } from "./notification-bell";
import { LocaleSwitcherCompact } from "./locale-switcher";
import { PublicHeader } from "./public/public-header";
import type { AuthSession } from "@/lib/auth/types";
import type { Theme } from "@/server-functions/get-theme";

interface HeaderProps {
  isAuthenticated: boolean;
  userName: AuthSession["user"]["name"];
  userEmail: AuthSession["user"]["email"];
  theme: Theme;
}

/** The screens built on the v2 components, which bring their own header. */
function isPublicScreen(pathname: string) {
  return pathname === "/" || /^\/(auth|join|s)\//.test(pathname);
}

export default function Header(props: HeaderProps) {
  // The screen on display, which is still the previous one while the next loads.
  const pathname = useRouterState({
    select: (s) => (s.resolvedLocation ?? s.location).pathname,
  });

  if (isPublicScreen(pathname)) return <PublicHeader {...props} />;
  return <AppHeader {...props} pathname={pathname} />;
}

function AppHeader({
  isAuthenticated,
  userName,
  userEmail,
  theme,
  pathname,
}: HeaderProps & { pathname: string }) {
  const t = useTranslations("nav");
  const isWallet = pathname.startsWith("/wallet");

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-bg/95 backdrop-blur-sm">
      <div className="flex flex-row items-center justify-between px-4 py-3.5">
        <Link
          to={isAuthenticated ? "/groups" : "/"}
          className="flex items-center gap-2 no-underline"
        >
          <img src="/logo.svg" alt="Rakoi" className="h-[30px] w-auto shrink-0" />
          <span className="font-display font-bold text-[17px] text-fg leading-none">Rakoi</span>
        </Link>

        <div className="flex items-center gap-4">
          {isAuthenticated && (
            <nav className="flex items-center gap-4">
              <Link
                to={"/wallet" as any}
                className={`text-sm font-medium no-underline transition-colors pb-0.5 border-b-2 ${
                  isWallet
                    ? "text-fg border-accent"
                    : "text-fg-secondary border-transparent hover:text-fg"
                }`}
              >
                {t("wallet")}
              </Link>
              <Link
                to="/groups"
                className={`text-sm font-medium no-underline transition-colors pb-0.5 border-b-2 ${
                  !isWallet
                    ? "text-fg border-accent"
                    : "text-fg-secondary border-transparent hover:text-fg"
                }`}
              >
                {t("splits")}
              </Link>
            </nav>
          )}
          {isAuthenticated && <NotificationBell />}
          <LocaleSwitcherCompact />
          <UserMenu
            userName={userName}
            userEmail={userEmail}
            isAuthenticated={isAuthenticated}
            theme={theme}
          />
        </div>
      </div>
    </header>
  );
}
