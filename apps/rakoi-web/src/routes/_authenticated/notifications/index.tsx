import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient, queryOptions } from "@tanstack/react-query";
import { Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { Bell, Check, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { getNotificationUrl } from "@/lib/format";
import { api } from "@/lib/api-client";
import { useTranslations } from "@rakoi/i18n";

const notificationsQueryOptions = () =>
  queryOptions({
    queryKey: ["notifications"],
    queryFn: () => api.notifications.getNotifications({ limit: 50, offset: 0 }),
  });

export const Route = createFileRoute("/_authenticated/notifications/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(notificationsQueryOptions()),
  component: NotificationsPage,
});

type NotificationItem = {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  data: string | null;
  isRead: boolean;
  createdAt: string;
};

function formatTimeAgoRaw(dateInput: Date | string): {
  key: "justNow" | "minutesAgo" | "hoursAgo" | "yesterday" | "daysAgo" | "date";
  n?: number;
  date?: string;
} {
  const now = Date.now();
  const date = new Date(dateInput).getTime();
  const diffMs = now - date;
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) return { key: "justNow" };
  if (diffMinutes < 60) return { key: "minutesAgo", n: diffMinutes };
  if (diffHours < 24) return { key: "hoursAgo", n: diffHours };
  if (diffDays === 1) return { key: "yesterday" };
  if (diffDays < 7) return { key: "daysAgo", n: diffDays };
  return {
    key: "date",
    date: new Date(dateInput).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  };
}

export function NotificationsPage() {
  const t = useTranslations("notifications");
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: response, isPending, error } = useQuery(notificationsQueryOptions());
  const notifications = (response?.data ?? []) as NotificationItem[];

  const markAsRead = useMutation({
    mutationFn: async (notificationId: string) => {
      const result = await api.notifications.markAsRead({ notificationId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["unread-count"] });
    },
    onError: (err) => {
      captureException(err, { source: "mark_notification_read" });
      toast.error(t("markReadFailed"));
    },
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      const result = await api.notifications.markAllAsRead({});
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["unread-count"] });
      toast.success(t("allMarkedRead"));
    },
    onError: (err) => {
      captureException(err, { source: "mark_all_notifications_read" });
      toast.error(t("markAllFailed"));
    },
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleNotificationClick = (notification: NotificationItem) => {
    if (!notification.isRead) markAsRead.mutate(notification.id);
    const url = getNotificationUrl(notification.type, notification.data);
    if (url) navigate({ to: url as never });
  };

  const formatTimeAgo = (dateInput: Date | string): string => {
    const raw = formatTimeAgoRaw(dateInput);
    if (raw.key === "justNow") return t("justNow");
    if (raw.key === "minutesAgo") return t("minutesAgo", { n: String(raw.n) });
    if (raw.key === "hoursAgo") return t("hoursAgo", { n: String(raw.n) });
    if (raw.key === "yesterday") return t("yesterday");
    if (raw.key === "daysAgo") return t("daysAgo", { n: String(raw.n) });
    return raw.date ?? "";
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="font-display font-bold text-2xl text-fg tracking-tight">{t("title")}</h1>
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
          >
            <CheckCheck />
            {markAllRead.isPending ? t("marking") : t("markAllRead")}
          </Button>
        )}
      </div>

      {isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={`skeleton-${i}`}>
              <CardContent className="p-4 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative">{t("loadFailed")}</p>
          </CardContent>
        </Card>
      ) : notifications.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-4">
            <div className="size-12 rounded-2xl bg-accent-muted border border-accent-border flex items-center justify-center mx-auto">
              <Bell className="size-5 text-accent" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-fg mb-1">{t("empty")}</h2>
              <p className="text-fg-secondary text-xs">{t("emptyDesc")}</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="divide-y divide-border-subtle">
            {notifications.map((notification) => {
              const url = getNotificationUrl(notification.type, notification.data);
              return (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => handleNotificationClick(notification)}
                  className={`w-full text-left flex items-start gap-3 px-5 py-4 hover:bg-surface-hover transition-colors ${url ? "cursor-pointer" : "cursor-default"} ${
                    !notification.isRead ? "bg-accent-muted/5" : ""
                  }`}
                >
                  <div className="mt-1 shrink-0">
                    {notification.isRead ? (
                      <Check className="size-4 text-fg-muted" />
                    ) : (
                      <span className="block size-2.5 rounded-full bg-accent mt-0.5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-xs leading-snug ${
                        notification.isRead ? "text-fg-secondary" : "text-fg font-medium"
                      }`}
                    >
                      {notification.title}
                    </p>
                    {notification.body && (
                      <p className="text-xs text-fg-muted mt-0.5 line-clamp-2">
                        {notification.body}
                      </p>
                    )}
                    <p className="text-[11px] text-fg-muted mt-1">
                      {formatTimeAgo(notification.createdAt)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
