import { Link, useRouterState } from "@tanstack/react-router";

import UserMenu from "./user-menu";
import { NotificationBell } from "./notification-bell";
import type { AuthSession } from "@/lib/auth/types";
import type { Theme } from "@/server-functions/get-theme";

interface HeaderProps {
  isAuthenticated: boolean;
  userName: AuthSession["user"]["name"];
  userEmail: AuthSession["user"]["email"];
  theme: Theme;
}

export default function Header({ isAuthenticated, userName, userEmail, theme }: HeaderProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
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
            <nav className="flex items-center gap-1 bg-surface rounded-lg p-0.5">
              <Link
                to={"/wallet" as any}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors no-underline ${
                  isWallet ? "bg-bg text-fg shadow-sm" : "text-fg-secondary hover:text-fg"
                }`}
              >
                Wallet
              </Link>
              <Link
                to="/groups"
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors no-underline ${
                  !isWallet ? "bg-bg text-fg shadow-sm" : "text-fg-secondary hover:text-fg"
                }`}
              >
                Splits
              </Link>
            </nav>
          )}
          {isAuthenticated && <NotificationBell />}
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
