import { Link, useRouter } from "@tanstack/react-router";
import { useLocale, useTranslations, AVAILABLE_LOCALES } from "@rakoi/i18n";
import { Sun, Moon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Button,
  Avatar,
  AvatarFallback,
} from "@rakoi/web-ui";
import { useSignOut } from "@/hooks/use-session";
import { setTheme } from "@/server-functions/set-theme";
import type { Theme } from "@/server-functions/get-theme";
import type { AuthSession } from "@/lib/auth/types";

interface UserMenuProps {
  userName: AuthSession["user"]["name"];
  userEmail: AuthSession["user"]["email"];
  isAuthenticated: boolean;
  theme: Theme;
}

function LocaleSwitcher() {
  const { locale, setLocale } = useLocale();
  return (
    <div className="flex gap-1 px-2 py-1.5">
      {AVAILABLE_LOCALES.map((l) => (
        <Button
          key={l}
          size="sm"
          variant={locale === l ? "default" : "outline"}
          onClick={() => setLocale(l)}
          disabled={locale === l}
          className="flex-1 text-xs"
        >
          {l.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}

export default function UserMenu({ userName, userEmail, isAuthenticated, theme }: UserMenuProps) {
  const signOut = useSignOut();
  const router = useRouter();
  const t = useTranslations("nav");

  const handleToggleTheme = async () => {
    await setTheme({ data: theme === "dark" ? "light" : "dark" });
    router.invalidate();
  };

  if (!isAuthenticated) {
    return (
      <Link to="/auth/login">
        <Button variant="outline" size="sm">
          {t("signIn")}
        </Button>
      </Link>
    );
  }

  const initial = userName?.charAt(0)?.toUpperCase() ?? "?";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button className="flex items-center gap-2 bg-surface border border-border rounded-full px-3 py-1.5 hover:bg-surface-hover transition-colors outline-none cursor-pointer" />
        }
      >
        <Avatar size="sm">
          <AvatarFallback className="bg-accent-muted text-accent font-bold">
            {initial}
          </AvatarFallback>
        </Avatar>
        <span className="text-fg-secondary text-xs font-medium max-w-[120px] truncate">
          {userName}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[240px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("myAccount")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>{userEmail}</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <Link to="/friends" className="no-underline">
            <DropdownMenuItem>{t("friends")}</DropdownMenuItem>
          </Link>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={handleToggleTheme} className="gap-2">
            {theme === "dark" ? (
              <Sun className="size-4 shrink-0" />
            ) : (
              <Moon className="size-4 shrink-0" />
            )}
            {theme === "dark" ? t("lightMode") : t("darkMode")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <LocaleSwitcher />
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onClick={() => signOut.mutate()}>
            {t("signOut")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
