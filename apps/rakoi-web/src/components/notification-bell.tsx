import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { getUnreadCount } from "@/server-functions/notifications";

export function NotificationBell() {
  const { data: response } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => getUnreadCount({}),
    refetchInterval: 30000,
  });

  const count = response?.data ?? 0;

  return (
    <Link
      to="/notifications"
      className="relative flex items-center justify-center size-9 rounded-full hover:bg-surface-hover transition-colors no-underline"
    >
      <Bell className="size-[18px] text-fg-secondary" />
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-negative text-white text-[10px] font-bold leading-none">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
