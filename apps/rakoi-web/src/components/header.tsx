import { Link } from "@tanstack/react-router";

import UserMenu from "./user-menu";
import type { AuthSession } from "@/lib/auth/types";

interface HeaderProps {
  isAuthenticated: boolean;
  userName: AuthSession["user"]["name"];
  userEmail: AuthSession["user"]["email"];
}

export default function Header({ isAuthenticated, userName, userEmail }: HeaderProps) {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-border">
      <div className="flex flex-row items-center justify-between px-4 py-3.5">
        <Link
          to={isAuthenticated ? "/groups" : "/"}
          className="flex items-center gap-2 no-underline"
        >
          {/* Logomark */}
          <div className="size-[30px] rounded-lg bg-gradient-to-br from-accent to-accent-light flex items-center justify-center shadow-[0_2px_12px_oklch(0.80_0.13_212_/_10%)] shrink-0">
            <span className="font-display font-black text-sm text-bg leading-none">R</span>
          </div>
          <span className="font-display font-bold text-[17px] text-fg leading-none">Rakoi</span>
        </Link>

        <div className="flex items-center gap-2">
          <UserMenu userName={userName} userEmail={userEmail} isAuthenticated={isAuthenticated} />
        </div>
      </div>
    </header>
  );
}
