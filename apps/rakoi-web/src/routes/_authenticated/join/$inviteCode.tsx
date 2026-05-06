import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useMutation } from "@tanstack/react-query";
import { Avatar, AvatarFallback, Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { Users, ArrowRight } from "lucide-react";
import { getGroupByInviteCode } from "@/server-functions/get-group-by-invite-code";
import { joinGroup } from "@/server-functions/join-group";
import { track } from "@/lib/analytics";

const joinPreviewQueryOptions = (inviteCode: string) =>
  queryOptions({
    queryKey: ["join-preview", inviteCode],
    queryFn: () => getGroupByInviteCode({ data: { inviteCode } }),
  });

export const Route = createFileRoute("/_authenticated/join/$inviteCode")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(joinPreviewQueryOptions(params.inviteCode)),
  component: JoinPage,
});

type ConfirmTarget =
  | { kind: "claim"; memberId: string; displayName: string }
  | { kind: "self" }
  | null;

export function JoinPage() {
  const { inviteCode } = Route.useParams();
  const { data: response, isPending } = useQuery(joinPreviewQueryOptions(inviteCode));
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<ConfirmTarget>(null);

  const joinMutation = useMutation({
    mutationFn: async (input: { inviteCode: string; claimMemberId?: string }) => {
      const result = await joinGroup({ data: input });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
  });

  const preview = response?.data;

  useEffect(() => {
    if (preview) {
      track("invite_link_viewed", {
        membershipStatus: preview.userMembershipStatus,
        offlineCount: preview.offlineMembers.length,
      });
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
            <h1 className="text-xl font-semibold mb-2">Link no válido o expirado</h1>
            <p className="text-fg-secondary mb-6">Este link es inválido o ya expiró.</p>
            <Link to="/groups">
              <Button variant="outline">Ir a grupos</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { group, userMembershipStatus, offlineMembers } = preview;

  const finishJoin = (groupId: string) => {
    track("group_joined_via_link");
    navigate({ to: "/groups/$groupId", params: { groupId } });
  };

  const submitClaim = (memberId: string) => {
    joinMutation.mutate(
      { inviteCode, claimMemberId: memberId },
      { onSuccess: (data) => data?.groupId && finishJoin(data.groupId) },
    );
  };

  const submitSelfAdd = () => {
    joinMutation.mutate(
      { inviteCode },
      { onSuccess: (data) => data?.groupId && finishJoin(data.groupId) },
    );
  };

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <Card>
        <CardContent className="p-8 text-center space-y-4">
          <p className="text-4xl">👥</p>
          <h1 className="text-2xl font-bold">{group.name}</h1>
          {group.description && <p className="text-fg-secondary">{group.description}</p>}
          <div className="flex items-center justify-center gap-2 text-sm text-fg-secondary">
            <Users className="h-4 w-4" />
            <span>
              {group.memberCount} miembro{group.memberCount !== 1 ? "s" : ""}
            </span>
          </div>

          {userMembershipStatus === "active" && (
            <div>
              <p className="text-sm text-fg-secondary mb-4">Ya eres miembro de este grupo.</p>
              <Link to="/groups/$groupId" params={{ groupId: group.id }}>
                <Button>
                  Ir al grupo <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </div>
          )}

          {userMembershipStatus === "left" && (
            <div className="space-y-3">
              <p className="text-sm text-fg-secondary">Bienvenido de vuelta a este grupo.</p>
              <Button onClick={submitSelfAdd} disabled={joinMutation.isPending} className="w-full">
                {joinMutation.isPending ? "Volviendo…" : "Volver al grupo"}
              </Button>
            </div>
          )}

          {userMembershipStatus === "none" && offlineMembers.length === 0 && (
            <Button onClick={submitSelfAdd} disabled={joinMutation.isPending} className="w-full">
              {joinMutation.isPending ? "Uniendo…" : "Unirme al grupo"}
            </Button>
          )}

          {userMembershipStatus === "none" && offlineMembers.length > 0 && !confirm && (
            <div className="space-y-3 text-left">
              <p className="text-sm text-fg-secondary text-center">
                Alguien te invitó a {group.name}. ¿Quién eres?
              </p>
              <div className="space-y-2">
                {offlineMembers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setConfirm({ kind: "claim", memberId: m.id, displayName: m.displayName })
                    }
                    className="w-full flex items-center gap-3 px-3 py-2 border border-border rounded-lg hover:bg-surface-raised transition-colors"
                  >
                    <Avatar size="sm">
                      <AvatarFallback className="bg-gold-muted text-gold-400 font-bold">
                        {m.displayName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-medium">{m.displayName}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setConfirm({ kind: "self" })}
                className="block w-full text-center text-xs text-fg-muted hover:text-fg underline pt-2"
              >
                No estoy en la lista — agregarme como nuevo
              </button>
            </div>
          )}

          {confirm && confirm.kind === "claim" && (
            <div className="space-y-3 text-left">
              <p className="text-sm">
                ¿Confirmas que eres <strong>{confirm.displayName}</strong>? Vas a heredar el
                historial asignado a ese nombre.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setConfirm(null)}
                  disabled={joinMutation.isPending}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => submitClaim(confirm.memberId)}
                  disabled={joinMutation.isPending}
                >
                  {joinMutation.isPending ? "Confirmando…" : "Confirmar"}
                </Button>
              </div>
            </div>
          )}

          {confirm && confirm.kind === "self" && (
            <div className="space-y-3 text-left">
              <p className="text-sm">
                Vas a agregarte como nuevo miembro a <strong>{group.name}</strong>.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setConfirm(null)}
                  disabled={joinMutation.isPending}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={submitSelfAdd}
                  disabled={joinMutation.isPending}
                >
                  {joinMutation.isPending ? "Uniendo…" : "Confirmar"}
                </Button>
              </div>
            </div>
          )}

          {joinMutation.isError && (
            <p className="text-xs text-negative">No se pudo unir al grupo. Intenta de nuevo.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
