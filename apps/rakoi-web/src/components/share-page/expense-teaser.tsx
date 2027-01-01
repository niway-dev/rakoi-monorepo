import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { Lock, LogIn, UserPlus } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { Button, Card } from "@rakoi/web-ui/v2";
import { colors, layout, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { getMemberColor } from "@/lib/member-color";
import { fakeAmount } from "@/lib/fake-amount";
import { formatAmount } from "@/lib/format";

interface TeaserMember {
  member_id: string;
  display_name: string;
}

interface ExpenseBreakdownTeaserProps {
  members: TeaserMember[];
  currency: string;
  redirectPath: string;
}

const FAKE_ROW_COUNT = 5;
const FAKE_LABELS = ["Cena grupal", "Transporte", "Alojamiento", "Bebidas", "Snacks"];

function isCellBlank(memberId: string, row: number): boolean {
  let h = 5381;
  const s = memberId + "blank" + row;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return Math.abs(h) % 10 < 3;
}

function isPayerCell(memberId: string, row: number, members: TeaserMember[]): boolean {
  let h = 5381;
  const s = "payer" + row;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  const payerIndex = Math.abs(h) % members.length;
  return members[payerIndex]?.member_id === memberId;
}

export function ExpenseBreakdownTeaser({
  members,
  currency,
  redirectPath,
}: ExpenseBreakdownTeaserProps) {
  const t = useTranslations("publicPages");
  const columns = `minmax(140px, 1fr) repeat(${members.length}, minmax(64px, 1fr)) minmax(70px, auto)`;

  return (
    <section {...stylex.props(styles.section)}>
      <h2 {...stylex.props(text.title, styles.heading)}>
        {t("breakdownTitle")}
        <Lock size={14} aria-hidden="true" {...stylex.props(styles.muted)} />
      </h2>

      <Card style={styles.card}>
        {/* Made-up figures, blurred under the overlay and hidden from assistive technology. */}
        <div aria-hidden="true" {...stylex.props(styles.scroller)}>
          <div {...stylex.props(styles.grid(columns))}>
            <div {...stylex.props(styles.cell, styles.corner)}>{t("breakdownCorner")}</div>
            {members.map((m) => (
              <div
                key={m.member_id}
                {...stylex.props(
                  styles.cell,
                  styles.member,
                  styles.ink(getMemberColor(m.member_id).hex),
                )}
              >
                {m.display_name.charAt(0).toUpperCase()}
              </div>
            ))}
            <div {...stylex.props(styles.cell, styles.total)}>{t("breakdownTotal")}</div>

            {Array.from({ length: FAKE_ROW_COUNT }, (_, row) => (
              <FakeExpenseRow
                key={row}
                row={row}
                label={FAKE_LABELS[row] ?? `Expense ${row + 1}`}
                members={members}
                currency={currency}
                blankLabel={t("breakdownBlank")}
              />
            ))}
          </div>
        </div>

        <div {...stylex.props(styles.overlay)}>
          <Lock size={24} aria-hidden="true" {...stylex.props(styles.muted)} />
          <div>
            <p {...stylex.props(styles.lockedTitle)}>{t("breakdownLockedTitle")}</p>
            <p {...stylex.props(styles.lockedDesc)}>{t("breakdownLockedDesc")}</p>
          </div>
          <div {...stylex.props(styles.actions)}>
            <Button
              nativeButton={false}
              render={<Link to="/auth/signup" search={{ redirect: redirectPath }} />}
              style={styles.action}
            >
              <UserPlus size={16} aria-hidden="true" />
              {t("signUpFree")}
            </Button>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link to="/auth/login" search={{ redirect: redirectPath }} />}
              style={styles.action}
            >
              <LogIn size={16} aria-hidden="true" />
              {t("logIn")}
            </Button>
          </div>
        </div>
      </Card>
    </section>
  );
}

function FakeExpenseRow({
  row,
  label,
  members,
  currency,
  blankLabel,
}: {
  row: number;
  label: string;
  members: TeaserMember[];
  currency: string;
  blankLabel: string;
}) {
  let rowTotal = 0;
  const cells = members.map((m) => {
    const blank = isCellBlank(m.member_id, row);
    const payer = isPayerCell(m.member_id, row, members);
    const amount = blank ? 0 : fakeAmount(m.member_id, row);
    if (!blank) rowTotal += amount;
    return { memberId: m.member_id, blank, payer, amount };
  });

  return (
    <>
      <div data-testid="fake-expense-row" {...stylex.props(styles.cell, styles.label)}>
        {label}
      </div>
      {cells.map((cell) => (
        <div
          key={cell.memberId}
          {...stylex.props(
            styles.cell,
            styles.figure,
            cell.blank && styles.muted,
            !cell.blank && cell.payer && styles.ink(getMemberColor(cell.memberId).hex),
          )}
        >
          {cell.blank ? blankLabel : formatAmount(cell.amount, currency)}
        </div>
      ))}
      <div {...stylex.props(styles.cell, styles.figure, styles.total)}>
        {formatAmount(rowTotal, currency)}
      </div>
    </>
  );
}

const styles = stylex.create({
  section: {
    marginBottom: layout.space6,
  },
  heading: {
    alignItems: "center",
    display: "flex",
    fontSize: 16,
    gap: layout.space2,
    marginBottom: layout.space3,
  },
  muted: {
    color: colors.mutedForeground,
  },
  card: {
    // The overlay is taken out of the flow, so the card keeps room for it.
    minHeight: 300,
    overflow: "hidden",
    paddingBlock: 0,
    position: "relative",
  },
  scroller: {
    overflow: "hidden",
  },
  grid: (columns: string) => ({
    display: "grid",
    fontSize: 12,
    gridTemplateColumns: columns,
  }),
  cell: {
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    borderInlineStartColor: colors.border,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: 1,
    paddingBlock: layout.space3,
    paddingInline: layout.space2,
  },
  corner: {
    color: colors.mutedForeground,
    fontSize: 10,
    textTransform: "uppercase",
  },
  member: {
    fontWeight: 700,
    textAlign: "center",
  },
  ink: (hex: string) => ({
    backgroundColor: `color-mix(in oklab, ${hex} 18%, transparent)`,
    color: hex,
    fontWeight: 700,
  }),
  label: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  figure: {
    fontFamily: typography.fontMono,
    fontSize: 11,
    textAlign: "end",
  },
  total: {
    textAlign: "end",
  },
  overlay: {
    alignItems: "center",
    backdropFilter: "blur(4px)",
    backgroundColor: `color-mix(in oklab, ${colors.card} 82%, transparent)`,
    display: "flex",
    flexDirection: "column",
    gap: layout.space4,
    inset: 0,
    justifyContent: "center",
    padding: layout.space6,
    position: "absolute",
    textAlign: "center",
  },
  lockedTitle: {
    fontSize: 14,
    fontWeight: 700,
    margin: 0,
    marginBottom: layout.space1,
  },
  lockedDesc: {
    color: colors.mutedForeground,
    fontSize: 13,
    lineHeight: 1.5,
    margin: 0,
    maxWidth: 320,
  },
  actions: {
    display: "flex",
    flexDirection: { default: "column", "@media (min-width: 640px)": "row" },
    gap: layout.space2,
    maxWidth: 320,
    width: "100%",
  },
  action: {
    flexGrow: 1,
  },
});
