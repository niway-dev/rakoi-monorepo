import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  Button,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@rakoi/web-ui/v2";
import type { Theme } from "@/server-functions/get-theme";
import { visuallyHidden } from "../primitives/visually-hidden";
import { FriendsPanel } from "./friends-panel";
import { Sidebar } from "./sidebar";
import type { FriendsTab, ShellUser } from "./types";

/*
 * Below this width the design stacks the sidebar above the screen. That is
 * about 690px of it before any content, so here only the group list (the home
 * screen) shows it in place; everywhere else it sits behind a menu button.
 *
 * Nothing here sets `data-ui="v2"`: that turns on page styles for the whole
 * document, and the screens inside the shell are still styled by Tailwind.
 */
const PHONE = "@media (max-width: 887px)";

const styles = stylex.create({
  root: {
    display: "flex",
    flexWrap: "wrap",
    minHeight: "100dvh",
    // Fixed bars of older screens start after the sidebar.
    "--app-sidebar-width": { default: "328px", [PHONE]: "0px" },
  },
  // Under the top bar the two wrap onto their own lines, which would otherwise
  // share the spare height and push a short screen down the phone.
  underTopBar: {
    alignContent: { default: "normal", [PHONE]: "flex-start" },
  },
  aside: {
    backgroundColor: colors.background,
    borderRightColor: colors.border,
    borderRightStyle: "solid",
    borderRightWidth: { default: 1, [PHONE]: 0 },
    boxSizing: "border-box",
    flexBasis: { default: 328, [PHONE]: "100%" },
    flexGrow: 0,
    flexShrink: 0,
    height: { default: "100dvh", [PHONE]: "auto" },
    overflowY: { default: "auto", [PHONE]: "visible" },
    paddingBlock: 24,
    paddingInline: 16,
    position: { default: "sticky", [PHONE]: "static" },
    top: 0,
    // Above the fixed bars of older screens.
    zIndex: 41,
  },
  asideBehindMenu: {
    display: { default: "block", [PHONE]: "none" },
  },
  main: {
    flexBasis: { default: 0, [PHONE]: "100%" },
    flexGrow: 1,
    minWidth: 0,
  },
  // The group list screen is the sidebar itself on a phone.
  mainBesideList: {
    display: { default: "block", [PHONE]: "none" },
  },
  topBar: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.background,
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    boxSizing: "border-box",
    color: colors.foreground,
    display: { default: "none", [PHONE]: "flex" },
    flexBasis: "100%",
    fontFamily: typography.fontSans,
    justifyContent: "space-between",
    lineHeight: 1.4,
    paddingBlock: 6,
    paddingInline: 16,
    position: "sticky",
    top: 0,
    zIndex: 41,
  },
  brand: {
    alignItems: "center",
    color: colors.foreground,
    display: "flex",
    fontSize: 20,
    fontWeight: 700,
    gap: 8,
    letterSpacing: "-0.03em",
    minHeight: 44,
    textDecorationLine: "none",
  },
  logo: {
    display: "block",
    height: 30,
    width: "auto",
  },
  iconButton: {
    height: 44,
    width: 44,
  },
  menu: {
    overflowY: "auto",
    paddingBlock: 24,
    paddingInline: 16,
    width: "min(90vw, 360px)",
  },
  menuClose: {
    alignSelf: "flex-end",
    flexShrink: 0,
    height: 44,
    marginBlockStart: -16,
    width: 44,
  },
  friends: {
    // Room for the three tabs on the narrowest phones.
    width: "min(94vw, 384px)",
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    overflowY: "auto",
  },
});

export type AppShellProps = {
  user: ShellUser;
  theme: Theme;
  /** Which tab of the Friends sheet is open; undefined keeps it closed. */
  friends?: FriendsTab;
  onFriendsChange: (friends: FriendsTab | undefined) => void;
  children: ReactNode;
};

export function AppShell({ user, theme, friends, onFriendsChange, children }: AppShellProps) {
  const t = useTranslations();
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [friendsFromMenu, setFriendsFromMenu] = useState(false);
  const [shownFriends, setShownFriends] = useState(friends);
  const onHome = pathname.replace(/\/$/, "") === "/groups";

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Closing clears `friends` while the sheet still slides out, so the panel
  // keeps the tab it had.
  if (friends && friends !== shownFriends) setShownFriends(friends);
  const friendsTab = friends ?? shownFriends;

  const openFriends = (fromMenu: boolean) => {
    setFriendsFromMenu(fromMenu);
    setMenuOpen(false);
    onFriendsChange("list");
  };

  // Also closes it for the address already open, where the path does not change,
  // and for Add, which opens a sheet over it.
  const closeMenuOnNavigation = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as Element).closest("a[href], [data-closes-menu]")) setMenuOpen(false);
  };

  return (
    <div {...stylex.props(styles.root, !onHome && styles.underTopBar)}>
      {!onHome && (
        <header {...stylex.props(styles.topBar)}>
          <Link to="/groups" {...stylex.props(styles.brand)}>
            <img src="/logo.svg" alt="" {...stylex.props(styles.logo)} />
            Rakoi
          </Link>
          <Button
            ref={menuButton}
            variant="ghost"
            size="icon"
            aria-label={t("shell.openMenu")}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            style={styles.iconButton}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={22} aria-hidden="true" />
          </Button>
        </header>
      )}

      <aside {...stylex.props(styles.aside, !onHome && styles.asideBehindMenu)}>
        <Sidebar user={user} theme={theme} onOpenFriends={() => openFriends(false)} />
      </aside>

      <main {...stylex.props(styles.main, onHome && styles.mainBesideList)}>{children}</main>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          style={styles.menu}
          onClick={closeMenuOnNavigation}
          // Whatever closes the menu, focus goes back to its button: Safari never
          // focused it, and Add opens its sheet from there.
          finalFocus={menuButton}
        >
          <SheetTitle style={visuallyHidden.root}>{t("shell.menuTitle")}</SheetTitle>
          <SheetClose
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("shell.closeMenu")}
                style={styles.menuClose}
              >
                <X size={20} aria-hidden="true" />
              </Button>
            }
          />
          <Sidebar user={user} theme={theme} onOpenFriends={() => openFriends(true)} />
        </SheetContent>
      </Sheet>

      <Sheet
        open={friends !== undefined}
        onOpenChange={(open) => {
          if (!open) onFriendsChange(undefined);
        }}
      >
        <SheetContent
          side="right"
          closeLabel={tCommon("close")}
          style={styles.friends}
          // The menu row that opened it is gone by now, and Safari never focused
          // the menu button. Passed only then: it replaces the dialog's default.
          {...(friendsFromMenu && { finalFocus: menuButton })}
        >
          <SheetHeader>
            <SheetTitle>{tNav("friends")}</SheetTitle>
            <SheetDescription>{t("shell.friendsDescription")}</SheetDescription>
          </SheetHeader>
          <FriendsPanel key={friendsTab} initialTab={friendsTab} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
