import { useMemo } from "react";
import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus, SlidersHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { GroupDetailResult } from "@rakoi/api-contract";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { groupBalancesQueryOptions } from "@/hooks/use-group-balances";
import { useAddSheet } from "../add/use-add-sheet";
import { BalanceCard } from "./balance-card";
import { buildExpenseMatrix, groupCurrencies } from "./expense-matrix";
import { ExpensesSection, type ExpensesView } from "./expenses-section";
import { memberNames } from "./member-names";
import { PeopleSettingsSheet } from "./people-settings-sheet";
import { usePeoplePanel } from "./people-settings/use-people-panel";
import { RecurringSection } from "./recurring-section";
import { SettleUpSection } from "./settle-up/settle-up-section";

/** The width under which the shell hides its sidebar, and with it its Add button. */
const PHONE = "@media (max-width: 887px)";

const styles = stylex.create({
  root: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    paddingBlockEnd: 40,
    paddingBlockStart: 32,
    paddingInline: "clamp(16px, 10vw, 40px)",
  },
  header: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    gap: "8px 16px",
    justifyContent: "space-between",
    paddingBlockEnd: 20,
  },
  heading: {
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  title: {
    fontSize: 34,
  },
  members: {
    color: colors.mutedForeground,
    margin: 0,
    paddingBlockStart: 4,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  action: {
    fontWeight: 600,
    gap: 8,
    height: 44,
    textDecorationLine: "none",
  },
  phoneOnly: {
    display: { default: "none", [PHONE]: "inline-flex" },
  },
  columns: {
    display: "flex",
    flexWrap: "wrap",
    gap: "12px 48px",
    paddingBlockStart: 28,
  },
  main: {
    flexBasis: 460,
    flexGrow: 999,
    flexShrink: 1,
    minWidth: 0,
  },
  side: {
    display: "flex",
    flexBasis: 272,
    flexDirection: "column",
    flexGrow: 1,
    flexShrink: 1,
    gap: 20,
    minWidth: 0,
  },
});

export function GroupScreen({ detail }: { detail: GroupDetailResult }) {
  const { group, members, currentMemberId } = detail;
  const t = useTranslations("groupScreen");
  const { locale } = useLocale();
  const navigate = useNavigate();
  const people = usePeoplePanel();
  const addSheet = useAddSheet();
  const view: ExpensesView = useSearch({
    strict: false,
    select: (search) => ((search as { view?: string }).view === "person" ? "person" : "mine"),
  });

  const balances = useQuery(groupBalancesQueryOptions(group.id));
  const data = balances.data?.data;
  const expenses = useMemo(
    () => [...(data?.expenses ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data?.expenses],
  );
  const matrix = useMemo(
    () =>
      buildExpenseMatrix({
        expenses,
        members,
        currentMemberId,
        groupCurrency: group.currencyCode,
      }),
    [expenses, members, currentMemberId, group.currencyCode],
  );
  const currencies = groupCurrencies(group.currencyCode, expenses, data?.balancesByCurrency);
  const names = memberNames(matrix.columns, t("unnamed"));
  // Whether a bare figure could be read as the group's currency when it is not.
  const showCurrency = currencies.length > 1 || currencies[0] !== group.currencyCode;

  // The card and the sentences read this one function, so they cannot disagree.
  // `null` means the balance in that currency cannot be told.
  const balanceIn = (currency: string): number | null => {
    if (!data) return null;
    if (data.balancesByCurrency) {
      // The server leaves zero balances out.
      const entry = data.balancesByCurrency.find(
        (b) => b.memberId === currentMemberId && b.currency === currency,
      );
      return entry?.amountMinor ?? 0;
    }
    // The legacy balance adds every currency together.
    if (showCurrency) return null;
    return data.memberBreakdown.find((m) => m.memberId === currentMemberId)?.balance ?? 0;
  };
  const ownBalances = currencies.flatMap((currency) => {
    const balance = balanceIn(currency);
    return balance === null ? [] : [{ currency, balance }];
  });

  const isAdmin = members.find((member) => member.id === currentMemberId)?.role === "admin";
  const status = balances.isPending ? "loading" : data ? "ready" : "failed";
  const retry = () => void balances.refetch();

  return (
    <div {...stylex.props(styles.root)}>
      <header {...stylex.props(styles.header)}>
        <div {...stylex.props(styles.heading)}>
          <h1 {...stylex.props(text.title, styles.title)}>{group.name}</h1>
          <p {...stylex.props(styles.members)}>
            {new Intl.ListFormat(locale).format(
              members.map((member) => names.get(member.id) ?? member.displayName),
            )}
          </p>
        </div>
        <div {...stylex.props(styles.actions)}>
          <Button
            variant="default"
            style={[styles.action, styles.phoneOnly]}
            aria-haspopup="dialog"
            onClick={addSheet.show}
          >
            <Plus size={18} aria-hidden="true" />
            {t("addExpense")}
          </Button>
          <Button
            variant="default"
            style={styles.action}
            data-testid="open-members"
            onClick={people.show}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
            {t("peopleAndSettings")}
          </Button>
        </div>
      </header>

      {/* The group's own figures add currencies together, so without the
          balances there is no card. The sections below offer the retry. */}
      {ownBalances.length === currencies.length && (
        <BalanceCard
          group={group}
          balances={ownBalances}
          showCurrency={showCurrency}
          totals={matrix.totals}
        />
      )}

      <div {...stylex.props(styles.columns)}>
        <section {...stylex.props(styles.main)}>
          <ExpensesSection
            groupId={group.id}
            matrix={matrix}
            status={status}
            onRetry={retry}
            view={view}
            onViewChange={(next) =>
              void navigate({
                to: ".",
                search: ((previous: Record<string, unknown>) => ({
                  ...previous,
                  view: next === "person" ? "person" : undefined,
                })) as never,
                replace: true,
                resetScroll: false,
              })
            }
            currentMemberId={currentMemberId}
            names={names}
            showCurrency={showCurrency}
            balanceIn={balanceIn}
          />
        </section>
        <div {...stylex.props(styles.side)}>
          <SettleUpSection
            groupId={group.id}
            groupCurrency={group.currencyCode}
            currentMemberId={currentMemberId}
            members={members}
            names={names}
            data={data ?? undefined}
            status={status}
            onRetry={retry}
          />
          <RecurringSection
            groupId={group.id}
            currencyCode={group.currencyCode}
            currentMemberId={currentMemberId}
            names={names}
            isAdmin={isAdmin}
          />
        </div>
      </div>

      <PeopleSettingsSheet
        detail={detail}
        data={data ?? undefined}
        open={people.open && !addSheet.open}
        onClose={people.close}
      />
    </div>
  );
}
