import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Card, CardContent, Badge, Avatar, AvatarFallback, Skeleton } from "@rakoi/web-ui";
import { Bell, MessageCircle, CheckCircle, Banknote } from "lucide-react";
import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import type { PaymentMethod } from "@rakoi/domain/constants";
import {
  getCollections,
  sendReminder,
  markAsPaid,
  type CollectionItem,
} from "@/server-functions/collections";
import { captureException } from "@/lib/analytics";

const collectionsQueryOptions = () =>
  queryOptions({
    queryKey: ["collections"],
    queryFn: () => getCollections(),
  });

export const Route = createFileRoute("/_authenticated/collections/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(collectionsQueryOptions()),
  component: CollectionsPage,
});

function formatAmount(amount: number): string {
  const value = (amount / 100).toFixed(2);
  return `S/${value}`;
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

function CollectionsPage() {
  const { data: response, isPending, error } = useQuery(collectionsQueryOptions());
  const collections = response?.data ?? [];

  const grouped = collections.reduce<Record<string, CollectionItem[]>>((acc, item) => {
    const key = item.groupId;
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="font-display font-bold text-2xl text-fg tracking-tight">Collections</h1>
      </div>

      {isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={`skeleton-${i}`}>
              <CardContent className="p-4 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-5 w-1/4" />
                <Skeleton className="h-8 w-full mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative">Failed to load collections</p>
          </CardContent>
        </Card>
      ) : collections.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-4">
            <div className="size-12 rounded-2xl bg-accent-muted border border-accent-border flex items-center justify-center mx-auto">
              <Banknote className="size-5 text-accent" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-fg mb-1">
                No pending collections
              </h2>
              <p className="text-fg-secondary text-xs">
                When someone owes you money in a group, it will appear here.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([groupId, items]) => (
            <section key={groupId}>
              <h2 className="font-display font-bold text-sm text-fg mb-3">{items[0]!.groupName}</h2>
              <div className="space-y-3">
                {items.map((item) => (
                  <CollectionCard key={`${item.groupId}-${item.debtorMemberId}`} item={item} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function CollectionCard({ item }: { item: CollectionItem }) {
  const queryClient = useQueryClient();
  const [showMethodPicker, setShowMethodPicker] = useState(false);

  const reminderMutation = useMutation({
    mutationFn: async () => {
      const result = await sendReminder({
        data: {
          groupId: item.groupId,
          debtorMemberId: item.debtorMemberId,
          amount: item.amount,
        },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success(`Reminder sent to ${item.debtorName}`);
    },
    onError: (err: Error) => {
      captureException(err, { source: "send_reminder", groupId: item.groupId });
      toast.error(err.message || "Failed to send reminder");
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: async (method: string) => {
      const result = await markAsPaid({
        data: {
          groupId: item.groupId,
          debtorId: item.debtorMemberId,
          creditorId: item.creditorMemberId,
          amount: item.amount,
          method,
        },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      toast.success("Marked as paid");
      setShowMethodPicker(false);
    },
    onError: (err: Error) => {
      captureException(err, { source: "mark_as_paid", groupId: item.groupId });
      toast.error(err.message || "Failed to mark as paid");
    },
  });

  const handleWhatsApp = () => {
    const displayAmount = formatAmount(item.amount);
    const message = `Hey ${item.debtorName}! Me debes *${displayAmount}* de *${item.groupName}*.`;
    const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <Avatar size="sm">
            <AvatarFallback className="bg-accent-muted text-accent font-bold">
              {item.debtorName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-fg truncate">{item.debtorName}</p>
              {item.debtorIsOffline && <Badge>Offline</Badge>}
            </div>
            <p className="text-xs text-fg-muted truncate">{item.groupName}</p>
          </div>
          <span className="font-display font-bold text-base text-gold-400 shrink-0">
            {formatAmount(item.amount)}
          </span>
        </div>

        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border-subtle">
          {!item.debtorIsOffline && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => reminderMutation.mutate()}
              disabled={reminderMutation.isPending}
            >
              <Bell className="size-3.5" />
              {reminderMutation.isPending ? "Sending..." : "Remind"}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleWhatsApp}>
            <MessageCircle className="size-3.5" />
            WhatsApp
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowMethodPicker(!showMethodPicker)}
            disabled={markPaidMutation.isPending}
          >
            <CheckCircle className="size-3.5" />
            Mark as paid
          </Button>
        </div>

        {showMethodPicker && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-border-subtle">
            <p className="text-xs text-fg-secondary w-full mb-1">Payment method:</p>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
              <Button
                key={value}
                variant="secondary"
                size="sm"
                onClick={() => markPaidMutation.mutate(value)}
                disabled={markPaidMutation.isPending}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
