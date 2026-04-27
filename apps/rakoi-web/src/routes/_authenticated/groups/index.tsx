import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Textarea,
  Skeleton,
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@rakoi/web-ui";
import { Plus, LogIn, Users, Star, Check } from "lucide-react";
import { useState, useMemo } from "react";
import { useGroups, groupsQueryOptions, useCreateGroup, useJoinGroup } from "@/hooks/use-groups";
import { formatAmount } from "@/lib/format";
import { captureException } from "@/lib/analytics";
import type { GroupSummary, MemberPreview } from "@/server-functions/list-groups";

export const Route = createFileRoute("/_authenticated/groups/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(groupsQueryOptions()),
  component: GroupsPage,
});

type FilterChip = "all" | "important" | "archived";

// -- Category icon config (hardcoded for now, will be user-selectable later) --
const CATEGORY_ICONS: Record<string, { emoji: string; bg: string }> = {
  travel: { emoji: "\u2708\uFE0F", bg: "bg-blue-950/40" },
  home: { emoji: "\uD83C\uDFE0", bg: "bg-orange-950/40" },
  food: { emoji: "\uD83C\uDF7D\uFE0F", bg: "bg-amber-950/40" },
  beach: { emoji: "\uD83C\uDFD6\uFE0F", bg: "bg-cyan-950/40" },
  grocery: { emoji: "\uD83D\uDED2", bg: "bg-green-950/40" },
  other: { emoji: "\uD83D\uDCB0", bg: "bg-zinc-800/60" },
};

function getCategoryIcon(category: string) {
  return CATEGORY_ICONS[category] ?? CATEGORY_ICONS.other!;
}

function GroupsPage() {
  const { data: groupsResponse, isPending, error } = useGroups();
  const groups = groupsResponse?.data ?? [];
  const [activeChip, setActiveChip] = useState<FilterChip>("all");

  const pinnedGroups = useMemo(() => groups.filter((g) => g.pinnedAt !== null), [groups]);

  const filteredGroups = useMemo(() => {
    switch (activeChip) {
      case "important":
        return groups.filter((g) => g.importantAt !== null && g.archivedAt === null);
      case "archived":
        return groups.filter((g) => g.archivedAt !== null);
      case "all":
      default:
        return groups.filter((g) => g.archivedAt === null);
    }
  }, [groups, activeChip]);

  const chipCounts = useMemo(() => {
    const all = groups.filter((g) => g.archivedAt === null).length;
    const important = groups.filter((g) => g.importantAt !== null && g.archivedAt === null).length;
    const archived = groups.filter((g) => g.archivedAt !== null).length;
    return { all, important, archived };
  }, [groups]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-fg">My groups</h1>
        <p className="mt-1 text-sm text-fg-muted">Manage shared expenses and balances</p>
      </div>

      {/* CTA buttons */}
      <div className="mb-8 flex gap-3">
        <CreateGroupDialog />
        <JoinGroupDialog />
      </div>

      {isPending ? (
        <GroupsSkeleton />
      ) : error ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative">Failed to load groups</p>
          </CardContent>
        </Card>
      ) : groups.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          {/* Favorites section */}
          {pinnedGroups.length > 0 && (
            <section className="mb-6">
              <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
                <Star className="size-3.5 fill-current" />
                Favorites
              </div>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 scrollbar-none">
                {pinnedGroups.map((group) => (
                  <FavoriteCard key={group.id} group={group} />
                ))}
              </div>
            </section>
          )}

          {/* Filter chips */}
          <div className="mb-5 flex gap-2">
            <ChipButton
              active={activeChip === "all"}
              onClick={() => setActiveChip("all")}
              count={chipCounts.all}
            >
              All
            </ChipButton>
            <ChipButton
              active={activeChip === "important"}
              onClick={() => setActiveChip("important")}
              count={chipCounts.important}
            >
              Important
            </ChipButton>
            <ChipButton
              active={activeChip === "archived"}
              onClick={() => setActiveChip("archived")}
              count={chipCounts.archived}
            >
              Archived
            </ChipButton>
          </div>

          {/* Group list */}
          <div className="flex flex-col gap-3">
            {filteredGroups.length === 0 ? (
              <p className="py-8 text-center text-sm text-fg-muted">
                {activeChip === "archived"
                  ? "No archived groups"
                  : activeChip === "important"
                    ? "No important groups"
                    : "No groups"}
              </p>
            ) : (
              filteredGroups.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  isArchived={activeChip === "archived" || group.archivedAt !== null}
                />
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

// -- Chip Button --

function ChipButton({
  active,
  onClick,
  count,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-3xl border px-4 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "border-accent bg-accent text-fg-inverse"
          : "border-border bg-transparent text-fg-secondary hover:border-fg-muted"
      }`}
    >
      {children}
      <span className={active ? "text-fg-inverse/70" : "text-fg-muted"}>{count}</span>
    </button>
  );
}

// -- Favorite Card (horizontal scroll) --

function FavoriteCard({ group }: { group: GroupSummary }) {
  const icon = getCategoryIcon(group.category);
  return (
    <Link
      to="/groups/$groupId"
      params={{ groupId: group.id }}
      className="block shrink-0 no-underline"
    >
      <Card className="w-44 border-accent-border/20 hover:border-accent-border transition-colors">
        <CardContent className="p-4">
          <div
            className={`mb-3 flex size-10 items-center justify-center rounded-xl text-lg ${icon.bg}`}
          >
            {icon.emoji}
          </div>
          <h3 className="font-display text-sm font-bold text-fg truncate">{group.name}</h3>
          <p className="text-xs text-fg-muted">
            {group.memberCount} member{group.memberCount !== 1 ? "s" : ""}
          </p>
          <div className="mt-3">
            <BalancePill balance={group.userBalance} currencyCode={group.currencyCode} />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

// -- Group Card (main list) --

function GroupCard({ group, isArchived }: { group: GroupSummary; isArchived: boolean }) {
  const icon = getCategoryIcon(group.category);
  const overflowCount = group.memberCount - group.memberPreviews.length;

  return (
    <Link to="/groups/$groupId" params={{ groupId: group.id }} className="block no-underline">
      <Card
        className={`hover:border-accent-border/40 transition-all ${isArchived ? "opacity-50" : ""}`}
      >
        <CardContent className="p-4">
          {/* Top row: icon + name + member count */}
          <div className="flex items-start gap-3">
            <div
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-lg ${icon.bg}`}
            >
              {icon.emoji}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-fg truncate">{group.name}</h3>
                <Badge className="shrink-0">
                  {group.memberCount} member{group.memberCount !== 1 ? "s" : ""}
                </Badge>
              </div>
              {group.description && (
                <p className="mt-0.5 text-xs text-fg-muted line-clamp-1">{group.description}</p>
              )}
            </div>
          </div>

          {/* Bottom row: avatars + balance */}
          <div className="mt-3 flex items-center justify-between">
            <MemberAvatars members={group.memberPreviews} overflowCount={overflowCount} />
            <BalanceDisplay balance={group.userBalance} currencyCode={group.currencyCode} />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

// -- Member Avatars --

function MemberAvatars({
  members,
  overflowCount,
}: {
  members: MemberPreview[];
  overflowCount: number;
}) {
  return (
    <AvatarGroup>
      {members.map((m) => (
        <Avatar key={m.memberId} size="sm">
          <AvatarFallback className="bg-teal-950 text-accent font-bold">
            {m.initials}
          </AvatarFallback>
        </Avatar>
      ))}
      {overflowCount > 0 && <AvatarGroupCount>+{overflowCount}</AvatarGroupCount>}
    </AvatarGroup>
  );
}

// -- Balance Display (card list) --

function BalanceDisplay({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) {
    return (
      <div className="text-right">
        <span className="text-xs text-fg-muted">
          Settled <Check className="mb-px inline size-3" />
        </span>
      </div>
    );
  }

  const isPositive = balance > 0;
  const label = isPositive ? "OWED TO YOU" : "YOU OWE";
  const colorClass = isPositive ? "text-positive" : "text-negative";
  const prefix = isPositive ? "+" : "-";

  return (
    <div className="text-right">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
        {label}
      </div>
      <div className={`text-sm font-bold ${colorClass}`}>
        {prefix}
        {formatAmount(Math.abs(balance), currencyCode)}
      </div>
    </div>
  );
}

// -- Balance Pill (favorites) --

function BalancePill({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) {
    return <Badge>Settled</Badge>;
  }
  if (balance > 0) {
    return <Badge variant="positive">+{formatAmount(balance, currencyCode)}</Badge>;
  }
  return <Badge variant="negative">-{formatAmount(Math.abs(balance), currencyCode)}</Badge>;
}

// -- Skeleton --

function GroupsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={`skeleton-${i}`}>
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-8 w-24" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// -- Empty State --

function EmptyState() {
  return (
    <Card>
      <CardContent className="p-12 text-center space-y-4">
        <div className="size-12 rounded-2xl bg-accent-muted border border-accent-border flex items-center justify-center mx-auto">
          <Users className="size-5 text-accent" />
        </div>
        <div>
          <h2 className="font-display font-bold text-base text-fg mb-1">No groups yet</h2>
          <p className="text-fg-secondary text-xs">
            Create a group to start tracking shared expenses with friends.
          </p>
        </div>
        <div className="flex gap-3 justify-center">
          <CreateGroupDialog />
          <JoinGroupDialog />
        </div>
      </CardContent>
    </Card>
  );
}

// -- Create Group Dialog --

function CreateGroupDialog() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const createGroup = useCreateGroup();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) return;

    createGroup.mutate(
      { name: name.trim(), description: description.trim() || undefined },
      {
        onSuccess: () => {
          toast.success("Group created");
          setOpen(false);
          setName("");
          setDescription("");
        },
        onError: (err) => {
          captureException(err, { source: "create_group_dialog" });
          toast.error(err.message || "Failed to create group");
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" size="lg" className="flex-1" />}>
        <Plus />
        Create group
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Create Group</DialogTitle>
            <DialogDescription>
              Create a new expense group to share costs with friends.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="group-name">Name</Label>
              <Input
                id="group-name"
                placeholder="e.g., Trip to Cusco"
                value={name}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-desc">Description (optional)</Label>
              <Textarea
                id="group-desc"
                placeholder="What's this group for?"
                value={description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setDescription(e.target.value)
                }
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={createGroup.isPending || !name.trim()}>
              {createGroup.isPending ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// -- Join Group Dialog --

function JoinGroupDialog() {
  const [open, setOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const joinGroup = useJoinGroup();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;

    joinGroup.mutate(
      { inviteCode: inviteCode.trim() },
      {
        onSuccess: (data) => {
          toast.success(`Joined "${data?.groupName}"`);
          setOpen(false);
          setInviteCode("");
        },
        onError: (err) => {
          captureException(err, { source: "join_group_dialog" });
          toast.error(err.message || "Failed to join group");
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="lg" className="flex-1" />}>
        <LogIn />
        Join group
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Join Group</DialogTitle>
            <DialogDescription>Enter the invite code shared by a group member.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="invite-code">Invite Code</Label>
              <Input
                id="invite-code"
                placeholder="e.g., ABC12345"
                value={inviteCode}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setInviteCode(e.target.value.toUpperCase())
                }
                maxLength={8}
                className="font-mono text-center tracking-widest text-lg"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={joinGroup.isPending || !inviteCode.trim()}>
              {joinGroup.isPending ? "Joining..." : "Join"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
