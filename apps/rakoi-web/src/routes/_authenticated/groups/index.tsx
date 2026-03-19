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
} from "@rakoi/web-ui";
import { Plus, LogIn, Users, Wallet } from "lucide-react";
import { useState } from "react";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { useGroups, groupsQueryOptions, useCreateGroup, useJoinGroup } from "@/hooks/use-groups";
import { captureException } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/groups/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(groupsQueryOptions()),
  component: GroupsPage,
});

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

function GroupsPage() {
  const { data: groupsResponse, isPending, error } = useGroups();
  const groups = groupsResponse?.data ?? [];

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="font-display font-bold text-2xl text-fg tracking-tight">My Groups</h1>
        <div className="flex gap-2">
          <CreateGroupDialog />
          <JoinGroupDialog />
        </div>
      </div>

      {isPending ? (
        <div className="grid gap-3.5 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={`skeleton-${i}`}>
              <CardContent className="p-5 space-y-3">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-8 w-full mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative">Failed to load groups</p>
          </CardContent>
        </Card>
      ) : groups.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2">
          {groups.map((group) => (
            <Link
              key={group.id}
              to="/groups/$groupId"
              params={{ groupId: group.id }}
              className="block no-underline"
            >
              <Card className="hover:border-accent-border hover:-translate-y-px transition-all cursor-pointer h-full">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-1">
                    <h3 className="font-display font-bold text-sm text-fg">{group.name}</h3>
                    <Badge className="ml-2 shrink-0">
                      <Users className="mr-1" />
                      {group.memberCount}
                    </Badge>
                  </div>
                  {group.description && (
                    <p className="text-xs text-fg-secondary mb-3 line-clamp-2">
                      {group.description}
                    </p>
                  )}
                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-border-subtle">
                    <div className="text-xs text-fg-muted flex items-center gap-1">
                      <Wallet className="size-3" />
                      {formatAmount(group.totalExpenses, group.currencyCode)}
                    </div>
                    <BalanceBadge balance={group.userBalance} currencyCode={group.currencyCode} />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function BalanceBadge({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) {
    return <Badge>✓ Settled</Badge>;
  }
  if (balance > 0) {
    return <Badge variant="positive">+{formatAmount(balance, currencyCode)}</Badge>;
  }
  return <Badge variant="negative">−{formatAmount(Math.abs(balance), currencyCode)}</Badge>;
}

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
      <DialogTrigger render={<Button variant="secondary" />}>
        <Plus />
        Create Group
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

function JoinGroupDialog() {
  const [open, setOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const joinGroup = useJoinGroup();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;

    joinGroup.mutate(inviteCode.trim(), {
      onSuccess: (data) => {
        toast.success(`Joined "${data?.groupName}"`);
        setOpen(false);
        setInviteCode("");
      },
      onError: (err) => {
        captureException(err, { source: "join_group_dialog" });
        toast.error(err.message || "Failed to join group");
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <LogIn />
        Join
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
