import { Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Eye } from "lucide-react";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@rakoi/web-ui";
import {
  getUnreadCount,
  getRecentUnread,
  markNotificationAsRead,
} from "@/server-functions/notifications";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  isRead: boolean;
  createdAt: Date;
};

function formatTimeAgo(dateInput: Date | string): string {
  const now = Date.now();
  const date = new Date(dateInput).getTime();
  const diffMs = now - date;
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) return "just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateInput).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function NotificationBell() {
  const queryClient = useQueryClient();

  const { data: countResponse } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => getUnreadCount({}),
    refetchInterval: 30000,
  });

  const { data: unreadResponse } = useQuery({
    queryKey: ["recent-unread"],
    queryFn: () => getRecentUnread({}),
    refetchInterval: 30000,
  });

  const markAsRead = useMutation({
    mutationFn: async (notificationId: string) => {
      const result = await markNotificationAsRead({ data: { notificationId } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recent-unread"] });
      queryClient.invalidateQueries({ queryKey: ["unread-count"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err) => {
      captureException(err, { source: "mark_notification_read" });
      toast.error("Failed to mark notification as read");
    },
  });

  const count = countResponse?.data ?? 0;
  const notifications = (unreadResponse?.data ?? []) as NotificationItem[];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button className="relative flex items-center justify-center size-9 rounded-full hover:bg-surface-hover transition-colors outline-none cursor-pointer" />
        }
      >
        <Bell className="size-[18px] text-fg-secondary" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-negative text-white text-[10px] font-bold leading-none">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={8} className="w-[320px] p-0">
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="font-display font-bold text-sm text-fg">Notifications</span>
          {count > 0 && <span className="text-[11px] text-fg-muted">{count} unread</span>}
        </div>
        <DropdownMenuSeparator />

        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <div className="size-10 rounded-xl bg-accent-muted border border-accent-border flex items-center justify-center mx-auto mb-3">
              <Bell className="size-4 text-accent" />
            </div>
            <p className="text-xs text-fg-secondary">No unread notifications</p>
          </div>
        ) : (
          <div className="max-h-[300px] overflow-y-auto">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                className="flex items-start gap-3 px-4 py-3 hover:bg-surface-hover transition-colors group"
              >
                <span className="block size-2 rounded-full bg-accent mt-1.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-fg font-medium leading-snug">{notification.title}</p>
                  {notification.body && (
                    <p className="text-xs text-fg-muted mt-0.5 line-clamp-1">{notification.body}</p>
                  )}
                  <p className="text-[11px] text-fg-muted mt-0.5">
                    {formatTimeAgo(notification.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    markAsRead.mutate(notification.id);
                  }}
                  className="shrink-0 mt-0.5 p-1 rounded-md opacity-0 group-hover:opacity-100 hover:bg-surface-hover transition-all cursor-pointer"
                  title="Mark as read"
                >
                  <Eye className="size-3.5 text-fg-muted" />
                </button>
              </div>
            ))}
          </div>
        )}

        <DropdownMenuSeparator />
        <Link
          to="/notifications"
          className="block px-4 py-2.5 text-center text-xs font-medium text-accent hover:bg-surface-hover transition-colors no-underline"
        >
          See all notifications
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
