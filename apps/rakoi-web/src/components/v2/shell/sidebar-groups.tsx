import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useRouterState } from "@tanstack/react-router";
import { Check, ChevronDown, LogIn, Plus, Search } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import type { GroupSummary } from "@rakoi/api-contract";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, Input } from "@rakoi/web-ui";
import { usePinGroup } from "@/hooks/use-pin-group";
import { isSettled } from "@/lib/groups/is-settled";
import { sortWithPinnedFirst } from "@/lib/groups/sort-groups";
import { CreateGroupDialog } from "./create-group-dialog";
import { GroupRow } from "./group-row";
import { JoinGroupDialog } from "./join-group-dialog";

/*
 * Beside a screen the sidebar is as tall as the window: the list takes what is
 * left and scrolls inside it, with the settled groups under it. On a phone both
 * are part of a page or a sheet that already scrolls.
 */
const PHONE = "@media (max-width: 887px)";

const styles = stylex.create({
  heading: {
    alignItems: "center",
    display: "flex",
    paddingBlockEnd: 4,
    paddingBlockStart: 20,
    paddingInlineEnd: 4,
    paddingInlineStart: 12,
  },
  title: {
    color: colors.foreground,
    flex: 1,
    fontFamily: typography.fontSans,
    fontSize: 18,
    fontWeight: 700,
    letterSpacing: "-0.02em",
    lineHeight: 1.4,
    margin: 0,
  },
  iconButton: {
    color: brand.textAccent,
    height: 44,
    width: 44,
  },
  search: {
    flexShrink: 0,
    height: 44,
    marginBlockEnd: 4,
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  // Holds the list, or the message in its place. Reaches into the sidebar's own
  // padding so the scrollbar stays clear of the amounts.
  groups: {
    flexBasis: { default: 160, [PHONE]: "auto" },
    flexGrow: { default: 1, [PHONE]: 0 },
    flexShrink: 0,
    marginInlineEnd: -12,
    overflowY: { default: "auto", [PHONE]: "visible" },
    paddingInlineEnd: 12,
  },
  settled: {
    borderTopColor: colors.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    marginBlockStart: 8,
    paddingBlockStart: 8,
  },
  // Gives up height before the whole sidebar has to scroll, down to one row
  // under its heading.
  settledUnfolded: {
    flexShrink: { default: 1, [PHONE]: 0 },
    minHeight: { default: 119, [PHONE]: "auto" },
  },
  settledHeading: {
    flexShrink: 0,
    margin: 0,
  },
  settledToggle: {
    "--settled-icon-turn": { default: "0deg", '[aria-expanded="true"]': "180deg" },
    alignItems: "center",
    backgroundColor: { default: "transparent", ":hover": colors.secondary },
    borderRadius: 14,
    borderStyle: "none",
    boxSizing: "border-box",
    color: colors.foreground,
    cursor: "pointer",
    display: "flex",
    fontFamily: typography.fontSans,
    fontSize: 15,
    fontWeight: 600,
    gap: 14,
    lineHeight: 1.4,
    minHeight: 48,
    outlineColor: colors.ring,
    outlineOffset: -2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    paddingBlock: 0,
    paddingInline: 12,
    textAlign: "start",
    width: "100%",
  },
  settledIcon: {
    color: brand.winkText,
    display: "flex",
    flexShrink: 0,
    justifyContent: "center",
    width: 40,
  },
  settledLabel: {
    flex: 1,
    minWidth: 0,
  },
  settledCount: {
    color: colors.mutedForeground,
    fontVariantNumeric: "tabular-nums",
    fontWeight: 500,
  },
  settledChevron: {
    color: colors.mutedForeground,
    flexShrink: 0,
    transform: "rotate(var(--settled-icon-turn))",
  },
  settledGroups: {
    marginInlineEnd: -12,
    maxHeight: { default: "28dvh", [PHONE]: "none" },
    minHeight: { default: 0, [PHONE]: "auto" },
    overflowY: { default: "auto", [PHONE]: "visible" },
    paddingInlineEnd: 12,
  },
  message: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
    paddingBlock: 12,
    paddingInline: 12,
  },
  retry: {
    height: 44,
    marginInline: 12,
  },
});

export type SidebarGroupsProps = {
  groups: GroupSummary[];
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
};

export function SidebarGroups({ groups, isPending, isError, onRetry }: SidebarGroupsProps) {
  const t = useTranslations();
  const pinGroup = usePinGroup();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  // Until the person folds or unfolds it, the section follows the open group.
  const [settledChoice, setSettledChoice] = useState<boolean>();
  const settledId = useId();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const searchButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searching) searchInput.current?.focus();
  }, [searching]);

  const closeSearch = () => {
    setSearching(false);
    setQuery("");
    searchButton.current?.focus();
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape") return;
    // Escape closes the search only, not the phone menu around it.
    event.preventDefault();
    event.stopPropagation();
    closeSearch();
  };

  const needle = query.trim().toLowerCase();
  const visible = sortWithPinnedFirst(groups).filter((group) =>
    group.name.toLowerCase().includes(needle),
  );
  // A search looks through every group at once. A pin keeps a settled one at hand.
  const folds = (group: GroupSummary) => !needle && isSettled(group) && !group.pinnedAt;
  const settled = visible.filter(folds);
  const listed = visible.filter((group) => !folds(group));
  const settledOpen =
    settledChoice ?? settled.some((group) => pathname.startsWith(`/groups/${group.id}`));

  // Pinning moves a settled group between the two lists, and its row, which had
  // the focus, is a new one there.
  const settledToggle = useRef<HTMLButtonElement>(null);
  const movedOptions = useRef<HTMLButtonElement>(null);
  const [moving, setMoving] = useState<{ id: string; folded: boolean }>();
  const moved = groups.find((group) => group.id === moving?.id);
  const hasMoved = moving !== undefined && moved !== undefined && folds(moved) !== moving.folded;
  useEffect(() => {
    if (!hasMoved) return;
    (movedOptions.current ?? settledToggle.current)?.focus();
    setMoving(undefined);
  }, [hasMoved]);

  const togglePin = (group: GroupSummary) => {
    // A search shows one list, so there the row stays where it is.
    if (!needle && isSettled(group)) setMoving({ id: group.id, folded: folds(group) });
    pinGroup.mutate(group.id);
  };

  const rows = (shown: GroupSummary[]) =>
    shown.map((group) => (
      <GroupRow
        key={group.id}
        group={group}
        onTogglePin={() => togglePin(group)}
        optionsRef={group.id === moving?.id ? movedOptions : undefined}
      />
    ));

  return (
    <>
      <div {...stylex.props(styles.heading)}>
        <h2 {...stylex.props(styles.title)}>{t("shell.groups")}</h2>
        <Button
          ref={searchButton}
          variant="ghost"
          size="icon"
          aria-label={t("shell.searchGroups")}
          aria-expanded={searching}
          style={styles.iconButton}
          onClick={() => (searching ? closeSearch() : setSearching(true))}
        >
          <Search size={20} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("shell.joinGroup")}
          style={styles.iconButton}
          onClick={() => setJoinOpen(true)}
        >
          <LogIn size={20} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("shell.newGroup")}
          data-testid="create-group-trigger"
          style={styles.iconButton}
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={20} aria-hidden="true" />
        </Button>
      </div>

      {searching && (
        <Input
          ref={searchInput}
          type="search"
          aria-label={t("shell.searchGroups")}
          placeholder={t("shell.searchPlaceholder")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleSearchKeyDown}
          style={styles.search}
        />
      )}

      <div {...stylex.props(styles.groups)}>
        {isPending ? (
          <p role="status" {...stylex.props(styles.message)}>
            {t("shell.loadingGroups")}
          </p>
        ) : isError ? (
          <div role="alert">
            <p {...stylex.props(styles.message)}>{t("shell.groupsFailed")}</p>
            <Button variant="outline" style={styles.retry} onClick={onRetry}>
              {t("shell.retry")}
            </Button>
          </div>
        ) : listed.length === 0 ? (
          <p {...stylex.props(styles.message)}>
            {needle
              ? t("shell.noMatches")
              : settled.length > 0
                ? t("shell.allSettled")
                : t("shell.noGroups")}
          </p>
        ) : (
          <ul aria-label={t("shell.groups")} {...stylex.props(styles.list)}>
            {rows(listed)}
          </ul>
        )}
      </div>

      {!isPending && !isError && settled.length > 0 && (
        <div {...stylex.props(styles.settled, settledOpen && styles.settledUnfolded)}>
          <h2 {...stylex.props(styles.settledHeading)}>
            <button
              ref={settledToggle}
              type="button"
              aria-expanded={settledOpen}
              aria-controls={settledId}
              onClick={() => setSettledChoice(!settledOpen)}
              {...stylex.props(styles.settledToggle)}
            >
              <span aria-hidden="true" {...stylex.props(styles.settledIcon)}>
                <Check size={22} />
              </span>
              <span {...stylex.props(styles.settledLabel)}>{t("shell.settledGroups")}</span>{" "}
              <span {...stylex.props(styles.settledCount)}>{settled.length}</span>
              <ChevronDown size={18} aria-hidden="true" {...stylex.props(styles.settledChevron)} />
            </button>
          </h2>
          <div id={settledId} hidden={!settledOpen} {...stylex.props(styles.settledGroups)}>
            {settledOpen && (
              <ul aria-label={t("shell.settledGroups")} {...stylex.props(styles.list)}>
                {rows(settled)}
              </ul>
            )}
          </div>
        </div>
      )}

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
      <JoinGroupDialog open={joinOpen} onOpenChange={setJoinOpen} />
    </>
  );
}
