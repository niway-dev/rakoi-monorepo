import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { Eye, ListFilter, Lock, LogIn, Receipt, UserPlus } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Skeleton,
} from "@rakoi/web-ui";
import { colors, layout, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { formatAmount, formatNet } from "@/lib/format";
import { ExpenseBreakdownTeaser } from "./expense-teaser";
import { shareBalances, shareDebts, shareTotals } from "./share-model";
import type { ShareSummaryData } from "./share-model";
import { SettlementsNeeded } from "./settlements-needed";

export type { ShareSummaryData } from "./share-model";

interface ShareSummaryViewProps {
  /** `null` when the link expired or never existed. */
  data: ShareSummaryData | null;
  isAuthenticated: boolean;
  /** Where signing in from this screen comes back to. */
  redirectPath: string;
}

function formatDate(dateStr: string, locale: string): string {
  return new Date(dateStr).toLocaleDateString(locale === "es" ? "es-PE" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ShareSummaryView({ data, isAuthenticated, redirectPath }: ShareSummaryViewProps) {
  const t = useTranslations("publicPages");
  const { locale } = useLocale();

  if (!data) {
    return (
      <div {...stylex.props(styles.page, styles.pageMissing)}>
        <Card>
          <CardContent style={styles.missing}>
            <h1 {...stylex.props(styles.missingTitle)}>{t("summaryNotFound")}</h1>
            <p {...stylex.props(styles.muted)}>{t("summaryNotFoundDesc")}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const memberCount = data.members.length;
  const totals = shareTotals(data);
  const balances = shareBalances(data);
  const debts = shareDebts(data);

  return (
    <div {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.header)}>
        <div {...stylex.props(styles.headerText)}>
          <h1 {...stylex.props(text.title, styles.title)}>{data.group_name}</h1>
          <p {...stylex.props(styles.muted)}>{t("summarySubtitle")}</p>
        </div>
        {!isAuthenticated && <SeeDetailsDialog redirectPath={redirectPath} />}
      </div>

      <Card style={styles.totalCard}>
        <CardContent style={styles.totalContent}>
          <p {...stylex.props(styles.eyebrow)}>{t("totalExpenses")}</p>
          {totals.map(({ currency, amountMinor }) => (
            <Total
              key={currency}
              amount={amountMinor}
              currency={currency}
              compact={totals.length > 1}
            />
          ))}
          <p {...stylex.props(styles.totalMembers)}>
            {t(memberCount === 1 ? "memberCountOne" : "memberCountMany", { count: memberCount })}
          </p>
        </CardContent>
      </Card>

      <ExpenseBreakdownTeaser
        members={data.members}
        currency={data.currency}
        redirectPath={redirectPath}
      />

      <section {...stylex.props(styles.section)}>
        <h2 {...stylex.props(text.title, styles.heading)}>{t("balancesTitle")}</h2>
        <Card>
          <ul data-testid="share-balances" {...stylex.props(styles.balanceList)}>
            {balances.map((member) => (
              <li key={member.member_id} {...stylex.props(styles.balanceRow)}>
                <span {...stylex.props(styles.balanceName)}>{member.display_name}</span>
                <span {...stylex.props(styles.balanceAmounts)}>
                  {member.balances.length === 0 ? (
                    <span {...stylex.props(styles.muted)}>{t("memberSettled")}</span>
                  ) : (
                    member.balances.map(({ currency, amountMinor }) => (
                      <span key={currency} {...stylex.props(text.figure)}>
                        {formatNet(amountMinor, currency)}
                      </span>
                    ))
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <SettlementsNeeded settlements={debts} currency={data.currency} />

      {!isAuthenticated && <SignupCard redirectPath={redirectPath} />}

      <div {...stylex.props(styles.footer)}>
        <p {...stylex.props(styles.footerText)}>
          {t("generatedOn", { date: formatDate(data.generated_at, locale) })}
        </p>
        <p {...stylex.props(styles.footerText, styles.views)}>
          <Eye size={14} aria-hidden="true" />
          <span>
            {t(data.view_count === 1 ? "viewCountOne" : "viewCountMany", {
              count: data.view_count,
            })}
          </span>
        </p>
      </div>

      <p {...stylex.props(styles.powered)}>
        {t("poweredBy")} <span {...stylex.props(styles.poweredBrand)}>Rakoi</span>
      </p>
    </div>
  );
}

/** The currency sign smaller than the number, as on every amount card. */
function Total({
  amount,
  currency,
  compact,
}: {
  amount: number;
  currency: string;
  compact: boolean;
}) {
  const formatted = formatAmount(amount, currency);
  const symbol = CURRENCY_INFO[currency as Currency]?.symbol ?? "";

  return (
    <p {...stylex.props(text.amount, styles.total, compact && styles.totalCompact)}>
      {symbol && <span {...stylex.props(text.amountUnit)}>{symbol}</span>}
      {formatted.slice(symbol.length)}
    </p>
  );
}

function SeeDetailsDialog({ redirectPath }: { redirectPath: string }) {
  const t = useTranslations("publicPages");
  const tCommon = useTranslations("common");
  const benefits = [
    { icon: Receipt, label: t("detailsReceipts") },
    { icon: ListFilter, label: t("detailsSplits") },
    { icon: Lock, label: t("detailsPayments") },
  ];

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" style={styles.seeDetails} />}>
        <ListFilter size={16} aria-hidden="true" />
        {t("seeDetails")}
      </DialogTrigger>
      <DialogContent closeLabel={tCommon("close")}>
        <DialogHeader>
          <DialogTitle style={styles.detailsTitle}>
            <Lock size={16} aria-hidden="true" {...stylex.props(styles.detailsIcon)} />
            {t("detailsTitle")}
          </DialogTitle>
          <DialogDescription>{t("detailsDesc")}</DialogDescription>
        </DialogHeader>
        <ul {...stylex.props(styles.benefits)}>
          {benefits.map(({ icon: Icon, label }) => (
            <li key={label} {...stylex.props(styles.benefit)}>
              <Icon size={16} aria-hidden="true" {...stylex.props(styles.benefitIcon)} />
              {label}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button
            nativeButton={false}
            render={<Link to="/auth/signup" search={{ redirect: redirectPath }} />}
          >
            <UserPlus size={16} aria-hidden="true" />
            {t("createAccount")}
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/auth/login" search={{ redirect: redirectPath }} />}
          >
            <LogIn size={16} aria-hidden="true" />
            {t("logIn")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SignupCard({ redirectPath }: { redirectPath: string }) {
  const t = useTranslations("publicPages");

  return (
    <Card style={styles.signup}>
      <CardContent style={styles.signupContent}>
        <div>
          <p {...stylex.props(styles.signupTitle)}>{t("ctaTitle")}</p>
          <p {...stylex.props(styles.muted, styles.signupDesc)}>{t("ctaDesc")}</p>
        </div>
        <div {...stylex.props(styles.signupActions)}>
          <Button
            nativeButton={false}
            render={<Link to="/auth/signup" search={{ redirect: redirectPath }} />}
            style={styles.grow}
          >
            <UserPlus size={16} aria-hidden="true" />
            {t("signUpFree")}
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/auth/login" search={{ redirect: redirectPath }} />}
            style={styles.grow}
          >
            <LogIn size={16} aria-hidden="true" />
            {t("haveAccount")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function ShareSummaryLoading() {
  const t = useTranslations("publicPages");

  return (
    <div role="status" aria-label={t("loading")} {...stylex.props(styles.page, styles.loading)}>
      <Skeleton style={styles.skeletonTitle} />
      <Skeleton style={styles.skeletonCard} />
      <Skeleton style={styles.skeletonGrid} />
      <Skeleton style={styles.skeletonCard} />
    </div>
  );
}

const styles = stylex.create({
  page: {
    boxSizing: "border-box",
    marginInline: "auto",
    maxWidth: 672,
    paddingBlock: layout.space8,
    paddingInline: layout.space4,
    width: "100%",
  },
  pageMissing: {
    paddingBlock: 48,
  },
  missing: {
    padding: layout.space8,
    textAlign: "center",
  },
  missingTitle: {
    color: colors.destructive,
    fontSize: 16,
    fontWeight: 600,
    margin: 0,
    marginBottom: layout.space2,
  },
  muted: {
    color: colors.mutedForeground,
    fontSize: 13,
    margin: 0,
  },
  header: {
    alignItems: "flex-start",
    display: "flex",
    gap: layout.space4,
    justifyContent: "space-between",
    marginBottom: layout.space6,
  },
  headerText: {
    minWidth: 0,
  },
  title: {
    fontSize: 24,
    marginBottom: layout.space1,
    overflowWrap: "anywhere",
  },
  seeDetails: {
    flexShrink: 0,
  },
  totalCard: {
    backgroundColor: brand.cyan,
    borderColor: brand.cyan,
    color: brand.ink,
    marginBottom: layout.space6,
  },
  totalContent: {
    padding: 20,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.1em",
    margin: 0,
    marginBottom: layout.space2,
    textTransform: "uppercase",
  },
  total: {
    fontSize: 40,
    margin: 0,
  },
  totalCompact: {
    fontSize: 28,
  },
  totalMembers: {
    fontSize: 13,
    margin: 0,
    marginTop: layout.space2,
  },
  section: {
    marginBottom: layout.space6,
  },
  heading: {
    fontSize: 16,
    marginBottom: layout.space3,
  },
  balanceList: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  balanceRow: {
    alignItems: "baseline",
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    display: "flex",
    gap: layout.space3,
    justifyContent: "space-between",
    paddingBlock: 10,
    paddingInline: layout.space4,
  },
  balanceName: {
    fontSize: 13,
    fontWeight: 500,
    overflowWrap: "anywhere",
  },
  balanceAmounts: {
    alignItems: "flex-end",
    display: "flex",
    flexDirection: "column",
    fontSize: 14,
    gap: 2,
  },
  footer: {
    borderTopColor: colors.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    display: "flex",
    flexWrap: "wrap",
    gap: layout.space2,
    justifyContent: "space-between",
    paddingTop: layout.space4,
  },
  footerText: {
    color: colors.mutedForeground,
    fontSize: 12,
    margin: 0,
  },
  views: {
    alignItems: "center",
    display: "flex",
    gap: layout.space1,
  },
  powered: {
    color: colors.mutedForeground,
    fontSize: 12,
    margin: 0,
    marginTop: layout.space8,
    textAlign: "center",
  },
  poweredBrand: {
    color: brand.textAccent,
    fontFamily: typography.fontSans,
    fontWeight: 700,
  },
  detailsTitle: {
    alignItems: "center",
    display: "flex",
    gap: layout.space2,
  },
  detailsIcon: {
    color: colors.mutedForeground,
    flexShrink: 0,
  },
  benefits: {
    display: "flex",
    flexDirection: "column",
    gap: layout.space3,
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  benefit: {
    alignItems: "center",
    color: colors.mutedForeground,
    display: "flex",
    fontSize: 13,
    gap: layout.space3,
  },
  benefitIcon: {
    color: brand.textAccent,
    flexShrink: 0,
  },
  signup: {
    borderColor: brand.borderStrong,
    marginBottom: layout.space6,
  },
  signupContent: {
    display: "flex",
    flexDirection: "column",
    gap: layout.space4,
    padding: 20,
  },
  signupTitle: {
    fontSize: 14,
    fontWeight: 700,
    margin: 0,
    marginBottom: layout.space1,
  },
  signupDesc: {
    lineHeight: 1.6,
  },
  signupActions: {
    display: "flex",
    flexDirection: { default: "column", "@media (min-width: 640px)": "row" },
    gap: layout.space2,
  },
  grow: {
    flexGrow: 1,
  },
  loading: {
    display: "flex",
    flexDirection: "column",
    gap: layout.space4,
  },
  skeletonTitle: {
    height: 40,
    width: "66%",
  },
  skeletonCard: {
    height: 128,
  },
  skeletonGrid: {
    height: 192,
  },
});
