import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  Skeleton,
  Avatar,
  AvatarImage,
  AvatarFallback,
  Badge,
  Input,
} from "@rakoi/web-ui";
import { Users, Search, Bell, UserPlus, Check, X, Clock, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient, queryOptions } from "@tanstack/react-query";
import { searchUsersInputSchema } from "@rakoi/api-contract";
import { api } from "@/lib/api-client";
import { captureException } from "@/lib/analytics";
import { useTranslations } from "@rakoi/i18n";

export const Route = createFileRoute("/_authenticated/friends/")({
  component: FriendsPage,
});

type Tab = "friends" | "search" | "requests";

const friendsQueryOptions = () =>
  queryOptions({
    queryKey: ["friends"],
    queryFn: () => api.friends.listFriends({}),
  });

const pendingRequestsQueryOptions = () =>
  queryOptions({
    queryKey: ["friend-requests"],
    queryFn: () => api.friends.listPendingRequests({}),
  });

export function FriendsPage() {
  const t = useTranslations("friends");
  const tCommon = useTranslations("common");
  const [activeTab, setActiveTab] = useState<Tab>("friends");

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "friends", label: t("title"), icon: <Users className="size-3.5" /> },
    { key: "search", label: tCommon("search"), icon: <Search className="size-3.5" /> },
    { key: "requests", label: t("requests"), icon: <Bell className="size-3.5" /> },
  ];

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <h1 className="font-display font-bold text-2xl text-fg tracking-tight mb-6">{t("title")}</h1>

      <div className="flex gap-2 mb-6">
        {tabs.map((tab) => (
          <Button
            key={tab.key}
            variant={activeTab === tab.key ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.icon}
            {tab.label}
            {tab.key === "requests" && <RequestCountBadge />}
          </Button>
        ))}
      </div>

      {activeTab === "friends" && <FriendsTab />}
      {activeTab === "search" && <SearchTab />}
      {activeTab === "requests" && <RequestsTab />}
    </div>
  );
}

function RequestCountBadge() {
  const { data } = useQuery(pendingRequestsQueryOptions());
  const count = data?.data?.received?.length ?? 0;
  if (count === 0) return null;
  return (
    <span className="ml-1 inline-flex items-center justify-center size-4 rounded-full bg-negative text-bg text-[10px] font-bold">
      {count}
    </span>
  );
}

// -- Friends Tab --

function FriendsTab() {
  const t = useTranslations("friends");
  const { data, isPending, error } = useQuery(friendsQueryOptions());
  const friends = data?.data ?? [];

  if (isPending) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={`skeleton-${i}`}>
            <CardContent className="p-4 flex items-center gap-3">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-negative text-sm">{t("loadFailed")}</p>
        </CardContent>
      </Card>
    );
  }

  if (friends.length === 0) {
    return (
      <Card>
        <CardContent className="p-12 text-center space-y-4">
          <div className="size-12 rounded-2xl bg-accent-muted border border-accent-border flex items-center justify-center mx-auto">
            <Users className="size-5 text-accent" />
          </div>
          <div>
            <h2 className="font-display font-bold text-base text-fg mb-1">{t("empty")}</h2>
            <p className="text-fg-secondary text-xs">{t("emptyDesc")}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <div className="divide-y divide-border-subtle">
        {friends.map((friend) => (
          <div key={friend.userId} className="flex items-center gap-3 px-5 py-3.5">
            <Avatar size="sm">
              {friend.image ? (
                <AvatarImage src={friend.image} alt={friend.name ?? undefined} />
              ) : null}
              <AvatarFallback className="bg-accent-muted text-accent font-bold">
                {friend.name?.charAt(0)?.toUpperCase() ?? "?"}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-fg truncate">{friend.name}</p>
              {friend.email && <p className="text-xs text-fg-muted truncate">{friend.email}</p>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// -- Search Tab --

function SearchTab() {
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
    onError: (err) => {
      captureException(err, { source: "send_friend_request" });
      toast.error(t("requestSendFailed"));
    },
  });

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = searchUsersInputSchema.safeParse({ query });
    if (!input.success) {
      toast.error(t("invalidEmail"));
      return;
    }
    setSearchTerm(input.data.query);
  };

  const users = searchResult?.data ?? [];

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearch} className="flex gap-2">
        <Input
          placeholder={t("searchPlaceholder")}
          value={query}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
          className="flex-1"
        />
        <Button type="submit" variant="secondary" disabled={isSearching}>
          {isSearching ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Search className="size-3.5" />
          )}
          {tCommon("search")}
        </Button>
      </form>

      {searchTerm && isSearching && (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={`search-skeleton-${i}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-8 w-20" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {searchTerm && !isSearching && searchError && (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative text-sm">{t("searchFailed")}</p>
          </CardContent>
        </Card>
      )}

      {searchTerm && !isSearching && !searchError && users.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">{t("noResults", { term: searchTerm })}</p>
          </CardContent>
        </Card>
      )}

      {users.length > 0 && (
        <Card>
          <div className="divide-y divide-border-subtle">
            {users.map((user) => (
              <div key={user.userId} className="flex items-center gap-3 px-5 py-3.5">
                <Avatar size="sm">
                  {user.image ? (
                    <AvatarImage src={user.image} alt={user.name ?? undefined} />
                  ) : null}
                  <AvatarFallback className="bg-accent-muted text-accent font-bold">
                    {user.name?.charAt(0)?.toUpperCase() ?? "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-fg truncate">{user.name}</p>
                  {user.email && <p className="text-xs text-fg-muted truncate">{user.email}</p>}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={sendRequest.isPending}
                  onClick={() => sendRequest.mutate(user.userId)}
                >
                  <UserPlus className="size-3.5" />
                  {tCommon("add")}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// -- Requests Tab --

function RequestsTab() {
  const t = useTranslations("friends");
  const { data, isPending, error } = useQuery(pendingRequestsQueryOptions());
  const queryClient = useQueryClient();

  const accept = useMutation({
    mutationFn: async (friendshipId: string) => {
      const result = await api.friends.acceptFriendRequest({ friendshipId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success(t("accepted"));
      queryClient.invalidateQueries({ queryKey: ["friend-requests"] });
      queryClient.invalidateQueries({ queryKey: ["friends"] });
    },
    onError: (err) => {
      captureException(err, { source: "accept_friend_request" });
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
      queryClient.invalidateQueries({ queryKey: ["friend-requests"] });
    },
    onError: (err) => {
      captureException(err, { source: "reject_friend_request" });
      toast.error(t("rejectFailed"));
    },
  });

  if (isPending) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={`req-skeleton-${i}`}>
            <CardContent className="p-4 flex items-center gap-3">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-negative text-sm">{t("loadRequestsFailed")}</p>
        </CardContent>
      </Card>
    );
  }

  const received = data?.data?.received ?? [];
  const sent = data?.data?.sent ?? [];
  const isEmpty = received.length === 0 && sent.length === 0;

  if (isEmpty) {
    return (
      <Card>
        <CardContent className="p-12 text-center space-y-4">
          <div className="size-12 rounded-2xl bg-accent-muted border border-accent-border flex items-center justify-center mx-auto">
            <Bell className="size-5 text-accent" />
          </div>
          <div>
            <h2 className="font-display font-bold text-base text-fg mb-1">{t("noRequests")}</h2>
            <p className="text-fg-secondary text-xs">{t("noRequestsDesc")}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Received requests */}
      {received.length > 0 && (
        <div>
          <h2 className="font-display font-bold text-sm text-fg mb-3">{t("received")}</h2>
          <Card>
            <div className="divide-y divide-border-subtle">
              {received.map((req) => (
                <div key={req.friendshipId} className="flex items-center gap-3 px-5 py-3.5">
                  <Avatar size="sm">
                    {req.image ? <AvatarImage src={req.image} alt={req.name ?? undefined} /> : null}
                    <AvatarFallback className="bg-accent-muted text-accent font-bold">
                      {req.name?.charAt(0)?.toUpperCase() ?? "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-fg truncate">{req.name}</p>
                    {req.email && <p className="text-xs text-fg-muted truncate">{req.email}</p>}
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      onClick={() => accept.mutate(req.friendshipId)}
                      disabled={accept.isPending || reject.isPending}
                      title={t("accept")}
                    >
                      <Check className="size-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => reject.mutate(req.friendshipId)}
                      disabled={accept.isPending || reject.isPending}
                      title={t("reject")}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Sent requests */}
      {sent.length > 0 && (
        <div>
          <h2 className="font-display font-bold text-sm text-fg mb-3">{t("sent")}</h2>
          <Card>
            <div className="divide-y divide-border-subtle">
              {sent.map((req) => (
                <div key={req.friendshipId} className="flex items-center gap-3 px-5 py-3.5">
                  <Avatar size="sm">
                    <AvatarFallback className="bg-surface-raised text-fg-muted font-bold">
                      {req.name?.charAt(0)?.toUpperCase() ?? "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-fg truncate">{req.name}</p>
                  </div>
                  <Badge>
                    <Clock className="size-3 mr-1" />
                    {t("pending")}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
