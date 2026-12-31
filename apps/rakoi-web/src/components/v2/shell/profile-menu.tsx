import * as stylex from "@stylexjs/stylex";
import { useRouter } from "@tanstack/react-router";
import { LogOut, Moon, Sun, Users } from "lucide-react";
import { AVAILABLE_LOCALES, useLocale, useTranslations, type Locale } from "@rakoi/i18n";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  toast,
} from "@rakoi/web-ui/v2";
import { useSignOut } from "@/hooks/use-session";
import { captureException } from "@/lib/analytics";
import { setTheme } from "@/server-functions/set-theme";
import type { Theme } from "@/server-functions/get-theme";
import { InitialsAvatar } from "../primitives/initials-avatar";
import type { ShellUser } from "./types";

const styles = stylex.create({
  trigger: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 999,
    borderStyle: "none",
    cursor: "pointer",
    display: "inline-flex",
    flexShrink: 0,
    height: 44,
    justifyContent: "center",
    outlineColor: colors.ring,
    outlineOffset: 0,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    padding: 0,
    width: 44,
  },
  content: {
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    width: 260,
  },
  identity: {
    display: "flex",
    flexDirection: "column",
    overflowWrap: "anywhere",
  },
  name: {
    color: colors.foreground,
    fontSize: 14,
    fontWeight: 600,
  },
  item: {
    minHeight: 44,
  },
});

export type ProfileMenuProps = {
  user: ShellUser;
  theme: Theme;
  onOpenFriends: () => void;
};

/** Everything about the account: friends, theme, language and signing out. */
export function ProfileMenu({ user, theme, onOpenFriends }: ProfileMenuProps) {
  const t = useTranslations();
  const tNav = useTranslations("nav");
  const { locale, setLocale } = useLocale();
  const signOut = useSignOut();
  const router = useRouter();
  const nextTheme = theme === "dark" ? "light" : "dark";

  const toggleTheme = async () => {
    try {
      await setTheme({ data: nextTheme });
      await router.invalidate();
    } catch (error) {
      captureException(error, { source: "toggle_theme" });
      toast.error(tNav("themeFailed"));
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={t("shell.account")} {...stylex.props(styles.trigger)}>
        <InitialsAvatar name={user.name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" style={styles.content}>
        <DropdownMenuGroup>
          <DropdownMenuLabel style={styles.identity}>
            <span {...stylex.props(styles.name)}>{user.name}</span>
            <span>{user.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem style={styles.item} onClick={onOpenFriends}>
          <Users size={16} aria-hidden="true" />
          {tNav("friends")}
        </DropdownMenuItem>
        <DropdownMenuItem style={styles.item} onClick={toggleTheme}>
          {theme === "dark" ? (
            <Sun size={16} aria-hidden="true" />
          ) : (
            <Moon size={16} aria-hidden="true" />
          )}
          {theme === "dark" ? tNav("lightMode") : tNav("darkMode")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={locale} onValueChange={(next) => setLocale(next as Locale)}>
          <DropdownMenuLabel>{t("shell.language")}</DropdownMenuLabel>
          {AVAILABLE_LOCALES.map((option) => (
            <DropdownMenuRadioItem key={option} value={option} style={styles.item}>
              {t(`shell.languageName.${option}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          style={styles.item}
          variant="destructive"
          onClick={() => signOut.mutate()}
        >
          <LogOut size={16} aria-hidden="true" />
          {tNav("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
