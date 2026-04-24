import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useMutation } from "@tanstack/react-query";
import { Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { ArrowRight, GitMerge } from "lucide-react";
import { getClaimPreview, claimMember } from "@/server-functions/claim-member";
import { track, captureException } from "@/lib/analytics";
import { toast } from "sonner";

const claimPreviewQueryOptions = (token: string) =>
  queryOptions({
    queryKey: ["claim-preview", token],
    queryFn: () => getClaimPreview({ data: { inviteToken: token } }),
  });

export const Route = createFileRoute("/_authenticated/claim/$token")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(claimPreviewQueryOptions(params.token)),
  component: ClaimPage,
});

function ClaimPage() {
  const { token } = Route.useParams();
  const { data: response, isPending } = useQuery(claimPreviewQueryOptions(token));
  const navigate = useNavigate();

  const claim = useMutation({
    mutationFn: (confirmMerge: boolean) =>
      claimMember({ data: { inviteToken: token, confirmMerge } }),
    onSuccess: (result) => {
      if (result.error) {
        toast.error(result.error.message);
        return;
      }
      const merged = result.data?.merged;
      track(merged ? "member_merge_claimed" : "member_claimed");
      toast.success(merged ? "History merged successfully!" : "Account linked successfully!");
      if (result.data?.groupId) {
        navigate({ to: "/groups/$groupId", params: { groupId: result.data.groupId } });
      }
    },
    onError: (err) => {
      captureException(err, { source: "claim_member" });
      toast.error("Failed to link account");
    },
  });

  const preview = response?.data;

  useEffect(() => {
    if (preview) {
      track("claim_page_viewed");
    }
  }, [preview]);

  if (isPending) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-4xl mb-4">🔗</p>
            <h1 className="text-xl font-semibold mb-2">Invalid Link</h1>
            <p className="text-fg-secondary mb-6">
              This personal invite link is invalid or has already been used.
            </p>
            <Link to="/groups">
              <Button variant="outline">Go to Groups</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (preview.merge) {
    const { merge } = preview;
    const totalMoved =
      merge.counts.expenseSplits +
      merge.counts.expensePayers +
      merge.counts.settlementsAsDebtor +
      merge.counts.settlementsAsCreditor +
      merge.counts.payments;

    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <Card>
          <CardContent className="p-8">
            <div className="flex justify-center mb-4">
              <GitMerge className="size-10 text-accent" />
            </div>
            <h1 className="text-2xl font-bold mb-2 text-center">Merge your history</h1>
            <p className="text-fg-secondary mb-6 text-center text-sm">
              You're already a member of{" "}
              <span className="font-semibold text-fg">{preview.groupName}</span>. Linking this
              invite will consolidate the history of{" "}
              <span className="font-semibold text-fg">{preview.displayName}</span> into your
              account.
            </p>

            <div className="bg-surface-raised border border-border rounded-lg p-4 mb-6 space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted mb-2">
                What will move to your account
              </p>
              {merge.counts.expenseSplits > 0 && (
                <p className="text-sm text-fg">
                  • {merge.counts.expenseSplits} expense split
                  {merge.counts.expenseSplits !== 1 ? "s" : ""}
                </p>
              )}
              {merge.counts.expensePayers > 0 && (
                <p className="text-sm text-fg">
                  • {merge.counts.expensePayers} payment record
                  {merge.counts.expensePayers !== 1 ? "s" : ""}
                </p>
              )}
              {merge.counts.settlementsAsDebtor + merge.counts.settlementsAsCreditor > 0 && (
                <p className="text-sm text-fg">
                  • {merge.counts.settlementsAsDebtor + merge.counts.settlementsAsCreditor}{" "}
                  settlement
                  {merge.counts.settlementsAsDebtor + merge.counts.settlementsAsCreditor !== 1
                    ? "s"
                    : ""}
                </p>
              )}
              {merge.counts.payments > 0 && (
                <p className="text-sm text-fg">
                  • {merge.counts.payments} payment submission
                  {merge.counts.payments !== 1 ? "s" : ""}
                </p>
              )}
              {totalMoved === 0 && (
                <p className="text-sm text-fg-muted">No history to move — member was unused.</p>
              )}
              {merge.counts.selfRefSettlements > 0 && (
                <p className="text-xs text-fg-muted mt-2">
                  {merge.counts.selfRefSettlements} self-referencing settlement
                  {merge.counts.selfRefSettlements !== 1 ? "s" : ""} will be removed.
                </p>
              )}
            </div>

            <p className="text-xs text-fg-muted text-center mb-5">
              The placeholder member <span className="font-medium">{preview.displayName}</span> will
              be deleted. This cannot be undone.
            </p>

            <Button
              onClick={() => claim.mutate(true)}
              disabled={claim.isPending}
              className="w-full"
            >
              {claim.isPending ? "Merging..." : "Merge & consolidate"}
              {!claim.isPending && <ArrowRight className="h-4 w-4 ml-2" />}
            </Button>

            <Button
              variant="outline"
              className="w-full mt-2"
              onClick={() =>
                navigate({ to: "/groups/$groupId", params: { groupId: preview.groupId } })
              }
            >
              Cancel
            </Button>

            {claim.isError && (
              <p className="text-xs text-negative mt-4 text-center">
                Something went wrong. Please try again.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-4xl mb-4">🦙</p>
          <h1 className="text-2xl font-bold mb-2">Link your account</h1>
          <p className="text-fg-secondary mb-6">
            You were added to <span className="font-semibold text-fg">{preview.groupName}</span> as{" "}
            <span className="font-semibold text-fg">{preview.displayName}</span>. Link your account
            to see all expenses and balances.
          </p>

          <Button onClick={() => claim.mutate(false)} disabled={claim.isPending} className="w-full">
            {claim.isPending ? "Linking..." : "Link my account"}
            {!claim.isPending && <ArrowRight className="h-4 w-4 ml-2" />}
          </Button>

          {claim.isError && (
            <p className="text-xs text-negative mt-4">Something went wrong. Please try again.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
