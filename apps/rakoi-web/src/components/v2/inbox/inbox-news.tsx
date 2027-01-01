import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, Skeleton, toast } from "@rakoi/web-ui/v2";
import { captureException } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { LoadFailure } from "../group/load-failure";
import { SectionHeader } from "../primitives/section-header";
import { formatShellMoney } from "../shell/money";
import { useDays } from "../wallet/use-days";
import type { InboxGroup } from "./inbox-model";
import { parseNews, type NewsItem } from "./news";
import { relativeTime } from "./relative-time";

const SHOWN = 5;

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  list: {
    margin: 0,
    padding: 0,
  },
  item: {
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    listStyle: "none",
  },
  entry: {
    color: colors.foreground,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    minHeight: 68,
    overflowWrap: "anywhere",
    paddingBlock: 10,
    textDecoration: "none",
  },
  link: {
    textDecoration: { default: "none", ":hover": "underline" },
    outlineColor: colors.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
  },
  detail: {
    color: colors.mutedForeground,
    fontSize: 14,
    fontVariantNumeric: "tabular-nums",
  },
  note: {
    color: colors.mutedForeground,
    margin: 0,
  },
  more: {
    alignSelf: "flex-start",
    height: 44,
    paddingInline: 0,
  },
  loading: {
    height: 200,
    width: "100%",
  },
});

const notificationsQueryOptions = () =>
  queryOptions({
    queryKey: ["notifications"],
    queryFn: () => api.notifications.getNotifications({ limit: 50, offset: 0 }),
    meta: { reportsOwnErrors: true },
  });

const sentence = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** What others did, in words. Seeing it marks it as read. */
export function InboxNews({ groups }: { groups: InboxGroup[] }) {
  const t = useTranslations("inbox");
  const queryClient = useQueryClient();
  const query = useQuery(notificationsQueryOptions());
  // The Friends sheet opens over the screen: nothing under it has been seen.
  const covered = useSearch({ strict: false, select: (search) => search.friends !== undefined });
  const [expanded, setExpanded] = useState(false);
  const rows = query.data?.data ?? [];
  const failed = query.isError || !!query.data?.error || (!query.data && query.isFetched);

  const markRead = useMutation({
    mutationFn: async () => {
      const result = await api.notifications.markAllAsRead({});
      if (result.error) throw new Error(result.error.message);
    },
    // So a later visit, which starts from the cache, does not send it again.
    onSuccess: () =>
      queryClient.setQueryData(notificationsQueryOptions().queryKey, (old) =>
        old?.data ? { ...old, data: old.data.map((row) => ({ ...row, isRead: true })) } : old,
      ),
    onError: (error: Error) => {
      captureException(error, { source: "mark_all_notifications_read" });
      toast.error(t("markReadFailed"));
    },
  });
  const unread = rows.some((row) => !row.isRead);
  // Once a visit: a failure is said, and the next visit tries again.
  const marked = useRef(false);
  const { mutate } = markRead;
  useEffect(() => {
    if (!unread || covered || marked.current) return;
    marked.current = true;
    mutate();
  }, [unread, covered, mutate]);

  const items = parseNews(rows, groups);
  const shown = expanded ? items : items.slice(0, SHOWN);

  return (
    <section aria-label={t("news")} {...stylex.props(styles.root)}>
      <SectionHeader title={t("news")} />
      {failed && <LoadFailure message={t("newsFailed")} onRetry={() => void query.refetch()} />}
      {!query.isFetched ? (
        <Skeleton style={styles.loading} />
      ) : items.length === 0 ? (
        !failed && <p {...stylex.props(styles.note)}>{t("noNews")}</p>
      ) : (
        <ul {...stylex.props(styles.list)}>
          {shown.map((item) => (
            <li key={item.id} {...stylex.props(styles.item)}>
              <Entry item={item} />
            </li>
          ))}
        </ul>
      )}
      {items.length > SHOWN && (
        <Button
          variant="link"
          style={styles.more}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? t("seeLess") : t("seeMore", { n: String(items.length - SHOWN) })}
        </Button>
      )}
    </section>
  );
}

function useWords(item: NewsItem): { title: string; detail: string | null } {
  const t = useTranslations("inbox");

  switch (item.kind) {
    case "expenseAdded":
      return {
        title: t("newsExpense", { name: item.name, description: item.description }),
        detail: t("newsShare", { amount: formatShellMoney(item.shareMinor, item.currency) }),
      };
    case "memberJoined":
      return { title: t("newsJoined", { name: item.name, group: item.groupName }), detail: null };
    case "paymentConfirmed":
    case "paymentDisputed":
      return {
        title: t(item.kind === "paymentConfirmed" ? "newsConfirmed" : "newsDisputed", {
          name: item.name,
          amount: formatShellMoney(item.amountMinor, item.currency),
        }),
        detail: item.groupName,
      };
    case "reminder":
      return {
        title: t("newsReminder", { name: item.name, amount: item.amount }),
        detail: item.groupName,
      };
    case "friendAccepted":
      return { title: t("newsFriend", { name: item.name }), detail: null };
    case "plain":
      return { title: item.title, detail: item.body };
  }
}

function Entry({ item }: { item: NewsItem }) {
  const { locale } = useLocale();
  const { today, instantDay } = useDays();
  const { title, detail } = useWords(item);
  const ago = relativeTime(item.createdAt, { today, instantDay, locale });

  const words = (
    <>
      <span>{title}</span>
      <span {...stylex.props(styles.detail)}>{detail ? `${detail} · ${ago}` : sentence(ago)}</span>
    </>
  );

  if (item.link?.to === "group") {
    return (
      <Link
        to="/groups/$groupId"
        params={{ groupId: item.link.groupId }}
        {...stylex.props(styles.entry, styles.link)}
      >
        {words}
      </Link>
    );
  }
  if (item.link?.to === "friends") {
    return (
      <Link to="/inbox" search={{ friends: "list" }} {...stylex.props(styles.entry, styles.link)}>
        {words}
      </Link>
    );
  }
  return <div {...stylex.props(styles.entry)}>{words}</div>;
}
