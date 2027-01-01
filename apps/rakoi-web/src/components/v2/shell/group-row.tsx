import { Fragment, useState, type RefObject } from "react";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { Ellipsis, Pin, PinOff } from "lucide-react";
import { CURRENCIES } from "@rakoi/domain/constants";
import { useTranslations } from "@rakoi/i18n";
import type { GroupSummary } from "@rakoi/api-contract";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@rakoi/web-ui";
import { isSettled } from "@/lib/groups/is-settled";
import { InitialsAvatar } from "../primitives/initials-avatar";
import { visuallyHidden } from "../primitives/visually-hidden";
import { formatShellMoney } from "./money";

/*
 * The options button takes no room until the row is hovered or focused, so the
 * amount sits at the edge as on the board. Touch screens and phones have no
 * hover, so there it always shows.
 */
const styles = stylex.create({
  root: {
    position: "relative",
  },
  link: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": colors.secondary,
      '[aria-current="page"]': colors.primary,
    },
    borderRadius: 14,
    boxSizing: "border-box",
    color: colors.foreground,
    display: "flex",
    gap: 14,
    minHeight: 62,
    outlineColor: colors.ring,
    outlineOffset: -2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    paddingBlock: 8,
    paddingInlineStart: 12,
    paddingInlineEnd: {
      default: 12,
      [stylex.when.ancestor(":hover")]: 52,
      [stylex.when.ancestor(":focus-within")]: 52,
      "@media (hover: none)": 52,
      "@media (max-width: 887px)": 52,
    },
    textDecorationLine: "none",
  },
  linkWithMenuOpen: {
    paddingInlineEnd: 52,
  },
  name: {
    alignItems: "center",
    display: "flex",
    flex: 1,
    fontSize: 15,
    fontWeight: 500,
    gap: 6,
    minWidth: 0,
  },
  /*
   * One line beside a pointer, so the options button showing on hover does not
   * re-wrap the name. Phones and touch screens keep the button visible, so there
   * the name wraps and stays whole.
   */
  nameText: {
    minWidth: 0,
    overflow: "hidden",
    overflowWrap: "anywhere",
    textOverflow: "ellipsis",
    whiteSpace: {
      default: "nowrap",
      "@media (hover: none)": "normal",
      "@media (max-width: 887px)": "normal",
    },
  },
  pin: {
    color: colors.mutedForeground,
    display: "inline-flex",
    flexShrink: 0,
  },
  balance: {
    alignItems: "flex-end",
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
  },
  // Keeps "you owe" and "you're owed" apart when a row holds both.
  blocks: {
    gap: 6,
  },
  amount: {
    fontSize: 15,
    fontVariantNumeric: "tabular-nums",
    fontWeight: 600,
    whiteSpace: "nowrap",
  },
  caption: {
    color: colors.mutedForeground,
    fontSize: 13,
  },
  settled: {
    color: brand.winkText,
    fontSize: 13,
    fontWeight: 600,
  },
  options: {
    alignItems: "center",
    backgroundColor: { default: "transparent", ":hover": brand.surfaceHover },
    borderRadius: 12,
    borderStyle: "none",
    color: colors.foreground,
    cursor: "pointer",
    display: "inline-flex",
    height: 44,
    justifyContent: "center",
    insetInlineEnd: 4,
    opacity: {
      default: 0,
      [stylex.when.ancestor(":hover")]: 1,
      [stylex.when.ancestor(":focus-within")]: 1,
      "@media (hover: none)": 1,
      "@media (max-width: 887px)": 1,
    },
    outlineColor: colors.ring,
    outlineOffset: -2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    padding: 0,
    position: "absolute",
    top: "calc(50% - 22px)",
    width: 44,
  },
  optionsOpen: {
    opacity: 1,
  },
  menu: {
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    minWidth: 180,
  },
  item: {
    minHeight: 44,
  },
});

type CurrencyBalance = GroupSummary["userBalancesByCurrency"][number];

/**
 * The balances under the word that applies to them, soles first. Each currency
 * keeps its own figure: they are never added or netted against each other.
 */
function byDirection(balances: readonly CurrencyBalance[]) {
  const solesFirst = [...balances].sort(
    (a, b) =>
      Number(b.currency === CURRENCIES.PEN) - Number(a.currency === CURRENCIES.PEN) ||
      a.currency.localeCompare(b.currency),
  );
  const blocks: { direction: "owed" | "owe"; balances: CurrencyBalance[] }[] = [];
  for (const balance of solesFirst) {
    const direction = balance.amountMinor > 0 ? "owed" : "owe";
    const block = blocks.find((candidate) => candidate.direction === direction);
    if (block) block.balances.push(balance);
    else blocks.push({ direction, balances: [balance] });
  }
  return blocks;
}

export type GroupRowProps = {
  group: GroupSummary;
  onTogglePin: (groupId: string) => void;
  optionsRef?: RefObject<HTMLButtonElement | null>;
};

export function GroupRow({ group, onTogglePin, optionsRef }: GroupRowProps) {
  const t = useTranslations();
  const [menuOpen, setMenuOpen] = useState(false);
  const blocks = byDirection(group.userBalancesByCurrency);
  const pinned = Boolean(group.pinnedAt);

  return (
    <li {...stylex.props(styles.root, stylex.defaultMarker())}>
      <Link
        to="/groups/$groupId"
        params={{ groupId: group.id }}
        {...stylex.props(styles.link, menuOpen && styles.linkWithMenuOpen)}
      >
        <InitialsAvatar name={group.name} />
        <span {...stylex.props(styles.name)}>
          <span title={group.name} {...stylex.props(styles.nameText)}>
            {group.name}
          </span>
          {pinned && (
            <span role="img" aria-label={t("shell.pinned")} {...stylex.props(styles.pin)}>
              <Pin size={13} aria-hidden="true" />
            </span>
          )}
        </span>
        {isSettled(group) ? (
          <span {...stylex.props(styles.settled)}>{t("shell.settled")}</span>
        ) : (
          <span {...stylex.props(styles.balance, styles.blocks)}>
            {blocks.map((block, index) => (
              <span key={block.direction} {...stylex.props(styles.balance)}>
                {index > 0 && <span {...stylex.props(visuallyHidden.root)}> </span>}
                {block.balances.map(({ currency, amountMinor }, line) => (
                  <Fragment key={currency}>
                    {line > 0 && <span {...stylex.props(visuallyHidden.root)}> </span>}
                    <span {...stylex.props(styles.amount)}>
                      {formatShellMoney(Math.abs(amountMinor), currency)}
                    </span>
                  </Fragment>
                ))}
                {/* Read by screen readers as two words, not one run with the figure. */}
                <span {...stylex.props(visuallyHidden.root)}> </span>
                <span {...stylex.props(styles.caption)}>
                  {block.direction === "owed" ? t("shell.owed") : t("shell.owe")}
                </span>
              </span>
            ))}
          </span>
        )}
      </Link>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          ref={optionsRef}
          aria-label={t("shell.groupOptions", { name: group.name })}
          {...stylex.props(styles.options, menuOpen && styles.optionsOpen)}
        >
          <Ellipsis size={18} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" style={styles.menu}>
          <DropdownMenuItem style={styles.item} onClick={() => onTogglePin(group.id)}>
            {pinned ? (
              <PinOff size={16} aria-hidden="true" />
            ) : (
              <Pin size={16} aria-hidden="true" />
            )}
            {pinned ? t("shell.unpin") : t("shell.pin")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
