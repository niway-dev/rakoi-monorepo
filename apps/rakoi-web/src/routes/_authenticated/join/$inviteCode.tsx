import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as stylex from "@stylexjs/stylex";
import {
  Avatar,
  AvatarFallback,
  Button,
  Card,
  CardContent,
  Skeleton,
  toast,
} from "@rakoi/web-ui/v2";
import { colors, layout, radius, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { Users, ArrowRight } from "lucide-react";
import { groupKeys } from "@/hooks/use-groups";
import { api } from "@/lib/api-client";
import { captureException, track } from "@/lib/analytics";
import { useTranslations } from "@rakoi/i18n";

const joinPreviewQueryOptions = (inviteCode: string) =>
  queryOptions({
    queryKey: ["join-preview", inviteCode],
    queryFn: () => api.groups.getGroupByInviteCode({ code: inviteCode }),
  });

export const Route = createFileRoute("/_authenticated/join/$inviteCode")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(joinPreviewQueryOptions(params.inviteCode)),
  component: JoinPage,
});

type ConfirmTarget =
  | { kind: "claim"; memberId: string; displayName: string }
  | { kind: "self" }
  | null;

export function JoinPage() {
  const t = useTranslations("join");
  const tCommon = useTranslations("common");
  const { inviteCode } = Route.useParams();
  const { data: response, isPending } = useQuery(joinPreviewQueryOptions(inviteCode));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<ConfirmTarget>(null);

  const joinMutation = useMutation({
    mutationFn: async (input: { inviteCode: string; claimMemberId?: string }) => {
      const result = await api.groups.joinGroup(input);
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
    onError: (error) => {
      captureException(error, { source: "join_group" });
      toast.error(t("joinFailed"));
    },
  });

  const preview = response?.data;

  useEffect(() => {
    if (preview) {
      track("invite_link_viewed", {
        membershipStatus: preview.userMembershipStatus,
        offlineCount: preview.offlineMembers.length,
      });
    }
  }, [preview]);

  if (isPending) {
    return (
      <div data-ui="v2" aria-busy="true" {...stylex.props(styles.page)}>
        <Skeleton style={styles.skeleton} />
      </div>
    );
  }

  if (!preview) {
    return (
      <div data-ui="v2" {...stylex.props(styles.page)}>
        <Card>
          <CardContent style={styles.content}>
            <p aria-hidden="true" {...stylex.props(styles.emoji)}>
              🔗
            </p>
            <h1 {...stylex.props(text.title, styles.title)}>{t("invalidLink")}</h1>
            <p {...stylex.props(styles.muted)}>{t("invalidLinkDesc")}</p>
            <Button variant="outline" nativeButton={false} render={<Link to="/groups" />}>
              {t("goToGroups")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { group, userMembershipStatus, offlineMembers } = preview;

  const finishJoin = (groupId: string) => {
    track("group_joined_via_link");
    navigate({ to: "/groups/$groupId", params: { groupId } });
  };

  const submitClaim = (memberId: string) => {
    joinMutation.mutate(
      { inviteCode, claimMemberId: memberId },
      { onSuccess: (data) => data?.groupId && finishJoin(data.groupId) },
    );
  };

  const submitSelfAdd = () => {
    joinMutation.mutate(
      { inviteCode },
      { onSuccess: (data) => data?.groupId && finishJoin(data.groupId) },
    );
  };

  const memberLabel = group.memberCount === 1 ? t("member") : t("members");

  return (
    <div data-ui="v2" {...stylex.props(styles.page)}>
      <Card>
        <CardContent style={styles.content}>
          <p aria-hidden="true" {...stylex.props(styles.emoji)}>
            👥
          </p>
          <h1 {...stylex.props(text.title, styles.title)}>{group.name}</h1>
          {group.description && <p {...stylex.props(styles.muted)}>{group.description}</p>}
          <p {...stylex.props(styles.muted, styles.members)}>
            <Users size={16} aria-hidden="true" />
            <span>
              {group.memberCount} {memberLabel}
            </span>
          </p>

          {userMembershipStatus === "active" && (
            <div {...stylex.props(styles.stack)}>
              <p {...stylex.props(styles.muted)}>{t("alreadyMember")}</p>
              <Button
                nativeButton={false}
                render={<Link to="/groups/$groupId" params={{ groupId: group.id }} />}
              >
                {t("goToGroup")} <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </div>
          )}

          {userMembershipStatus === "left" && (
            <div {...stylex.props(styles.stack)}>
              <p {...stylex.props(styles.muted)}>{t("welcomeBack")}</p>
              <Button onClick={submitSelfAdd} disabled={joinMutation.isPending}>
                {joinMutation.isPending ? t("rejoining") : t("rejoin")}
              </Button>
            </div>
          )}

          {userMembershipStatus === "none" && offlineMembers.length === 0 && (
            <Button onClick={submitSelfAdd} disabled={joinMutation.isPending}>
              {joinMutation.isPending ? t("joining") : t("join")}
            </Button>
          )}

          {userMembershipStatus === "none" && offlineMembers.length > 0 && !confirm && (
            <div {...stylex.props(styles.stack)}>
              <p {...stylex.props(styles.muted)}>{t("whoAreYou", { name: group.name })}</p>
              <ul {...stylex.props(styles.memberList)}>
                {offlineMembers.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirm({ kind: "claim", memberId: m.id, displayName: m.displayName })
                      }
                      {...stylex.props(styles.memberButton)}
                    >
                      <Avatar size="sm" aria-hidden="true">
                        <AvatarFallback>{m.displayName.charAt(0).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      {m.displayName}
                    </button>
                  </li>
                ))}
              </ul>
              <Button
                variant="link"
                onClick={() => setConfirm({ kind: "self" })}
                style={styles.notInList}
              >
                {t("notInList")}
              </Button>
            </div>
          )}

          {confirm && (
            <div {...stylex.props(styles.stack)}>
              <p {...stylex.props(styles.question)}>
                {confirm.kind === "claim"
                  ? t("confirmClaim", { name: confirm.displayName })
                  : t("confirmSelf", { name: group.name })}
              </p>
              <div {...stylex.props(styles.row)}>
                <Button
                  variant="outline"
                  style={styles.grow}
                  onClick={() => setConfirm(null)}
                  disabled={joinMutation.isPending}
                >
                  {tCommon("cancel")}
                </Button>
                <Button
                  style={styles.grow}
                  onClick={() =>
                    confirm.kind === "claim" ? submitClaim(confirm.memberId) : submitSelfAdd()
                  }
                  disabled={joinMutation.isPending}
                >
                  {!joinMutation.isPending
                    ? t("confirm")
                    : confirm.kind === "claim"
                      ? t("confirming")
                      : t("joining")}
                </Button>
              </div>
            </div>
          )}

          {joinMutation.isError && (
            <p role="alert" {...stylex.props(styles.error)}>
              {t("joinFailed")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const styles = stylex.create({
  page: {
    boxSizing: "border-box",
    marginInline: "auto",
    maxWidth: 448,
    paddingBlock: 64,
    paddingInline: layout.space4,
    width: "100%",
  },
  skeleton: {
    height: 256,
  },
  content: {
    alignItems: "stretch",
    display: "flex",
    flexDirection: "column",
    gap: layout.space4,
    padding: layout.space8,
    textAlign: "center",
  },
  emoji: {
    fontSize: 36,
    lineHeight: 1.2,
    margin: 0,
  },
  title: {
    fontSize: 24,
    overflowWrap: "anywhere",
  },
  muted: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
  },
  members: {
    alignItems: "center",
    display: "flex",
    gap: layout.space2,
    justifyContent: "center",
  },
  stack: {
    display: "flex",
    flexDirection: "column",
    gap: layout.space3,
  },
  memberList: {
    display: "flex",
    flexDirection: "column",
    gap: layout.space2,
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  memberButton: {
    alignItems: "center",
    backgroundColor: { default: "transparent", ":hover": brand.surfaceHover },
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    color: colors.foreground,
    cursor: "pointer",
    display: "flex",
    fontFamily: typography.fontSans,
    fontSize: 14,
    fontWeight: 500,
    gap: layout.space3,
    minHeight: 48,
    paddingInline: layout.space3,
    textAlign: "start",
    width: "100%",
  },
  notInList: {
    color: colors.mutedForeground,
    minHeight: 44,
    textDecorationLine: "underline",
  },
  question: {
    fontSize: 14,
    margin: 0,
    textAlign: "start",
  },
  row: {
    display: "flex",
    gap: layout.space2,
  },
  grow: {
    flexGrow: 1,
  },
  error: {
    color: colors.destructive,
    fontSize: 13,
    margin: 0,
  },
});
