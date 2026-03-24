import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useMutation } from "@tanstack/react-query";
import { Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { ArrowRight } from "lucide-react";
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
    mutationFn: () => claimMember({ data: { inviteToken: token } }),
    onSuccess: (result) => {
      if (result.error) {
        toast.error(result.error.message);
        return;
      }
      track("member_claimed");
      toast.success("Account linked successfully!");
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

          <Button onClick={() => claim.mutate()} disabled={claim.isPending} className="w-full">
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
