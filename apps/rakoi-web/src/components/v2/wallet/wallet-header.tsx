import * as stylex from "@stylexjs/stylex";
import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { useAddSheet } from "../add/use-add-sheet";
import { SegmentedControl } from "../primitives/segmented-control";
import { FIRST_MONTH, LAST_MONTH, monthTitle, shiftMonth } from "./month-model";

/** The width under which the shell hides its sidebar, and with it its Add button. */
const PHONE = "@media (max-width: 887px)";
/** The header's own width under which the controls go below the title. */
const STACKED = "@container (max-width: 808px)";

const styles = stylex.create({
  header: {
    containerType: "inline-size",
  },
  root: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    fontFamily: typography.fontSans,
    gap: "12px 16px",
    justifyContent: "space-between",
    lineHeight: 1.4,
    paddingBlockEnd: 20,
  },
  heading: {
    flexBasis: 280,
    flexGrow: 1,
    minWidth: 0,
  },
  title: {
    color: colors.foreground,
    fontSize: 34,
  },
  subtitle: {
    color: colors.mutedForeground,
    margin: 0,
    paddingBlockStart: 4,
  },
  // The same width on both tabs, with the month's stepper or without, so the
  // tabs do not move from one to the other. 476 is the stepper (232), the gap
  // and the tabs (232) on one line, and leaves the Spanish subtitle one line at
  // 1280.
  controls: {
    alignItems: "center",
    display: "flex",
    flexBasis: { default: 476, [STACKED]: "100%" },
    flexShrink: { default: 0, [STACKED]: 1 },
    flexWrap: { default: "nowrap", [STACKED]: "wrap" },
    gap: 12,
    justifyContent: { default: "flex-end", [STACKED]: "flex-start" },
  },
  // Stacked, the tabs come first: the stepper exists on one tab only.
  tabs: {
    order: { default: 0, [STACKED]: -2 },
  },
  month: {
    alignItems: "center",
    color: colors.foreground,
    display: "flex",
    gap: 4,
  },
  monthName: {
    fontSize: 16,
    fontWeight: 600,
    margin: 0,
    minWidth: 136,
    textAlign: "center",
  },
  step: {
    height: 44,
    width: 44,
  },
  add: {
    fontWeight: 600,
    gap: 8,
    height: 44,
  },
  phoneOnly: {
    display: { default: "none", [PHONE]: "inline-flex" },
    marginInlineStart: { default: 0, [STACKED]: "auto" },
    order: { default: 0, [STACKED]: -1 },
  },
});

export type WalletTab = "month" | "recurring";

export function WalletHeader({
  tab,
  month,
  onMonthChange,
}: {
  tab: WalletTab;
  /** The month on screen, on the tab that has one. */
  month?: string;
  onMonthChange?: (month: string) => void;
}) {
  const t = useTranslations("walletMonth");
  const { locale } = useLocale();
  const navigate = useNavigate();
  const addSheet = useAddSheet();

  return (
    <header {...stylex.props(styles.header)}>
      <div {...stylex.props(styles.root)}>
        <div {...stylex.props(styles.heading)}>
          <h1 {...stylex.props(text.title, styles.title)}>{t("title")}</h1>
          <p {...stylex.props(styles.subtitle)}>{t("subtitle")}</p>
        </div>
        <div {...stylex.props(styles.controls)}>
          {month && onMonthChange && (
            <div {...stylex.props(styles.month)}>
              <Button
                variant="ghost"
                style={styles.step}
                aria-label={t("prevMonth")}
                data-testid="month-prev"
                disabled={month <= FIRST_MONTH}
                onClick={() => onMonthChange(shiftMonth(month, -1))}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </Button>
              <p aria-live="polite" data-testid="month-label" {...stylex.props(styles.monthName)}>
                {monthTitle(month, locale)}
              </p>
              <Button
                variant="ghost"
                style={styles.step}
                aria-label={t("nextMonth")}
                data-testid="month-next"
                disabled={month >= LAST_MONTH}
                onClick={() => onMonthChange(shiftMonth(month, 1))}
              >
                <ChevronRight size={20} aria-hidden="true" />
              </Button>
            </div>
          )}
          <div {...stylex.props(styles.tabs)}>
            <SegmentedControl
              label={t("tabsLabel")}
              value={tab}
              onValueChange={(next) =>
                void navigate({
                  to: "/wallet",
                  search: (next === "recurring" ? { tab: next } : {}) as never,
                })
              }
              options={[
                { value: "month", label: t("tabMonth"), testId: "wallet-tab-month" },
                { value: "recurring", label: t("tabBills"), testId: "wallet-tab-bills" },
              ]}
            />
          </div>
          {tab === "month" && (
            <Button
              variant="default"
              style={[styles.add, styles.phoneOnly]}
              aria-haspopup="dialog"
              data-testid="add-entry-fab"
              onClick={addSheet.show}
            >
              <Plus size={18} aria-hidden="true" />
              {t("add")}
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
