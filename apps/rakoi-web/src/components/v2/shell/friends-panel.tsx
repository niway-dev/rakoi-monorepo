import { useState, type FormEvent, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search, UserPlus, X } from "lucide-react";
import { searchUsersInputSchema } from "@rakoi/api-contract";
import { useTranslations } from "@rakoi/i18n";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Badge, Button, Input, Skeleton, toast } from "@rakoi/web-ui/v2";
import { api } from "@/lib/api-client";
import { captureException } from "@/lib/analytics";
import { PersonRow } from "../primitives/person-row";
import { SectionHeader } from "../primitives/section-header";
import { SegmentedControl, SegmentedPanel } from "../primitives/segmented-control";
import type { FriendsTab } from "./types";

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    fontFamily: typography.fontSans,
    gap: 16,
    lineHeight: 1.4,
  },
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  search: {
    display: "flex",
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
  },
  button: {
    height: 44,
  },
  iconButton: {
    height: 44,
    width: 44,
  },
  actions: {
    display: "flex",
    flexShrink: 0,
    gap: 8,
  },
  count: {
    marginInlineStart: 6,
  },
  message: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
    paddingBlock: 24,
    textAlign: "center",
  },
  messageTitle: {
    color: colors.foreground,
    display: "block",
    fontSize: 16,
    fontWeight: 600,
    marginBlockEnd: 4,
  },
  skeleton: {
    height: 52,
  },
});

const friendsQueryOptions = () =>
  queryOptions({
    queryKey: ["friends"],
    queryFn: () => api.friends.listFriends({}),
  });

export const pendingRequestsQueryOptions = () =>
  queryOptions({
    queryKey: ["friend-requests"],
    queryFn: () => api.friends.listPendingRequests({}),
    // The sheet and the Inbox both say when this fails.
    meta: { reportsOwnErrors: true },
  });

function Message({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <p {...stylex.props(styles.message)}>
      {title && <span {...stylex.props(styles.messageTitle)}>{title}</span>}
      {children}
    </p>
  );
}

function Loading() {
  const t = useTranslations("common");
  return (
    <div role="status" aria-label={t("loadingEllipsis")} {...stylex.props(styles.panel)}>
      <Skeleton style={styles.skeleton} />
      <Skeleton style={styles.skeleton} />
      <Skeleton style={styles.skeleton} />
    </div>
  );
}

function FriendsList() {
  const t = useTranslations("friends");
  const { data, isPending, error } = useQuery(friendsQueryOptions());
  const friends = data?.data ?? [];

  if (isPending) return <Loading />;
  if (error || data?.error) return <Message>{t("loadFailed")}</Message>;
  if (friends.length === 0) return <Message title={t("empty")}>{t("emptyDesc")}</Message>;

  return (
    <div>
      {friends.map((friend) => (
        <PersonRow
          key={friend.userId}
          name={friend.name}
          avatarName={friend.name ?? ""}
          avatarImage={friend.image}
          secondary={friend.email}
        />
      ))}
    </div>
  );
}

function UserSearch() {
  const t = useTranslations("friends");
  const tCommon = useTranslations("common");
  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const queryClient = useQueryClient();

  const {
    data: searchResult,
    isPending,
    error: searchError,
  } = useQuery({
    queryKey: ["search-users", searchTerm],
    queryFn: () => api.friends.searchUsers({ query: searchTerm }),
    enabled: searchTerm !== "",
  });
  // A disabled query also reports `isPending`, which would lock the button before any search.
  const isSearching = searchTerm !== "" && isPending;

  const sendRequest = useMutation({
    mutationFn: async (addresseeId: string) => {
      const result = await api.friends.sendFriendRequest({ addresseeId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success(t("requestSent"));
      queryClient.invalidateQueries({ queryKey: ["search-users"] });
      queryClient.invalidateQueries({ queryKey: ["friend-requests"] });
    },
    onError: (error) => {
      captureException(error, { source: "send_friend_request" });
      toast.error(t("requestSendFailed"));
    },
  });

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = searchUsersInputSchema.safeParse({ query });
    if (!input.success) {
      toast.error(t("invalidEmail"));
      return;
    }
    setSearchTerm(input.data.query);
  };

  const users = searchResult?.data ?? [];

  return (
    <>
      <form onSubmit={handleSearch} {...stylex.props(styles.search)}>
        <Input
          aria-label={t("searchPlaceholder")}
          placeholder={t("searchPlaceholder")}
          inputMode="email"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          style={styles.input}
        />
        <Button type="submit" variant="outline" disabled={isSearching} style={styles.button}>
          <Search size={16} aria-hidden="true" />
          {tCommon("search")}
        </Button>
      </form>

      {!searchTerm ? null : isSearching ? (
        <Loading />
      ) : searchError || searchResult?.error ? (
        <Message>{t("searchFailed")}</Message>
      ) : users.length === 0 ? (
        <Message>{t("noResults", { term: searchTerm })}</Message>
      ) : (
        <div>
          {users.map((user) => (
            <PersonRow
              key={user.userId}
              name={user.name}
              avatarName={user.name ?? ""}
              avatarImage={user.image}
              secondary={user.email}
              action={
                <Button
                  variant="outline"
                  style={styles.button}
                  disabled={sendRequest.isPending}
                  onClick={() => sendRequest.mutate(user.userId)}
                >
                  <UserPlus size={16} aria-hidden="true" />
                  {tCommon("add")}
                </Button>
              }
            />
          ))}
        </div>
      )}
    </>
  );
}

/** Accepting or rejecting a request, as the sheet and the Inbox both do it. */
export function useAnswerFriendRequest() {
  const t = useTranslations("friends");
  const queryClient = useQueryClient();
  // Returned, so the buttons stay put until the answered request is gone.
  const refresh = (...keys: string[]) =>
    Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

  const accept = useMutation({
    mutationFn: async (friendshipId: string) => {
      const result = await api.friends.acceptFriendRequest({ friendshipId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success(t("accepted"));
      return refresh("friend-requests", "friends");
    },
    onError: (error) => {
      captureException(error, { source: "accept_friend_request" });
      toast.error(t("acceptFailed"));
    },
  });

  const reject = useMutation({
    mutationFn: async (friendshipId: string) => {
      const result = await api.friends.rejectFriendRequest({ friendshipId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success(t("rejected"));
      return refresh("friend-requests");
    },
    onError: (error) => {
      captureException(error, { source: "reject_friend_request" });
      toast.error(t("rejectFailed"));
    },
  });

  return { accept, reject };
}

function FriendRequests() {
  const t = useTranslations("friends");
  const { data, isPending, error } = useQuery(pendingRequestsQueryOptions());
  const { accept, reject } = useAnswerFriendRequest();

  if (isPending) return <Loading />;
  if (error || data?.error) return <Message>{t("loadRequestsFailed")}</Message>;

  const received = data?.data?.received ?? [];
  const sent = data?.data?.sent ?? [];
  const busy = accept.isPending || reject.isPending;

  if (received.length === 0 && sent.length === 0) {
    return <Message title={t("noRequests")}>{t("noRequestsDesc")}</Message>;
  }

  return (
    <>
      {received.length > 0 && (
        <div>
          <SectionHeader title={t("received")} />
          {received.map((request) => {
            // A requester may have no name, and then possibly no email either.
            const who = request.name ?? request.email;
            const labelFor = (action: string) => (who ? `${action} ${who}` : action);
            return (
              <PersonRow
                key={request.friendshipId}
                name={request.name}
                avatarName={request.name ?? ""}
                avatarImage={request.image}
                secondary={request.email}
                action={
                  <div {...stylex.props(styles.actions)}>
                    <Button
                      size="icon"
                      style={styles.iconButton}
                      aria-label={labelFor(t("accept"))}
                      title={t("accept")}
                      disabled={busy}
                      onClick={() => accept.mutate(request.friendshipId)}
                    >
                      <Check size={18} aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      style={styles.iconButton}
                      aria-label={labelFor(t("reject"))}
                      title={t("reject")}
                      disabled={busy}
                      onClick={() => reject.mutate(request.friendshipId)}
                    >
                      <X size={18} aria-hidden="true" />
                    </Button>
                  </div>
                }
              />
            );
          })}
        </div>
      )}
      {sent.length > 0 && (
        <div>
          <SectionHeader title={t("sent")} />
          {sent.map((request) => (
            <PersonRow
              key={request.friendshipId}
              name={request.name}
              avatarName={request.name ?? ""}
              action={<Badge variant="secondary">{t("pending")}</Badge>}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** The friends list, the search by email and the requests, shown in a sheet. */
export function FriendsPanel({ initialTab = "list" }: { initialTab?: FriendsTab }) {
  const t = useTranslations("friends");
  const tCommon = useTranslations("common");
  const tShell = useTranslations();
  const [tab, setTab] = useState<FriendsTab | "search">(initialTab);
  const pending = useQuery(pendingRequestsQueryOptions()).data?.data?.received?.length ?? 0;

  return (
    <div {...stylex.props(styles.root)}>
      <SegmentedControl
        wide
        label={tShell("shell.friendsViews")}
        value={tab}
        onValueChange={setTab}
        options={[
          { value: "list", label: t("title") },
          { value: "search", label: tCommon("search") },
          {
            value: "requests",
            label: (
              <>
                {t("requests")}
                {pending > 0 && <Badge style={styles.count}>{pending}</Badge>}
              </>
            ),
          },
        ]}
      >
        <SegmentedPanel value="list" style={styles.panel}>
          <FriendsList />
        </SegmentedPanel>
        <SegmentedPanel value="search" style={styles.panel}>
          <UserSearch />
        </SegmentedPanel>
        <SegmentedPanel value="requests" style={styles.panel}>
          <FriendRequests />
        </SegmentedPanel>
      </SegmentedControl>
    </div>
  );
}
