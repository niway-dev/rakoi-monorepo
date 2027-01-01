import { groupKeys } from "@/hooks/use-groups";
import { pendingCountKey } from "@/hooks/use-pending-count";
import { authClient } from "@/lib/auth/auth-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "@rakoi/web-ui";
import { captureException, reset } from "@/lib/analytics";

export const sessionKeys = {
  all: ["auth"] as const,
  session: () => [...sessionKeys.all, "session"] as const,
};

export const useSession = () => {
  const {
    data: session,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: sessionKeys.session(),
    queryFn: async () => {
      const { data, error } = await authClient.getSession();

      if (error || !data) {
        return null;
      }

      return data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: true,
  });

  return { session, isPending, error, refetch };
};

export const useSignOut = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();

  return useMutation({
    mutationFn: async () => {
      await authClient.signOut();
    },
    onSuccess: async () => {
      reset();
      // The next person to sign in on this tab must not be shown these.
      queryClient.removeQueries({ queryKey: groupKeys.all });
      queryClient.removeQueries({ queryKey: pendingCountKey() });
      // Clear session cache
      queryClient.setQueryData(sessionKeys.session(), null);
      queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      await router.invalidate();
      navigate({ to: "/" });
    },
    onError: (error) => {
      captureException(error, { source: "sign_out" });
      toast.error("Failed to sign out. Please try again.");
    },
  });
};

// Helper to invalidate session (call when backend returns 401)
export const useInvalidateSession = () => {
  const queryClient = useQueryClient();

  return () => {
    queryClient.setQueryData(sessionKeys.session(), null);
    queryClient.invalidateQueries({ queryKey: sessionKeys.all });
  };
};
