import * as stylex from "@stylexjs/stylex";
import { ArrowRight } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { Card } from "@rakoi/web-ui";
import { colors, layout, radius } from "@rakoi/web-ui/lib/tokens.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { formatAmount } from "@/lib/format";

interface ShareSettlement {
  from_member_id: string;
  from_name: string;
  to_member_id: string;
  to_name: string;
  amount?: number;
  amountMinor?: number;
  currency?: string;
}

interface SettlementsNeededProps {
  settlements: ShareSettlement[];
  currency: string;
}

export function SettlementsNeeded({ settlements, currency }: SettlementsNeededProps) {
  const t = useTranslations("publicPages");

  return (
    <section data-testid="share-settlements" {...stylex.props(styles.section)}>
      <h2 {...stylex.props(text.title, styles.heading)}>{t("settlementsTitle")}</h2>
      <Card>
        {settlements.length === 0 ? (
          <p {...stylex.props(styles.empty)}>{t("allSettled")}</p>
        ) : (
          <ul {...stylex.props(styles.list)}>
            {settlements.map((s, i) => (
              <li key={`s-${i}`} {...stylex.props(styles.row, i > 0 && styles.divider)}>
                <Party name={s.from_name} tone={styles.debtor} />
                <ArrowRight size={14} aria-hidden="true" {...stylex.props(styles.arrow)} />
                <span {...stylex.props(styles.srOnly)}>{t("pays")}</span>
                <Party name={s.to_name} tone={styles.creditor} />
                <span {...stylex.props(text.figure, styles.amount)}>
                  {formatAmount(s.amountMinor ?? s.amount ?? 0, s.currency ?? currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function Party({ name, tone }: { name: string; tone: stylex.StyleXStyles }) {
  return (
    <span {...stylex.props(styles.party)}>
      <span aria-hidden="true" {...stylex.props(styles.initial, tone)}>
        {name.charAt(0).toUpperCase()}
      </span>
      <span {...stylex.props(styles.name)}>{name}</span>
    </span>
  );
}

const styles = stylex.create({
  section: {
    marginBottom: layout.space6,
  },
  heading: {
    fontSize: 16,
    marginBottom: layout.space3,
  },
  empty: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
    padding: layout.space4,
    textAlign: "center",
  },
  list: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  row: {
    alignItems: "center",
    display: "flex",
    gap: layout.space2,
    paddingBlock: 10,
    paddingInline: layout.space4,
  },
  divider: {
    borderTopColor: colors.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
  },
  party: {
    alignItems: "center",
    display: "flex",
    gap: layout.space2,
    minWidth: 0,
  },
  initial: {
    alignItems: "center",
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: 1,
    display: "flex",
    flexShrink: 0,
    fontSize: 11,
    fontWeight: 700,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  debtor: {
    backgroundColor: `color-mix(in oklab, ${colors.destructive} 12%, transparent)`,
    borderColor: colors.destructive,
  },
  creditor: {
    backgroundColor: `color-mix(in oklab, ${brand.cyan} 18%, transparent)`,
    borderColor: brand.cyanDeep,
  },
  name: {
    fontSize: 13,
    fontWeight: 500,
    overflowWrap: "anywhere",
  },
  arrow: {
    color: brand.textAccent,
    flexShrink: 0,
  },
  amount: {
    fontSize: 14,
    marginInlineStart: "auto",
  },
  srOnly: {
    clipPath: "inset(50%)",
    height: 1,
    overflow: "hidden",
    position: "absolute",
    whiteSpace: "nowrap",
    width: 1,
  },
});
