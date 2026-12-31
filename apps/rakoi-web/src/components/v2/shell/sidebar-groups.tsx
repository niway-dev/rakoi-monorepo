import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { LogIn, Plus, Search } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import type { GroupSummary } from "@rakoi/api-contract";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, Input } from "@rakoi/web-ui/v2";
import { usePinGroup } from "@/hooks/use-pin-group";
import { sortWithPinnedFirst } from "@/lib/groups/groups-badge-filters";
import { CreateGroupDialog } from "./create-group-dialog";
import { GroupRow } from "./group-row";
import { JoinGroupDialog } from "./join-group-dialog";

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
      ) : visible.length === 0 ? (
        <p {...stylex.props(styles.message)}>
          {needle ? t("shell.noMatches") : t("shell.noGroups")}
        </p>
      ) : (
        <ul aria-label={t("shell.groups")} {...stylex.props(styles.list)}>
          {visible.map((group) => (
            <GroupRow key={group.id} group={group} onTogglePin={(id) => pinGroup.mutate(id)} />
          ))}
        </ul>
      )}

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
      <JoinGroupDialog open={joinOpen} onOpenChange={setJoinOpen} />
    </>
  );
}
