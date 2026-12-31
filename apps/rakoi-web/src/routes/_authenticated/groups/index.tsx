import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { CreateGroupDialog } from "@/components/v2/shell/create-group-dialog";
import { JoinGroupDialog } from "@/components/v2/shell/join-group-dialog";
import { useGroups } from "@/hooks/use-groups";

export const Route = createFileRoute("/_authenticated/groups/")({
  component: GroupsIndex,
});

const styles = stylex.create({
  root: {
    alignItems: "center",
    boxSizing: "border-box",
    color: colors.foreground,
    display: "flex",
    flexDirection: "column",
    fontFamily: typography.fontSans,
    gap: 12,
    justifyContent: "center",
    lineHeight: 1.4,
    minHeight: "100dvh",
    padding: 32,
    textAlign: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: 700,
    letterSpacing: "-0.03em",
    margin: 0,
  },
  description: {
    color: colors.mutedForeground,
    fontSize: 15,
    margin: 0,
    maxWidth: 360,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
    marginBlockStart: 8,
  },
  button: {
    height: 44,
  },
});

/**
 * The home screen. The groups are in the sidebar, so this only says what to do
 * next. It stays put rather than opening the first group: deleting a group
 * returns here, and a redirect would break the Back button.
 */
export function GroupsIndex() {
  const t = useTranslations();
  const { data, isPending, isError } = useGroups();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  if (isPending) return null;

  if (isError || data?.error) {
    return (
      <div role="alert" {...stylex.props(styles.root)}>
        <p {...stylex.props(styles.description)}>{t("shell.groupsFailed")}</p>
      </div>
    );
  }

  const hasGroups = (data?.data ?? []).some((group) => !group.archivedAt);

  return (
    <div {...stylex.props(styles.root)}>
      <h1 {...stylex.props(styles.title)}>
        {hasGroups ? t("shell.pickTitle") : t("shell.emptyTitle")}
      </h1>
      <p {...stylex.props(styles.description)}>
        {hasGroups ? t("shell.pickDescription") : t("shell.emptyDescription")}
      </p>
      {!hasGroups && (
        <div {...stylex.props(styles.actions)}>
          <Button style={styles.button} onClick={() => setCreateOpen(true)}>
            {t("shell.newGroup")}
          </Button>
          <Button variant="outline" style={styles.button} onClick={() => setJoinOpen(true)}>
            {t("shell.joinGroup")}
          </Button>
        </div>
      )}
      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
      <JoinGroupDialog open={joinOpen} onOpenChange={setJoinOpen} />
    </div>
  );
}
