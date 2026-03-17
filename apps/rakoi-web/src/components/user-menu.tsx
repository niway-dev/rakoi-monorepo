import { Link } from "@tanstack/react-router";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Button,
  Avatar,
  AvatarFallback,
} from "@rakoi/web-ui";
import { useSignOut } from "@/hooks/use-session";
import type { AuthSession } from "@/lib/auth/types";

interface UserMenuProps {
  userName: AuthSession["user"]["name"];
  userEmail: AuthSession["user"]["email"];
  isAuthenticated: boolean;
}

export default function UserMenu({ userName, userEmail, isAuthenticated }: UserMenuProps) {
  const signOut = useSignOut();

  if (!isAuthenticated) {
    return (
      <Link to="/auth/login">
        <Button variant="outline" size="sm">
          Sign In
        </Button>
      </Link>
    );
  }

  const initial = userName?.charAt(0)?.toUpperCase() ?? "?";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button className="flex items-center gap-2 bg-surface border border-border rounded-full px-3 py-1.5 hover:bg-surface-hover transition-colors outline-none cursor-pointer" />
        }
      >
        <Avatar size="sm">
          <AvatarFallback className="bg-accent-muted text-accent font-bold">
            {initial}
          </AvatarFallback>
        </Avatar>
        <span className="text-fg-secondary text-xs font-medium max-w-[120px] truncate">
          {userName}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[240px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>My Account</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>{userEmail}</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <Link to="/friends" className="no-underline">
            <DropdownMenuItem>Friends</DropdownMenuItem>
          </Link>
          <Link to="/collections" className="no-underline">
            <DropdownMenuItem>Collections</DropdownMenuItem>
          </Link>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onClick={() => signOut.mutate()}>
            Sign Out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
