import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Bell, ChevronDown, Moon, Sun } from "lucide-react";
import { AVAILABLE_LOCALES, useLocale, useTranslations } from "@rakoi/i18n";
import {
  Avatar,
  AvatarFallback,
  Button,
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
import { colors, layout, radius, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { useSignOut } from "@/hooks/use-session";
import { captureException } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { setTheme } from "@/server-functions/set-theme";
import type { Theme } from "@/server-functions/get-theme";
import type { AuthSession } from "@/lib/auth/types";

interface PublicHeaderProps {
  isAuthenticated: boolean;
  userName: AuthSession["user"]["name"];
  userEmail: AuthSession["user"]["email"];
  theme: Theme;
}

/**
 * The header of the screens anyone can open (landing, auth, join and shared
 * summary). Signed-in visitors reach the app and their account from it.
 */
export function PublicHeader({ isAuthenticated, userName, userEmail, theme }: PublicHeaderProps) {
  const t = useTranslations("nav");

  return (
    <header {...stylex.props(styles.bar)}>
      <Link to={isAuthenticated ? "/groups" : "/"} {...stylex.props(styles.brand)}>
        <img src="/logo.svg" alt="Rakoi" {...stylex.props(styles.logo)} />
        <span
          aria-hidden="true"
          {...stylex.props(styles.wordmark, isAuthenticated && styles.wordmarkSignedIn)}
        >
          Rakoi
        </span>
      </Link>

      <div {...stylex.props(styles.actions)}>
        {isAuthenticated && (
          <nav {...stylex.props(styles.nav)}>
            <Link to={"/wallet" as never} {...stylex.props(styles.navLink)}>
              {t("wallet")}
            </Link>
            <Link to="/groups" {...stylex.props(styles.navLink)}>
              {t("splits")}
            </Link>
          </nav>
        )}
        {isAuthenticated && <NotificationsLink />}
        <LocaleMenu />
        {isAuthenticated ? (
          <AccountMenu userName={userName} userEmail={userEmail} theme={theme} />
        ) : (
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/auth/login" />}
            style={styles.signIn}
          >
            {t("signIn")}
          </Button>
        )}
      </div>
    </header>
  );
}

function NotificationsLink() {
  const t = useTranslations("publicPages");
  // Same query as the app header's bell, so both share one cache entry.
  const { data } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => api.notifications.getUnreadCount({}),
    refetchInterval: 30000,
  });
  const count = data?.data?.count ?? 0;

  return (
    <Link
      to="/notifications"
      aria-label={count > 0 ? t("notificationsCount", { count }) : t("notifications")}
      {...stylex.props(styles.iconLink)}
    >
      <Bell size={18} aria-hidden="true" />
      {count > 0 && <span {...stylex.props(styles.badge)}>{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

function LocaleItems() {
  const { locale, setLocale } = useLocale();

  return (
    <DropdownMenuRadioGroup value={locale} onValueChange={(value) => setLocale(value)}>
      {AVAILABLE_LOCALES.map((code) => (
        <DropdownMenuRadioItem key={code} value={code} style={styles.menuItem}>
          {code.toUpperCase()}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

function LocaleMenu() {
  const t = useTranslations("publicPages");
  const { locale } = useLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label={`${t("language")}: ${locale.toUpperCase()}`}
            style={styles.localeTrigger}
          />
        }
      >
        {locale.toUpperCase()}
        <ChevronDown size={12} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <LocaleItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountMenu({ userName, userEmail, theme }: Omit<PublicHeaderProps, "isAuthenticated">) {
  const t = useTranslations("nav");
  const tPublic = useTranslations("publicPages");
  const signOut = useSignOut();
  const router = useRouter();
  const ThemeIcon = theme === "dark" ? Sun : Moon;

  const toggleTheme = async () => {
    try {
      await setTheme({ data: theme === "dark" ? "light" : "dark" });
      await router.invalidate();
    } catch (error) {
      captureException(error, { source: "toggle_theme" });
      toast.error(t("themeFailed"));
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            aria-label={tPublic("account", { name: userName })}
            style={styles.accountTrigger}
          />
        }
      >
        <Avatar size="sm">
          <AvatarFallback>{userName?.charAt(0).toUpperCase() ?? "?"}</AvatarFallback>
        </Avatar>
        <span {...stylex.props(styles.userName)}>{userName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={styles.accountMenu}>
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("myAccount")}</DropdownMenuLabel>
          <p {...stylex.props(styles.email)}>{userEmail}</p>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link to="/friends" />} style={styles.menuItem}>
          {t("friends")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={toggleTheme} style={styles.menuItem}>
          <ThemeIcon size={16} aria-hidden="true" />
          {theme === "dark" ? t("lightMode") : t("darkMode")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <LocaleItems />
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => signOut.mutate()}
          style={styles.menuItem}
        >
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const NARROW = "@media (max-width: 639px)";

const styles = stylex.create({
  bar: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    boxSizing: "border-box",
    color: colors.foreground,
    display: "flex",
    fontFamily: typography.fontSans,
    height: 57,
    justifyContent: "space-between",
    insetInline: 0,
    paddingInline: { default: layout.space4, [NARROW]: layout.space3 },
    position: "fixed",
    top: 0,
    zIndex: 50,
  },
  brand: {
    alignItems: "center",
    color: colors.foreground,
    display: "inline-flex",
    flexShrink: 0,
    gap: layout.space2,
    minHeight: 44,
    minWidth: 44,
    textDecorationLine: "none",
  },
  logo: {
    display: "block",
    height: 30,
    width: "auto",
  },
  wordmark: {
    display: { default: "inline", "@media (max-width: 359px)": "none" },
    fontSize: 17,
    fontWeight: 700,
    letterSpacing: "-0.02em",
    lineHeight: 1,
  },
  // Signed in, the Spanish nav leaves no room for the name on small phones.
  wordmarkSignedIn: {
    display: { default: "inline", "@media (max-width: 389px)": "none" },
  },
  actions: {
    alignItems: "center",
    display: "flex",
    gap: {
      default: layout.space3,
      [NARROW]: layout.space1,
      "@media (max-width: 359px)": 0,
    },
  },
  nav: {
    display: "flex",
    gap: { default: layout.space4, [NARROW]: layout.space2 },
  },
  navLink: {
    alignItems: "center",
    borderBottomColor: "transparent",
    borderBottomStyle: "solid",
    borderBottomWidth: 2,
    boxSizing: "border-box",
    color: colors.mutedForeground,
    display: "inline-flex",
    fontSize: { default: 14, [NARROW]: 13 },
    fontWeight: 500,
    height: 44,
    textDecorationLine: "none",
  },
  iconLink: {
    alignItems: "center",
    borderRadius: radius.lg,
    color: colors.mutedForeground,
    display: "inline-flex",
    height: 44,
    justifyContent: "center",
    position: "relative",
    width: 44,
  },
  badge: {
    backgroundColor: colors.destructive,
    borderRadius: 999,
    color: colors.background,
    fontSize: 10,
    fontWeight: 700,
    lineHeight: "16px",
    minWidth: 16,
    paddingInline: 3,
    position: "absolute",
    right: 4,
    textAlign: "center",
    top: 4,
  },
  localeTrigger: {
    gap: layout.space1,
    minWidth: 44,
    paddingInline: layout.space2,
  },
  signIn: {
    textDecorationLine: "none",
  },
  accountTrigger: {
    borderRadius: 999,
    gap: layout.space2,
    minWidth: 44,
    paddingInline: { default: layout.space3, [NARROW]: layout.space2 },
  },
  userName: {
    display: { default: "block", [NARROW]: "none" },
    maxWidth: 140,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  accountMenu: {
    minWidth: 240,
  },
  email: {
    color: colors.mutedForeground,
    fontSize: 13,
    margin: 0,
    overflowWrap: "anywhere",
    paddingBlock: layout.space1,
    paddingInline: layout.space2,
  },
  menuItem: {
    minHeight: 44,
  },
});
