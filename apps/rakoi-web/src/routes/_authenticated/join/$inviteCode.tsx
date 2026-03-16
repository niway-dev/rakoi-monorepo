import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { Users, ArrowRight } from "lucide-react";
import { getGroupByInviteCode } from "@/server-functions/get-group-by-invite-code";
import { useJoinGroup } from "@/hooks/use-groups";
import { track } from "@/lib/analytics";

const joinPreviewQueryOptions = (inviteCode: string) =>
  queryOptions({
    queryKey: ["join-preview", inviteCode],
    queryFn: () => getGroupByInviteCode({ data: { inviteCode } }),
  });

export const Route = createFileRoute("/_authenticated/join/$inviteCode")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(joinPreviewQueryOptions(params.inviteCode)),
  component: JoinGroupPage,
});

function JoinGroupPage() {
  const { inviteCode } = Route.useParams();
  const { data: response, isPending } = useQuery(joinPreviewQueryOptions(inviteCode));
  const joinGroup = useJoinGroup();
  const navigate = useNavigate();

  const group = response?.data;

  useEffect(() => {
    if (group) {
      track("invite_link_viewed", { isAlreadyMember: group.isAlreadyMember });
    }
  }, [group]);

  if (isPending) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-4xl mb-4">🔗</p>
            <h1 className="text-xl font-semibold mb-2">Invalid Invite Link</h1>
            <p className="text-muted-foreground mb-6">
              This invite link is invalid or has expired.
            </p>
            <Link to="/groups">
              <Button variant="outline">Go to Groups</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleJoin = () => {
    joinGroup.mutate(inviteCode, {
      onSuccess: (data) => {
        track("group_joined_via_link");
        if (data?.groupId) {
          navigate({ to: "/groups/$groupId", params: { groupId: data.groupId } });
        }
      },
    });
  };

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-4xl mb-4">👥</p>
          <h1 className="text-2xl font-bold mb-2">{group.name}</h1>
          {group.description && <p className="text-muted-foreground mb-4">{group.description}</p>}
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mb-6">
            <Users className="h-4 w-4" />
            <span>
              {group.memberCount} member{group.memberCount !== 1 ? "s" : ""}
            </span>
          </div>

          {group.isAlreadyMember ? (
            <div>
              <p className="text-sm text-muted-foreground mb-4">
                You're already a member of this group.
              </p>
              <Link to="/groups/$groupId" params={{ groupId: group.id }}>
                <Button>
                  Go to Group
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </div>
          ) : (
            <Button onClick={handleJoin} disabled={joinGroup.isPending} className="w-full">
              {joinGroup.isPending ? "Joining..." : "Join Group"}
            </Button>
          )}

          {joinGroup.isError && (
            <p className="text-sm text-destructive mt-4">{joinGroup.error.message}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
