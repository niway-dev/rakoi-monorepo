import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Inbox, Wallet } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { useGroups } from "@/hooks/use-groups";
import { useWalletDashboard } from "@/hooks/use-wallet-dashboard";
import { api } from "@/lib/api-client";
import type { Theme } from "@/server-functions/get-theme";
import { NavRow } from "../primitives/nav-row";
import { visuallyHidden } from "../primitives/visually-hidden";
import { totalsByCurrency } from "../wallet/month-model";
import { AddButton } from "./add-button";
import { formatShellMoney } from "./money";
import { ProfileMenu } from "./profile-menu";
import { SidebarGroups } from "./sidebar-groups";
import type { ShellUser } from "./types";

// The shell sets its own font and line height instead of turning on the
// document-wide v2 page styles, which would restyle the screens beside it.
const styles = stylex.create({
  root: {
    color: colors.foreground,
    display: "flex",
    flexDirection: "column",
    fontFamily: typography.fontSans,
    gap: 4,
    lineHeight: 1.4,
  },
  brandRow: {
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    paddingBlockEnd: 20,
    paddingInline: 12,
  },
  brand: {
    alignItems: "center",
    color: colors.foreground,
    display: "flex",
    fontSize: 22,
    fontWeight: 700,
    gap: 10,
    letterSpacing: "-0.03em",
    minHeight: 44,
    outlineColor: colors.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    textDecorationLine: "none",
  },
  logo: {
    display: "block",
    height: 34,
    width: "auto",
  },
  add: {
    paddingBlockEnd: 16,
    paddingInline: 12,
  },
  nav: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  badge: {
    alignItems: "center",
    backgroundColor: brand.wink,
    borderRadius: 999,
    boxSizing: "border-box",
    color: "#ffffff",
    display: "inline-flex",
    fontSize: 13,
    fontWeight: 600,
    height: 24,
    justifyContent: "center",
    minWidth: 24,
    paddingInline: 7,
  },
  figure: {
    fontSize: 15,
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  },
  line: {
    display: "block",
    textAlign: "right",
  },
});

export type SidebarProps = {
  user: ShellUser;
  theme: Theme;
  onOpenFriends: () => void;
};

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

export function Sidebar({ user, theme, onOpenFriends }: SidebarProps) {
  const t = useTranslations();
  const groupsQuery = useGroups();
  // The wallet page reads the same month, so the two share one request.
  const wallet = useWalletDashboard(currentMonth()).data?.data;
  const { data: unreadResponse } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => api.notifications.getUnreadCount({}),
    refetchInterval: 30000,
  });

  const groups = (groupsQuery.data?.data ?? []).filter((group) => !group.archivedAt);
  const unread = unreadResponse?.data?.count ?? 0;

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.brandRow)}>
        <Link to="/groups" activeOptions={{ exact: true }} {...stylex.props(styles.brand)}>
          <img src="/logo.svg" alt="" {...stylex.props(styles.logo)} />
          Rakoi
        </Link>
        <ProfileMenu user={user} theme={theme} onOpenFriends={onOpenFriends} />
      </div>

      <div {...stylex.props(styles.add)}>
        <AddButton />
      </div>

      <nav aria-label={t("shell.navigation")} {...stylex.props(styles.nav)}>
        <NavRow
          to="/notifications"
          icon={<Inbox size={22} />}
          trailing={
            unread > 0 ? (
              <>
                <span aria-hidden="true" {...stylex.props(styles.badge)}>
                  {unread > 99 ? "99+" : unread}
                </span>
                <span {...stylex.props(visuallyHidden.root)}>
                  {t("shell.unread", { count: String(unread) })}
                </span>
              </>
            ) : null
          }
        >
          {t("shell.inbox")}
        </NavRow>
        <NavRow
          to="/wallet"
          icon={<Wallet size={22} />}
          trailing={
            wallet ? (
              // One figure per currency: the server's total adds them together.
              <span {...stylex.props(styles.figure)}>
                {totalsByCurrency(wallet.recentEntries).map(({ currency, net }) => (
                  <span key={currency} {...stylex.props(styles.line)}>
                    {formatShellMoney(net, currency)}
                  </span>
                ))}
              </span>
            ) : null
          }
        >
          {t("shell.myWallet")}
        </NavRow>
        <SidebarGroups
          groups={groups}
          isPending={groupsQuery.isPending}
          isError={groupsQuery.isError || Boolean(groupsQuery.data?.error)}
          onRetry={() => groupsQuery.refetch()}
        />
      </nav>
    </div>
  );
}
