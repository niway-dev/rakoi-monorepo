import { cloneElement, useState } from "react";
import { toast } from "sonner";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
} from "@rakoi/web-ui";
import { LogIn } from "lucide-react";
import { useJoinGroup } from "@/hooks/use-groups";
import { captureException } from "@/lib/analytics";

export function JoinGroupDialog({ trigger }: { trigger?: React.ReactElement }) {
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

  const resolvedTrigger = trigger
    ? cloneElement(trigger as React.ReactElement<{ onClick?: () => void }>, {
        onClick: () => setOpen(true),
      })
    : undefined;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {resolvedTrigger ? (
        resolvedTrigger
      ) : (
        <DialogTrigger render={<Button variant="outline" size="lg" className="flex-1" />}>
          <LogIn />
          Join group
        </DialogTrigger>
      )}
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
